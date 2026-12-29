import { type QuickItem } from "@/features/actions/model";
import type { AreaColor } from "@/domain/area-color";
import type { AreaId, ItemId } from "@/domain/item";
import type { ChildCount } from "@/lib/items/repo";

/** One checklist on the Lists page, ready to draw. */
export type ListRow = {
  /** What the row's quick actions act on. */
  quick: QuickItem;
  id: ItemId;
  title: string;
  done: boolean;
  repeats: boolean;
  /** When it is planned or how it repeats; null when it has no day. */
  when: string | null;
  areaId: AreaId | null;
  area: string | null;
  areaColor: AreaColor | null;
  /** Lines done of all its lines. Null for a series, which never has lines of its own. */
  progress: ChildCount | null;
  /** The first lines still open, in order, as one line of text. Null when nothing is left or the checklist is done. */
  left: string | null;
};

/** Most lines a row names; the row cuts the text to its width anyway. */
export const LEFT_MAX = 6;

/** Everything the Lists page needs, loaded on the server and serializable to the client. */
export type ListsData = {
  rows: ListRow[];
  /** The read hit its cap, so older checklists may not be shown. */
  full: boolean;
  /** Archived checklists, most recently archived first; null while the database has no archive, and the page then offers none. */
  archived: ArchivedRow[] | null;
};

/** An archived checklist in the Archived section of Lists: enough to name it and bring it back. */
export type ArchivedRow = { id: ItemId; title: string; progress: ChildCount };

/** Whether a row on Lists can be archived: a checklist of its own, not a series, whose times would go with it. */
export const archivable = (row: Pick<ListRow, "repeats">) => !row.repeats;

export const LISTS_PATH = "/lists";

/** How far along a checklist is, as a share of 1 for the meter. Nothing to do reads as nothing done. */
export function progressShare({ done, total }: ChildCount): number {
  return total === 0 ? 0 : done / total;
}

export function progressWords({ done, total }: ChildCount): string {
  if (total === 0) return "No lines yet";
  if (done === total) return total === 1 ? "Its one line is done" : `All ${total} lines done`;
  return `${done} of ${total} done`;
}

/** The count beside a row's progress bar: "2/5". The words above it are read out in its place. */
export function progressShort({ done, total }: ChildCount): string {
  return total === 0 ? "No lines" : `${done}/${total}`;
}

export function listsSummary(rows: readonly { done: boolean }[]): string {
  if (rows.length === 0) return "No checklists";
  const done = rows.filter((r) => r.done).length;
  const open = rows.length - done;
  if (done === 0) return `${open} open`;
  return `${open === 0 ? "None" : open} open · ${done} done`;
}
