import type { ItemId, ItemStatus, LocalDate, Schedule, SpanRange } from "@/domain/item";
import { occurrenceKey } from "@/domain/item-key";
import type { Rule } from "@/domain/recurrence";
import { addDays, dayRangeFor, toLocalDate } from "@/lib/dates";
import { expandSeries, type Occurrence } from "@/lib/items/expand";
import type { IcsEvent, IcsInstance, IcsWhen } from "./ics";

/**
 * Turns what `calendar_feed_items` returns into the feed's events. Pure: the clock and the zone are passed in.
 *
 * - The window is the 30 days before today through the 180 after it, in the user's zone.
 * - Open timed and day-only items; done ones only when asked. Titles and area names only, never a body.
 * - A series is one VEVENT with an RRULE when that rule, read in UTC as a calendar reads it, lands on exactly the
 *   occurrences Axiis draws in the window. Otherwise (the clocks change inside the window, or the UTC day differs
 *   from the local one) each occurrence is its own VEVENT. Skipped days are EXDATEs, changed ones RECURRENCE-IDs.
 */

/** One row of the feed, parsed. */
export type FeedItem = {
  id: ItemId;
  title: string;
  status: ItemStatus;
  schedule: Schedule;
  /** Set on a series. */
  rule: Rule | null;
  /** Set on an override: the series and the date it stands in for. */
  override: { seriesId: ItemId; originalOn: LocalDate } | null;
  area: string | null;
};

export type FeedOptions = { now: Date; timeZone: string; includeDone?: boolean };

export const DAYS_BACK = 30;
export const DAYS_AHEAD = 180;
const UNTITLED = "Untitled";

const uidOf = (id: string) => `${id}@axiis`;

/** The window as dates `[fromDate, toDate)` and instants, in the user's zone. */
export function feedWindow(now: Date, timeZone: string): SpanRange {
  const today = toLocalDate(now, timeZone);
  const fromDate = addDays(today, -DAYS_BACK);
  const toDate = addDays(today, DAYS_AHEAD + 1);
  return { fromDate, toDate, from: dayRangeFor(fromDate, timeZone).from, to: dayRangeFor(toDate, timeZone).from };
}

function inWindow(schedule: Schedule, window: SpanRange): boolean {
  if (schedule.kind === "day") return schedule.on >= window.fromDate && schedule.on < window.toDate;
  if (schedule.kind === "timed") return schedule.start < window.to && schedule.end > window.from;
  return false;
}

function whenOf(schedule: Exclude<Schedule, { kind: "unscheduled" }>): IcsWhen {
  return schedule.kind === "day" ? { kind: "date", on: schedule.on } : { kind: "timed", start: schedule.start, end: schedule.end };
}

const startOf = (o: Occurrence): IcsInstance => (o.schedule.kind === "day" ? o.schedule.on : o.schedule.start);

function event(uid: string, item: Pick<FeedItem, "title" | "area">, schedule: Exclude<Schedule, { kind: "unscheduled" }>): IcsEvent {
  return { uid, summary: item.title.trim() || UNTITLED, categories: item.area ? [item.area] : [], when: whenOf(schedule) };
}

/** The RRULE value for `rule` from the first to the last occurrence shown, with UNTIL in the form DTSTART takes. */
export function rruleValue(rule: Rule, last: IcsInstance): string {
  const parts = [`FREQ=${rule.freq.toUpperCase()}`];
  if (rule.interval > 1) parts.push(`INTERVAL=${rule.interval}`);
  if (rule.freq === "weekly" && rule.byDay.length > 0) parts.push(`BYDAY=${rule.byDay.join(",")}`);
  if (rule.freq === "monthly" && rule.onThe) parts.push(`BYDAY=${rule.onThe.nth}${rule.onThe.day}`);
  // Axiis counts weeks from Monday; the RFC default is too, but saying so keeps every reader on it.
  if (rule.freq === "weekly") parts.push("WKST=MO");
  const until = last instanceof Date ? last.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "") : last.replaceAll("-", "");
  parts.push(`UNTIL=${until}`);
  return parts.join(";");
}

const sameInstant = (a: Occurrence, b: Occurrence) => {
  if (a.schedule.kind === "day" || b.schedule.kind === "day") {
    return a.schedule.kind === "day" && b.schedule.kind === "day" && a.schedule.on === b.schedule.on;
  }
  return a.schedule.start.getTime() === b.schedule.start.getTime() && a.schedule.end.getTime() === b.schedule.end.getTime();
};

/**
 * True when the rule, starting at the first occurrence and ending at the last, read in UTC as a calendar app reads
 * an RRULE whose DTSTART is in UTC, gives exactly `occurrences`. Checked by running the same expansion in UTC.
 */
export function ruleHoldsInUtc(seriesId: ItemId, rule: Rule, occurrences: Occurrence[]): boolean {
  const first = occurrences[0];
  const last = occurrences[occurrences.length - 1];
  if (!first || !last) return false;
  const utcDate = (o: Occurrence) => (o.schedule.kind === "day" ? o.schedule.on : toLocalDate(o.schedule.start, "UTC"));
  const lastOn = utcDate(last);
  const asRead = expandSeries(
    { id: seriesId, schedule: first.schedule, rule: { ...rule, end: { kind: "until", on: lastOn } } },
    { fromDate: utcDate(first), toDate: addDays(lastOn, 1), from: new Date(0), to: new Date(0) },
    "UTC",
  );
  return asRead.length === occurrences.length && asRead.every((o, i) => sameInstant(o, occurrences[i]));
}

export function planFeed(items: FeedItem[], { now, timeZone, includeDone = false }: FeedOptions): IcsEvent[] {
  const window = feedWindow(now, timeZone);
  const shown = (status: ItemStatus) => status === "open" || (includeDone && status === "done");

  const series = new Map(items.filter((i) => i.rule !== null).map((i) => [i.id, i]));
  const overridesOf = new Map<ItemId, FeedItem[]>();
  const events: IcsEvent[] = [];

  for (const item of items) {
    if (item.rule !== null) continue;
    if (item.override && series.has(item.override.seriesId)) {
      const list = overridesOf.get(item.override.seriesId) ?? [];
      list.push(item);
      overridesOf.set(item.override.seriesId, list);
      continue;
    }
    // A plain item, or an override whose series is gone, which is an ordinary item.
    if (item.schedule.kind === "unscheduled" || !shown(item.status) || !inWindow(item.schedule, window)) continue;
    events.push(event(uidOf(item.id), item, item.schedule));
  }

  for (const s of series.values()) {
    if (s.rule === null || s.schedule.kind === "unscheduled") continue;
    const overrides = overridesOf.get(s.id) ?? [];
    const occurrences = expandSeries({ id: s.id, schedule: s.schedule, rule: s.rule }, window, timeZone);
    const byDate = new Map(occurrences.map((o) => [o.originalOn, o]));
    const claimed = new Set(overrides.map((o) => o.override?.originalOn));
    const occurrenceUid = (on: LocalDate) => uidOf(occurrenceKey(s.id, on));

    if (occurrences.length > 0 && ruleHoldsInUtc(s.id, s.rule, occurrences)) {
      const first = occurrences[0];
      const exdates: IcsInstance[] = [];
      const replaced: IcsEvent[] = [];
      for (const o of overrides) {
        const original = o.override ? byDate.get(o.override.originalOn) : undefined;
        if (!original) {
          // The rule no longer lands on its date, or the date is outside the window: an event of its own.
          if (o.override && o.schedule.kind !== "unscheduled" && shown(o.status) && inWindow(o.schedule, window)) {
            events.push(event(occurrenceUid(o.override.originalOn), o, o.schedule));
          }
          continue;
        }
        if (o.schedule.kind === "unscheduled" || !shown(o.status)) exdates.push(startOf(original));
        else replaced.push({ ...event(uidOf(s.id), o, o.schedule), recurrenceId: startOf(original) });
      }
      events.push({
        ...event(uidOf(s.id), s, first.schedule),
        rrule: rruleValue(s.rule, startOf(occurrences[occurrences.length - 1])),
        ...(exdates.length > 0 && { exdates }),
      });
      events.push(...replaced);
      continue;
    }

    // Expanded: every occurrence without an override is its own event, and each override stands on its own.
    for (const o of occurrences) {
      if (!claimed.has(o.originalOn)) events.push(event(occurrenceUid(o.originalOn), s, o.schedule));
    }
    for (const o of overrides) {
      if (!o.override || o.schedule.kind === "unscheduled" || !shown(o.status) || !inWindow(o.schedule, window)) continue;
      events.push(event(occurrenceUid(o.override.originalOn), o, o.schedule));
    }
  }

  return events;
}
