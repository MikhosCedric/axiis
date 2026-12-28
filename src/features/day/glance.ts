import { happens, type LocalDate } from "@/domain/item";
import { utcMidnight } from "@/lib/dates";
import type { TodayEntry, TodayView } from "@/features/today/model";

/** Where a date sits from today, in the words a person would use: "Today", "Tomorrow", "3 days ago". */
export function relativeDay(date: LocalDate, today: LocalDate): string {
  const days = Math.round((utcMidnight(date) - utcMidnight(today)) / 86_400_000);
  if (days === 0) return "Today";
  if (days === 1) return "Tomorrow";
  if (days === -1) return "Yesterday";
  return days > 0 ? `In ${days} days` : `${-days} days ago`;
}

/** An open timed task whose end has passed: its time is over and it was never ticked. An event is simply over. */
export function passed(entry: TodayEntry, now: Date): boolean {
  const s = entry.item.schedule;
  return entry.state === "planned" && entry.item.status === "open" && !happens(entry.item) && s.kind === "timed" && s.end <= now;
}

/** An open item that falls due on `date` or earlier. */
export function dueBy(entry: TodayEntry, date: LocalDate): boolean {
  return entry.state !== "done" && entry.item.dueOn !== null && entry.item.dueOn <= date;
}

/** How one day stands: how far through it is, what is happening and what comes next. */
export type DayGlance = {
  when: string;
  done: number;
  /** Tasks and checklists planned on the day, timed or any time. The Inbox is not part of a day. */
  total: number;
  /** Events on the day. They happen; they are not counted as done or not. */
  events: number;
  live: TodayEntry[];
  /** The next one to three things to do: happening now, then the next by time, then due, then any time. */
  next: TodayEntry[];
  /** What Focus shows: everything happening now, the next three by time, and everything due today. */
  focus: TodayEntry[];
  /** What Focus folds away that is still open: the rest of the day's plan and of the Inbox. */
  folded: { planned: number; inbox: number };
  /** Open timed items whose time is over. */
  passed: number;
  /** Open items on the day or in the Inbox that fall due on it or before. */
  due: number;
};

export const NEXT_UP_MAX = 3;

const startOf = (e: TodayEntry) => (e.item.schedule.kind === "timed" ? e.item.schedule.start.getTime() : Infinity);

export function dayGlance(view: TodayView, date: LocalDate, today: LocalDate, now: Date): DayGlance {
  const { scheduled } = view;
  const open = scheduled.filter((e) => e.state !== "done");
  const live = open.filter((e) => e.state === "live");
  // On another day, nothing has passed and every time is still to come.
  const isToday = date === today;
  const ahead = open
    .filter((e) => e.state === "planned" && e.item.schedule.kind === "timed" && (!isToday || e.item.schedule.start >= now))
    .sort((a, b) => startOf(a) - startOf(b));
  const anyTime = open.filter((e) => e.item.schedule.kind === "day");
  const due = [...anyTime, ...view.waiting].filter((e) => dueBy(e, date));
  const rest = anyTime.filter((e) => !dueBy(e, date));
  const next = [...live, ...ahead.slice(0, 1), ...due, ...ahead.slice(1), ...rest].slice(0, NEXT_UP_MAX);
  const toDo = scheduled.filter((e) => !happens(e.item));
  const focus = [...live, ...ahead.slice(0, NEXT_UP_MAX), ...due];
  const inFocus = new Set(focus.map((e) => e.item.id));
  return {
    when: relativeDay(date, today),
    done: toDo.filter((e) => e.state === "done").length,
    total: toDo.length,
    events: scheduled.length - toDo.length,
    live,
    next,
    focus,
    folded: {
      planned: open.filter((e) => !inFocus.has(e.item.id)).length,
      inbox: view.waiting.filter((e) => e.state !== "done" && !inFocus.has(e.item.id)).length,
    },
    passed: isToday ? open.filter((e) => passed(e, now)).length : 0,
    due: due.length,
  };
}

/**
 * The at-a-glance line: "Today · 3 of 8 done", "Today · 2 events" on a day with nothing to do, or "All 8 done" once
 * everything is.
 * `scope` names a filter after the count (" in Work"), so a filtered day never reads as the whole day.
 */
export function glanceLine(g: DayGlance, scope = ""): string {
  const parts = [g.when];
  const isToday = g.when === "Today";
  if (g.total === 0 && g.events > 0) parts.push(`${g.events} ${g.events === 1 ? "event" : "events"}${scope}`);
  else if (g.total === 0) parts.push(isToday ? `Nothing planned${scope}` : `Nothing planned${scope} on this day`);
  else if (g.done === g.total && (g.total > 1 || g.events === 0)) parts.push(isToday && g.events === 0 ? `Nothing left${scope} today` : `All ${g.total} done${scope}`);
  else parts.push(`${g.done} of ${g.total} done${scope}`);
  if (g.due) parts.push(`${g.due} due`);
  return parts.join(" · ");
}

/**
 * The at-a-glance line of a week or a month: "5 open · 2 due". The title above already says which span.
 */
export function spanLine(span: { open: number; due: number }, scope = ""): string {
  const { open, due } = span;
  return [open ? `${open} open${scope}` : `Nothing open${scope}`, ...(due ? [`${due} due`] : [])].join(" · ");
}
