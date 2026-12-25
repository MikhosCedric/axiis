import type { LocalDate, ShownItem } from "@/domain/item";
import { instantAt, isSameDay } from "@/lib/dates";

const MINUTE = 60_000;
/** Free time is looked for from 08:00 to 22:00, and offered on the quarter hour. */
const FROM = 8 * 60;
const TO = 22 * 60;
const STEP = 15;

/** A stretch of real time that is taken, in milliseconds, from the first to just before the second. */
export type Busy = readonly [number, number];

/** The time a day's timed items take. Notes, dropped items and `except` take none. */
export function busyTimes(items: readonly ShownItem[], except?: string): Busy[] {
  return items.flatMap((i) =>
    i.type !== "note" && i.status !== "dropped" && i.schedule.kind === "timed" && i.id !== except
      ? [[i.schedule.start.getTime(), i.schedule.end.getTime()] as const]
      : [],
  );
}

/** The first start on `date`, in wall-clock minutes, where `length` minutes fit between what is taken, inside `within`; from now on when `date` is today. */
export function firstGap(
  busy: readonly Busy[],
  { date, length, now, timeZone, within = [FROM, TO] }: { date: LocalDate; length: number; now: Date; timeZone: string; within?: readonly [number, number] },
): number | null {
  const earliest = isSameDay(date, now, timeZone) ? now.getTime() : -Infinity;
  for (let start = within[0]; start + length <= within[1]; start += STEP) {
    const from = instantAt(date, start, timeZone).getTime();
    const to = from + length * MINUTE;
    if (from >= earliest && busy.every(([a, b]) => to <= a || from >= b)) return start;
  }
  return null;
}

/**
 * The first start on `date`, in wall-clock minutes, where `length` minutes fit between the day's timed items and
 * before 22:00; from now on when `date` is today. Null when nothing that long is free. The item being placed is
 * `except`, so the time it has already never stands in its own way.
 */
export function firstFree(
  items: readonly ShownItem[],
  { except, ...where }: { date: LocalDate; length: number; now: Date; timeZone: string; except: string },
): number | null {
  return firstGap(busyTimes(items, except), where);
}
