import type { QuickItem } from "@/features/actions/model";
import { retypable } from "@/features/detail/model";
import type { Scope } from "@/features/detail/model";
import { formatDayHeading } from "@/features/today/format";
import { formatMinutes, type Clock } from "@/lib/clock";

/**
 * What an item's popup on the calendar offers, which for anything that repeats follows the detail
 * panel's own rules (`planOptions`): one time can move to another day, all of them move only by the
 * First day, which stays in the panel.
 */
export type PeekOptions = {
  /** It repeats, so the popup asks whether changes go to this one or all of them. */
  scoped: boolean;
  date: boolean;
  /** Why there is no date to change, in words, or null. */
  dateNote: string | null;
  inbox: boolean;
  time: boolean;
  type: boolean;
  done: boolean;
};

export const FIRST_DAY_NOTE = "To move all of them, change the first day in Open details.";

export function peekOptions(item: QuickItem, scope: Scope): PeekOptions {
  const note = item.type === "note";
  const scoped = item.series === "occurrence";
  // A series' own row, and one time of it taken for all of them, move by the First day.
  const all = item.series === "series" || (scoped && scope === "all");
  return {
    scoped,
    date: !note && !all,
    dateNote: !note && all ? FIRST_DAY_NOTE : null,
    inbox: !note && item.series === "none" && item.day !== null,
    time: !note && item.day !== null,
    type: retypable({ type: item.type, parentId: item.subtask ? ("parent" as never) : null }),
    done: !note && item.series !== "series",
  };
}

/** "Saturday 14 March, 10:00 to 12:00", a day at any time, or the Inbox. */
export function peekWhen(item: Pick<QuickItem, "day" | "time">, clock: Clock): string {
  // An Inbox item has no day yet; naming one would say it was planned when it is not.
  if (item.day === null) return "No day yet, in the Inbox";
  const day = formatDayHeading(item.day);
  if (!item.time) return `${day}, any time`;
  const { start, length } = item.time;
  return `${day}, ${formatMinutes(start, clock)} to ${formatMinutes((start + length) % (24 * 60), clock)}`;
}
