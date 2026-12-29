"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type ReactNode, type SyntheticEvent } from "react";
import { PageHeader } from "@/components/shell/page-header";
import { useWeekStart } from "@/components/shell/week-start-context";
import type { LocalDate } from "@/domain/item";
import { dayHref } from "@/features/day/nav";
import { FilterChips } from "@/features/filter/filter-chip";
import { useKeepFilter } from "@/features/filter/keep-filter";
import { NO_FILTER, scopeWords, type ViewFilter } from "@/features/filter/model";
import { formatMonthHeading, monthHref, type YearMonth } from "@/features/month/model";
import { GuideButton, NO_TOPICS } from "@/features/palette/guide";
import { formatDayIn } from "@/features/today/format";
import { weekdayName } from "@/features/week/model";
import { RANGE_LIMIT } from "@/lib/items/repo";
import { dayDetails, isEmptyYear, smallMonth, yearAnchor, yearMonths, yearStep, yearSummary, type Density, type YearData, type YearDay } from "./model";

/** The fill for each density step: plain ink tints (`--density-*`), never an area's colour or a warning hue. */
const FILL: Record<Density, string> = {
  0: "",
  1: "bg-density-1",
  2: "bg-density-2",
  3: "bg-density-3",
  4: "bg-density-4",
};

const monthName = new Intl.DateTimeFormat("en-GB", { month: "long", timeZone: "UTC" });
const nameOf = (month: YearMonth) => monthName.format(new Date(`${month}-01T12:00:00Z`));

/** The day link an event inside the year came from, if any. */
const dayLink = (e: SyntheticEvent) => (e.target as Element).closest<HTMLAnchorElement>("a[data-date]");

/** The countdown mark: a small filled dot at a day's top right. */
function CountdownMark({ className = "" }: { className?: string }) {
  return <span aria-hidden="true" className={`block size-[5px] rounded-full bg-ink ${className}`} />;
}

/** The goal mark: a small filled diamond, a shape apart from the countdown's dot, beside it at a day's top right. */
function GoalMark({ className = "" }: { className?: string }) {
  return <span aria-hidden="true" className={`block size-[5px] rotate-45 bg-ink ${className}`} />;
}

/**
 * A whole year at a glance: twelve small months, each day tinted by how much is planned on it (ink only, in four
 * steps), drawn hollow once all of it is done, with a line under the timetable's term days (the breaks are its
 * gaps) and a mark on countdown days and goal targets. Today's number sits on a Verdigris disc, the colour of now.
 *
 * Every day is a plain link to that Day, with one set of handlers on the year, as the small month does: a click goes
 * by `router.push`, and a day is fetched ahead only once a pointer rests on it or focus reaches it. One day takes
 * Tab; arrows, Home, End, Page Up and Page Down move as they do on the Month, inside the year (`[` and `]` step the
 * year itself). A month's name opens that Month; only the focused day's month name takes Tab (just before the day),
 * so the grid is two stops away, not thirteen. Another month's name takes Tab once a day in it has focus.
 */
export function YearView({ data, nav, filter = NO_FILTER, controls }: { data: YearData; nav: ReactNode; filter?: ViewFilter; controls?: ReactNode }) {
  const { year, today } = data;
  const startsOn = useWeekStart();
  const router = useRouter();
  const keep = useKeepFilter();
  const titleId = "year-h";
  const anchor = yearAnchor(year, today);
  const [was, setWas] = useState(anchor);
  const [focused, setFocused] = useState(anchor);
  const moved = useRef(false);
  const warm = useRef<string | null>(null);
  const grid = useRef<HTMLDivElement>(null);
  if (was !== anchor) {
    setWas(anchor);
    setFocused(anchor);
  }

  useLayoutEffect(() => {
    if (!moved.current) return;
    moved.current = false;
    grid.current?.querySelector<HTMLElement>(`[data-date="${focused}"]`)?.focus();
  });

  // One column of months is a long way down to this one, so the page opens on it. Coming back keeps the place it had.
  useEffect(() => {
    if (today.slice(0, 4) !== String(year)) return;
    const frame = requestAnimationFrame(() => {
      if (window.scrollY > 0 || !window.matchMedia("(max-width: 519.98px)").matches) return;
      grid.current?.querySelector(`[data-month="${today.slice(0, 7)}"]`)?.scrollIntoView({ block: "start", behavior: "instant" });
    });
    return () => cancelAnimationFrame(frame);
  }, [year, today]);

  const byDate = new Map<string, YearDay>(data.days.map((d) => [d.date, d]));
  const months = yearMonths(year);
  const hasCountdowns = data.days.some((d) => d.countdowns.length > 0);
  const hasGoals = data.days.some((d) => d.goals.length > 0);
  const hasDone = data.days.some((d) => d.count > 0 && d.open === 0);

  function warmUp(e: SyntheticEvent) {
    const href = dayLink(e)?.getAttribute("href");
    if (!href || href === warm.current) return;
    warm.current = href;
    router.prefetch(href);
  }

  function onClick(e: MouseEvent<HTMLDivElement>) {
    const link = dayLink(e);
    if (!link) return;
    // Open in a new tab or window, as any link does.
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    setFocused(link.dataset.date as LocalDate);
    router.push(link.getAttribute("href")!);
  }

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const date = dayLink(e)?.dataset.date as LocalDate | undefined;
    if (!date) return;
    const next = yearStepIn(e.key, date, startsOn);
    if (next === undefined) return;
    // A key the grid knows always stays with the grid, even at the year's ends, so the page does not scroll instead.
    e.preventDefault();
    if (next === null) return;
    moved.current = true;
    setFocused(next);
  }

  return (
    <div className="@container/page mx-auto w-full min-w-0 max-w-[1600px] px-4 pt-0.5 pb-14 rail:px-9 rail:pt-8">
      <PageHeader bar heading={nav} controls={controls ?? <GuideButton topics={NO_TOPICS} />}>
        <p className="page-summary">{yearSummary(data, scopeWords(filter))}</p>
        <FilterChips filter={filter} className="mt-2.5" />
      </PageHeader>

      {isEmptyYear(data) && (
        <p data-year-empty="" className="mt-6 max-w-[60ch] text-[15px] leading-normal text-ink-2">
          Nothing planned in {year} yet. As you plan days, they shade in here by how full they are. Choose any day to open it.
        </p>
      )}
      {data.full && (
        <p className="mt-6 max-w-[60ch] text-[15px] leading-normal text-ink-2">
          This year holds more than {RANGE_LIMIT} planned items, so some days may look quieter than they are. Open a month to see every item.
        </p>
      )}

      <section aria-labelledby={titleId} className="@container/year mt-8">
        <div
          ref={grid}
          data-year-grid=""
          onClick={onClick}
          onKeyDown={onKeyDown}
          onPointerOver={warmUp}
          onFocus={warmUp}
          className="grid grid-cols-1 gap-x-10 gap-y-9 @min-[26rem]/year:grid-cols-2 @min-[46rem]/year:grid-cols-3 @min-[64rem]/year:grid-cols-4"
        >
          {months.map((month) => (
            <SmallMonth
              key={month}
              month={month}
              today={today}
              focused={focused}
              byDate={byDate}
              startsOn={startsOn}
              dayHrefFor={(date) => keep(dayHref(date, today, "grid"))}
              monthHrefFor={(m) => keep(monthHref(m, today))}
            />
          ))}
        </div>
      </section>

      <Key term={data.term !== null} countdowns={hasCountdowns} goals={hasGoals} done={hasDone} />
    </div>
  );
}

/** `yearStep`, telling apart a key the grid ignores (undefined) from one it knows that would leave the year (null). */
function yearStepIn(key: string, date: LocalDate, startsOn: 0 | 1): LocalDate | null | undefined {
  if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End", "PageUp", "PageDown"].includes(key)) return undefined;
  return yearStep(key, date, startsOn);
}

function SmallMonth({
  month,
  today,
  focused,
  byDate,
  startsOn,
  dayHrefFor,
  monthHrefFor,
}: {
  month: YearMonth;
  today: LocalDate;
  focused: LocalDate;
  byDate: ReadonlyMap<string, YearDay>;
  startsOn: 0 | 1;
  dayHrefFor: (date: LocalDate) => string;
  monthHrefFor: (month: YearMonth) => string;
}) {
  const id = useId();
  const weeks = smallMonth(month, startsOn);
  const heads = weeks.find((w) => w.every((d) => d !== null)) ?? weeks[1];
  return (
    <div role="group" aria-labelledby={id} data-month={month} className="min-w-0 scroll-mt-20 max-rail:scroll-mt-14">
      <h2 className="font-display text-[15px] leading-none font-medium tracking-[-0.01em]">
        <Link
          id={id}
          href={monthHrefFor(month)}
          prefetch={false}
          tabIndex={focused.startsWith(month) ? 0 : -1}
          title={`Open ${formatMonthHeading(month)}`}
          className="-mx-1.5 inline-flex rounded-md px-1.5 py-1 hover:bg-hover active:bg-press"
        >
          {nameOf(month)}
        </Link>
      </h2>
      <div aria-hidden="true" className="mt-2 grid grid-cols-7">
        {heads.map((date) => (
          <span key={date} className="pb-1 text-center text-[11px] leading-none font-medium text-ink-3">
            {weekdayName(date!, "short").slice(0, 2)}
          </span>
        ))}
      </div>
      {weeks.map((week, w) => (
        // A week with none of the month's days keeps months level in a row of them, and is dropped in one column.
        <div key={w} className={`grid-cols-7 ${week.every((d) => d === null) ? "hidden @min-[26rem]/year:grid" : "grid"}`}>
          {week.map((date, i) =>
            date === null ? (
              <span key={i} aria-hidden="true" className="h-9 pointer-coarse:h-11" />
            ) : (
              <Day key={date} date={date} day={byDate.get(date)} today={today} tabStop={date === focused} href={dayHrefFor(date)} />
            ),
          )}
        </div>
      ))}
    </div>
  );
}

function Day({ date, day, today, tabStop, href }: { date: LocalDate; day: YearDay | undefined; today: LocalDate; tabStop: boolean; href: string }) {
  const isToday = date === today;
  const density = day?.density ?? 0;
  // All of the day's items done: the hollow line form, an outline with no fill.
  const allDone = day !== undefined && day.count > 0 && day.open === 0;
  const label = [formatDayIn(date, today), ...dayDetails(day), ...(isToday ? ["today"] : [])].join(", ");
  return (
    <div className="relative flex h-9 items-start justify-center px-px pointer-coarse:h-11">
      {/* The term runs as one quiet line under its days, like a staff; a break is a gap in it. */}
      {day?.term === "term" && <span aria-hidden="true" data-term="" className="absolute inset-x-0 bottom-0 h-0.5 bg-rule" />}
      <a
        href={href}
        data-date={date}
        data-density={density}
        data-done={allDone || undefined}
        tabIndex={tabStop ? 0 : -1}
        aria-current={isToday ? "date" : undefined}
        aria-label={label}
        title={label}
        className={`relative inline-flex h-7.5 w-full max-w-11 items-center justify-center rounded-md text-[12px] leading-none tabular pointer-coarse:h-9.5 pointer-coarse:text-[14px] ${
          allDone ? "text-ink-2 ring-[1.5px] ring-ink-3 ring-inset" : density > 0 ? `${FILL[density]} text-ink` : "text-ink-2 hover:bg-hover"
        } hover:text-ink active:bg-press`}
      >
        {/* Today is a Verdigris disc inside the day, so the focus ring, an outline outside it, reads apart from it. */}
        {isToday ? (
          <span
            data-today=""
            className="inline-flex size-[22px] items-center justify-center rounded-full bg-accent font-semibold text-on-accent pointer-coarse:size-[26px]"
          >
            {Number(date.slice(-2))}
          </span>
        ) : (
          Number(date.slice(-2))
        )}
        {day && (day.goals.length > 0 || day.countdowns.length > 0) && (
          <span aria-hidden="true" className="absolute top-[3px] right-[3px] flex items-center gap-[3px]">
            {day.goals.length > 0 && <GoalMark />}
            {day.countdowns.length > 0 && <CountdownMark />}
          </span>
        )}
      </a>
    </div>
  );
}

/** What the marks mean, in plain words beside a drawn sample of each. Only the marks the year uses are named. */
function Key({ term, countdowns, goals, done }: { term: boolean; countdowns: boolean; goals: boolean; done: boolean }) {
  const swatch = "inline-block h-3.5 w-4 rounded-[3px]";
  return (
    <div className="mt-10 flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-rule-soft pt-4 text-[13px] text-ink-2">
      <span className="inline-flex items-center gap-2">
        <span className="inline-flex items-center gap-0.5" aria-hidden="true">
          <span className={`${swatch} bg-density-1`} />
          <span className={`${swatch} bg-density-2`} />
          <span className={`${swatch} bg-density-3`} />
          <span className={`${swatch} bg-density-4`} />
        </span>
        Quieter to fuller days
      </span>
      {done && (
        <span className="inline-flex items-center gap-2">
          <span aria-hidden="true" className={`${swatch} ring-[1.5px] ring-ink-3 ring-inset`} />
          All done
        </span>
      )}
      {term && (
        <span className="inline-flex items-center gap-2">
          <span aria-hidden="true" className="inline-block h-0.5 w-6 bg-rule" />
          Term (breaks are gaps)
        </span>
      )}
      {countdowns && (
        <span className="inline-flex items-center gap-2">
          <CountdownMark />
          Countdown
        </span>
      )}
      {goals && (
        <span className="inline-flex items-center gap-2">
          <GoalMark />
          Goal target
        </span>
      )}
    </div>
  );
}
