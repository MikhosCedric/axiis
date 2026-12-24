import type { Captured } from "@/features/today/capture-syntax";

/** Lines to try, each landing somewhere different: on today's hours, on another day, in the Inbox with a due date. */
export const TRY_LINES = ["read chapter 4 today 4pm", "gym tomorrow 7am", "essay due friday"] as const;

/** Where the first task landed, as the small picture under the field draws it. */
export type Landing =
  | { place: "hours"; day: string; hours: number[]; top: number; height: number; start: number; end: number | null }
  | { place: "day"; day: string }
  | { place: "inbox"; due: string | null };

const HOUR = 60;
const DAY_END = 24 * HOUR;
/** Hours drawn: enough to show the block in a day, few enough to read on a phone. */
export const HOURS_SHOWN = 4;
/** The least share of the picture a block takes, so a short one still holds its title. */
const LEAST = 1 / HOURS_SHOWN;

/** The hours around a start, in minutes from midnight, kept inside the day; one hour leads the block when there is one. */
export function landingOf({ landed, due }: Pick<Captured, "landed" | "due">): Landing {
  if (!landed) return { place: "inbox", due: due ?? null };
  if (!landed.time) return { place: "day", day: landed.day };
  const { start, end } = landed.time;
  const from = Math.max(0, Math.min(Math.floor(start / HOUR) * HOUR - HOUR, DAY_END - HOURS_SHOWN * HOUR));
  const span = HOURS_SHOWN * HOUR;
  // A block that runs past the hours drawn, or over midnight, stops at their foot.
  const until = Math.min(end === null || end <= start ? start + HOUR / 2 : end, from + span);
  const height = Math.max((until - start) / span, LEAST);
  return {
    place: "hours",
    day: landed.day,
    hours: Array.from({ length: HOURS_SHOWN }, (_, i) => from + i * HOUR),
    top: Math.min((start - from) / span, 1 - height),
    height,
    start,
    end,
  };
}
