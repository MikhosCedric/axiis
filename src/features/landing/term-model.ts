import type { AreaColor } from "@/domain/area-color";
import type { LocalDate } from "@/domain/item";
import type { Busy } from "@/features/day/free-time";
import { planningDays, planSessions, splitTotal, type Part, type Session } from "@/features/sessions/plan";
import { addDays, instantAt } from "@/lib/dates";

/** A made-up school week, on fixed dates in UTC so everyone sees the same one. Monday comes first. */
const MONDAY = "2030-03-04" as LocalDate;
const ZONE = "UTC";
export const TERM_DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri"] as const;
/** To just short of 20:00, so no hour label sits on the grid's foot. */
export const TERM_AXIS = { start: 8 * 60, end: 19 * 60 + 50 };
export const EXAM = { title: "Biology midterm", day: 4, start: 10 * 60, end: 11 * 60 + 30 };

type TermClass = { title: string; short: string; days: number[]; start: number; end: number; area: AreaColor };
export const TERM_CLASSES: readonly TermClass[] = [
  { title: "Biology", short: "Bio", days: [0, 2], start: 8 * 60 + 30, end: 10 * 60, area: "moss" },
  { title: "Calculus", short: "Calc", days: [1, 3], start: 9 * 60, end: 10 * 60 + 30, area: "ochre" },
  { title: "Chemistry", short: "Chem", days: [1, 3], start: 11 * 60, end: 12 * 60 + 30, area: "slate" },
  { title: "Literature", short: "Lit", days: [0, 2], start: 13 * 60, end: 14 * 60 + 30, area: "plum" },
];

export const HOURS_OFFERED = [2, 4, 6] as const;
const SESSION = 60;

export type Placed = Session & { day: number };

/**
 * The study sessions for Friday's midterm: the app's own Plan sessions (`planSessions`), run on the made-up week from
 * Monday morning, an hour at a time, in the part of the day asked for and only where no class is.
 */
export function studySessions(hours: number, part: Part): Placed[] {
  const dates = TERM_DAYS.map((_, i) => addDays(MONDAY, i));
  const busy: Busy[] = TERM_CLASSES.flatMap((c) => c.days.map((d): Busy => [instantAt(dates[d], c.start, ZONE).getTime(), instantAt(dates[d], c.end, ZONE).getTime()]));
  return planSessions({
    lengths: splitTotal(hours * 60, SESSION),
    days: planningDays(MONDAY, dates[EXAM.day]),
    part,
    busy,
    now: instantAt(MONDAY, 7 * 60, ZONE),
    timeZone: ZONE,
  }).map((s) => ({ ...s, day: dates.indexOf(s.on) }));
}
