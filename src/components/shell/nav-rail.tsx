"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { lazy, Suspense, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { HIDDEN_AREAS_COOKIE, hiddenAreasValue, RAIL_COOKIE } from "./cookies";
import type { AreaColor } from "@/domain/area-color";
import type { LocalDate } from "@/domain/item";
import type { Box } from "@/lib/placement";
import { loadWhenReachable } from "@/lib/reach";
import { isOnlyShown, onlyShown } from "./area-ticks";
import { DAY_VIEW_PARAM } from "@/features/day/types";
import { useKeepFilter } from "@/features/filter/keep-filter";
import { filterable } from "@/features/filter/href";
import { writeMark } from "@/features/reminders/mark";
import { useOpenGuide } from "@/features/palette/guide";
import { useOpenPalette } from "@/features/palette/palette";
import { CAPTURE_KEY } from "@/features/palette/shortcuts";
import { useIsMac } from "@/features/palette/use-is-mac";
import { daysHref } from "@/features/week/model";
import { calendarView, keepSpans, spanHrefs, type CalendarView, type Span } from "@/features/week/span";
import { MiniMonth } from "./mini-month";
import { useWeekStart } from "./week-start-context";
import {
  BrandMark,
  DoneIcon,
  DueIcon,
  GuideIcon,
  InboxIcon,
  GoalsIcon,
  ListsIcon,
  MonthIcon,
  MoreIcon,
  NotesIcon,
  ReviewIcon,
  SearchIcon,
  SettingsIcon,
  SignOutIcon,
  TagsIcon,
  TimetableIcon,
  TodayIcon,
  WeekIcon,
  YearIcon,
} from "./icons";
import { WarmLink } from "@/components/warm-link";
import { CaptureField } from "@/features/today/capture-field";
import { useSheetDrag } from "@/lib/use-sheet-drag";
import styles from "./nav.module.css";
import { useRefresh } from "@/lib/use-refresh";
import { isListed, place, PLACE_GROUPS, PLACES, type Place, type PlaceGroup, type PlaceId } from "./places";
import { ThemeToggle } from "./theme-toggle";

/** Counts shown beside a place: the Inbox's waiting items, and the Due items already past their date. */
export type NavBadges = { inbox: number; due: number };

export type NavArea = { id: string; name: string; color: AreaColor | null; open: number };

const ICONS: Record<PlaceId, ReactNode> = {
  today: <TodayIcon />,
  week: <WeekIcon />,
  month: <MonthIcon />,
  year: <YearIcon />,
  due: <DueIcon />,
  // Off the panel (see places.ts), so this icon is only the palette's; the calendar-clock is the nearest drawn one.
  countdowns: <DueIcon />,
  done: <DoneIcon />,
  review: <ReviewIcon />,
  inbox: <InboxIcon />,
  lists: <ListsIcon />,
  goals: <GoalsIcon />,
  notes: <NotesIcon />,
  tags: <TagsIcon />,
  timetable: <TimetableIcon />,
  search: <SearchIcon />,
  settings: <SettingsIcon />,
};

// An area's menu and its rename field, with the account actions, load when first asked for.
const AreaMenu = lazy(() => loadWhenReachable(() => import("./area-menu")));
const AreaRename = lazy(() => loadWhenReachable(() => import("./area-rename")));

const SETTINGS = place("settings");
/** The group drawn as a switch at the head of the panel. */
const SPANS: PlaceGroup = "Calendar";

const base = "flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 font-medium";
const quiet = `${base} text-ink-2 hover:bg-hover hover:text-ink active:bg-press`;
/** The current place: a soft fill, its label in full ink and heavier, so the fill never carries it alone. */
const current = `${base} relative bg-press text-ink font-semibold`;
const overline = "text-xs font-medium text-ink-3";

/** A place's link, keeping the page's area or tag filter when that place can show one. */
function usePlaceHref(): (href: string) => string {
  const keep = useKeepFilter();
  return (href) => (filterable(href) ? keep(href) : href);
}

type CalendarLinks = {
  view: CalendarView;
  /** Where a day picked in the small month goes: that day in the span on screen, or the day itself from any other page. */
  dayHref: (date: LocalDate) => string;
  /** On a calendar view, the day, week and month that hold the day it is about. Null anywhere else. */
  spans: Record<Span, string> | null;
};

/**
 * The side panel is the only switch between the day, the week, the month and the year (ADR-0004), so
 * from a calendar view its calendar places keep the date on screen, and its small month moves that
 * view to the day picked. The page's area or tag filter and the day's List view come along.
 */
function useCalendarLinks(today: LocalDate, narrow = false): CalendarLinks {
  const pathname = usePathname();
  const params = useSearchParams();
  const startsOn = useWeekStart();
  const keep = useKeepFilter();
  const view = calendarView(pathname, today, startsOn, narrow, params);
  const hrefs = (date: LocalDate) => {
    const spans = spanHrefs(date, today, mode, startsOn);
    // The phone's Week is three days from an exact day, so its links name that day, not the start of its week.
    return narrow ? { ...spans, week: daysHref(view.span === "week" && date === view.anchor && view.from ? view.from : date, today) } : spans;
  };
  const mode = view.span === "day" && params.get(DAY_VIEW_PARAM) === "list" ? "list" : "grid";
  return {
    view,
    dayHref: (date) => keep(hrefs(date)[view.span ?? "day"]),
    spans: view.span ? keepSpans(hrefs(view.anchor), keep) : null,
  };
}

/** A place's name where the panel and the phone bar draw it. */
const navName = (p: Place) => p.navLabel ?? p.label;

/** The tooltip: what the place holds, and the key that switches to it from another calendar view. */
const navTitle = (p: Place) => (p.span ? `${p.hint} ( ${p.span.key.toUpperCase()} )` : p.hint);

const NO_BADGES: NavBadges = { inbox: 0, due: 0 };
const NO_HIDDEN: readonly string[] = [];
const NO_PLACES: readonly PlaceId[] = [];

/**
 * The number for a place, if it has one: the Inbox and Due both count quietly, in plain muted ink. Due counts
 * what is due today or earlier and not done, the set the Week and Month call due, never only what has passed.
 */
function badgeFor(id: PlaceId, badges: NavBadges): { n: number; word: string } | null {
  if (id === "inbox" && badges.inbox > 0) return { n: badges.inbox, word: `${badges.inbox} waiting for a day` };
  if (id === "due" && badges.due > 0) return { n: badges.due, word: `${badges.due} due` };
  return null;
}

function Badge({ n, dock = false, className = "" }: { n: number; dock?: boolean; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={
        dock
          ? "absolute top-1 left-1/2 ml-1.5 min-w-4 rounded-full bg-ink px-1 text-center text-[10.5px] leading-4 font-semibold text-paper tabular"
          : `rounded-full px-1.5 text-xs leading-5 font-semibold tabular bg-hover text-ink-2 ${className}`
      }
    >
      {n > 99 ? "99+" : n}
    </span>
  );
}

export function NavRail({
  today,
  areas,
  badges = NO_BADGES,
  min = false,
  hidden = NO_HIDDEN,
  hiddenPlaces = NO_PLACES,
}: {
  today: LocalDate;
  areas: NavArea[];
  badges?: NavBadges;
  min?: boolean;
  /** The areas unticked on this device, as the layout read them from the cookie. */
  hidden?: readonly string[];
  /** The pages Settings leaves out of the menus on this device. */
  hiddenPlaces?: readonly PlaceId[];
}) {
  const pathname = usePathname();
  const shown = useShownAreas(hidden);
  return (
    <>
      <PhoneHeader pathname={pathname} today={today} />
      <Rail pathname={pathname} today={today} areas={areas} badges={badges} min={min} shown={shown} hiddenPlaces={hiddenPlaces} />
      <PhoneCreate pathname={pathname} />
      {!OWN_CAPTURE.test(pathname) && <CaptureField />}
      <PhoneBar pathname={pathname} today={today} areas={areas} badges={badges} shown={shown} hiddenPlaces={hiddenPlaces} />
    </>
  );
}

type ShownAreas = { hidden: readonly string[]; toggle: (id: string) => void; set: (ids: readonly string[]) => void };

/**
 * Which areas are unticked, kept in a cookie like the other display choices of this device. A tick
 * shows at once; the page is then asked again, and every view's filter reads the cookie
 * (`getFilter`), so the area's items leave or come back on whatever page is up.
 */
function useShownAreas(saved: readonly string[]): ShownAreas {
  const refresh = useRefresh();
  const [was, setWas] = useState(saved);
  const [hidden, setHidden] = useState(saved);
  if (was !== saved) {
    setWas(saved);
    setHidden(saved);
  }
  function set(next: readonly string[]) {
    setHidden(next);
    const value = hiddenAreasValue(next);
    document.cookie = `${HIDDEN_AREAS_COOKIE}=${value}; path=/; max-age=${value ? 31536000 : 0}; samesite=lax`;
    refresh();
  }
  return {
    hidden,
    set,
    toggle: (id) => set(hidden.includes(id) ? hidden.filter((h) => h !== id) : [...hidden, id]),
  };
}

function Rail({
  pathname,
  today,
  areas,
  badges,
  min: savedMin,
  shown,
  hiddenPlaces,
}: {
  pathname: string;
  today: LocalDate;
  areas: NavArea[];
  badges: NavBadges;
  min: boolean;
  shown: ShownAreas;
  hiddenPlaces: readonly PlaceId[];
}) {
  const calendar = useCalendarLinks(today);
  // The sidebar folds to icons; the choice is remembered in a cookie the layout reads, so it never flashes the other way.
  const [min, setMin] = useState(savedMin);
  function toggle() {
    const next = !min;
    setMin(next);
    document.cookie = `${RAIL_COOKIE}=${next ? "min" : "full"}; path=/; max-age=31536000; samesite=lax`;
    document.getElementById("app-shell")?.style.setProperty("--rail-w", next ? "64px" : "216px");
  }
  return (
    <nav
      aria-label="Primary"
      data-min={min ? "" : undefined}
      className="group/rail sticky top-0 flex h-dvh flex-col border-r border-rule-soft bg-paper-2 pt-5 pb-3 max-rail:hidden"
    >
      {/* The panel scrolls between its head and the account row, which both stay put. */}
      <div className="rail-scroll flex min-h-0 flex-1 flex-col gap-4 overflow-x-hidden overflow-y-auto px-4 pb-4 group-data-[min]/rail:px-2.5">
      <div className="flex items-center justify-between group-data-[min]/rail:flex-col group-data-[min]/rail:gap-3">
        <Wordmark />
        <button
          type="button"
          onClick={toggle}
          aria-label={min ? "Expand the sidebar" : "Collapse the sidebar"}
          title={min ? "Expand the sidebar" : "Collapse the sidebar"}
          className="flex size-8 flex-none items-center justify-center rounded-lg text-ink-3 hover:bg-hover hover:text-ink active:bg-press"
        >
          <svg aria-hidden="true" viewBox="0 0 16 16" width={16} height={16} fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" className={min ? "rotate-180" : ""}>
            <path d="M9.5 4L5.5 8l4 4" />
          </svg>
        </button>
      </div>
      <div className="flex gap-2 group-data-[min]/rail:flex-col">
        <CreateButton />
        <SearchField />
      </div>

      <PlaceList heading={SPANS} places={PLACES.filter((p) => p.group === SPANS)} pathname={pathname} today={today} badges={badges} spans={calendar.spans} segmented />

      {/* The Month and Year pages draw the months themselves: a small copy would say the same twice. */}
      {!place("month").here(pathname, today) && !place("year").here(pathname, today) && (
        <MiniMonth
          today={today}
          anchor={calendar.view.anchor}
          from={calendar.view.from}
          to={calendar.view.to}
          hrefFor={calendar.dayHref}
          className="group-data-[min]/rail:hidden"
        />
      )}

      <div className="grid gap-4">
        {PLACE_GROUPS.filter((g) => g !== SPANS).map((group) => (
          <PlaceList key={group} heading={group} places={PLACES.filter((p) => p.group === group && isListed(p, hiddenPlaces, pathname, today))} pathname={pathname} today={today} badges={badges} spans={calendar.spans} />
        ))}
      </div>

      {areas.length > 0 && (
        <section aria-labelledby="areas-h" className="group-data-[min]/rail:hidden">
          <h2 id="areas-h" className={`mx-2 mb-1 ${overline}`}>
            Areas
          </h2>
          <AreaChecks areas={areas} shown={shown} />
        </section>
      )}
      </div>

      <div className="border-t border-rule-soft px-4 pt-3 group-data-[min]/rail:px-2.5">
        <AccountMenu settingsHere={SETTINGS.here(pathname, today)} />
      </div>
    </nav>
  );
}

/**
 * With the Day, the Week and the Month, the pages the panel fetches whole ahead of a click, as the phone's bar does. A
 * mouse gives about a tenth of a second between reaching a link and pressing it, less than a page takes to come, and
 * a placeholder once drawn stays for 300ms however soon its page follows (React's throttle).
 */
const DAILY_PLACES: readonly PlaceId[] = ["inbox", "due", "notes"];

function PlaceList({
  heading,
  places,
  pathname,
  today,
  badges,
  spans,
  segmented = false,
}: {
  heading: string;
  /** Side by side on one track, as a switch: the calendar's four spans. Folded to icons, the panel stacks them like the rest. */
  segmented?: boolean;
  places: Place[];
  pathname: string;
  today: LocalDate;
  badges: NavBadges;
  spans: Record<Span, string> | null;
}) {
  const id = useId();
  const hrefOf = usePlaceHref();
  return (
    <div>
      <h2 id={id} className={segmented ? "sr-only" : `mx-2 mb-1 group-data-[min]/rail:sr-only ${overline}`}>
        {heading}
      </h2>
      <ul aria-labelledby={id} className={segmented ? "grid grid-cols-4 rounded-[10px] bg-press p-0.5 group-data-[min]/rail:grid-cols-1 group-data-[min]/rail:gap-0.5 group-data-[min]/rail:bg-transparent group-data-[min]/rail:p-0" : "grid gap-px"}>
        {places.map((p) => {
          const here = p.here(pathname, today);
          const badge = badgeFor(p.id, badges);
          return (
            <li key={p.id}>
              <WarmLink
                href={p.span && spans ? spans[p.span.is] : hrefOf(p.href)}
                near={p.span ? p.span.is !== "year" : DAILY_PLACES.includes(p.id)}
                title={navTitle(p)}
                aria-keyshortcuts={p.span && spans ? p.span.key : undefined}
                aria-current={here ? "page" : undefined}
                aria-describedby={badge ? `${id}-${p.id}` : undefined}
                className={segmented ? `segment press flex! w-full justify-center px-0! py-1 text-[12.5px] pointer-coarse:min-h-11 group-data-[min]/rail:py-2` : `${here ? current : quiet} relative pointer-coarse:min-h-11 group-data-[min]/rail:justify-center`}
                data-on={segmented && here ? "" : undefined}
              >
                {segmented && here && <span aria-hidden="true" className="segment-thumb" />}
                <span className={segmented ? "hidden group-data-[min]/rail:block" : "contents"}>{ICONS[p.id]}</span>
                <span className="group-data-[min]/rail:sr-only">{navName(p)}</span>
                {badge && (
                  <Badge n={badge.n} className="ml-auto group-data-[min]/rail:absolute group-data-[min]/rail:top-0 group-data-[min]/rail:right-0 group-data-[min]/rail:ml-0 group-data-[min]/rail:px-1 group-data-[min]/rail:text-[10px] group-data-[min]/rail:leading-4" />
                )}
              </WarmLink>
              {badge && (
                <span id={`${id}-${p.id}`} className="sr-only">
                  {badge.word}
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Beside Create: it opens the palette, which searches and jumps. */
function SearchField() {
  const openPalette = useOpenPalette();
  const mac = useIsMac();
  return (
    <button
      type="button"
      onClick={openPalette}
      aria-keyshortcuts={mac ? "Meta+K" : "Control+K"}
      title={`Search or go to a page ( ${mac ? "⌘K" : "Ctrl K"} )`}
      className="press grid size-10 flex-none place-items-center rounded-lg bg-press text-ink-2 hover:text-ink pointer-coarse:size-11 group-data-[min]/rail:w-full [&>svg]:size-4.5"
    >
      <SearchIcon />
      <span className="sr-only">Search or go to…</span>
    </button>
  );
}

/**
 * The reader's areas, each with a tick that shows or hides it in every view on this device, and how
 * many items it has open today. Set smaller and lighter than the places, since it is a lens on them
 * rather than a place of its own. An address that names one area (`?area=`) still shows that area alone.
 * Each row's More button, or a right-click on the row, opens its quick menu: colour, name, and only this.
 */
function AreaChecks({ areas, shown, roomy = false }: { areas: NavArea[]; shown: ShownAreas; roomy?: boolean }) {
  const [menu, setMenu] = useState<{ id: string; at: Box; opening: number } | null>(null);
  // Each opening is a menu of its own: opened again the moment it closed, the old one would come back with its message
  // and with focus on the first swatch.
  const openings = useRef(0);
  const [renaming, setRenaming] = useState<string | null>(null);
  // A colour picked in the menu, drawn until the page's own areas say it.
  const [picked, setPicked] = useState<{ areas: NavArea[]; colors: Record<string, AreaColor | null> }>({ areas, colors: {} });
  if (picked.areas !== areas) setPicked({ areas, colors: {} });
  const list = useRef<HTMLUListElement>(null);
  const more = (id: string) => list.current?.querySelector<HTMLButtonElement>(`[data-area-more="${id}"]`);
  const colorOf = (a: NavArea) => (a.id in picked.colors ? picked.colors[a.id] : a.color);
  const ids = areas.map((a) => a.id);
  const open = menu && areas.find((a) => a.id === menu.id);

  function openMenu(id: string, from: Element) {
    const r = from.getBoundingClientRect();
    openings.current += 1;
    setMenu({ id, at: { left: r.left, top: r.top, width: r.width, height: r.height }, opening: openings.current });
  }

  function focusMore(id: string) {
    window.setTimeout(() => more(id)?.focus(), 0);
  }

  return (
    <>
      <ul ref={list} className={roomy ? "px-2" : "grid gap-px"}>
        {areas.map((a) => {
          const on = !shown.hidden.includes(a.id);
          const color = colorOf(a);
          return (
            <li
              key={a.id}
              data-area-row
              className="group/area flex items-center rounded-md hover:bg-hover"
              onContextMenu={(e) => {
                if ((e.target as HTMLElement).closest("input[type=text], input:not([type])")) return;
                e.preventDefault();
                openMenu(a.id, e.currentTarget);
              }}
            >
              {renaming === a.id ? (
                <Suspense fallback={<span className="min-h-8 flex-1 px-2 text-[13px]">{a.name}</span>}>
                  <AreaRename
                    id={a.id}
                    name={a.name}
                    onDone={(refocus) => {
                      setRenaming(null);
                      if (refocus) focusMore(a.id);
                    }}
                  />
                </Suspense>
              ) : (
                <label
                  title={on ? `Hide ${a.name} in every view` : `Show ${a.name} in every view`}
                  className={`flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 rounded-md active:bg-press ${roomy ? "min-h-12 px-3 text-[15px]" : "px-2 py-1 text-[13px] pointer-coarse:min-h-11"} ${on ? "text-ink" : "text-ink-2"}`}
                >
                  <input type="checkbox" checked={on} onChange={() => shown.toggle(a.id)} className="peer sr-only" />
                  {/* The box is the area's colour, as its blocks are; an area with none is drawn in ink. Ticked is filled, unticked is hollow. */}
                  <span
                    aria-hidden="true"
                    data-area-color={color ?? undefined}
                    className="inline-flex size-4 flex-none items-center justify-center rounded-[4px] border-[1.5px] text-sheet peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent"
                    style={{ borderColor: color ? `var(--area-${color})` : "var(--ink-2)", backgroundColor: on ? (color ? `var(--area-${color})` : "var(--ink-2)") : "transparent" }}
                  >
                    {on && (
                      <svg viewBox="0 0 12 12" width={12} height={12} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                        <path d="M2.5 6.2l2.4 2.4 4.6-5" />
                      </svg>
                    )}
                  </span>
                  <span className="min-w-0 flex-1 truncate">{a.name}</span>
                  {a.open > 0 && (
                    <span className="flex-none text-xs text-ink-3 tabular" title={`${a.open} open today`}>
                      <span aria-hidden="true">{a.open}</span>
                      <span className="sr-only">, {a.open} open today</span>
                    </span>
                  )}
                </label>
              )}
              {/* Drawn on hover or focus under a mouse, always under a finger; its room is kept either way. */}
              <button
                type="button"
                data-area-more={a.id}
                aria-haspopup="dialog"
                aria-expanded={menu?.id === a.id}
                aria-label={`More for ${a.name}`}
                title="Colour, rename and more"
                onClick={(e) => openMenu(a.id, e.currentTarget)}
                className={`grid flex-none place-items-center rounded-md text-ink-2 opacity-0 group-hover/area:opacity-100 focus-visible:opacity-100 hover:text-ink active:bg-press aria-expanded:bg-press aria-expanded:opacity-100 pointer-coarse:size-11 pointer-coarse:opacity-100 ${roomy ? "size-11 opacity-100" : "size-6"}`}
              >
                <svg viewBox="0 0 16 16" width={16} height={16} aria-hidden="true" fill="currentColor">
                  <circle cx="8" cy="3.5" r="1.3" />
                  <circle cx="8" cy="8" r="1.3" />
                  <circle cx="8" cy="12.5" r="1.3" />
                </svg>
              </button>
            </li>
          );
        })}
      </ul>
      {menu && open && (
        <Suspense fallback={null}>
          <AreaMenu
            key={menu.opening}
            id={open.id}
            name={open.name}
            color={colorOf(open)}
            at={menu.at}
            only={isOnlyShown(ids, shown.hidden, open.id)}
            onPicked={(color) => setPicked((now) => ({ areas: now.areas, colors: { ...now.colors, [open.id]: color } }))}
            onRename={() => {
              setMenu(null);
              setRenaming(open.id);
            }}
            onOnly={() => {
              shown.set(isOnlyShown(ids, shown.hidden, open.id) ? [] : onlyShown(ids, open.id));
              setMenu(null);
              focusMore(open.id);
            }}
            onClosed={(refocus) => {
              setMenu(null);
              if (refocus) more(open.id)?.focus();
            }}
          />
        </Suspense>
      )}
    </>
  );
}

/**
 * Create, at the head of the panel: it opens capture, the way everything is made here. Where the
 * page has a capture field it goes there, as C does; anywhere else the palette captures.
 */
/** Goes to the page's capture field, or opens the palette's capture where a page has none. */
function useCreate(): () => void {
  const openPalette = useOpenPalette();
  return () => {
    const field = document.getElementById("capture");
    if (!field) return openPalette();
    // The field is at the page's head. Left to scroll there itself, a browser can stop with it under the sticky header.
    // A phone's own card (`composer`) is over the page wherever it is scrolled to, so it needs no scroll at all.
    const phone = window.matchMedia("(max-width: 759.98px)").matches;
    if (phone && !field.closest(".composer")) window.scrollTo(0, 0);
    field.focus({ preventScroll: phone });
  };
}

/** Pages with a capture of their own (the browser-test pages bring theirs). The rest get the app's, so Create does one thing everywhere. */
const OWN_CAPTURE = /^\/(dev\/|today|day\/|week|month|inbox|lists)/;

/** Pages a person writes or sets things up on: the phone's Create button would only lie over them. */
const NO_CREATE = /^\/(notes\/|settings|timetable)/;

/** The phone's Create: a round button in reach of the thumb, at the end of the dock, so it never lies on the page's own words. */
function PhoneCreate({ pathname }: { pathname: string }) {
  const create = useCreate();
  if (NO_CREATE.test(pathname)) return null;
  return (
    <button
      type="button"
      onClick={create}
      aria-label="Create"
      className="press fixed right-3 bottom-(--dock-b) z-30 [view-transition-name:phone-create] grid size-15 place-items-center rounded-full bg-ink text-paper shadow-float active:opacity-80 rail:hidden"
    >
      <svg viewBox="0 0 16 16" width={24} height={24} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round">
        <path d="M8 3v10M3 8h10" />
      </svg>
    </button>
  );
}

function CreateButton() {
  const create = useCreate();
  return (
    <button
      type="button"
      onClick={create}
      aria-keyshortcuts={CAPTURE_KEY}
      title={`Create: capture a task, an event or a note ( ${CAPTURE_KEY.toUpperCase()} )`}
      className="press flex h-10 w-full items-center gap-2 rounded-lg bg-ink pr-1.5 pl-3 font-medium text-paper hover:opacity-90 active:opacity-80 pointer-coarse:min-h-11 group-data-[min]/rail:justify-center group-data-[min]/rail:px-0"
    >
      <svg viewBox="0 0 16 16" width={16} height={16} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round">
        <path d="M8 3v10M3 8h10" />
      </svg>
      <span className="flex-1 text-left group-data-[min]/rail:sr-only">Create</span>
      <kbd aria-hidden="true" className="flex-none rounded border border-paper/40 px-1.5 font-sans text-[10.5px] leading-4 font-semibold group-data-[min]/rail:hidden">
        {CAPTURE_KEY.toUpperCase()}
      </kbd>
    </button>
  );
}

const menuRow = `${quiet} w-full pointer-coarse:min-h-11`;

/**
 * Settings, the theme, the legal pages and signing out, behind one row at the foot of the rail.
 * A native popover: Escape and a click outside close it, and focus goes back to the row.
 */
function AccountMenu({ settingsHere }: { settingsHere: boolean }) {
  const id = useId();
  const menu = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const close = () => menu.current?.hidePopover();

  useEffect(() => {
    menu.current?.hidePopover();
  }, [pathname]);

  return (
    <div className="mt-auto">
      <button type="button" popoverTarget={id} aria-expanded={open} className={`${settingsHere ? current : quiet} w-full pointer-coarse:min-h-11 group-data-[min]/rail:justify-center`}>
        <SettingsIcon />
        <span className="flex-1 text-left group-data-[min]/rail:sr-only">Account</span>
        <svg viewBox="0 0 12 12" width={12} height={12} aria-hidden="true" className="flex-none text-ink-3 group-data-[min]/rail:hidden" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 7.5L6 4.5l3 3" />
        </svg>
      </button>
      <div
        ref={menu}
        id={id}
        popover="auto"
        role="group"
        aria-label="Account"
        onToggle={(e) => {
          setOpen(e.newState === "open");
          if (e.newState === "open") menu.current?.querySelector<HTMLElement>("a, button")?.focus();
        }}
        className={styles.menu}
      >
        <Link href={SETTINGS.href} title={SETTINGS.hint} aria-current={settingsHere ? "page" : undefined} onClick={close} className={menuRow}>
          <SettingsIcon />
          <span>{SETTINGS.label}</span>
        </Link>
        <ThemeToggle className={menuRow} />
        <SignOut className={menuRow} />
        <p className="mt-1 flex gap-3 border-t border-rule-soft px-2 pt-2 pb-1 text-xs text-ink-3">
          <Link href="/privacy" onClick={close} className="inline-flex items-center underline-offset-2 hover:underline pointer-coarse:min-h-11">
            Privacy
          </Link>
          <Link href="/terms" onClick={close} className="inline-flex items-center underline-offset-2 hover:underline pointer-coarse:min-h-11">
            Terms
          </Link>
        </p>
      </div>
    </div>
  );
}

function Wordmark() {
  return (
    <div className="flex items-center gap-2.5 rail:px-2 group-data-[min]/rail:justify-center group-data-[min]/rail:px-0">
      <BrandMark />
      <span className="group-data-[min]/rail:sr-only font-display text-xl leading-none font-semibold tracking-[-0.01em] rail:text-[22px]">Axiis</span>
    </div>
  );
}

function SignOut({ className }: { className: string }) {
  return (
    // The worker ends this device's reminders as it sees the form go; without the mark nothing turns them on again.
    <form action="/auth/signout" method="post" onSubmit={() => writeMark(null)}>
      <button type="submit" className={className}>
        <SignOutIcon />
        <span>Sign out</span>
      </button>
    </form>
  );
}

/**
 * A phone's top line. A page's own title starts in it, with the palette (how a phone searches and jumps) at its end, so
 * the line is clear until that title has scrolled out of it; then it is glass, and holds the title in a smaller size. The Day and the Week
 * bring that small title themselves (title-bar.tsx).
 */
/** A page's large title starts level with the line, so it counts as gone once its foot is this near the top. */
const TITLE_GONE_PX = 24;

/**
 * The phone's switch between the Day, the Week, the Month and the Year, as the side panel has it on a wider screen. It
 * lives in the header, which outlasts the page, so its thumb slides to a span as it is tapped while the page zooms under it.
 */
function PhoneSpans({ spans, at }: { spans: Record<Span, string>; at: Span }) {
  const places = PLACES.filter((p) => p.span);
  const [heading, setHeading] = useState<Span | null>(null);
  const [was, setWas] = useState(at);
  if (at !== was) {
    setWas(at);
    setHeading(null);
  }
  const shown = heading ?? at;
  return (
    <nav aria-label="Calendar view" className="segmented pointer-events-auto relative isolate flex! min-w-0 flex-1! gap-0!">
      <span aria-hidden="true" className="span-thumb" style={{ translate: `${places.findIndex((p) => p.span!.is === shown) * 100}% 0` }} />
      {places.map((p) => {
        const span = p.span!.is;
        return (
          <Link
            key={p.id}
            href={spans[span]}
            // The Year reads twelve months, so it alone is fetched when asked for.
            prefetch={span === "year" ? undefined : true}
            aria-current={span === at ? "page" : undefined}
            data-on={span === shown ? "" : undefined}
            onClick={(e) => {
              if (!e.metaKey && !e.ctrlKey && !e.shiftKey) setHeading(span);
            }}
            className="segment tap-y h-8 flex-1 justify-center px-0! text-[13px]"
          >
            {navName(p)}
          </Link>
        );
      })}
    </nav>
  );
}

function PhoneHeader({ pathname, today }: { pathname: string; today: LocalDate }) {
  const openPalette = useOpenPalette();
  const { view, spans } = useCalendarLinks(today, true);
  const [moved, setMoved] = useState(false);
  const [title, setTitle] = useState("");

  useEffect(() => {
    function look() {
      const heading = document.querySelector<HTMLElement>("#main h1");
      // A page whose large title is in its own content turns the line to glass only as that title leaves it, and
      // shows the small title in the same moment, so the line is never an empty bar over a half-hidden heading.
      if (heading && !document.querySelector(".title-bar")) {
        const gone = heading.getBoundingClientRect().bottom < TITLE_GONE_PX;
        setMoved(gone);
        setTitle(gone ? heading.innerText.replace(/\s+/g, " ").trim() : "");
        return;
      }
      setMoved(window.scrollY > 4);
      setTitle("");
    }
    look();
    window.addEventListener("scroll", look, { passive: true });
    return () => window.removeEventListener("scroll", look);
  }, [pathname]);

  return (
    <header
      data-clear={moved || spans ? undefined : ""}
      data-spans={spans ? "" : undefined}
      className={`phone-header glass pointer-events-none sticky top-0 z-30 [view-transition-name:phone-head] flex items-center gap-3 px-4 rail:hidden ${spans ? "h-11" : "h-12 border-b border-rule-soft"}`}
    >
      {spans && view.span ? (
        <PhoneSpans spans={spans} at={view.span} />
      ) : (
        <span aria-hidden="true" className={`min-w-0 flex-1 truncate font-display text-[17px] leading-tight font-medium transition-opacity duration-200 ${title ? "" : "opacity-0"}`}>
          {title}
        </span>
      )}
      {/* The Search page is a search already. */}
      {pathname !== "/search" && (
        <button
          type="button"
          onClick={openPalette}
          className="press pointer-events-auto -mr-2 inline-flex size-11 flex-none items-center justify-center rounded-full text-ink hover:bg-hover active:bg-press"
        >
          <SearchIcon />
          <span className="sr-only">Search or go to</span>
        </button>
      )}
    </header>
  );
}

const tab =
  "press relative flex h-full flex-1 flex-col items-center justify-center gap-1 text-[11px] leading-none font-medium [&>svg]:size-6";
// Ink 2, not ink 3: the bar is see-through, so whatever scrolls under it darkens or lightens the ground. Ink 3 falls
// under 4.5:1 when a dark block sits beneath (axe caught it at 375px); ink 2 holds over anything.
const tabQuiet = `${tab} text-ink-2 hover:text-ink active:text-ink`;
/** On a phone the current tab is full ink, semibold, with its icon filled in and the dock's thumb under it, so the state is never colour alone. */
const tabHere = `${tab} text-ink font-semibold [&>svg]:fill-current [&>svg]:[fill-opacity:0.2]`;

/** What the More sheet holds: every place that is not a tab, the ones off the side panel too, most used first. */
const SHEET_PLACES: PlaceId[] = ["lists", "timetable", "goals", "countdowns", "review", "done", "tags", "search", "settings"];

const NEAR_PLACES: PlaceId[] = ["lists", "timetable", "goals"];

const sheetRow = "min-h-12 px-3 text-[15px]";

/** How long a phone's app is out of sight before it looks again on coming back. */
const AWAY_MS = 60 * 1000;

/**
 * Coming back to the app on a phone reads the page and the tabs again, so neither a change made elsewhere nor a new day
 * waits for a tap. Not offline, where a refresh would load the page anew and lose what was typed, nor on a note, whose
 * editor saves by itself and would be redrawn mid-word.
 */
function useFreshOnReturn(pathname: string) {
  const router = useRouter();
  useEffect(() => {
    let left: number | null = null;
    function look() {
      if (document.visibilityState === "hidden") {
        left = Date.now();
        return;
      }
      const away = left !== null && Date.now() - left >= AWAY_MS;
      left = null;
      const phone = window.matchMedia("(max-width: 759.98px)").matches;
      if (away && phone && navigator.onLine && !pathname.startsWith("/notes/")) router.refresh();
    }
    document.addEventListener("visibilitychange", look);
    return () => document.removeEventListener("visibilitychange", look);
  }, [router, pathname]);
}

/**
 * The phone's places: four tabs a thumb reaches, and More, a sheet with the rest. The dock floats over the foot of the
 * page as frosted glass, with Create beside it; the page leaves room for it (see the (app) layout).
 *
 * The four tabs are fetched whole while the dock is on screen, and again after any change, so a tap shows the page and
 * not its skeleton. Only these links do it: a note keeps being fetched fresh, since its editor saves without a refresh.
 */
function PhoneBar({ pathname, today, areas, badges, shown, hiddenPlaces }: { pathname: string; today: LocalDate; areas: NavArea[]; badges: NavBadges; shown: ShownAreas; hiddenPlaces: readonly PlaceId[] }) {
  const tabId = useId();
  const calendar = useCalendarLinks(today, true);
  const sheet = useRef<HTMLDialogElement>(null);
  const hrefOf = usePlaceHref();
  const button = useRef<HTMLButtonElement>(null);
  const tabs = PLACES.filter((p) => p.tab);
  const rest = SHEET_PLACES.map(place).filter((p) => isListed(p, hiddenPlaces, pathname, today));
  const moreHere = rest.some((p) => p.here(pathname, today));
  const close = () => sheet.current?.close();

  // The thumb goes to a tab as it is tapped, not once its page is here.
  const [heading, setHeading] = useState<number | null>(null);
  const [was, setWas] = useState(pathname);
  if (pathname !== was) {
    setWas(pathname);
    setHeading(null);
  }
  // The calendar is one tab whatever span it shows, and it opens on the one it was left on.
  const span = calendar.view.span;
  const [lastSpan, setLastSpan] = useState<Span>("day");
  if (span && span !== lastSpan) setLastSpan(span);
  const hereOn = (p: Place) => (p.span ? span !== null : p.here(pathname, today));
  const thumbAt = heading ?? (moreHere ? tabs.length : tabs.findIndex(hereOn));

  const openGuide = useOpenGuide();
  useSheetDrag(sheet, close);
  useFreshOnReturn(pathname);

  // A link in the sheet to another page leaves the sheet open until that page is drawn, then shuts it at once
  // as the page changes: the change of page carries it down (globals.css), so it is never seen half-closed twice.
  useLayoutEffect(() => {
    const open = sheet.current;
    if (!open?.open) return;
    open.dataset.instant = "";
    open.close();
  }, [pathname]);

  return (
    <nav
      aria-label="Primary"
      className={`glass-dock fixed bottom-(--dock-b) left-3 z-30 [view-transition-name:phone-dock] h-15 rounded-full rail:hidden ${NO_CREATE.test(pathname) ? "right-3" : "right-20"}`}
    >
      <ul className="relative flex h-full p-1">
        <li aria-hidden="true" className="contents">
          <span className="dock-thumb" data-off={thumbAt < 0 || undefined} style={{ translate: `${Math.max(thumbAt, 0) * 100}% 0` }} />
        </li>
        {tabs.map((p, i) => {
          const here = hereOn(p);
          const badge = badgeFor(p.id, badges);
          const href = hrefOf(p.span ? PLACES.find((q) => q.span?.is === lastSpan)!.href : p.href);
          return (
            <li key={p.id} className="flex flex-1">
              <Link
                href={href}
                prefetch
                aria-current={here ? "page" : undefined}
                aria-describedby={badge ? `${tabId}-${p.id}` : undefined}
                onClick={(e) => {
                  // The tab of the page on screen goes back to its top, as every iPhone app's does; the calendar's, from
                  // another day, goes back to today first.
                  if (e.metaKey || e.ctrlKey || e.shiftKey) return;
                  if (!here) return setHeading(i);
                  if (new URL(e.currentTarget.href).pathname !== pathname) return;
                  if (window.scrollY === 0) return;
                  e.preventDefault();
                  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
                  window.scrollTo({ top: 0, behavior: still ? "auto" : "smooth" });
                }}
                className={here ? tabHere : tabQuiet}
              >
                {p.span ? <MonthIcon /> : ICONS[p.id]}
                {p.span ? "Calendar" : navName(p)}
                {badge && <Badge n={badge.n} dock />}
              </Link>
              {badge && (
                <span id={`${tabId}-${p.id}`} className="sr-only">
                  {badge.word}
                </span>
              )}
            </li>
          );
        })}
        <li className="flex flex-1">
          <button
            ref={button}
            type="button"
            aria-haspopup="dialog"
            aria-controls="more-sheet"
            onClick={() => {
              if (!sheet.current) return;
              delete sheet.current.dataset.instant;
              sheet.current.showModal();
            }}
            className={moreHere ? `${tabHere} [&>svg]:[fill-opacity:1]!` : tabQuiet}
          >
            <MoreIcon />
            More
          </button>
        </li>
      </ul>

      <dialog
        ref={sheet}
        id="more-sheet"
        aria-label="More"
        onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}
        onClose={() => button.current?.focus()}
        // Its own layer when a page change catches it closing, so it drops away instead of zooming with the page.
        className={`${styles.sheet} [view-transition-name:more-sheet]`}
      >
        <div className="mx-auto mt-2 mb-1 h-1 w-9 rounded-full bg-rule" aria-hidden="true" />
        {/* The pages come first, all in one look: nothing to scroll past on the way to one. */}
        <ul aria-label="Pages" className="grid grid-cols-3 gap-1 px-3 pt-1">
          {rest.map((p) => (
            <SheetPlace
              key={p.id}
              place={p}
              here={p.here(pathname, today)}
              // Only the page already on screen closes it here; any other closes as it arrives.
              onGo={p.here(pathname, today) ? close : undefined}
            />
          ))}
        </ul>
        {areas.length > 0 && (
          <div className="mt-3 border-t border-rule-soft pt-3">
            <h2 className={`mx-5 mb-1 ${overline}`}>Areas</h2>
            <AreaChecks areas={areas} shown={shown} roomy />
          </div>
        )}
        <SheetSection heading="Account">
          <li>
            <button
              type="button"
              aria-haspopup="dialog"
              onClick={() => {
                close();
                openGuide();
              }}
              className={`${quiet} ${sheetRow} w-full text-left`}
            >
              <GuideIcon />
              Guide
            </button>
          </li>
          <li>
            <ThemeToggle className={`${quiet} ${sheetRow} w-full`} />
          </li>
          <li>
            <SignOut className={`${quiet} ${sheetRow} w-full`} />
          </li>
        </SheetSection>
        <p className="flex gap-4 px-5 pt-1 pb-5 text-xs text-ink-3">
          <Link href="/privacy" className="inline-flex min-h-11 items-center underline-offset-2 hover:underline">
            Privacy
          </Link>
          <Link href="/terms" className="inline-flex min-h-11 items-center underline-offset-2 hover:underline">
            Terms
          </Link>
        </p>
      </dialog>
    </nav>
  );
}

function SheetSection({ heading, children }: { heading: string; children: ReactNode }) {
  const id = useId();
  return (
    <div className="mt-3 border-t border-rule-soft pt-3">
      <h2 id={id} className={`mx-5 mb-1 ${overline}`}>
        {heading}
      </h2>
      <ul aria-labelledby={id} className="px-2">
        {children}
      </ul>
    </div>
  );
}

/** A place in the More sheet: its icon over its name, a tile a thumb cannot miss. */
function SheetPlace({ place, here, onGo }: { place: Place; here: boolean; onGo?: () => void }) {
  const hrefOf = usePlaceHref();
  return (
    <li>
      <WarmLink
        href={hrefOf(place.href)}
        // A touch gives no hover to fetch ahead on, so the most used are fetched whole as the sheet opens: tapped, they
        // arrive drawn rather than as an outline.
        near={NEAR_PLACES.includes(place.id)}
        aria-current={here ? "page" : undefined}
        onClick={onGo}
        className={`flex h-15 flex-col items-center justify-center gap-1.5 rounded-lg text-[13px] leading-none ${
          here ? "bg-press font-semibold text-ink" : "font-medium text-ink-2 active:bg-press"
        }`}
      >
        {ICONS[place.id]}
        {navName(place)}
      </WarmLink>
    </li>
  );
}
