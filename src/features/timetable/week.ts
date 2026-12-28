import { sortWeekdays, WEEKDAYS, type Weekday } from "@/domain/recurrence";
import { DAY_MINUTES, packDay, scaleOf, type Block, type Scale } from "@/features/calendar/grid-layout";
import type { ClassView } from "./model";

/** A class on one weekday, as the grid packs it: its id and name order classes that start together. */
type Slot = { id: string; title: string; cls: ClassView };
export type WeekDay = { day: Weekday; blocks: Block<Slot>[] };
export type WeekPicture = { days: WeekDay[]; scale: Scale; hours: number[] };

/**
 * The timetable drawn as one week: Monday to Friday, with Saturday or Sunday only when a class meets then, from the
 * hour the first class starts to the hour the last one ends. Classes that clash sit side by side. A class that runs
 * past midnight is drawn to the end of its day. Null without classes.
 */
export function weekPicture(classes: readonly ClassView[], hourPx: number): WeekPicture | null {
  if (classes.length === 0) return null;
  const endOf = (c: ClassView) => Math.min(DAY_MINUTES, c.start + c.length);
  const from = Math.floor(Math.min(...classes.map((c) => c.start)) / 60) * 60;
  const to = Math.min(DAY_MINUTES, Math.ceil(Math.max(...classes.map(endOf)) / 60) * 60);
  const scale = scaleOf(from, to, hourPx);
  const met = sortWeekdays(classes.flatMap((c) => c.days));
  const days = WEEKDAYS.filter((d, i) => i < 5 || met.includes(d)).map((day) => ({
    day,
    blocks: packDay(
      classes
        .filter((c) => c.days.includes(day))
        .map((cls) => ({ item: { id: cls.id, title: cls.name, cls }, start: cls.start, end: endOf(cls), before: false, after: cls.start + cls.length > DAY_MINUTES })),
      scale,
    ),
  }));
  return { days, scale, hours: Array.from({ length: (to - from) / 60 + 1 }, (_, i) => from / 60 + i) };
}
