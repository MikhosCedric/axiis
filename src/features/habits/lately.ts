import type { ItemStatus, LocalDate } from "@/domain/item";
import type { Rule } from "@/domain/recurrence";
import { addDays, dayRangeFor, toLocalDate } from "@/lib/dates";
import { expandSeries, type SeriesSource } from "@/lib/items/expand";
import { formatDayIn, formatDayShort } from "@/features/today/format";

/** How many of the latest times the row of dots shows. */
export const LATELY_DOTS = 14;
/** The days the share counts back over, today included. */
export const SHARE_DAYS = 30;

/** Days in one period of each frequency, at its longest, so a lookback of N periods holds N times. */
const PERIOD_DAYS = { daily: 1, weekly: 7, monthly: 31, yearly: 366 } as const;
/** A yearly rule every 99 years would otherwise look back millennia. */
const MAX_LOOKBACK_DAYS = 366 * 30;

/**
 * The first local date Lately reads: far enough back for `LATELY_DOTS` periods
 * of the rule and for the `SHARE_DAYS` share, whichever is longer. Callers read
 * overrides from here to today and no further, so the read stays bounded
 * however old the series is.
 */
export function latelyFrom(rule: Rule, today: LocalDate): LocalDate {
  const days = Math.min(MAX_LOOKBACK_DAYS, Math.max(SHARE_DAYS, LATELY_DOTS * PERIOD_DAYS[rule.freq] * rule.interval));
  return addDays(today, -(days - 1));
}

/**
 * What an override says about the time it stands for. `originalOn` is the date
 * of that time; `on` is the local day it sits on now, which differs when it was
 * moved (null when it has none).
 */
export type HabitMark = { originalOn: LocalDate; status: ItemStatus; on: LocalDate | null };

/** Drawn as a hollow ring when done, a small quiet dot when it passed without being done, a dashed ring when skipped. */
export type DotState = "done" | "missed" | "skipped";
export type LatelyDot = { on: LocalDate; state: DotState };

export type Lately = {
  /** The latest times, oldest first, at most `LATELY_DOTS`. A time still to come (today's, or one moved later) is left out. */
  dots: LatelyDot[];
  /** Times done in a row, counting back from the latest; skipped ones neither count nor break it. */
  run: number;
  /** Set when the run reaches back past what was read: done every time since this date. */
  runSince: LocalDate | null;
  /** Times done in the last `SHARE_DAYS` days, out of `counted`, which leaves skipped ones out. */
  done: number;
  counted: number;
};

/**
 * How a repeating item has gone lately, from its rule, the overrides that fall
 * in `latelyFrom(rule, today)` to today, and today. Pure: no reads, no clock.
 *
 * Each time is counted on the date it stands for (`originalOn`), whether it has
 * a time or happens any time that day. Done and skipped come from its override,
 * wherever the override was moved. A time with no override, or an open one, has
 * passed once its day is before today; until then (today's, or one moved to
 * today or later) it is still to come and is not drawn. Overrides for dates the
 * rule no longer produces are ordinary items and are ignored. Null when nothing
 * has happened yet.
 */
export function lately(series: SeriesSource, marks: HabitMark[], today: LocalDate, timeZone: string): Lately | null {
  const s = series.schedule;
  if (s.kind === "unscheduled") return null;
  const firstOn = s.kind === "day" ? s.on : toLocalDate(s.start, timeZone);
  const fromDate = latelyFrom(series.rule, today);
  const toDate = addDays(today, 1);
  const span = { from: dayRangeFor(fromDate, timeZone).from, to: dayRangeFor(today, timeZone).to, fromDate, toDate };
  const byDate = new Map(marks.map((m) => [m.originalOn, m]));

  const times = expandSeries(series, span, timeZone).flatMap((o): LatelyDot[] => {
    const mark = byDate.get(o.originalOn);
    if (mark?.status === "done") return [{ on: o.originalOn, state: "done" }];
    if (mark?.status === "dropped") return [{ on: o.originalOn, state: "skipped" }];
    const sitsOn = mark?.on ?? o.originalOn;
    return sitsOn < today ? [{ on: o.originalOn, state: "missed" }] : [];
  });
  if (times.length === 0) return null;

  let run = 0;
  let broken = false;
  for (let i = times.length - 1; i >= 0; i--) {
    if (times[i].state === "missed") {
      broken = true;
      break;
    }
    if (times[i].state === "done") run++;
  }
  const runSince = !broken && run > 0 && firstOn < fromDate ? (times.find((t) => t.state === "done")?.on ?? null) : null;

  const shareFrom = addDays(today, -(SHARE_DAYS - 1));
  const shared = times.filter((t) => t.on >= shareFrom && t.state !== "skipped");
  return {
    dots: times.slice(-LATELY_DOTS),
    run,
    runSince,
    done: shared.filter((t) => t.state === "done").length,
    counted: shared.length,
  };
}

/** Lately as the detail panel shows it: plain facts, no praise and no blame. */
export type LatelyView = {
  dots: (LatelyDot & { label: string })[];
  run: string | null;
  share: string | null;
};

const STATE_WORDS: Record<DotState, string> = { done: "done", missed: "not done", skipped: "skipped" };

export function latelyView(l: Lately, today: LocalDate): LatelyView {
  const run =
    l.run === 0
      ? null
      : l.runSince
        ? `Done every time since ${formatDayIn(l.runSince, today)}`
        : l.run === 1
          ? "Done the last time"
          : `Done ${l.run} times in a row`;
  return {
    dots: l.dots.map((d) => ({ ...d, label: `${formatDayShort(d.on, today)}, ${STATE_WORDS[d.state]}` })),
    run,
    share: l.counted === 0 ? null : `${l.done} of ${l.counted} in the last ${SHARE_DAYS} days`,
  };
}
