import type { AreaColor } from "@/domain/area-color";
import type { ItemType, LocalDate } from "@/domain/item";
import { daysBetween } from "@/features/due/model";
import { formatDayIn } from "@/features/today/format";
import { toLocalDate } from "@/lib/dates";

export const COUNTDOWNS_PATH = "/countdowns";

/** How many countdowns the strip on Today names; the Countdowns page has the rest. */
export const STRIP_SHOWN = 3;

/** The most a person can pin: a short list is the point, and it bounds the read. */
export const PIN_LIMIT = 50;

/**
 * One pinned item as the database gives it, before it is worded: the dates that can be its day, and whether it is done.
 * The pin is a column on the item, so these are the item's own fields.
 */
export type CountdownSource = {
  id: string;
  type: ItemType;
  title: string;
  done: boolean;
  areaId: string | null;
  dueOn: LocalDate | null;
  /** The day it is planned for, when it has no time. */
  plannedOn: LocalDate | null;
  /** When it starts, when it has a time. */
  startsAt: Date | null;
  pinnedAt: Date;
};

/**
 * The day a countdown counts to: the due date when there is one (the deadline), else the day it is planned for, else
 * the day a timed item starts in the person's zone. Null when the item has no date at all.
 */
export function targetDay(source: Pick<CountdownSource, "dueOn" | "plannedOn" | "startsAt">, timeZone: string): LocalDate | null {
  if (source.dueOn) return source.dueOn;
  if (source.plannedOn) return source.plannedOn;
  return source.startsAt ? toLocalDate(source.startsAt, timeZone) : null;
}

/** "today", "tomorrow", "12 days left". Said the same on every screen. */
export function countdownWords(days: number): string {
  if (days <= 0) return "today";
  if (days === 1) return "tomorrow";
  return `${days} days left`;
}

export type CountdownRow = {
  id: string;
  type: ItemType;
  title: string;
  areaId: string | null;
  area: string | null;
  areaColor: AreaColor | null;
  target: LocalDate;
  /** Whole days from today; below zero once the day has gone. */
  days: number;
  /** "12 days left". */
  words: string;
  /** "Friday 25 December", with the year when it is not this one. */
  date: string;
};

export type CountdownLists = {
  /** Still ahead (today included), soonest first. */
  upcoming: CountdownRow[];
  /** Behind us or done: out of the strip, listed quietly on the Countdowns page. Most recent first. */
  ended: CountdownRow[];
};

type AreaLookup = ReadonlyMap<string, { name: string; color: AreaColor | null }>;

const byTitle = (a: CountdownRow, b: CountdownRow) => a.title.localeCompare(b.title);

/**
 * Sorts pinned items into the ones still ahead and the ones that have ended. An item with no date is left out (its date
 * was cleared after it was pinned). Equal days keep the order they were pinned in.
 */
export function buildCountdowns(sources: readonly CountdownSource[], today: LocalDate, timeZone: string, areas: AreaLookup = new Map()): CountdownLists {
  const live: { row: CountdownRow; pinned: number }[] = [];
  const ended: { row: CountdownRow; pinned: number }[] = [];
  for (const s of sources) {
    const target = targetDay(s, timeZone);
    if (!target) continue;
    const days = daysBetween(today, target);
    const area = s.areaId ? areas.get(s.areaId) : undefined;
    const row: CountdownRow = {
      id: s.id,
      type: s.type,
      title: s.title.trim() || "Untitled",
      areaId: s.areaId,
      area: area?.name ?? null,
      areaColor: area?.color ?? null,
      target,
      days,
      words: countdownWords(days),
      date: formatDayIn(target, today),
    };
    (days < 0 || s.done ? ended : live).push({ row, pinned: s.pinnedAt.getTime() });
  }
  live.sort((a, b) => a.row.days - b.row.days || a.pinned - b.pinned || byTitle(a.row, b.row));
  ended.sort((a, b) => b.row.days - a.row.days || a.pinned - b.pinned || byTitle(a.row, b.row));
  return { upcoming: live.map((l) => l.row), ended: ended.map((l) => l.row) };
}

/** What the strip on Today draws. */
export type CountdownStrip = { rows: CountdownRow[]; total: number };

/** The nearest few, or null when none is ahead, so the strip is not drawn at all. */
export function stripOf(upcoming: readonly CountdownRow[]): CountdownStrip | null {
  if (upcoming.length === 0) return null;
  return { rows: upcoming.slice(0, STRIP_SHOWN), total: upcoming.length };
}

/** Under an area filter only that area's countdowns show; under a tag filter none do, since a pin carries no tags. */
export function narrowUpcoming(upcoming: readonly CountdownRow[], filter: { area: { id: string } | null; tag: unknown }): CountdownRow[] {
  if (filter.tag) return [];
  return filter.area ? upcoming.filter((r) => r.areaId === filter.area!.id) : [...upcoming];
}

/** The page's summary line. */
export function countdownsSummary(lists: CountdownLists): string {
  const n = lists.upcoming.length;
  if (n === 0) return lists.ended.length === 0 ? "Nothing pinned yet." : "Nothing ahead.";
  return n === 1 ? "1 countdown" : `${n} countdowns`;
}
