// Coursework: the tasks, checklists and notes linked to a class. The links live inside the timetable's own class
// list (`ClassMeta.work`), so they need no table of their own. Pure rules only: no zod, no React, no repos.
import type { Item, ItemId, ItemStatus, ItemType, LocalDate } from "@/domain/item";
import { addDays, dayRangeFor } from "@/lib/dates";
import { expandSeries } from "@/lib/items/expand";
import { TIMETABLE_PATH, WORK_MAX, type ClassMeta } from "@/features/timetable/model";

export const classHref = (id: string) => `${TIMETABLE_PATH}/${id}`;

/** What migration 0023 allows the class list to take as text (`timetables_classes_size`). */
export const CLASSES_BYTES_MAX = 16_384;

/** The types a class can list. An event is a class itself, or something that happens, not work for one. */
export const LINKABLE: readonly ItemType[] = ["task", "checklist", "note"];

/**
 * An upper bound on the bytes Postgres stores for the class list as text (`octet_length(classes::text)`). Postgres
 * writes `jsonb` with a space after every `:` and `,`; counting every `:` and `,`, inside strings too, never
 * undercounts.
 */
export function classesBytes(classes: readonly ClassMeta[]): number {
  const text = JSON.stringify(classes);
  const separators = text.match(/[:,]/g)?.length ?? 0;
  return new TextEncoder().encode(text).length + separators;
}

/** The class an item is coursework for, with its link, or null. */
export function linkOf(classes: readonly ClassMeta[], itemId: string): { classId: ItemId; exam: boolean } | null {
  for (const c of classes) {
    const link = c.work?.find((w) => w.id === itemId);
    if (link) return { classId: c.id, exam: link.exam === true };
  }
  return null;
}

/** The class list with the item taken out of every class. */
export function withoutLink(classes: readonly ClassMeta[], itemId: string): ClassMeta[] {
  return classes.map((c) => (c.work?.some((w) => w.id === itemId) ? { ...c, work: c.work.filter((w) => w.id !== itemId) } : c));
}

export type LinkChange = { classes: ClassMeta[] } | { error: string };

/**
 * The class list with the item linked to one class, and out of any other. Moving it keeps its exam mark. Refused
 * when the class is not in the list, the class is full, or the list would pass what the database stores.
 */
export function withLink(classes: readonly ClassMeta[], classId: string, itemId: ItemId): LinkChange {
  const target = classes.find((c) => c.id === classId);
  if (!target) return { error: "That class is not here any more." };
  const before = linkOf(classes, itemId);
  if (before?.classId === classId) return { classes: [...classes] };
  if ((target.work?.length ?? 0) >= WORK_MAX) return { error: `A class keeps up to ${WORK_MAX} pieces of coursework. Take out some that is done first.` };
  const link = before?.exam ? { id: itemId, exam: true } : { id: itemId };
  const next = withoutLink(classes, itemId).map((c) => (c.id === classId ? { ...c, work: [...(c.work ?? []), link] } : c));
  if (classesBytes(next) > CLASSES_BYTES_MAX) return { error: "The timetable has no room for more coursework. Take out some that is done first." };
  return { classes: next };
}

/** The class list with the item's exam mark set or cleared. Null when the item is not linked to any class. */
export function withExam(classes: readonly ClassMeta[], itemId: string, exam: boolean): ClassMeta[] | null {
  if (!linkOf(classes, itemId)) return null;
  return classes.map((c) =>
    c.work?.some((w) => w.id === itemId) ? { ...c, work: c.work.map((w) => (w.id === itemId ? (exam ? { id: w.id, exam: true } : { id: w.id }) : w)) } : c,
  );
}

/** One linked item as a class page draws it. */
export type CourseworkRow = {
  id: ItemId;
  type: ItemType;
  title: string;
  status: ItemStatus;
  dueOn: LocalDate | null;
  areaId: Item["areaId"];
  /** A series: listed under Open, never finished. */
  repeats: boolean;
  exam: boolean;
};

export type CourseworkGroups = { open: CourseworkRow[]; done: CourseworkRow[]; notes: CourseworkRow[] };

type Linked = { item: Item; exam: boolean };

/** The day an item is planned for, or null: a tie-break after the due date. */
function plannedOn(item: Item): string | null {
  if (item.schedule.kind === "day") return item.schedule.on;
  if (item.schedule.kind === "timed") return item.schedule.start.toISOString();
  return null;
}

const nullsLast = (a: string | null, b: string | null) => (a === b ? 0 : a === null ? 1 : b === null ? -1 : a.localeCompare(b));

/**
 * A class page's groups. Open work comes soonest due first (then soonest planned, then by name), work with no date
 * after; done work most recently finished first; notes most recently edited first. Dropped items are left out, and
 * items in the Bin never reach here: the repo does not return them, so restoring one puts it back.
 */
export function groupCoursework(linked: readonly Linked[]): CourseworkGroups {
  const row = ({ item, exam }: Linked): CourseworkRow => ({
    id: item.id,
    type: item.type,
    title: item.title,
    status: item.status,
    dueOn: item.dueOn,
    areaId: item.areaId,
    repeats: item.recurrence.kind === "series",
    exam,
  });
  const live = linked.filter((l) => l.item.status !== "dropped");
  const notes = live.filter((l) => l.item.type === "note").sort((a, b) => b.item.updatedAt.getTime() - a.item.updatedAt.getTime());
  const work = live.filter((l) => l.item.type !== "note");
  const open = work
    .filter((l) => l.item.status === "open" || l.item.recurrence.kind === "series")
    .sort((a, b) => nullsLast(a.item.dueOn, b.item.dueOn) || nullsLast(plannedOn(a.item), plannedOn(b.item)) || a.item.title.localeCompare(b.item.title));
  const done = work
    .filter((l) => l.item.status === "done" && l.item.recurrence.kind !== "series")
    .sort((a, b) => (b.item.completedAt?.getTime() ?? 0) - (a.item.completedAt?.getTime() ?? 0));
  return { open: open.map(row), done: done.map(row), notes: notes.map(row) };
}

/** The line under a class's name: "3 open · 2 done · 1 note". */
export function courseworkSummary({ open, done, notes }: CourseworkGroups): string {
  if (open.length + done.length + notes.length === 0) return "No coursework yet";
  const parts = [`${open.length} open`];
  if (done.length > 0) parts.push(`${done.length} done`);
  if (notes.length > 0) parts.push(notes.length === 1 ? "1 note" : `${notes.length} notes`);
  return parts.join(" · ");
}

/** How far ahead the next session is looked for: as long as a term can run. */
const HORIZON_DAYS = 400;

/**
 * When the class next meets: the earliest time from the series and its stored days that has not ended by `now`.
 * A skipped day (a dropped override, as a break leaves) is passed over; a day moved on its own counts at its new
 * time. Null when no time is left in the term.
 */
export function nextSession(series: Item, overrides: readonly Item[], now: Date, today: LocalDate, timeZone: string): { start: Date; end: Date } | null {
  if (series.recurrence.kind !== "series") return null;
  const toDate = addDays(today, HORIZON_DAYS);
  const span = { from: dayRangeFor(today, timeZone).from, to: dayRangeFor(toDate, timeZone).from, fromDate: today, toDate };
  const claimed = new Set(overrides.flatMap((o) => (o.recurrence.kind === "override" ? [o.recurrence.originalOn] : [])));
  const times: { start: Date; end: Date }[] = [];
  for (const o of expandSeries({ id: series.id, schedule: series.schedule, rule: series.recurrence.rule }, span, timeZone)) {
    if (!claimed.has(o.originalOn) && o.schedule.kind === "timed") times.push(o.schedule);
  }
  for (const o of overrides) {
    if (o.status !== "dropped" && o.schedule.kind === "timed") times.push(o.schedule);
  }
  return times.filter((t) => t.end.getTime() > now.getTime()).sort((a, b) => a.start.getTime() - b.start.getTime())[0] ?? null;
}
