import type { LocalDate } from "@/domain/item";
import { firstGap, type Busy } from "@/features/day/free-time";
import { addDays, instantAt } from "@/lib/dates";

/** One stretch of work on a day: its start in wall-clock minutes and its length in minutes. */
export type Session = { on: LocalDate; start: number; length: number };

/** The part of the day sessions are looked for in first. Noon to 13:00 is in none, so lunch goes last. */
export const PARTS = ["morning", "afternoon", "evening"] as const;
export type Part = (typeof PARTS)[number];
const HOURS: Record<Part, readonly [number, number]> = { morning: [9 * 60, 12 * 60], afternoon: [13 * 60, 17 * 60], evening: [17 * 60, 22 * 60] };

/** The totals and lengths offered, in minutes. */
export const TOTALS = [60, 120, 180, 240, 360, 480, 600, 720];
export const LENGTHS = [30, 45, 60, 90, 120];

/** A due date further off than this is planned for over this many days. */
export const HORIZON_DAYS = 42;
/** Kept free between two sessions of the same plan on one day. */
const BREAK = 15;
/** A leftover shorter than this joins the session before it. */
const SHORTEST = 30;

/** A total cut into sessions of `length`, what is left over last: 4h by 1h 30m is 90, 90 and 60. */
export function splitTotal(total: number, length: number): number[] {
  const whole = Math.floor(total / length);
  const rest = total - whole * length;
  if (whole === 0) return [total];
  const parts = Array.from({ length: whole }, () => length);
  if (rest >= SHORTEST) parts.push(rest);
  else parts[whole - 1] += rest;
  return parts;
}

/** The days sessions may go on: today up to the day before it is due, and the due day itself only when that is today. */
export function planningDays(today: LocalDate, due: LocalDate): LocalDate[] {
  const days: LocalDate[] = [];
  for (let d = today; d < due && days.length < HORIZON_DAYS; d = addDays(d, 1)) days.push(d);
  return days.length > 0 ? days : due === today ? [today] : [];
}

/**
 * Spreads sessions over `days`, evenly and in free time only. Each goes to the emptiest day of the plan nearest its
 * turn, in the part of the day asked for, or any free time from 8:00 to 22:00 when that part is full there. A session
 * nothing has room for is left out, so fewer may come back than went in.
 */
export function planSessions({
  lengths,
  days,
  part,
  busy,
  now,
  timeZone,
}: {
  lengths: readonly number[];
  days: readonly LocalDate[];
  part: Part;
  busy: readonly Busy[];
  now: Date;
  timeZone: string;
}): Session[] {
  const taken: Busy[] = [...busy];
  const held = days.map(() => 0);
  const placed: Session[] = [];
  lengths.forEach((length, i) => {
    // More sessions than days: once round the days in order, then again from the first, so the last day is never the fullest.
    const turn = lengths.length > days.length ? i % days.length : Math.floor((i * days.length) / lengths.length);
    const order = days.map((_, d) => d).sort((a, b) => held[a] - held[b] || Math.abs(a - turn) - Math.abs(b - turn) || b - a);
    for (const d of order) {
      const where = { date: days[d], length, now, timeZone };
      const start = firstGap(taken, { ...where, within: HOURS[part] }) ?? firstGap(taken, where);
      if (start === null) continue;
      const from = instantAt(days[d], start, timeZone).getTime();
      taken.push([from - BREAK * 60_000, from + (length + BREAK) * 60_000]);
      held[d] += 1;
      placed.push({ on: days[d], start, length });
      return;
    }
  });
  return placed.sort((a, b) => (a.on === b.on ? a.start - b.start : a.on < b.on ? -1 : 1));
}
