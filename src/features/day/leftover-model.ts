import type { ItemId, ItemType } from "@/domain/item";
import { BEHIND_LIMIT } from "@/lib/items/repo";

/** One item planned for an earlier day that is still open. */
export type LeftoverRow = { id: ItemId; type: ItemType; title: string; planned: string };

export type LeftoverData = {
  /** The first few, oldest first. */
  rows: LeftoverRow[];
  /** How many in all, `BEHIND_LIMIT` at most. */
  total: number;
  /** Only one area's are shown, so moving them all at once is not offered. */
  filtered: boolean;
};

/** How many rows the strip names; the rest are counted. */
export const LEFTOVER_SHOWN = 5;

export function leftoverHeading(total: number): string {
  const many = total >= BEHIND_LIMIT ? `${BEHIND_LIMIT}+` : String(total);
  return total === 1 ? "1 thing from an earlier day is still open" : `${many} things from earlier days are still open`;
}

/**
 * Where focus goes once a move has taken rows out of the strip (`ids` as drawn before it; `moved` is null
 * after Move all): the next row, else the one before, else the moved item where it now sits on today.
 */
export function focusAfterMove(ids: readonly string[], moved: string | null): { row: string } | { item: string } | null {
  if (moved === null) return ids.length ? { item: ids[0] } : null;
  const at = ids.indexOf(moved);
  const next = ids[at + 1] ?? ids[at - 1];
  return next !== undefined && next !== moved ? { row: next } : { item: moved };
}

/** "Planned Friday 10 January 2020" for the eye: "Fri 10 Jan 2020". The full words stay for a screen reader. */
export function shortPlanned(planned: string): string {
  let out = planned.replace(/^Planned /, "");
  out = out.replace(/\b(Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day\b/, (_, d: string) => d.slice(0, 3));
  out = out.replace(/\b(January|February|March|April|May|June|July|August|September|October|November|December)\b/, (m) => m.slice(0, 3));
  return out;
}
