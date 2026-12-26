import type { LocalDate } from "@/domain/item";
import { COUNTDOWNS_PATH } from "@/features/countdowns/model";
import { DONE_PATH } from "@/features/done/model";
import { DUE_PATH } from "@/features/due/model";
import { GOALS_PATH } from "@/features/goals/model";
import { LISTS_PATH } from "@/features/lists/model";
import { MONTH_PATH } from "@/features/month/model";
import { REVIEW_PATH } from "@/features/review/model";
import { TAGS_PATH } from "@/features/tags/model";
import { YEAR_PATH } from "@/features/year/model";

/** The side panel's headings, in the order they stand (ADR-0004). */
export const PLACE_GROUPS = ["Calendar", "Tasks", "Library"] as const;
export type PlaceGroup = (typeof PLACE_GROUPS)[number];

export type PlaceId = "today" | "week" | "month" | "year" | "due" | "countdowns" | "inbox" | "lists" | "goals" | "notes" | "tags" | "timetable" | "done" | "review" | "search" | "settings";

/**
 * Every page a person can go to, for the side panel, the phone bar, the palette and the G-then-letter keys.
 * `group` puts a place under a panel heading; Search and Settings have none, because the panel reaches
 * them through its search field and its account menu. `tab` makes it one of the phone's four tabs: the calendar is
 * one of them, opened at Today, since its spans are switched in the phone's header.
 */
export type Place = {
  id: PlaceId;
  label: string;
  /**
   * The name in the side panel and the phone bar, where it differs. The calendar places are the
   * only switch between the day, the week, the month and the year there, so Today is called Day: from a
   * calendar view it opens the day that view is about, not always today.
   */
  navLabel?: string;
  /** The calendar span this place shows, and the key that switches to it from another calendar view. */
  span?: { is: "day" | "week" | "month" | "year"; key: string };
  href: string;
  /** What the place holds, in a few plain words: the panel's tooltip, the More sheet's second line, the palette's aside. */
  hint: string;
  group: PlaceGroup | null;
  tab: boolean;
  /** The key after G that goes here. */
  go: string | null;
  /** A second key after G that also goes here, not shown in the legends. */
  goAlias?: string;
  /** Other words the palette matches it by. */
  also: readonly string[];
  here: (path: string, today: LocalDate) => boolean;
};

const under = (root: string) => (path: string) => path === root || path.startsWith(`${root}/`);
const at = (root: string) => (path: string) => path === root;

export const PLACES: readonly Place[] = [
  {
    id: "today",
    label: "Today",
    navLabel: "Day",
    span: { is: "day", key: "d" },
    href: "/today",
    hint: "Your day, hour by hour",
    group: "Calendar",
    tab: true,
    go: "t",
    also: ["day", "grid", "agenda"],
    // Any single day is the day view Today opens, so the panel keeps it marked while you step through days.
    here: (p) => p === "/today" || p.startsWith("/day/"),
  },
  {
    id: "week",
    label: "Week",
    span: { is: "week", key: "w" },
    href: "/week",
    hint: "Seven days side by side",
    group: "Calendar",
    tab: false,
    go: "w",
    also: ["planner"],
    here: under("/week"),
  },
  {
    id: "month",
    label: "Month",
    span: { is: "month", key: "m" },
    href: MONTH_PATH,
    hint: "The whole month at a glance",
    group: "Calendar",
    tab: false,
    go: "m",
    also: ["calendar"],
    here: under(MONTH_PATH),
  },
  {
    id: "year",
    label: "Year",
    span: { is: "year", key: "y" },
    href: YEAR_PATH,
    hint: "Twelve months, how full each day is",
    group: "Calendar",
    tab: false,
    go: "y",
    also: ["annual", "twelve months"],
    here: at(YEAR_PATH),
  },
  {
    id: "inbox",
    label: "Inbox",
    href: "/inbox",
    hint: "Captured, with no day yet",
    group: "Tasks",
    tab: true,
    go: "i",
    also: ["unscheduled", "waiting"],
    here: at("/inbox"),
  },
  {
    id: "due",
    label: "Due",
    href: DUE_PATH,
    hint: "Deadlines, soonest first",
    group: "Tasks",
    tab: true,
    go: "d",
    also: ["deadlines", "deadline", "overdue"],
    here: at(DUE_PATH),
  },
  {
    id: "done",
    label: "Done",
    href: DONE_PATH,
    hint: "What you finished, by day",
    group: "Tasks",
    tab: false,
    go: "f",
    also: ["completed", "history", "log"],
    here: at(DONE_PATH),
  },
  { id: "lists", label: "Lists", href: LISTS_PATH, hint: "Checklists and how far along each is", group: "Library", tab: false, go: "l", also: ["checklists"], here: at(LISTS_PATH) },
  { id: "goals", label: "Goals", href: GOALS_PATH, hint: "Bigger things, and what feeds them", group: "Library", tab: false, go: "o", also: [], here: under(GOALS_PATH) },
  { id: "notes", label: "Notes", href: "/notes", hint: "Writing", group: "Library", tab: true, go: "n", also: [], here: under("/notes") },
  {
    id: "tags",
    label: "Tags",
    href: TAGS_PATH,
    hint: "Everything by tag",
    group: "Library",
    tab: false,
    // H for hash. # still works where it is a plain key; on layouts that need AltGr for it, it never could.
    go: "h",
    goAlias: "#",
    also: ["labels"],
    here: under(TAGS_PATH),
  },
  // Kept off the panel like the review: Today's strip links to it, and the palette and G C reach it.
  {
    id: "countdowns",
    label: "Countdowns",
    href: COUNTDOWNS_PATH,
    hint: "Days left to what you pinned",
    group: null,
    tab: false,
    go: "c",
    also: ["pinned", "exam", "trip"],
    here: at(COUNTDOWNS_PATH),
  },
  {
    id: "timetable",
    label: "Timetable",
    href: "/timetable",
    hint: "Classes for the whole term",
    group: "Library",
    tab: false,
    go: null,
    also: ["term", "school", "lessons"],
    here: under("/timetable"),
  },
  // Kept off the panel: the Week links to it quietly, and the palette and G R reach it.
  {
    id: "review",
    label: "Weekly review",
    href: REVIEW_PATH,
    hint: "Look back, tidy up, plan the week",
    group: null,
    tab: false,
    go: "r",
    also: ["review", "weekly", "plan the week", "left over"],
    here: at(REVIEW_PATH),
  },
  { id: "search", label: "Search", href: "/search", hint: "Find any task or note", group: null, tab: false, go: "s", also: ["find"], here: at("/search") },
  {
    id: "settings",
    label: "Settings",
    href: "/settings",
    hint: "Areas, tags, display and your data",
    group: null,
    tab: false,
    go: ",",
    also: ["account", "areas", "export", "trash", "restore"],
    // Recently deleted is reached from Settings and leads back there, so it counts as part of it.
    here: (p) => under("/settings")(p) || p === "/trash",
  },
];

export function place(id: PlaceId): Place {
  return PLACES.find((p) => p.id === id)!;
}

/** The pages Settings can leave out of the menus, as the More sheet orders them. The phone's tabs, Search and Settings always stay. */
export const HIDEABLE_PLACES = ["lists", "timetable", "goals", "countdowns", "review", "done", "tags"] as const satisfies readonly PlaceId[];

/** The hidden pages the cookie names, anything else dropped. */
export function readHiddenPlaces(value: string | undefined): PlaceId[] {
  const named = (value ?? "").split(".");
  return HIDEABLE_PLACES.filter((id) => named.includes(id));
}

/** Whether a menu lists a page: it is not hidden, or it is the one on screen, so the menu still says where you are. */
export const isListed = (p: Place, hidden: readonly PlaceId[], path: string, today: LocalDate): boolean => !hidden.includes(p.id) || p.here(path, today);
