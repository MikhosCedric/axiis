import type { QuickItem } from "@/features/actions/model";
import type { AreaColor } from "@/domain/area-color";
import type { AreaId, ItemId, ItemType, LocalDate } from "@/domain/item";
import { formatDayHeading } from "@/features/today/format";
import { WEEK_LENGTH, WEEK_STARTS_ON, weekOf, type WeekStart } from "@/features/week/week-of";
import { addDays } from "@/lib/dates";

export const REVIEW_PATH = "/review";

/** The review's screens, in the order they come. */
export const REVIEW_STEPS = ["done", "leftover", "inbox", "due", "next", "finish"] as const;
export type ReviewStep = (typeof REVIEW_STEPS)[number];

/** Each step's name, for its heading and the step list. */
export const STEP_LABEL: Record<ReviewStep, string> = {
  done: "Done this week",
  leftover: "Left over",
  inbox: "Inbox",
  due: "Due soon",
  next: "Next week",
  finish: "Finish",
};

/** How many days ahead, today included, "Due soon" looks. */
export const DUE_SOON_DAYS = 14;

/** The step an address names (`?step=`), the first one when it names none or one that does not exist. */
export function readStep(raw: string | string[] | undefined): ReviewStep {
  const value = Array.isArray(raw) ? raw[0] : raw;
  return (REVIEW_STEPS as readonly string[]).includes(value ?? "") ? (value as ReviewStep) : "done";
}

export function stepHref(step: ReviewStep): string {
  return step === "done" ? REVIEW_PATH : `${REVIEW_PATH}?step=${step}`;
}

/** The step before and after this one, null at either end. */
export function neighbours(step: ReviewStep): { back: ReviewStep | null; next: ReviewStep | null } {
  const at = REVIEW_STEPS.indexOf(step);
  return { back: REVIEW_STEPS[at - 1] ?? null, next: REVIEW_STEPS[at + 1] ?? null };
}

/**
 * The week the review looks back on (the one holding today) and the one it plans (the week after), both on the
 * reader's first day of the week.
 */
export function reviewWeeks(today: LocalDate, startsOn: WeekStart = WEEK_STARTS_ON): { thisWeek: LocalDate[]; nextWeek: LocalDate[] } {
  const thisWeek = weekOf(today, startsOn);
  return { thisWeek, nextWeek: weekOf(addDays(thisWeek[0], WEEK_LENGTH), startsOn) };
}

/** The days a row can be planned for: today, then every day up to the end of the coming week. */
export function planChoices(today: LocalDate, nextWeek: readonly LocalDate[]): { on: LocalDate; label: string }[] {
  const last = nextWeek[nextWeek.length - 1];
  const out: { on: LocalDate; label: string }[] = [];
  for (let on = today; on <= last; on = addDays(on, 1)) {
    out.push({ on, label: on === today ? "Today" : on === addDays(today, 1) ? "Tomorrow" : formatDayHeading(on) });
  }
  return out;
}

/** One item a step lists, worded for the reader's zone. */
export type ReviewRow = {
  /** What the row's quick actions act on. */
  quick: QuickItem;
  id: ItemId;
  type: ItemType;
  title: string;
  /** A second line: when it was planned, when it is due. */
  meta: string | null;
  /** The day it is planned for now, if any, so Undo can put it back. */
  day: LocalDate | null;
  areaId: AreaId | null;
  area: string | null;
  areaColor: AreaColor | null;
};

/** What was done this week, by area. */
export type DoneGroup = { areaId: AreaId | null; area: string | null; areaColor: AreaColor | null; rows: ReviewRow[] };

/**
 * Rows grouped by area, in the order the areas are given, with the items in no area last. Inside a group the rows
 * keep the order they came in.
 */
export function groupByArea(rows: readonly ReviewRow[], areaOrder: readonly string[]): DoneGroup[] {
  const groups = new Map<string, DoneGroup>();
  for (const row of rows) {
    const key = row.areaId ?? "";
    const group = groups.get(key) ?? { areaId: row.areaId, area: row.area, areaColor: row.areaColor, rows: [] };
    group.rows.push(row);
    groups.set(key, group);
  }
  const rank = (key: string) => (key === "" ? Infinity : areaOrder.indexOf(key) === -1 ? areaOrder.length : areaOrder.indexOf(key));
  return [...groups.entries()].sort(([a], [b]) => rank(a) - rank(b)).map(([, g]) => g);
}

/** A calm count of the week's finished things. No streaks, no comparison. */
export function doneLine(count: number, full: boolean): string {
  if (count === 0) return "Nothing was marked done this week.";
  const n = full ? `${count}+` : String(count);
  return count === 1 ? "1 thing was marked done this week." : `${n} things were marked done this week.`;
}

/** What one of the coming week's days holds. */
export type DayLoad = { date: LocalDate; count: number; titles: string[] };

/** How many titles a day of the coming week names; the rest are counted. */
export const LOAD_TITLES = 3;

export function loadLine(load: DayLoad): string {
  if (load.count === 0) return "Nothing planned";
  return load.count === 1 ? "1 planned" : `${load.count} planned`;
}

export function countLine(count: number, one: string, many: string, none: string): string {
  if (count === 0) return none;
  return count === 1 ? `1 ${one}` : `${count} ${many}`;
}
