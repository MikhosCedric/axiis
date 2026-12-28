"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useMemo, useRef, useState, useTransition, type ReactNode } from "react";
import { Segmented } from "@/components/segmented";
import { CalendarBar } from "@/components/shell/calendar-bar";
import { useClock } from "@/components/shell/clock-context";
import { FOCUS_COOKIE } from "@/components/shell/cookies";
import { useNarrow } from "@/lib/use-narrow";
import { ListsIcon } from "@/components/shell/icons";
import { PageHeader } from "@/components/shell/page-header";
import { TitleBar } from "@/components/shell/title-bar";
import type { ShownItem } from "@/domain/item";
import type { GridExample } from "@/features/calendar/calendar-grid";
import { CalendarView, type CalendarActions, type CalendarContext, type PlaceOffer } from "@/features/calendar/calendar-view";
import type { Placement } from "@/features/calendar/grid-drop";
import { dayCalendar } from "@/features/calendar/load";
import { setTimeAction } from "@/features/detail/actions";
import type { TimeOfDay } from "@/features/detail/model";
import { FilterChips } from "@/features/filter/filter-chip";
import { NO_FILTER, scopeWords, type ViewFilter } from "@/features/filter/model";
import { GuideButton, type GuideTopic } from "@/features/palette/guide";
import { placeAction } from "@/features/score/actions";
import { captureAction, setDoneAction } from "@/features/today/actions";
import { CaptureField, type CaptureHandle, type PasteActions } from "@/features/today/capture-field";
import type { ActionResult } from "@/features/today/commands";
import { formatDayHeading } from "@/features/today/format";
import { buildToday } from "@/features/today/model";
import { formatClock } from "@/lib/clock";
import { dayRangeFor, instantAt } from "@/lib/dates";
import { exampleBlocks } from "./first-day";
import { dayLoad, loadWords, overWords } from "./day-load";
import { dayGlance } from "./glance";
import { ProgressLine } from "@/components/progress-line";
import type { DueSoonData } from "./due-soon";
import { DueSoonStrip } from "./due-soon-strip";
import { CountdownsStrip } from "@/features/countdowns/strip";
import type { CountdownStrip } from "@/features/countdowns/model";
import type { LeftoverData } from "./leftover-model";
import { LeftoverStrip } from "./leftover-strip";
import { ListView } from "./list-view";
import { GlanceLine, NextUp } from "./next-up";
import { PLAN_DAY_SHOWN, PlanDayStrip } from "./plan-day-strip";
import { RestOfDay } from "./rest-button";
import { restOfDay } from "./rest-of-day";
import { StartCard } from "./start-card";
import { seriesTimeOffer } from "./series-time";
import { DAY_VIEW_PARAM, type DayData, type DayViewMode } from "./types";

/** The writes the day makes. Defaults to the server actions; a dev harness passes in-memory ones. */
export type DayActions = CalendarActions & {
  /** What a pasted block may become; the app's own when the capture is the app's own. */
  paste?: PasteActions;
  /** Gives the whole series an occurrence belongs to this time of day. */
  timeSeries: (id: string, time: TimeOfDay) => Promise<ActionResult>;
};

const serverActions: DayActions = {
  place: placeAction,
  setDone: setDoneAction,
  capture: captureAction,
  timeSeries: (id, time) => setTimeAction(id, time, "all"),
};

const DAY_GUIDE: GuideTopic[] = ["capture", "grid"];

const MODES: { mode: DayViewMode; label: string }[] = [
  { mode: "grid", label: "Grid" },
  { mode: "list", label: "List" },
];

/**
 * A day: the calendar bar and capture, the at-a-glance line, then the day as one column of the time grid
 * (or as a list), with Next up, what is left over from earlier days beside it on today.
 * Focus dims everything on the grid but what is happening now, and leaves only Next up beside it.
 */
export function DayView({
  data,
  mode,
  detail,
  leftover,
  dueSoon,
  countdowns,
  focus: focusSaved = false,
  filter = NO_FILTER,
  actions = serverActions,
}: {
  data: DayData;
  mode: DayViewMode;
  detail?: ReactNode;
  /** What is still open from earlier days. Today's page passes it; no other day does. */
  leftover?: LeftoverData | null;
  /** The next few due dates, beside the day on wide screens. Today's page passes it. */
  dueSoon?: DueSoonData | null;
  /** The nearest pinned countdowns, in the side column. Today's page passes it. */
  countdowns?: CountdownStrip | null;
  /** Focus, as this device last left it. */
  focus?: boolean;
  /** What the page narrowed its data to; the data passed in is already narrowed. */
  filter?: ViewFilter;
  actions?: DayActions;
}) {
  const { date, timeZone, areas, isToday } = data;
  const clock = useClock();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [, startTransition] = useTransition();
  const calendar = useMemo(() => dayCalendar(data), [data]);
  const firstDay = data.firstDay && data.view.scheduled.length + data.view.waiting.length === 0;
  const [focusOn, setFocus] = useState(focusSaved);
  // Where the grid draws its Inbox: in the side column, once that has mounted.
  const [trayHost, setTrayHost] = useState<HTMLElement | null>(null);
  // A phone has no Focus button, so a saved Focus must not leave its day dimmed.
  const narrow = useNarrow();
  const focus = focusOn && isToday && !firstDay && !narrow;
  const examples = useMemo<GridExample[]>(() => (firstDay ? exampleBlocks(areas) : []), [firstDay, areas]);

  function toggleFocus() {
    const next = !focusOn;
    setFocus(next);
    document.cookie = `${FOCUS_COOKIE}=${next ? "on" : "off"}; path=/; max-age=31536000; samesite=lax`;
  }

  function switchMode(next: DayViewMode) {
    if (next === mode) return;
    const query = new URLSearchParams(params.toString());
    if (next === "grid") query.delete(DAY_VIEW_PARAM);
    else query.set(DAY_VIEW_PARAM, next);
    const search = query.toString();
    startTransition(() => router.replace(search ? `${pathname}?${search}` : pathname, { scroll: false }));
  }

  /** After one occurrence of a series got a new time: the offer to give the whole series that time. */
  function offer(item: ShownItem, placement: Placement): PlaceOffer | null {
    const o = seriesTimeOffer(item, placement, date, timeZone, data.cadences);
    if (!o) return null;
    const at = formatClock(instantAt(date, o.time.start, timeZone), timeZone, clock);
    return { label: `Same time ${o.cadence}`, run: () => actions.timeSeries(o.id, o.time), said: `${o.title} is at ${at} ${o.cadence}.` };
  }

  return (
    <CalendarView
      data={calendar}
      days={[date]}
      mode="day"
      detail={detail}
      dim={focus}
      actions={actions}
      examples={examples}
      offer={offer}
      trayHost={mode === "grid" ? trayHost : undefined}
      className="@container/page mx-auto w-full max-w-[1248px] px-4 pt-0.5 pb-14 rail:px-9 rail:pt-8 rail:pb-4"
    >
      {(ctx, grid) => (
        <DayPage
          ctx={ctx}
          grid={grid}
          data={data}
          mode={mode}
          leftover={leftover ?? null}
          dueSoon={dueSoon ?? null}
          countdowns={countdowns ?? null}
          trayRef={setTrayHost}
          focus={focus}
          firstDay={firstDay}
          filter={filter}
          capture={actions.capture}
          paste={actions.paste}
          // A phone has room for one control: the other way to see the day.
          phoneControl={
            <button
              type="button"
              aria-pressed={mode === "list"}
              aria-label="Show as a list"
              onClick={() => switchMode(mode === "list" ? "grid" : "list")}
              className={`press -mr-2 grid size-11 place-items-center rounded-full ${mode === "list" ? "text-ink [&>svg]:rounded-md [&>svg]:bg-press" : "text-ink-2"}`}
            >
              <ListsIcon />
            </button>
          }
          controls={
            <>
              <Segmented
                label="View"
                chosen={mode}
                segments={MODES.map(({ mode: key, label }) => ({ key, label }))}
                onChoose={(m) => switchMode(m as DayViewMode)}
                className="h-[38px] pointer-coarse:h-12"
              />
              {isToday && !firstDay && (
                <button
                  type="button"
                  aria-pressed={focusOn}
                  onClick={toggleFocus}
                  title="Dim everything but what is happening now, and show only what is next"
                  className={`press h-[38px] rounded-[10px] px-3.5 font-medium pointer-coarse:h-12 ${focusOn ? "bg-ink text-paper" : "bg-press text-ink-2 hover:text-ink"}`}
                >
                  Focus
                </button>
              )}
              <GuideButton topics={DAY_GUIDE} />
            </>
          }
        />
      )}
    </CalendarView>
  );
}

/** The day laid out around its grid. A component of its own, so what it works out from the items is kept between renders. */
function DayPage({
  ctx,
  grid,
  data,
  mode,
  leftover,
  dueSoon,
  countdowns,
  trayRef,
  focus,
  firstDay,
  filter,
  capture,
  paste,
  controls,
  phoneControl,
}: {
  ctx: CalendarContext;
  grid: ReactNode;
  data: DayData;
  mode: DayViewMode;
  leftover: LeftoverData | null;
  dueSoon: DueSoonData | null;
  countdowns: CountdownStrip | null;
  trayRef: (el: HTMLElement | null) => void;
  focus: boolean;
  firstDay: boolean;
  filter: ViewFilter;
  capture: DayActions["capture"];
  paste: DayActions["paste"];
  controls: ReactNode;
  phoneControl: ReactNode;
}) {
  const { date, timeZone, areas, isToday } = data;
  const { items, now, today } = ctx;
  const range = useMemo(() => dayRangeFor(date, timeZone), [date, timeZone]);
  const view = useMemo(
    () =>
      buildToday(
        { scheduled: items.filter((i) => i.schedule.kind !== "unscheduled"), unscheduled: items.filter((i) => i.schedule.kind === "unscheduled") },
        range,
        now,
      ),
    [items, range, now],
  );
  const glance = useMemo(() => dayGlance(view, date, today, now), [view, date, today, now]);
  const load = useMemo(() => (firstDay ? null : dayLoad(items, date, timeZone)), [firstDay, items, date, timeZone]);

  // An empty today with things waiting in the Inbox gets a nudge to pull some in.
  const waitingOpen = view.waiting.filter((e) => e.item.status === "open");
  const nudge = isToday && !firstDay && !focus && view.scheduled.length === 0 && waitingOpen.length > 0;
  const entries = focus ? glance.focus : glance.next.slice(0, 1);

  const nextNode =
    isToday && !firstDay && entries.length > 0 ? (
      <NextUp entries={entries} date={date} timeZone={timeZone} areas={areas} justDone={ctx.justDone} onSelect={ctx.select} onToggleDone={ctx.toggleDone} />
    ) : null;
  const planNode = nudge ? (
    <PlanDayStrip
      rows={waitingOpen.slice(0, PLAN_DAY_SHOWN).map((e) => ({ id: e.item.id, type: e.item.type, title: e.item.title }))}
      total={waitingOpen.length}
      onSelect={ctx.select}
      onStatus={ctx.say}
    />
  ) : null;
  // Focus leaves only what is next beside the day: what is left over and the week come back with it off.
  const leftNode = isToday && leftover && !focus ? <LeftoverStrip data={leftover} onSelect={ctx.select} onStatus={ctx.say} /> : null;
  const dueNode = dueSoon && !firstDay && !focus ? <DueSoonStrip data={dueSoon} onSelect={ctx.select} /> : null;
  // Today only, and not in Focus: a few pinned days left, one line each.
  const countdownsNode = isToday && countdowns && !firstDay && !focus ? <CountdownsStrip data={countdowns} onSelect={ctx.select} /> : null;
  // The day's own progress, in the side column on wide screens (a narrow page keeps it under the summary).
  const progressNode =
    glance.total > 0 ? (
      <section aria-label="Progress" className="surface side-part px-4 py-3">
        <p className="flex items-baseline justify-between gap-3 text-[13px] font-semibold text-ink-2">
          {date === today ? "Today" : formatDayHeading(date)}
          <span className="font-normal text-ink-3 tabular">{glance.done} of {glance.total} done</span>
        </p>
        <ProgressLine share={glance.done / glance.total} className="mt-2 w-full text-ink-2" />
        {load && <p aria-hidden="true" className="mt-2 text-xs text-ink-3 tabular">{loadWords(load)}</p>}
      </section>
    ) : null;
  // The rest of today: open tasks still to do, offered for tomorrow while the day is going. Focus folds it away with the rest.
  const rest = useMemo(() => (isToday && !firstDay && !focus && mode === "grid" ? restOfDay(view.scheduled) : []), [isToday, firstDay, focus, mode, view]);
  const restNode = rest.length > 0 ? <RestOfDay items={rest} onStatus={ctx.say} /> : null;
  const create = useRef<CaptureHandle>(null);
  const startNode = firstDay && isToday ? <StartCard onWrite={(words) => create.current?.write(words)} /> : null;
  const hasSide = Boolean(startNode || restNode || nextNode || countdownsNode || planNode || leftNode || dueNode || progressNode || mode === "grid");

  const dayNode =
    mode === "list" ? (
      <ListView
        view={view}
        today={today}
        waitingFull={data.waitingFull}
        areas={areas}
        timeZone={timeZone}
        childCounts={data.childCounts}
        tags={data.tags}
        selectedId={ctx.selectedId}
        justDone={ctx.justDone}
        onSelect={ctx.select}
        onToggleDone={ctx.toggleDone}
      />
    ) : (
      grid
    );

  return (
    <>
      <TitleBar heading="day-title">{formatDayHeading(date)}</TitleBar>
      <PageHeader
        heading={<CalendarBar span="day" date={date} today={today} mode={mode} titleId="day-title" phoneControl={phoneControl} />}
        controls={controls}
        bar
        capture={<CaptureField handle={create} captureAction={capture} pasteActions={paste} firstDay={firstDay} screenStatus={ctx.status} viewedDay={isToday ? undefined : date} />}
      >
        <GlanceLine glance={glance} scope={scopeWords(filter)} />
        {load && (
          <p className={`mt-0.5 text-[13px] text-ink-3 tabular max-rail:sr-only ${progressNode ? "@min-[57.5rem]/page:sr-only" : ""}`} data-load>
            {loadWords(load)}
            {overWords(load) && <span className="block text-ink-2">{overWords(load)}.</span>}
          </p>
        )}
        <FilterChips filter={filter} className="mt-2.5" />
      </PageHeader>

      {/* Wide: the day takes the left, and what surrounds it (Next up, the plan, left-overs, the week) stacks on the right.
          Narrow: one column, in the order they read, the week left out, at most 720px and centred so no blank strip sits
          beside it. The side column comes beside the day as soon as both fit: the capped day, the gap and the side's
          least width (40 + 1.5 + 16 = 57.5rem). Beside the day, the side column is as tall as the grid and scrolls
          inside itself, its longer lists capped with a link to their page. It is positioned, so the screen-reader text
          in its cards (absolute, sr-only) is clipped with them rather than hanging below the window and scrolling the page. */}
      <div
        data-focus={focus ? "" : undefined}
        data-day-layout=""
        className={`mx-auto flex w-full max-w-[45rem] flex-col @min-[57.5rem]/page:mx-0 ${hasSide ? "@min-[57.5rem]/page:grid @min-[57.5rem]/page:max-w-none @min-[57.5rem]/page:grid-cols-[minmax(0,45rem)_minmax(20rem,1fr)] @min-[57.5rem]/page:grid-rows-[auto_1fr] @min-[57.5rem]/page:justify-start @min-[57.5rem]/page:gap-x-6" : ""}`}
      >
        {hasSide && (
          <div className={`contents @min-[57.5rem]/page:surface @min-[57.5rem]/page:col-start-2 @min-[57.5rem]/page:row-start-1 @min-[57.5rem]/page:relative @min-[57.5rem]/page:block @min-[57.5rem]/page:max-h-[var(--calendar-fit,none)] @min-[57.5rem]/page:divide-y @min-[57.5rem]/page:divide-rule-soft @min-[57.5rem]/page:self-start @min-[57.5rem]/page:overflow-y-auto`}>
            {progressNode && <div className="order-[0] hidden @min-[57.5rem]/page:block">{progressNode}</div>}
            {startNode && <div className="order-1">{startNode}</div>}
            {nextNode && <div className="order-1">{nextNode}</div>}
            {countdownsNode && <div className="order-2">{countdownsNode}</div>}
            {planNode && <div className="order-2">{planNode}</div>}
            {/* The grid's Inbox: under the day on a narrow page, a card here on a wide one. */}
            {/* The Inbox moves in once the page wakes; beside the day its place is held, so what is under it stays put. */}
            {mode === "grid" && !startNode && (
              <div
                ref={trayRef}
                className={`order-4 mt-6 empty:hidden @min-[57.5rem]/page:order-3 @min-[57.5rem]/page:mt-0 ${firstDay || focus ? "" : `@min-[57.5rem]/page:empty:block! ${waitingOpen.length > 0 ? "empty:h-[6.875rem]" : "empty:h-[4.5rem]"}`}`}
              />
            )}
            {leftNode && <div className="order-5 mt-7 @min-[57.5rem]/page:order-5 @min-[57.5rem]/page:mt-0">{leftNode}</div>}
            {dueNode && <div className="order-6 hidden @min-[57.5rem]/page:block">{dueNode}</div>}
            {/* Not a scroll anchor: it mounts after the page has scrolled to now, and must not nudge that. */}
            {restNode && <div className="order-7 mt-3 mb-3 [overflow-anchor:none] @min-[57.5rem]/page:mt-0 @min-[57.5rem]/page:px-4 @min-[57.5rem]/page:py-3">{restNode}</div>}
          </div>
        )}
        <div data-day-sheet="" className={`order-3 min-w-0 @min-[57.5rem]/page:col-start-1 @min-[57.5rem]/page:row-span-2 @min-[57.5rem]/page:row-start-1 ${mode === "grid" ? "max-rail:-mx-4" : ""}`}>{dayNode}</div>
      </div>
    </>
  );
}
