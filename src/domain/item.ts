// zod/mini, not classic zod: this module reaches the browser, and classic zod ships every locale with it.
import * as z from "zod/mini";
import { parseLocalDate } from "@/lib/dates";
import type { AreaColor } from "./area-color";
import type { OccurrenceKey } from "./item-key";
import type { Rule } from "./recurrence";

export const ITEM_TYPES = ["task", "event", "note", "checklist"] as const;
export const ITEM_STATUSES = ["open", "done", "dropped"] as const;

export type ItemType = (typeof ITEM_TYPES)[number];
export type ItemStatus = (typeof ITEM_STATUSES)[number];

export const idSchema = z.uuid();
export type ItemId = string & { readonly __brand: "ItemId" };
export type AreaId = string & { readonly __brand: "AreaId" };

/** A calendar date in the user's own time zone, `YYYY-MM-DD`. */
export type LocalDate = string & { readonly __brand: "LocalDate" };
export const localDateSchema = z.pipe(
  z.string().check(z.regex(/^\d{4}-\d{2}-\d{2}$/)),
  z.transform((s: string) => s as LocalDate),
);
/** A date the client asks to plan on: a real calendar date inside the span Axiis plans on. Stored rows use `localDateSchema`. */
export const planDateSchema = z.pipe(
  z.string().check(z.refine((s) => parseLocalDate(s) !== null)),
  z.transform((s: string) => s as LocalDate),
);

/**
 * Where an item sits in time. The three shapes are exclusive by construction;
 * the database enforces the same rule with check constraints.
 */
export type Schedule =
  | { kind: "unscheduled" }
  | { kind: "day"; on: LocalDate }
  | { kind: "timed"; start: Date; end: Date };

/**
 * How an item takes part in repetition. A series carries the rule, and its own
 * schedule is the first occurrence. An override stands in for one occurrence of
 * a series, named by the local date it replaces. Occurrences are never stored.
 */
export type Recurrence =
  | { kind: "none" }
  | { kind: "series"; rule: Rule }
  | { kind: "override"; seriesId: ItemId; originalOn: LocalDate };

export type Item = {
  id: ItemId;
  type: ItemType;
  title: string;
  body: unknown | null;
  status: ItemStatus;
  areaId: AreaId | null;
  parentId: ItemId | null;
  position: number;
  schedule: Schedule;
  dueOn: LocalDate | null;
  recurrence: Recurrence;
  /** How long it is expected to take, in minutes (1 to 1440), or null. Tasks and checklists only; see `src/domain/estimate.ts`. */
  estimateMinutes: number | null;
  completedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

/**
 * One occurrence of a series that has no override, drawn like a stored item.
 * Its id is an occurrence key, so it can be selected and acted on, and the
 * server materializes an override the first time it is changed.
 */
export type VirtualItem = Omit<Item, "id" | "recurrence"> & {
  id: OccurrenceKey;
  recurrence: { kind: "occurrence"; seriesId: ItemId; originalOn: LocalDate };
};

/** What a view draws: a stored item, or a virtual occurrence. */
export type ShownItem = Item | VirtualItem;

export function isStored(item: ShownItem): item is Item {
  return item.recurrence.kind !== "occurrence";
}

/** True for anything that belongs to a series: the series itself, an override, or a virtual occurrence. */
export function repeats(item: Pick<ShownItem, "recurrence">): boolean {
  return item.recurrence.kind !== "none";
}

export type Area = {
  id: AreaId;
  name: string;
  position: number;
  /** Null is None: the area is drawn in ink, as before colours existed. */
  color: AreaColor | null;
};

export type NewItem = {
  /** Made by the client so that sending the same create twice stores one item (offline capture resends). */
  id?: ItemId;
  type: ItemType;
  title: string;
  body?: unknown | null;
  areaId?: AreaId | null;
  parentId?: ItemId | null;
  schedule?: Schedule;
  dueOn?: LocalDate | null;
  recurrence?: Recurrence;
  estimateMinutes?: number | null;
};

export type ItemPatch = Partial<NewItem> & { status?: ItemStatus; position?: number };

/** Half-open UTC range `[from, to)` plus the local date it represents. */
export type DayRange = { date: LocalDate; from: Date; to: Date };

/** Half-open span of days: UTC instants `[from, to)` plus the local dates `[fromDate, toDate)` they cover. */
export type SpanRange = { from: Date; to: Date; fromDate: LocalDate; toDate: LocalDate };

export const MAX_SUBTASK_DEPTH = 2;
