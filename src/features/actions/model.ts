import type { ItemType, LocalDate } from "@/domain/item";
import { addDays } from "@/lib/dates";

/**
 * What the quick actions need to know about something drawn on a row, a beam,
 * a chip or a mark. Every view builds one from what it already holds (`quick-item.ts`).
 */
export type QuickItem = {
  /** What the commands take: a stored id, or the occurrence key of a series' occurrence not stored yet. */
  key: string;
  title: string;
  type: ItemType;
  done: boolean;
  /** "series" is the series' own row (Lists, a tag's page, Search); "occurrence" is one time it happens, stored or not. */
  series: "none" | "series" | "occurrence";
  /** The occurrence key for one time a series happens, which a skip is undone by. */
  occurrence: string | null;
  day: LocalDate | null;
  /** Wall-clock minutes of its start and its length, when it has a time. */
  time: { start: number; length: number } | null;
  areaId: string | null;
  subtask: boolean;
};

/** The buttons a cluster holds, in the order drawn. */
export type QuickAction =
  "done" | "rename" | "plan" | "labels" | "delete" | "more";

export const CLUSTER_ORDER: readonly QuickAction[] = [
  "done",
  "rename",
  "plan",
  "labels",
  "delete",
  "more",
];

/** What can be done to this item from its row. A note has no day and no done box; a series' own row moves by its first day, in the panel. */
export function canDo(item: QuickItem, action: QuickAction): boolean {
  if (action === "done")
    return item.type !== "note" && item.series !== "series";
  if (action === "plan")
    return item.type !== "note" && item.series !== "series";
  return true;
}

/** The More menu's entries, in order. */
export type MoreEntry =
  | "duplicate"
  | "copy"
  | "due"
  | "countdown"
  | "template"
  | "goal"
  | "make-event"
  | "make-task"
  | "inbox"
  | "note"
  | "delete-all"
  | "open";

export function moreEntries(item: QuickItem): MoreEntry[] {
  const retypable = item.type !== "note" && !item.subtask;
  return [
    "duplicate",
    "copy",
    ...(takesDueDate(item) ? (["due"] as const) : []),
    // A dated one-off task, checklist or event can be pinned; a row does not know its date, so the command says if it has none.
    ...(item.type !== "note" && item.series === "none" && !item.subtask ? (["countdown"] as const) : []),
    // A row does not know whether a task holds subtasks, so only a checklist offers it here; the detail panel offers a task with subtasks.
    ...(item.type === "checklist" && !item.subtask
      ? (["template"] as const)
      : []),
    // Any top-level item can be in a goal, a note too, as the detail panel's Goal allows; a subtask goes with its task.
    ...(!item.subtask ? (["goal"] as const) : []),
    ...(retypable && item.type !== "event" ? (["make-event"] as const) : []),
    ...(retypable && item.type === "event" ? (["make-task"] as const) : []),
    ...(item.type !== "note" && item.series === "none" && item.day !== null
      ? (["inbox"] as const)
      : []),
    ...(item.type !== "note" && item.series === "none"
      ? (["note"] as const)
      : []),
    ...(item.series === "occurrence" ? (["delete-all"] as const) : []),
    "open",
  ];
}

/**
 * How Delete goes: at once with Undo, or after a question. One time a series
 * happens asks whether to skip that day or delete every time; a series' own
 * row asks before it takes every time with it.
 */
export function deleteKind(
  item: QuickItem,
): "now" | "ask-occurrence" | "ask-series" {
  if (item.series === "occurrence") return "ask-occurrence";
  if (item.series === "series") return "ask-series";
  return "now";
}

/** A key pressed on a row in focus, as the row sees it. */
export type RowPress = {
  key: string;
  altKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  typing: boolean;
  defaultPrevented: boolean;
  /** G or A was pressed just before, so this key belongs to that sequence. */
  sequence: boolean;
};

/**
 * The action a key asks for on a row in focus: E renames, P plans, D ticks,
 * Delete or Backspace deletes, `.` opens More (as do the menu key and Shift
 * F10), X chooses it for a change to many. `deletes` is false where those keys already mean something else (the
 * Score and the Week send an item back to the Inbox with them).
 */
export function rowKeyAction(
  press: RowPress,
  deletes = true,
): QuickAction | "pick" | null {
  if (
    press.typing ||
    press.defaultPrevented ||
    press.sequence ||
    press.altKey ||
    press.ctrlKey ||
    press.metaKey
  )
    return null;
  if (press.key === "ContextMenu" || (press.shiftKey && press.key === "F10"))
    return "more";
  if (press.shiftKey) return null;
  switch (press.key.toLowerCase()) {
    case "e":
      return "rename";
    case "p":
      return "plan";
    case "d":
      return "done";
    case ".":
      return "more";
    case "x":
      return "pick";
    case "delete":
    case "backspace":
      return deletes ? "delete" : null;
    default:
      return null;
  }
}

/**
 * Where focus goes in a menu of `labels` after a key, from `at`, or null when
 * the key is not the menu's: arrows wrap, Home and End go to the ends, and a
 * letter goes to the next entry starting with it.
 */
export function menuStep(
  key: string,
  at: number,
  labels: readonly string[],
): number | null {
  const n = labels.length;
  if (n === 0) return null;
  if (key === "ArrowDown") return (at + 1) % n;
  if (key === "ArrowUp") return (at - 1 + n) % n;
  if (key === "Home") return 0;
  if (key === "End") return n - 1;
  if (key.length !== 1 || !/\S/.test(key)) return null;
  const letter = key.toLowerCase();
  for (let i = 1; i <= n; i++) {
    const j = (at + i) % n;
    if (labels[j].toLowerCase().startsWith(letter)) return j;
  }
  return null;
}

export type { Box } from "@/lib/placement";

/** "1 item" or "3 items"; with a state, "1 is done" or "3 are done", for news about a change to many. */
export function bulkWords(count: number, state?: string): string {
  if (!state) return count === 1 ? "1 item" : `${count} items`;
  return `${count} ${count === 1 ? "is" : "are"} ${state}`;
}

/** How many rows are chosen, as the bar for a change to many says it. */
export function chosenWords(count: number): string {
  return `${count} chosen`;
}

/** Whether a row can carry a due date, as the detail panel's Due allows: a task or checklist that does not repeat. */
export function takesDueDate(item: QuickItem): boolean {
  return (
    (item.type === "task" || item.type === "checklist") &&
    item.series === "none"
  );
}

/** The news after due dates change on many rows: "2 are due tomorrow.", with how many could not hold one. */
export function dueNews(
  saved: number,
  skipped: number,
  day: string | null,
): string {
  const said =
    saved === 0
      ? ""
      : day === null
        ? saved === 1
          ? "1 has no due date now."
          : `${saved} have no due date now.`
        : `${bulkWords(saved, `due ${day}`)}.`;
  const left =
    skipped === 0
      ? ""
      : skipped === 1
        ? "1 cannot have a due date."
        : `${skipped} cannot have a due date.`;
  return (
    [said, left].filter(Boolean).join(" ") || "That did not save. Try again."
  );
}

/** The news after one row's due date changes: "Rent is due tomorrow." or "Rent has no due date now." */
export function rowDueNews(title: string, day: string | null): string {
  return day === null
    ? `${title} has no due date now.`
    : `${title} is due ${day}.`;
}

/** The one-tap due dates, the same as the detail panel's Due by: Today, Tomorrow and a week from today. */
export function dueChoices(
  today: LocalDate,
): { label: string; on: LocalDate }[] {
  return [
    { label: "Today", on: today },
    { label: "Tomorrow", on: addDays(today, 1) },
    { label: "Next week", on: addDays(today, 7) },
  ];
}
