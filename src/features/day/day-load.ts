import { durationWords, takesEstimate } from "@/domain/estimate";
import type { LocalDate, ShownItem } from "@/domain/item";
import { DAY_MINUTES, segmentOn, visibleRange } from "@/features/calendar/grid-layout";
import { dayRangeFor, instantAt } from "@/lib/dates";

/**
 * How full a day is, in minutes:
 * - `planned`: the time its timed items take (overlaps counted once), plus the estimates of its open tasks and
 *   checklists planned for the day with no time.
 * - `free`: the hours the grid draws for the day (07:00 to 22:00, widened to hold what is timed) less the time
 *   timed items take inside them.
 * - `over`: how much the estimates need past what is free; 0 when they fit.
 * Times are real elapsed minutes, so a 23 or 25 hour day counts the hour the clocks skip or repeat as it is.
 */
export type DayLoad = { planned: number; free: number; over: number };

const MINUTE = 60_000;

type Span = [number, number];

function union(spans: Span[]): Span[] {
  const sorted = spans.filter(([a, b]) => b > a).sort((x, y) => x[0] - y[0]);
  const out: Span[] = [];
  for (const [a, b] of sorted) {
    const last = out[out.length - 1];
    if (last && a <= last[1]) last[1] = Math.max(last[1], b);
    else out.push([a, b]);
  }
  return out;
}

const length = (spans: Span[]) => spans.reduce((sum, [a, b]) => sum + (b - a), 0);
const clip = (spans: Span[], [from, to]: Span): Span[] => spans.map(([a, b]): Span => [Math.max(a, from), Math.min(b, to)]).filter(([a, b]) => b > a);

/** The load of `date`, or null when nothing on it takes any time. */
export function dayLoad(items: readonly ShownItem[], date: LocalDate, timeZone: string): DayLoad | null {
  const day = dayRangeFor(date, timeZone);
  const whole: Span = [day.from.getTime(), day.to.getTime()];
  const timed = items.filter((i) => i.type !== "note" && i.status !== "dropped" && i.schedule.kind === "timed");
  const busy = union(clip(timed.map((i) => (i.schedule.kind === "timed" ? [i.schedule.start.getTime(), i.schedule.end.getTime()] : [0, 0])), whole));
  const segments = timed.flatMap((i) => segmentOn(i, date, timeZone) ?? []);
  const hours = visibleRange(segments, null);
  const window: Span = [instantAt(date, hours.from, timeZone).getTime(), hours.to >= DAY_MINUTES ? whole[1] : instantAt(date, hours.to, timeZone).getTime()];
  const estimates = items
    .filter((i) => takesEstimate(i) && i.status === "open" && i.schedule.kind === "day" && i.schedule.on === date)
    .reduce((sum, i) => sum + (i.estimateMinutes ?? 0), 0);
  const timedMinutes = Math.round(length(busy) / MINUTE);
  const planned = timedMinutes + estimates;
  if (planned === 0) return null;
  const free = Math.max(0, Math.round((window[1] - window[0] - length(clip(busy, window))) / MINUTE));
  return { planned, free, over: Math.max(0, estimates - free) };
}

/** "About 1h", rounded as a person would say it: to 5 minutes under an hour, to 15 past it. */
function about(minutes: number): string {
  const step = minutes < 60 ? 5 : 15;
  return durationWords(Math.max(step, Math.round(minutes / step) * step));
}

/** The load line: "3h 30m planned · 4h free". */
export function loadWords(load: DayLoad): string {
  return `${durationWords(load.planned)} planned · ${load.free === 0 ? "no time free" : `${durationWords(load.free)} free`}`;
}

/** Said when the estimates need more than is free: "About 1h more than the day holds". Null when they fit. */
export function overWords(load: DayLoad): string | null {
  return load.over > 0 ? `About ${about(load.over)} more than the day holds` : null;
}

/** The same in a narrow week column: two short lines, "3h 30m planned" and "4h free" or "about 1h over". */
export function columnWords(load: DayLoad): { planned: string; rest: string } {
  return {
    planned: `${durationWords(load.planned)} planned`,
    rest: load.over > 0 ? `about ${about(load.over)} over` : load.free === 0 ? "no time free" : `${durationWords(load.free)} free`,
  };
}
