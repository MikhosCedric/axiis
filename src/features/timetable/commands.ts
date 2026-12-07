import { z } from "zod";
import type { AreaId, Item, ItemId, LocalDate } from "@/domain/item";
import { idSchema } from "@/domain/item-schema";
import { occurrenceKey } from "@/domain/item-key";
import { WEEKDAYS, type Rule } from "@/domain/recurrence";
import { deleteItem, restoreOccurrence } from "@/features/detail/commands";
import { settledRule, weekdayOf } from "@/features/detail/repeat";
import type { ActionResult } from "@/features/today/commands";
import { CLASSES_BYTES_MAX, classesBytes } from "@/features/coursework/model";
import { addDays, localMinutes, parseLocalDate, spanAt, toLocalDate } from "@/lib/dates";
import type { ItemsRepo } from "@/lib/items/repo";
import { saveFailure } from "@/lib/quota";
import type { TimetableRepo } from "@/lib/timetable/repo";
import {
  BREAKS_MAX,
  BREAK_NAME_MAX,
  CLASSES_MAX,
  CLASS_NAME_MAX,
  ROOM_MAX,
  breakProblem,
  classProblem,
  firstClassDate,
  inBreaks,
  nameFrom,
  orderedDays,
  skippedDates,
  sortedBreaks,
  termProblem,
  titleOf,
  type Break,
  type ClassInput,
  type ClassMeta,
  type ClassView,
  type Stored,
  type Term,
  type TimetableView,
} from "./model";

const NOT_SAVED = "That did not save. Try again.";
const NO_TERM = "Set the term first, then add classes.";
const GONE = "That class is not here any more.";
const FULL = "The timetable has no room for that. Take out some coursework that is done first.";
const WIDE = { from: "0001-01-01" as LocalDate, to: "9999-12-31" as LocalDate };
/** Stands in for a new class's id when sizing the list before the class exists: every id is a uuid of this length. */
const SOME_ID = "00000000-0000-0000-0000-000000000000" as ItemId;

/** Whether the class list fits what migration 0023 stores, checked before any event is made or changed. */
const fits = (classes: readonly ClassMeta[]) => classesBytes(classes) <= CLASSES_BYTES_MAX;

const date = z.string().transform((raw, ctx): LocalDate => {
  const on = parseLocalDate(raw);
  if (!on) ctx.addIssue({ code: "custom", message: "That is not a date Axiis can use." });
  return on ?? ("1970-01-01" as LocalDate);
});

const termInput = z.object({ start: date, end: date });
const breakInput = z.object({ from: date, to: date, name: z.string().trim().max(BREAK_NAME_MAX) });
const classInput = z.object({
  name: z.string().trim().max(CLASS_NAME_MAX),
  days: z.array(z.enum(WEEKDAYS)).max(7),
  start: z.number().int(),
  length: z.number().int(),
  room: z.string().trim().max(ROOM_MAX),
  areaId: z.uuid().nullable(),
});

async function attempt(work: () => Promise<ActionResult | void>): Promise<ActionResult> {
  try {
    return (await work()) ?? { ok: true };
  } catch (error) {
    return { ok: false, error: saveFailure(error, NOT_SAVED) };
  }
}

/** The series a class names, or null when it is deleted or no longer repeats. */
async function seriesFor(items: ItemsRepo, id: ItemId): Promise<Item | null> {
  const series = await items.get(id);
  return series && series.recurrence.kind === "series" ? series : null;
}

/** A class series read back as the page shows it. Null when it has no time or day, which a class never lacks. */
export function readClass(series: Item, room: string, timeZone: string): ClassView | null {
  if (series.recurrence.kind !== "series" || series.schedule.kind !== "timed") return null;
  const { start, end } = series.schedule;
  const first = toLocalDate(start, timeZone);
  const { rule } = series.recurrence;
  const days = rule.freq === "weekly" && rule.byDay.length > 0 ? rule.byDay : [weekdayOf(first)];
  const from = localMinutes(start, first, timeZone);
  return {
    id: series.id,
    name: nameFrom(series.title, room),
    room,
    days: [...days],
    start: from,
    length: Math.max(1, localMinutes(end, first, timeZone) - from),
    areaId: series.areaId as AreaId | null,
  };
}

/** The weekly series for a class in a term: first on its first weekday, running until the term's last day. */
function seriesShape(input: ClassInput, term: Term, timeZone: string) {
  const first = firstClassDate(input.days, term)!;
  const { start, end } = spanAt(first, input.start, input.start + input.length, timeZone);
  const rule: Rule = settledRule({ freq: "weekly", interval: 1, byDay: orderedDays(input.days), end: { kind: "until", on: term.end } }, first);
  return {
    title: titleOf(input.name, input.room),
    areaId: input.areaId,
    schedule: { kind: "timed" as const, start, end },
    recurrence: { kind: "series" as const, rule },
  };
}

/** True when an override still reads exactly as the series' own occurrence on that day would. */
function unchanged(o: Item, series: Item, on: LocalDate, shape: ClassView, timeZone: string): boolean {
  if (o.schedule.kind !== "timed" || o.title !== series.title || o.areaId !== series.areaId || o.body !== series.body) return false;
  const own = spanAt(on, shape.start, shape.start + shape.length, timeZone);
  return o.schedule.start.getTime() === own.start.getTime() && o.schedule.end.getTime() === own.end.getTime();
}

/**
 * Puts away the skips this timetable made and nobody touched, before the class changes, so the new class is skipped
 * afresh on the same days and no skipped copy keeps the old name or time.
 */
async function clearUntouchedSkips(items: ItemsRepo, seriesId: ItemId, breaks: readonly Break[], timeZone: string) {
  const series = await items.get(seriesId);
  const shape = series && readClass(series, "", timeZone);
  if (!series || !shape) return;
  for (const o of await items.listOverrides(WIDE.from, WIDE.to, seriesId)) {
    if (o.status === "dropped" && o.recurrence.kind === "override" && inBreaks(breaks, o.recurrence.originalOn) && unchanged(o, series, o.recurrence.originalOn, shape, timeZone)) await items.softDelete(o.id);
  }
}

/**
 * Makes the break days match the breaks: every day a class meets inside a break is skipped, and a day that was
 * skipped by an earlier break and no longer is comes back. A day someone skipped by hand outside any earlier break
 * is left alone, and so is a day marked done. Safe to run again after a failure part way.
 */
async function syncSkips(items: ItemsRepo, seriesId: ItemId, days: readonly ClassView["days"][number][], term: Term, before: readonly Break[], after: readonly Break[], timeZone: string) {
  const wanted = new Set(skippedDates(days, term, after));
  const stored = await items.listOverrides(WIDE.from, WIDE.to, seriesId);
  const byDate = new Map(stored.flatMap((o) => (o.recurrence.kind === "override" ? [[o.recurrence.originalOn, o] as const] : [])));
  for (const on of [...wanted].sort()) {
    const o = byDate.get(on);
    if (o && (o.status === "dropped" || o.status === "done")) continue;
    const key = occurrenceKey(seriesId, on);
    const result = await deleteItem(items, key, timeZone, "one");
    if (!result.ok) throw new Error(result.error);
  }
  const series = await items.get(seriesId);
  const shape = series && readClass(series, "", timeZone);
  for (const [on, o] of byDate) {
    if (o.status !== "dropped" || wanted.has(on) || !inBreaks(before, on)) continue;
    // A skip this timetable made and nobody touched is put away, so the day is the series' own again and a later
    // change to the class reaches it. One that was changed before it was skipped comes back as it was.
    if (shape && series && unchanged(o, series, on, shape, timeZone)) {
      await items.softDelete(o.id);
      continue;
    }
    const result = await restoreOccurrence(items, occurrenceKey(seriesId, on), timeZone);
    if (!result.ok) throw new Error(result.error);
  }
}

/** The saved timetable with each class read from its series. Null when no term is set. A class whose series is gone is left out. */
export async function loadTimetable(items: ItemsRepo, tt: TimetableRepo, timeZone: string): Promise<TimetableView | null> {
  const stored = await tt.get();
  return stored && { term: stored.term, breaks: stored.breaks, classes: await readClasses(items, stored, timeZone) };
}

async function readClasses(items: ItemsRepo, stored: Stored, timeZone: string): Promise<ClassView[]> {
  const live = new Map((await items.listSeries()).map((s) => [s.id, s]));
  const classes = stored.classes.flatMap((meta) => {
    const series = live.get(meta.id);
    const view = series && readClass(series, meta.room, timeZone);
    return view ? [view] : [];
  });
  return classes.sort((a, b) => a.start - b.start || a.name.localeCompare(b.name));
}

/**
 * Sets the term. Every class moves to the term's first matching weekday and ends on its last day, and the break
 * days are skipped again for any date the new term brings in. Refused, changing nothing, if a class would have no
 * day inside the new term.
 */
export async function saveTerm(items: ItemsRepo, tt: TimetableRepo, rawTerm: unknown, timeZone: string): Promise<ActionResult> {
  const parsed = termInput.safeParse(rawTerm);
  if (!parsed.success) return { ok: false, error: "Enter the term as two dates." };
  const term: Term = parsed.data;
  const problem = termProblem(term);
  if (problem) return { ok: false, error: problem };
  return attempt(async () => {
    const stored = (await tt.get()) ?? { term, breaks: [], classes: [] };
    const views = await readClasses(items, stored, timeZone);
    for (const c of views) {
      if (firstClassDate(c.days, term) === null) return { ok: false, error: `${c.name} has no day inside that term.` };
    }
    for (const c of views) {
      await clearUntouchedSkips(items, c.id, stored.breaks, timeZone);
      await items.update(c.id, seriesShape(c, term, timeZone));
      await syncSkips(items, c.id, c.days, term, stored.breaks, stored.breaks, timeZone);
    }
    await tt.modify((current) => ({ ...(current ?? stored), term }));
  });
}

/** Replaces the break list. Skips the class days each break covers and brings back the days a removed break had skipped. */
export async function saveBreaks(items: ItemsRepo, tt: TimetableRepo, rawBreaks: unknown, timeZone: string): Promise<ActionResult> {
  const parsed = z.array(breakInput).max(BREAKS_MAX).safeParse(rawBreaks);
  if (!parsed.success) return { ok: false, error: `A timetable keeps up to ${BREAKS_MAX} breaks, each with two dates.` };
  for (const b of parsed.data) {
    const problem = breakProblem(b);
    if (problem) return { ok: false, error: problem };
  }
  const breaks = sortedBreaks(parsed.data);
  return attempt(async () => {
    const stored = await tt.get();
    if (!stored) return { ok: false, error: NO_TERM };
    for (const c of await readClasses(items, stored, timeZone)) await syncSkips(items, c.id, c.days, stored.term, stored.breaks, breaks, timeZone);
    await tt.modify((current) => current && { ...current, breaks });
  });
}

function parseClass(raw: unknown, term: Term): { input: ClassInput } | { error: string } {
  const parsed = classInput.safeParse(raw);
  if (!parsed.success) return { error: "That class is not one Axiis can save. Check the name, days and times." };
  const input: ClassInput = { ...parsed.data, areaId: parsed.data.areaId as AreaId | null };
  const problem = classProblem(input, term);
  return problem ? { error: problem } : { input };
}

/** Adds a class: one repeating event from the term's first matching weekday to its last day, break days skipped. */
export async function addClass(items: ItemsRepo, tt: TimetableRepo, raw: unknown, timeZone: string): Promise<ActionResult> {
  return attempt(async () => {
    const stored = await tt.get();
    if (!stored) return { ok: false, error: NO_TERM };
    if (stored.classes.length >= CLASSES_MAX) return { ok: false, error: `A timetable keeps up to ${CLASSES_MAX} classes.` };
    const made = parseClass(raw, stored.term);
    if ("error" in made) return { ok: false, error: made.error };
    const { input } = made;
    if (!fits([...stored.classes, { id: SOME_ID, room: input.room }])) return { ok: false, error: FULL };
    const series = await items.create({ type: "event", ...seriesShape(input, stored.term, timeZone) });
    try {
      await syncSkips(items, series.id, input.days, stored.term, [], stored.breaks, timeZone);
      await tt.modify((current) => current && { ...current, classes: [...current.classes, { id: series.id, room: input.room }] });
    } catch (error) {
      // A class the timetable does not list would be a stray event no page can edit; take it away and report the failure.
      await discardSeries(items, series.id).catch(() => undefined);
      throw error;
    }
  });
}

/** Soft-deletes a series and its skipped days. The items repo has no hard delete. */
async function discardSeries(items: ItemsRepo, seriesId: ItemId) {
  for (const o of await items.listOverrides(WIDE.from, WIDE.to, seriesId)) await items.softDelete(o.id);
  await items.softDelete(seriesId);
}

/** Changes a class everywhere it meets: name, room, area, days and times. A day someone changed on its own keeps its change. */
export async function updateClass(items: ItemsRepo, tt: TimetableRepo, rawId: unknown, raw: unknown, timeZone: string): Promise<ActionResult> {
  const id = idSchema.safeParse(rawId);
  if (!id.success) return { ok: false, error: GONE };
  return attempt(async () => {
    const stored = await tt.get();
    const meta = stored?.classes.find((c) => c.id === id.data);
    if (!stored || !meta || !(await seriesFor(items, meta.id))) return { ok: false, error: GONE };
    const made = parseClass(raw, stored.term);
    if ("error" in made) return { ok: false, error: made.error };
    const { input } = made;
    const withRoom = (classes: readonly ClassMeta[]): ClassMeta[] => classes.map((c) => (c.id === meta.id ? { ...c, room: input.room } : c));
    if (!fits(withRoom(stored.classes))) return { ok: false, error: FULL };
    await clearUntouchedSkips(items, meta.id, stored.breaks, timeZone);
    await items.update(meta.id, seriesShape(input, stored.term, timeZone));
    await syncSkips(items, meta.id, input.days, stored.term, stored.breaks, stored.breaks, timeZone);
    await tt.modify((current) => current && { ...current, classes: withRoom(current.classes) });
  });
}

/** Removes a class and every day of it that was not marked done. Undoing is by adding it again. */
export async function removeClass(items: ItemsRepo, tt: TimetableRepo, rawId: unknown): Promise<ActionResult> {
  const id = idSchema.safeParse(rawId);
  if (!id.success) return { ok: false, error: GONE };
  return attempt(async () => {
    const stored = await tt.get();
    const meta = stored?.classes.find((c) => c.id === id.data);
    if (!stored || !meta) return { ok: false, error: GONE };
    for (const o of await items.listOverrides(WIDE.from, WIDE.to, meta.id)) {
      if (o.status !== "done") await items.softDelete(o.id);
    }
    if (await items.get(meta.id)) await items.softDelete(meta.id);
    await tt.modify((current) => current && { ...current, classes: current.classes.filter((c) => c.id !== meta.id) });
  });
}

/** A starting term for a first setup: the next Monday on or after today, to the Friday twelve weeks on. The person edits it. */
export function suggestedTerm(today: LocalDate): Term {
  let start = today;
  while (weekdayOf(start) !== "MO") start = addDays(start, 1);
  return { start, end: addDays(start, 11 * 7 + 4) };
}

export type { Stored };
