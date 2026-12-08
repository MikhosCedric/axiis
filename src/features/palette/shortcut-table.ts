// The shortcut table the Guide and the Help page draw, and the words for its keys. Apart from `shortcuts.ts`,
// which the shell loads for its key handling, so that no page loads the table before the Guide opens.
import { SNAP_MINUTES } from "@/features/score/snap";
import { AREA_KEY, AREA_KEYS_MAX, CAPTURE_KEY, GO_KEY, GO_PLACES, HELP_KEY, PALETTE_KEY, type Chord } from "./shortcuts";

/** The code that answers a shortcut. The table's test asks each one whether it really does. */
export type Handler =
  | "global"
  | "dialog"
  | "go"
  | "area"
  | "day-nav"
  | "span"
  | "capture"
  | "grid-item"
  | "grid-slot"
  | "month-grid"
  | "inbox"
  | "row"
  | "menu"
  | "undo"
  | "inline-edit"
  | "confirm-delete"
  | "note-editor"
  | "link-picker"
  | "review";

/** `then` makes the shortcut a sequence: press the chord, then this key. */
export type Shortcut = { chords: Chord[]; then?: Chord; does: string; handler: Handler };
export type ShortcutGroup = { where: string; shortcuts: Shortcut[] };

const k = (key: string, extra: Omit<Chord, "key"> = {}): Chord => ({ key, ...extra });

export const SHORTCUTS: ShortcutGroup[] = [
  {
    where: "Anywhere",
    shortcuts: [
      { chords: [k(PALETTE_KEY, { mod: true })], does: "Search, jump to a page or date, capture, act on an item, or change a display setting", handler: "global" },
      { chords: [k(HELP_KEY)], does: "Open the Guide: this page, then every shortcut", handler: "global" },
      { chords: [k("Escape")], does: "Close search or this list", handler: "dialog" },
      { chords: [k(CAPTURE_KEY)], does: "Capture: the page's capture field, or search where a page has none", handler: "capture" },
      { chords: [k("z", { mod: true })], does: "Undo the change just made, while its note shows", handler: "undo" },
    ],
  },
  {
    where: "Go to a page",
    shortcuts: GO_PLACES.map((p) => ({ chords: [k(GO_KEY)], then: k(p.key), does: `Go to ${p.label}`, handler: "go" as const })),
  },
  {
    where: "Show one area",
    shortcuts: [
      { chords: [k(AREA_KEY)], then: k("1"), does: `Show only the first area, through ${AREA_KEYS_MAX} for the ninth, in the side panel's order`, handler: "area" },
      { chords: [k(AREA_KEY)], then: k("0"), does: "Show all areas again", handler: "area" },
    ],
  },
  {
    where: "Day, Week, Month and Year",
    shortcuts: [
      { chords: [k("[")], does: "Previous day, week, month or year", handler: "day-nav" },
      { chords: [k("]")], does: "Next day, week, month or year", handler: "day-nav" },
      { chords: [k("t")], does: "Back to today, this week, this month or this year", handler: "day-nav" },
      { chords: [k("d")], does: "Show the day (on a focused item, D marks it done)", handler: "span" },
      { chords: [k("w")], does: "Show the week that holds it", handler: "span" },
      { chords: [k("m")], does: "Show the month that holds it", handler: "span" },
      { chords: [k("y")], does: "Show the year that holds it", handler: "span" },
      { chords: [k("Escape")], does: "Leave the capture field", handler: "capture" },
    ],
  },
  {
    where: "The Inbox",
    shortcuts: [
      { chords: [k("j"), k("ArrowDown")], does: "The next item", handler: "inbox" },
      { chords: [k("k"), k("ArrowUp")], does: "The item before", handler: "inbox" },
      { chords: [k("1")], does: "Plan it for today", handler: "inbox" },
      { chords: [k("2")], does: "Plan it for tomorrow", handler: "inbox" },
      { chords: [k("3")], does: "Plan it for next week", handler: "inbox" },
      { chords: [k("4")], does: "Plan it for another day", handler: "inbox" },
    ],
  },
  {
    where: "An item in focus, on any page",
    shortcuts: [
      { chords: [k("e")], does: "Rename it in place", handler: "row" },
      { chords: [k("p")], does: "Plan it: today, tomorrow, next week, a date or a time", handler: "row" },
      { chords: [k("d")], does: "Mark done or not done", handler: "row" },
      { chords: [k("Delete"), k("Backspace")], does: "Delete it, with Undo", handler: "row" },
      { chords: [k(".")], does: "More: duplicate, copy as text, set a due date, make an event or a task, move to the Inbox, open details", handler: "row" },
      { chords: [k("ContextMenu"), k("F10", { shift: true })], does: "Every action, as a menu", handler: "row" },
      { chords: [k("x")], does: "Choose it for a change to many (done, plan, due date, area, tag, copy as text, delete); Shift or Ctrl with a click chooses too, and Escape lets them go", handler: "row" },
    ],
  },
  {
    where: "A menu of actions",
    shortcuts: [
      { chords: [k("ArrowUp"), k("ArrowDown")], does: "The action before or after", handler: "menu" },
      { chords: [k("Home"), k("End")], does: "The first or last action", handler: "menu" },
      { chords: [k("Escape")], does: "Close it, back to the item", handler: "menu" },
    ],
  },
  {
    where: "A block on the Day or the Week",
    shortcuts: [
      { chords: [k("ArrowUp"), k("ArrowDown")], does: "The block before or after it that day (on an Inbox item, Up gives it a day)", handler: "grid-item" },
      { chords: [k("ArrowLeft"), k("ArrowRight")], does: "The nearest block on the day before or after", handler: "grid-item" },
      { chords: [k("Enter")], does: "Open its details", handler: "grid-item" },
      { chords: [k(" ")], does: "Show it in brief, to rename, move, finish or delete it", handler: "grid-item" },
      { chords: [k("ArrowUp", { alt: true }), k("ArrowDown", { alt: true })], does: `Move it ${SNAP_MINUTES} minutes earlier or later, or give an any-time item a time`, handler: "grid-item" },
      { chords: [k("ArrowLeft", { alt: true }), k("ArrowRight", { alt: true })], does: "Move it a day earlier or later", handler: "grid-item" },
      { chords: [k("ArrowUp", { shift: true }), k("ArrowDown", { shift: true })], does: `Make it ${SNAP_MINUTES} minutes shorter or longer`, handler: "grid-item" },
      { chords: [k("Home", { alt: true })], does: "Take its time away: that day, at any time", handler: "grid-item" },
    ],
  },
  {
    where: "An empty slot on the Day or the Week",
    shortcuts: [
      { chords: [k("ArrowUp"), k("ArrowDown")], does: "Half an hour earlier or later; with Shift, a quarter", handler: "grid-slot" },
      { chords: [k("ArrowLeft"), k("ArrowRight")], does: "The same time on the day before or after", handler: "grid-slot" },
      { chords: [k("Enter")], does: "Add an item there", handler: "grid-slot" },
    ],
  },
  {
    where: "A day on the Month",
    shortcuts: [
      { chords: [k("ArrowLeft"), k("ArrowRight")], does: "The day before or after", handler: "month-grid" },
      { chords: [k("ArrowUp"), k("ArrowDown")], does: "The same day a week earlier or later", handler: "month-grid" },
      { chords: [k("Home"), k("End")], does: "The first or last day of that week", handler: "month-grid" },
      { chords: [k("PageUp"), k("PageDown")], does: "The same day a month earlier or later", handler: "month-grid" },
      { chords: [k("Enter")], does: "Open the day", handler: "month-grid" },
      { chords: [k("+")], does: "Add an item to that day", handler: "month-grid" },
    ],
  },
  {
    where: "Writing a note",
    shortcuts: [
      { chords: [k("b", { mod: true })], does: "Bold", handler: "note-editor" },
      { chords: [k("i", { mod: true })], does: "Italic", handler: "note-editor" },
      { chords: [k(PALETTE_KEY, { mod: true })], does: "Add or change a link, instead of search", handler: "note-editor" },
      { chords: [k("Escape")], does: "Leave the link field and go back to writing", handler: "note-editor" },
      { chords: [k("ArrowUp"), k("ArrowDown")], does: "Choose an item to connect", handler: "link-picker" },
      { chords: [k("Enter")], does: "Connect the chosen item", handler: "link-picker" },
      { chords: [k("Escape")], does: "Close the list of items to connect", handler: "link-picker" },
    ],
  },
  {
    where: "Weekly review",
    shortcuts: [
      { chords: [k("[")], does: "The step before", handler: "review" },
      { chords: [k("]")], does: "The next step", handler: "review" },
    ],
  },
  {
    where: "Editing a title or area name",
    shortcuts: [
      { chords: [k("Enter")], does: "Save", handler: "inline-edit" },
      { chords: [k("Escape")], does: "Put the saved text back", handler: "inline-edit" },
      { chords: [k("Escape")], does: "Keep the item when asked to delete it", handler: "confirm-delete" },
    ],
  },
];

const NAMES: Record<string, string> = {
  " ": "Space",
  ArrowLeft: "←",
  ArrowRight: "→",
  ArrowUp: "↑",
  ArrowDown: "↓",
  Escape: "Esc",
  Backspace: "Backspace",
  Delete: "Delete",
  Enter: "Enter",
  Home: "Home",
  End: "End",
  PageUp: "Page Up",
  PageDown: "Page Down",
  ContextMenu: "Menu",
};

const SPOKEN: Record<string, string> = {
  ArrowLeft: "Left arrow",
  ArrowRight: "Right arrow",
  ArrowUp: "Up arrow",
  ArrowDown: "Down arrow",
  Escape: "Escape",
  "?": "Question mark",
  "[": "Left bracket",
  "]": "Right bracket",
  ".": "Full stop",
  "+": "Plus",
  ContextMenu: "Menu key",
};

/** The caps to draw for a chord, as on the keyboard: ["Ctrl", "K"] or ["⌘", "K"]. */
export function chordCaps(chord: Chord, mac: boolean): string[] {
  const key = NAMES[chord.key] ?? chord.key.toUpperCase();
  return [...(chord.mod ? [mac ? "⌘" : "Ctrl"] : []), ...(chord.alt ? [mac ? "⌥" : "Alt"] : []), ...(chord.shift ? ["Shift"] : []), key];
}

/** The chord as words, for a screen reader: "Control K", "Shift Left arrow". */
export function chordSpoken(chord: Chord, mac: boolean, then?: Chord): string {
  const key = SPOKEN[chord.key] ?? NAMES[chord.key] ?? chord.key.toUpperCase();
  const spoken = [...(chord.mod ? [mac ? "Command" : "Control"] : []), ...(chord.alt ? [mac ? "Option" : "Alt"] : []), ...(chord.shift ? ["Shift"] : []), key].join(" ");
  return then ? `${spoken} then ${chordSpoken(then, mac)}` : spoken;
}
