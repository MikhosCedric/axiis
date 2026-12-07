import { z } from "zod";
import type { AreaColor } from "@/domain/area-color";
import type { Item, ItemId, LocalDate } from "@/domain/item";
import { parseItemKey } from "@/domain/item-key";
import { captureTask, type ActionResult } from "@/features/today/commands";
import { loadTimetable, readClass } from "@/features/timetable/commands";
import type { ClassMeta, ClassView, Stored } from "@/features/timetable/model";
import { addDays, localMinutes, toLocalDate } from "@/lib/dates";
import { resolveKey } from "@/lib/items/occurrences";
import type { ItemsRepo } from "@/lib/items/repo";
import { saveFailure } from "@/lib/quota";
import { TimetableMissingError, type TimetableRepo } from "@/lib/timetable/repo";
import { groupCoursework, LINKABLE, linkOf, nextSession, withExam, withLink, withoutLink, type CourseworkGroups } from "./model";

const MISSING_ITEM = "That item is not here any more.";
const MISSING_CLASS = "That class is not here any more.";
const NO_TIMETABLE = "Set up your timetable first, then link work to a class.";
const NOT_READY = "The timetable is not available on this account yet.";
const NOT_SAVED = "That did not save. Try again.";
const ONLY_TOP = "A subtask is part of its task. Link the task instead.";
const NOT_WORK = "Only a task, checklist or note can be coursework.";
const NOT_LINKED = "Link it to a class first.";
const ONE_OFF = "Only a one-off task or checklist can be an exam.";

const classIdSchema = z.uuid();

function failure(error: unknown): string {
  return error instanceof TimetableMissingError ? NOT_READY : saveFailure(error, NOT_SAVED);
}

/**
 * Pinning as countdowns do it. The server action binds these to `pinCountdown` and `unpinCountdown`, so marking an
 * exam is exactly the pin a person makes by hand, with its limits and wording.
 */
export type Pins = { pin(itemId: ItemId): Promise<ActionResult>; unpin(itemId: ItemId): Promise<ActionResult> };

/**
 * The stored item a key's coursework link attaches to: the item, or the series for one time it happens, as goals
 * and tags attach. A message when it cannot be coursework.
 */
async function owner(items: ItemsRepo, rawKey: unknown, timeZone: string): Promise<{ item: Item } | { error: string }> {
  const key = parseItemKey(rawKey);
  if (!key) return { error: MISSING_ITEM };
  const found = await resolveKey(items, key, timeZone);
  if (!found) return { error: MISSING_ITEM };
  let item = found.kind === "virtual" ? found.series : found.item;
  if (item.recurrence.kind === "override") {
    const series = await items.get(item.recurrence.seriesId);
    if (!series) return { error: MISSING_ITEM };
    item = series;
  }
  if (item.parentId !== null) return { error: ONLY_TOP };
  if (!LINKABLE.includes(item.type)) return { error: NOT_WORK };
  return { item };
}

/**
 * Ids in the class list that name nothing any more: not live and not in the Bin (purged, or a stale id). Read
 * only when a write would not fit, so the usual link costs no extra reads.
 */
async function staleIds(items: ItemsRepo, classes: readonly ClassMeta[]): Promise<Set<string>> {
  const ids = classes.flatMap((c) => (c.work ?? []).map((w) => w.id));
  const [found, binned] = await Promise.all([Promise.all(ids.map((id) => items.get(id))), items.listDeleted()]);
  const inBin = new Set(binned.map((d) => d.item.id as string));
  return new Set(ids.filter((id, i) => found[i] === null && !inBin.has(id)));
}

async function storedOrError(tt: TimetableRepo): Promise<Stored | { error: string }> {
  const stored = await tt.get();
  return stored ?? { error: NO_TIMETABLE };
}

/** Links an item to one class as its coursework, taking it out of any other. Asking twice changes nothing. */
export async function linkToClass(items: ItemsRepo, tt: TimetableRepo, rawKey: unknown, rawClassId: unknown, timeZone: string): Promise<ActionResult> {
  const classId = classIdSchema.safeParse(rawClassId);
  if (!classId.success) return { ok: false, error: MISSING_CLASS };
  try {
    const stored = await storedOrError(tt);
    if ("error" in stored) return { ok: false, error: stored.error };
    const found = await owner(items, rawKey, timeZone);
    if ("error" in found) return { ok: false, error: found.error };
    return await link(items, tt, stored, classId.data, found.item.id);
  } catch (error) {
    return { ok: false, error: failure(error) };
  }
}

const pruned = (classes: readonly ClassMeta[], stale: ReadonlySet<string>): ClassMeta[] =>
  stale.size === 0 ? [...classes] : classes.map((c) => ({ ...c, work: (c.work ?? []).filter((w) => !stale.has(w.id)) }));

async function link(items: ItemsRepo, tt: TimetableRepo, stored: Stored, classId: string, itemId: ItemId): Promise<ActionResult> {
  let change = withLink(stored.classes, classId, itemId);
  let stale: ReadonlySet<string> = new Set();
  if ("error" in change && stored.classes.some((c) => c.id === classId)) {
    // Full: make room from links whose items are gone for good, then try once more.
    stale = await staleIds(items, stored.classes);
    if (stale.size > 0) change = withLink(pruned(stored.classes, stale), classId, itemId);
  }
  if ("error" in change) return { ok: false, error: change.error };
  if (linkOf(stored.classes, itemId)?.classId === classId) return { ok: true };
  // Applied to the row as it is when written, so a link or a class change made meanwhile is kept.
  let refused = null as string | null;
  await tt.modify((current) => {
    refused = null;
    if (!current) {
      refused = NO_TIMETABLE;
      return null;
    }
    if (linkOf(current.classes, itemId)?.classId === classId) return null;
    const next = withLink(pruned(current.classes, stale), classId, itemId);
    if ("error" in next) {
      refused = next.error;
      return null;
    }
    return { ...current, classes: next.classes };
  });
  return refused === null ? { ok: true } : { ok: false, error: refused };
}

/** Takes an item out of whatever class it is coursework for. The item, and any countdown, stay as they are. */
export async function unlinkFromClass(items: ItemsRepo, tt: TimetableRepo, rawKey: unknown, timeZone: string): Promise<ActionResult> {
  try {
    const stored = await tt.get();
    if (!stored) return { ok: true };
    const found = await owner(items, rawKey, timeZone);
    if ("error" in found) return { ok: false, error: found.error };
    if (!linkOf(stored.classes, found.item.id)) return { ok: true };
    await tt.modify((current) => (current && linkOf(current.classes, found.item.id) ? { ...current, classes: withoutLink(current.classes, found.item.id) } : null));
    return { ok: true };
  } catch (error) {
    return { ok: false, error: failure(error) };
  }
}

/**
 * Marks linked work as an exam, which pins it as a countdown, or clears the mark, which takes the pin off. Marking
 * is refused, changing nothing, when the pin cannot be made (no date yet, the date has passed, the pins are full):
 * the countdown's own words say why.
 */
export async function setExam(items: ItemsRepo, tt: TimetableRepo, pins: Pins, rawKey: unknown, exam: boolean, timeZone: string): Promise<ActionResult> {
  try {
    const stored = await tt.get();
    const found = await owner(items, rawKey, timeZone);
    if ("error" in found) return { ok: false, error: found.error };
    const { item } = found;
    if (!stored || !linkOf(stored.classes, item.id)) return { ok: false, error: NOT_LINKED };
    if (exam && (item.type === "note" || item.recurrence.kind === "series")) return { ok: false, error: ONE_OFF };
    if (exam) {
      const pinned = await pins.pin(item.id);
      if (!pinned.ok) return pinned;
    } else {
      // A countdown that cannot be reached (no column yet) has nothing to take off; the mark still clears.
      await pins.unpin(item.id);
    }
    await tt.modify((current) => {
      const classes = current && withExam(current.classes, item.id, exam);
      return current && classes ? { ...current, classes } : null;
    });
    return { ok: true };
  } catch (error) {
    return { ok: false, error: failure(error) };
  }
}

export type StepResult = { ok: true; id: ItemId; title: string } | { ok: false; error: string };

/**
 * Adds the next piece of work for a class: a task captured as a line is anywhere else (so "Essay draft friday" is
 * planned for Friday), filed in the class's area when the line names none, and linked to the class.
 */
export async function addClassStep(items: ItemsRepo, tt: TimetableRepo, rawClassId: unknown, raw: unknown, now: Date, timeZone: string): Promise<StepResult> {
  const classId = classIdSchema.safeParse(rawClassId);
  if (!classId.success) return { ok: false, error: MISSING_CLASS };
  let stored: Stored | null;
  let series: Item | null;
  try {
    stored = await tt.get();
    series = stored?.classes.some((c) => c.id === classId.data) ? await items.get(classId.data as ItemId) : null;
  } catch (error) {
    return { ok: false, error: failure(error) };
  }
  if (!stored || !series) return { ok: false, error: MISSING_CLASS };
  const areas = await items.listAreas();
  const made = await captureTask(items, raw, now, timeZone, null, undefined, undefined, areas);
  if (!made.ok) return { ok: false, error: made.error };
  try {
    if (series.areaId) {
      const task = await items.get(made.id);
      if (task && task.areaId === null) await items.update(made.id, { areaId: series.areaId });
    }
    const linked = await link(items, tt, stored, classId.data, made.id);
    if (!linked.ok) return { ok: false, error: `${made.title} is saved, but could not be linked to the class. ${linked.error}` };
  } catch (error) {
    return { ok: false, error: `${made.title} is saved, but could not be linked to the class. ${failure(error)}` };
  }
  return { ok: true, id: made.id, title: made.title };
}

export type ClassPage = {
  cls: ClassView;
  area: { name: string; color: AreaColor | null } | null;
  /** When it next meets, on the wall clock, or null when the term has no time left. */
  next: { start: Date; on: LocalDate; minutes: number } | null;
  today: LocalDate;
  groups: CourseworkGroups;
  areas: { id: string; name: string; color: AreaColor | null }[];
};

/** One class with its coursework, or null when there is no such class (or no timetable). */
export async function loadClassPage(items: ItemsRepo, tt: TimetableRepo, rawClassId: unknown, now: Date, timeZone: string): Promise<ClassPage | null> {
  const classId = classIdSchema.safeParse(rawClassId);
  if (!classId.success) return null;
  const stored = await tt.get();
  const meta = stored?.classes.find((c) => c.id === classId.data);
  if (!meta) return null;
  const series = await items.get(meta.id);
  const cls = series && readClass(series, meta.room, timeZone);
  if (!series || !cls) return null;
  const today = toLocalDate(now, timeZone);
  const work = meta.work ?? [];
  const [overrides, found, areas] = await Promise.all([
    items.listOverrides(addDays(today, -1), addDays(today, 401), meta.id),
    Promise.all(work.map((w) => items.get(w.id))),
    items.listAreas(),
  ]);
  // An item in the Bin is not returned, so it drops out here and comes back when restored.
  const linked = work.flatMap((w, i) => {
    const item = found[i];
    return item && item.parentId === null ? [{ item, exam: w.exam === true }] : [];
  });
  const area = areas.find((a) => a.id === cls.areaId);
  const next = nextSession(series, overrides, now, today, timeZone);
  const on = next && toLocalDate(next.start, timeZone);
  return {
    cls,
    area: area ? { name: area.name, color: area.color } : null,
    next: next && on ? { start: next.start, on, minutes: localMinutes(next.start, on, timeZone) } : null,
    today,
    groups: groupCoursework(linked),
    areas: areas.map((a) => ({ id: a.id, name: a.name, color: a.color })),
  };
}

export type ClassChoice = { id: ItemId; name: string; areaColor: AreaColor | null };

/** What the detail panel shows about classes for one item. */
export type ClassField =
  | { kind: "class"; classId: ItemId }
  | { kind: "work"; choices: ClassChoice[]; current: { classId: ItemId; exam: boolean } | null; canExam: boolean };

/**
 * The detail panel's class row for an item key: a link to the class's page when the item is a class (or one time
 * it meets), the class picker when it can be coursework, or null to draw nothing (no timetable, no classes, or an
 * item that cannot be coursework).
 */
export async function classFieldFor(items: ItemsRepo, tt: TimetableRepo, rawKey: unknown, timeZone: string): Promise<ClassField | null> {
  const key = parseItemKey(rawKey);
  if (!key) return null;
  const view = await loadTimetable(items, tt, timeZone);
  if (!view || view.classes.length === 0) return null;
  const seriesId = key.kind === "occurrence" ? key.seriesId : key.id;
  if (view.classes.some((c) => c.id === seriesId)) return { kind: "class", classId: seriesId as ItemId };
  const found = await resolveKey(items, key, timeZone);
  if (found?.kind === "stored" && found.item.recurrence.kind === "override" && view.classes.some((c) => c.id === (found.item.recurrence as { seriesId: string }).seriesId)) {
    return { kind: "class", classId: found.item.recurrence.seriesId };
  }
  const own = await owner(items, rawKey, timeZone);
  if ("error" in own) return null;
  const stored = (await tt.get())!;
  const areas = await items.listAreas();
  const color = new Map(areas.map((a) => [a.id as string, a.color]));
  const current = linkOf(stored.classes, own.item.id);
  return {
    kind: "work",
    choices: view.classes.map((c) => ({ id: c.id, name: c.name, areaColor: color.get(c.areaId ?? "") ?? null })),
    current: current && view.classes.some((c) => c.id === current.classId) ? current : null,
    canExam: own.item.type !== "note" && own.item.recurrence.kind !== "series",
  };
}

export type { LocalDate };
