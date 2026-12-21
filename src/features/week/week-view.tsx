"use client";

import Link from "next/link";
import { useMemo, type ReactNode } from "react";
import { REVIEW_PATH } from "@/features/review/model";
import { CalendarBar } from "@/components/shell/calendar-bar";
import { PageHeader } from "@/components/shell/page-header";
import { TitleBar } from "@/components/shell/title-bar";
import type { LocalDate } from "@/domain/item";
import { LeftoverBar } from "@/features/day/leftover-bar";
import type { LeftoverData } from "@/features/day/leftover-model";
import { CalendarView, type CalendarActions, type CalendarContext, type CalendarData } from "@/features/calendar/calendar-view";
import { FilterChips } from "@/features/filter/filter-chip";
import { NO_FILTER, scopeWords, type ViewFilter } from "@/features/filter/model";
import { GuideButton, type GuideTopic } from "@/features/palette/guide";
import { CaptureField } from "@/features/today/capture-field";
import { buildToday } from "@/features/today/model";
import { dayRangeFor } from "@/lib/dates";
import { useNarrow } from "@/lib/use-narrow";
import { bucketWeek, formatWeekHeading, narrowDays, weekSummary, WEEK_FULL } from "./model";

const WEEK_GUIDE: GuideTopic[] = ["capture", "grid", "week"];

/**
 * A week: the calendar bar and capture, where the week stands in a line, then its seven days as columns
 * of the time grid with the Inbox as a tray underneath. A narrow screen draws three days, from the day in
 * the address, and the bar steps three at a time (ADR-0004).
 */
export function WeekView({
  calendar,
  days,
  from,
  weekFull = false,
  leftover = null,
  detail,
  filter = NO_FILTER,
  actions,
}: {
  calendar: CalendarData;
  /** The seven days of the week. */
  days: LocalDate[];
  /** The day the address names (today on `/week`): where a narrow screen's three days begin. */
  from: LocalDate;
  /** The week's read hit its cap, so later items are not drawn. */
  weekFull?: boolean;
  /** Open items from earlier days, as one line above the grid. */
  leftover?: LeftoverData | null;
  detail?: ReactNode;
  /** What the page narrowed its data to; the data passed in is already narrowed. */
  filter?: ViewFilter;
  actions?: CalendarActions;
}) {
  const narrow = useNarrow();
  const three = useMemo(() => narrowDays(from), [from]);
  return (
    <CalendarView
      data={calendar}
      days={narrow ? three : days}
      mode={narrow ? "3day" : "week"}
      detail={detail}
      actions={actions}
      className="@container/page mx-auto w-full max-w-[1600px] px-4 pt-0.5 pb-14 rail:px-9 rail:pt-8 rail:pb-4"
    >
      {(ctx, grid) => <WeekPage ctx={ctx} grid={grid} calendar={calendar} days={days} from={from} weekFull={weekFull} leftover={leftover} filter={filter} capture={actions?.capture} />}
    </CalendarView>
  );
}

function WeekPage({
  ctx,
  grid,
  calendar,
  days,
  from,
  weekFull,
  leftover,
  filter,
  capture,
}: {
  ctx: CalendarContext;
  grid: ReactNode;
  calendar: CalendarData;
  days: LocalDate[];
  from: LocalDate;
  weekFull: boolean;
  leftover: LeftoverData | null;
  filter: ViewFilter;
  capture?: CalendarActions["capture"];
}) {
  const { timeZone } = calendar;
  const { items, now, today } = ctx;
  const narrow = useNarrow();
  // The line speaks of the whole week, whichever of its days a narrow screen shows.
  const summary = useMemo(() => {
    const week = bucketWeek(items.filter((i) => i.schedule.kind !== "unscheduled"), days, timeZone, now);
    const inbox = buildToday(
      { scheduled: [], unscheduled: items.filter((i) => i.schedule.kind === "unscheduled" && i.parentId === null) },
      dayRangeFor(today, timeZone),
      now,
    ).waiting;
    return weekSummary(week, inbox, scopeWords(filter));
  }, [items, days, timeZone, now, today, filter]);

  return (
    <>
      {/* The same span the calendar bar names: three days from the address on a narrow screen, else the week. */}
      <TitleBar heading="week-title">{formatWeekHeading(narrow ? narrowDays(from) : days)}</TitleBar>
      <PageHeader
        bar
        inline
        heading={<CalendarBar span="week" date={days[0]} from={from} today={today} titleId="week-title" />}
        controls={
          <>
            <Link href={REVIEW_PATH} className="rounded px-1 text-[13px] text-ink-2 tap-y hover:text-ink hover:underline">
              Weekly review
            </Link>
            <GuideButton topics={WEEK_GUIDE} />
          </>
        }
        capture={<CaptureField inline captureAction={capture} screenStatus={ctx.status} />}
      >
        <p className="page-summary max-rail:mt-2 max-rail:line-clamp-2 max-rail:text-sm" title={summary}>
          {summary}
        </p>
        <FilterChips filter={filter} className="mt-2.5" />
      </PageHeader>
      <LeftoverBar data={leftover} />
      <div data-day-sheet="" className="max-rail:-mx-4">{grid}</div>
      {weekFull && <p className="mt-2 text-[13px] text-ink-3">{WEEK_FULL}</p>}
    </>
  );
}
