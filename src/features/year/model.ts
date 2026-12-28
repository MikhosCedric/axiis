import { happens, type LocalDate, type ShownItem, type SpanRange } from "@/domain/item";
import { gridStep } from "@/features/month/grid-step";
import { addMonths, firstOf, monthGrid, monthOf, sameDayIn, type YearMonth } from "@/features/month/model";
import { WEEK_LENGTH, WEEK_STARTS_ON, type WeekStart } from "@/features/week/week-of";
import { addDays, dayRangeFor, FIRST_DATE, LAST_DATE, toLocalDate } from "@/lib/dates";

/** The Year view's route. `/year` is this year; `/year?y=2027` any other. */
export const YEAR_PATH = "/year";
export const YEAR_PARAM = "y";

export const FIRST_YEAR = Number(FIRST_DATE.slice(0, 4));
export const LAST_YEAR = Number(LAST_DATE.slice(0, 4));

/** Weeks every small month draws, so the twelve line up in rows whatever their shape. */
export const YEAR_WEEKS = 6;

/** Parse an untrusted `?y=` inside the span Axiis plans on, or null. */
export function parseYear(raw: unknown): number | null {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (typeof value !== "string" || !/^\d{4}$/.test(value)) return null;
  const year = Number(value);
  return year >= FIRST_YEAR && year <= LAST_YEAR ? year : null;
}

export const yearOf = (date: LocalDate): number => Number(date.slice(0, 4));

const pad = (year: number) => String(year).padStart(4, "0");

export const jan1 = (year: number) => `${pad(year)}-01-01` as LocalDate;
export const dec31 = (year: number) => `${pad(year)}-12-31` as LocalDate;

/** `/year` for this year, `/year?y=2027` for any other. */
export function yearHref(year: number, today: LocalDate): string {
  return year === yearOf(today) ? YEAR_PATH : `${YEAR_PATH}?${YEAR_PARAM}=${pad(year)}`;
}

export type YearNavAction = "previous" | "next" | "today";

/** The year a step lands on, held inside the span Axiis plans on. */
export function yearNavTarget(action: YearNavAction, year: number, today: LocalDate): number {
  if (action === "today") return yearOf(today);
  const to = year + (action === "next" ? 1 : -1);
  return to < FIRST_YEAR || to > LAST_YEAR ? year : to;
}

/** The day the year focuses first, and the day D, W and M open from it: today in this year, else 1 January. */
export function yearAnchor(year: number, today: LocalDate): LocalDate {
  return yearOf(today) === year ? today : jan1(year);
}

/** The twelve months of a year, January first. */
export function yearMonths(year: number): YearMonth[] {
  return Array.from({ length: 12 }, (_, i) => addMonths(`${pad(year)}-01` as YearMonth, i));
}

/**
 * One small month as the year draws it: always six weeks from the week start on or before the 1st, with the days
 * of the months either side left blank (null), so each day of the year is drawn once.
 */
export function smallMonth(month: YearMonth, startsOn: WeekStart = WEEK_STARTS_ON): (LocalDate | null)[][] {
  const start = monthGrid(month, startsOn)[0];
  return Array.from({ length: YEAR_WEEKS }, (_, w) =>
    Array.from({ length: WEEK_LENGTH }, (_, d) => {
      const date = addDays(start, w * WEEK_LENGTH + d);
      return monthOf(date) === month ? date : null;
    }),
  );
}

/**
 * The span one read covers for the year. It starts a day early, so an event that began on 31 December the year
 * before and runs past midnight is found too. Built from local dates, so the ends are local midnights whatever the
 * clocks do in between.
 */
export function yearRange(year: number, timeZone: string): SpanRange {
  const before = addDays(jan1(year), -1);
  const after = jan1(year + 1);
  return { from: dayRangeFor(before, timeZone).from, to: dayRangeFor(after, timeZone).from, fromDate: before, toDate: after };
}

/** How busy a day looks: 0 is nothing planned, 4 the busiest step. */
export type Density = 0 | 1 | 2 | 3 | 4;

/**
 * Fixed steps, not shares of the year's busiest day, so a day reads the same in a quiet year as in a full one: one
 * item, two or three, four to five, six or more.
 */
export function densityOf(count: number): Density {
  if (count <= 0) return 0;
  if (count === 1) return 1;
  if (count <= 3) return 2;
  if (count <= 5) return 3;
  return 4;
}

/** Inside the timetable's term (`term`), on one of its breaks (`break`), or neither (null). */
export type TermMark = "term" | "break" | null;

export type Term = { start: LocalDate; end: LocalDate };
export type TermBreak = { from: LocalDate; to: LocalDate; name: string };

export function termMark(date: LocalDate, term: Term | null, breaks: readonly TermBreak[]): TermMark {
  if (!term || date < term.start || date > term.end) return null;
  return breaks.some((b) => date >= b.from && date <= b.to) ? "break" : "term";
}

/** A dated mark from another module: a countdown's day or a goal's target. */
export type DatedMark = { on: LocalDate; title: string };

/** One day of the year, as the page draws it. Only days with something to show are sent. */
export type YearDay = {
  date: LocalDate;
  /** Planned and timed items that day, open and done. */
  count: number;
  /** Of those, how many are still open. */
  open: number;
  density: Density;
  term: TermMark;
  /** Titles of the countdowns that fall on this day. */
  countdowns: string[];
  /** Titles of the goals whose target is this day. */
  goals: string[];
};

export type YearData = {
  year: number;
  today: LocalDate;
  days: YearDay[];
  /** Planned and timed items across the year, open and done, events included. */
  planned: number;
  /** Tasks and checklists still to do, and the ones done. An event is neither. */
  open: number;
  done: number;
  /** The planned read hit its cap, so the later part of the year may look quieter than it is. */
  full: boolean;
  /** The term and its breaks, for the key under the grid; null without a timetable or a term in this year. */
  term: { start: LocalDate; end: LocalDate; breaks: number } | null;
};

const counted = (i: ShownItem) => i.type !== "note" && i.status !== "dropped";

/** The day an item is planned on, for one with no day of its own: an occurrence or override still stands for a date. */
function plannedOn(item: ShownItem): LocalDate | null {
  if (item.schedule.kind === "day") return item.schedule.on;
  if (item.recurrence.kind === "override" || item.recurrence.kind === "occurrence") return item.recurrence.originalOn;
  return null;
}

/** Days a timed item counts on, at most this many, so one long event cannot paint a season. */
const MAX_SPAN_DAYS = 14;

/**
 * Sorts a year's planned and timed items, its term and its dated marks into days. A day-only item counts on its
 * date; a timed item on every day it covers in the user's zone (up to two weeks). An item done, or an event whose day has gone, counts as done, and
 * a day whose items are all done says so (it is drawn hollow). Notes and dropped items do not count. Pure: the
 * caller has already left out what the area filter hides.
 */
export function buildYear(input: {
  year: number;
  today: LocalDate;
  scheduled: readonly ShownItem[];
  timeZone: string;
  term?: { term: Term; breaks: readonly TermBreak[] } | null;
  countdowns?: readonly DatedMark[];
  goals?: readonly DatedMark[];
  full?: boolean;
}): YearData {
  const { year, today, timeZone } = input;
  const first = jan1(year);
  const last = dec31(year);
  const tally = new Map<LocalDate, { count: number; open: number }>();
  const add = (date: LocalDate, open: boolean) => {
    const t = tally.get(date) ?? { count: 0, open: 0 };
    t.count++;
    if (open) t.open++;
    tally.set(date, t);
  };
  let planned = 0;
  let open = 0;
  let done = 0;
  const tallyUp = (item: ShownItem) => {
    planned++;
    if (happens(item)) return;
    if (item.status === "open") open++;
    else done++;
  };

  for (const item of input.scheduled) {
    if (!counted(item)) continue;
    const isOpen = item.status === "open";
    const s = item.schedule;
    if (s.kind === "timed") {
      const startDay = toLocalDate(s.start, timeZone);
      const endDay = s.end.getTime() > s.start.getTime() ? toLocalDate(new Date(s.end.getTime() - 1), timeZone) : startDay;
      if (endDay < first || startDay > last) continue;
      if (startDay >= first) tallyUp(item);
      const from = startDay < first ? first : startDay;
      const stop = endDay > last ? last : endDay;
      for (let d = from, n = 0; d <= stop && n < MAX_SPAN_DAYS; d = addDays(d, 1), n++) add(d, isOpen && !(happens(item) && d < today));
      continue;
    }
    const on = plannedOn(item);
    if (!on || on < first || on > last) continue;
    tallyUp(item);
    add(on, isOpen && !(happens(item) && on < today));
  }

  const marks = (list: readonly DatedMark[] | undefined) => {
    const by = new Map<LocalDate, string[]>();
    for (const m of list ?? []) if (m.on >= first && m.on <= last) by.set(m.on, [...(by.get(m.on) ?? []), m.title]);
    return by;
  };
  const countdowns = marks(input.countdowns);
  const goals = marks(input.goals);

  const term = input.term ?? null;
  const termHere = term && term.term.start <= last && term.term.end >= first ? term : null;

  const days: YearDay[] = [];
  for (let date = first; date <= last; date = addDays(date, 1)) {
    const t = tally.get(date);
    const mark = termHere ? termMark(date, termHere.term, termHere.breaks) : null;
    const c = countdowns.get(date) ?? [];
    const g = goals.get(date) ?? [];
    if (!t && !mark && c.length === 0 && g.length === 0) continue;
    days.push({ date, count: t?.count ?? 0, open: t?.open ?? 0, density: densityOf(t?.count ?? 0), term: mark, countdowns: c, goals: g });
  }

  return {
    year,
    today,
    days,
    planned,
    open,
    done,
    full: input.full ?? false,
    term: termHere
      ? {
          start: termHere.term.start,
          end: termHere.term.end,
          breaks: termHere.breaks.filter((b) => b.to >= first && b.from <= last).length,
        }
      : null,
  };
}

/** True when the year holds nothing at all to draw: no items, no term, no marks. */
export const isEmptyYear = (data: Pick<YearData, "days">) => data.days.length === 0;

/** The at-a-glance line under the year's title: "120 open · 296 done", narrowed words after the open count. */
export function yearSummary(data: Pick<YearData, "open" | "done">, scope = ""): string {
  const { open, done } = data;
  return [open ? `${open} open${scope}` : `Nothing open${scope}`, ...(done ? [`${done} done`] : [])].join(" · ");
}

/** "3 items, 1 done", "1 item, done", or "Nothing planned". */
export function dayWords(day: Pick<YearDay, "count" | "open"> | undefined): string {
  if (!day || day.count === 0) return "Nothing planned";
  const done = day.count - day.open;
  const items = `${day.count} ${day.count === 1 ? "item" : "items"}`;
  if (done === 0) return items;
  return done === day.count ? `${items}, ${day.count === 1 ? "done" : "all done"}` : `${items}, ${done} done`;
}

/** Everything a day's link says beyond its date, in the order it is drawn: busy, term, marks. */
export function dayDetails(day: YearDay | undefined): string[] {
  const parts = [dayWords(day)];
  if (day?.term === "term") parts.push("in term");
  if (day?.term === "break") parts.push("term break");
  for (const t of day?.countdowns ?? []) parts.push(`countdown: ${t}`);
  for (const t of day?.goals ?? []) parts.push(`goal target: ${t}`);
  return parts;
}

/**
 * Where a key press moves focus in the year, held to the year: the Month grid's own steps (`gridStep`), with Home
 * and End at the ends of the week in the small month, and Page Up and Down a month either way. Null when the key
 * means nothing to the grid or the move would leave the year (`[` and `]` step the year).
 */
export function yearStep(key: string, date: LocalDate, startsOn: WeekStart = WEEK_STARTS_ON): LocalDate | null {
  const index = monthGrid(monthOf(date), startsOn).indexOf(date);
  const step = gridStep(key, index);
  if (!step) return null;
  let next = "days" in step ? addDays(date, step.days) : sameDayIn(date, step.months);
  // Home and End stay in the small month: a week that starts in the month before ends at its 1st.
  if ((key === "Home" || key === "End") && monthOf(next) !== monthOf(date)) next = key === "Home" ? firstOf(monthOf(date)) : addDays(firstOf(addMonths(monthOf(date), 1)), -1);
  return yearOf(next) === yearOf(date) ? next : null;
}
