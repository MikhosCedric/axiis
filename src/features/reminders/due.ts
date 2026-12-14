import type { ItemId, LocalDate, Schedule } from "@/domain/item";
import { occurrenceKey } from "@/domain/item-key";
import type { FeedItem } from "@/features/feed/plan";
import { formatClock, type Clock } from "@/lib/clock";
import { addDays, dayRangeFor, toLocalDate, wallMinutes } from "@/lib/dates";
import { expandSeries } from "@/lib/items/expand";
import { DUE_HOUR, LEAD_MINUTES } from "./times";

const TITLE_MAX = 80;
const DUE_SHOWN = 5;

export type DueItem = { title: string; dueOn: LocalDate };

/** One message for one device. `key` names it, so it goes once; `seconds` is how long it is worth delivering late. */
export type Reminder = { key: string; title: string; body: string; url: string; seconds: number };

const short = (title: string) => {
  const text = title.trim() || "Untitled";
  return text.length > TITLE_MAX ? `${text.slice(0, TITLE_MAX - 1)}…` : text;
};

function startingSoon(items: readonly FeedItem[], now: Date, timeZone: string): { id: string; title: string; start: Date }[] {
  const until = new Date(now.getTime() + LEAD_MINUTES * 60_000);
  const startsSoon = (s: Schedule): s is Extract<Schedule, { kind: "timed" }> => s.kind === "timed" && s.start > now && s.start <= until;

  const changed = new Map<ItemId, Set<LocalDate>>();
  for (const { override } of items) {
    if (override) changed.set(override.seriesId, (changed.get(override.seriesId) ?? new Set()).add(override.originalOn));
  }

  const fromDate = toLocalDate(now, timeZone);
  const toDate = addDays(toLocalDate(until, timeZone), 1);
  const span = { fromDate, toDate, from: dayRangeFor(fromDate, timeZone).from, to: dayRangeFor(toDate, timeZone).from };

  return items.flatMap((item) => {
    if (item.rule === null) {
      return item.status === "open" && startsSoon(item.schedule) ? [{ id: item.id as string, title: item.title, start: item.schedule.start }] : [];
    }
    if (item.schedule.kind !== "timed") return [];
    return expandSeries({ id: item.id, schedule: item.schedule, rule: item.rule }, span, timeZone).flatMap((o) =>
      startsSoon(o.schedule) && !changed.get(item.id)?.has(o.originalOn)
        ? [{ id: occurrenceKey(item.id, o.originalOn) as string, title: item.title, start: o.schedule.start }]
        : [],
    );
  });
}

function listed(when: string, titles: string[]): string | null {
  if (titles.length === 0) return null;
  const more = titles.length - DUE_SHOWN;
  return `${when}: ${titles.slice(0, DUE_SHOWN).map(short).join(", ")}${more > 0 ? ` and ${more} more` : ""}`;
}

/**
 * What to tell one device at `now`: each open timed item starting within the lead time, and, in the first hour of
 * the morning it runs in, one message with what is due today and tomorrow.
 */
export function remindersFor(
  { items, due }: { items: readonly FeedItem[]; due: readonly DueItem[] },
  { now, timeZone, clock }: { now: Date; timeZone: string; clock: Clock },
): Reminder[] {
  const reminders: Reminder[] = startingSoon(items, now, timeZone)
    .sort((a, b) => a.start.getTime() - b.start.getTime())
    .map(({ id, title, start }) => ({
      key: `start:${id}@${start.getTime()}`,
      title: short(title),
      body: `Starts at ${formatClock(start, timeZone, clock)}.`,
      url: `/today?item=${encodeURIComponent(id)}`,
      seconds: Math.max(60, Math.round((start.getTime() - now.getTime()) / 1000)),
    }));

  if (Math.floor(wallMinutes(now, timeZone) / 60) !== DUE_HOUR) return reminders;
  const today = toLocalDate(now, timeZone);
  const on = (date: LocalDate) => due.filter((d) => d.dueOn === date).map((d) => d.title);
  const [first, next] = [listed("Today", on(today)), listed("Tomorrow", on(addDays(today, 1)))];
  if (first || next) {
    reminders.push({
      key: `due:${today}`,
      title: first && next ? "Due today and tomorrow" : first ? "Due today" : "Due tomorrow",
      body: [first, next].filter(Boolean).join("\n"),
      url: "/due",
      seconds: 12 * 60 * 60,
    });
  }
  return reminders;
}
