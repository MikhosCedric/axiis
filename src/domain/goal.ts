// Goals: something bigger than a task that items roll up into. No zod here: client components read these types.
import type { AreaId, ItemId, ItemStatus, ItemType, LocalDate } from "./item";

/** Most goals one account keeps; the database refuses the next (migration 0025). */
export const GOALS_PER_USER = 100;
/**
 * Most items one account links to goals, in all. Kept at PostgREST's own row cap so one read of every link
 * is never cut short without the app knowing.
 */
export const GOAL_LINKS_PER_USER = 1000;
/** Longest goal title, as the database allows (`goals_title_length`). */
export const GOAL_TITLE_MAX = 120;

export type GoalId = string & { readonly __brand: "GoalId" };

export type Goal = {
  id: GoalId;
  title: string;
  /** A date to aim for, never a deadline that counts anything late. */
  targetOn: LocalDate | null;
  /** The goal's colour is its area's: goals carry none of their own. */
  areaId: AreaId | null;
  completedAt: Date | null;
  archivedAt: Date | null;
  createdAt: Date;
};

export type GoalPatch = {
  title?: string;
  targetOn?: LocalDate | null;
  areaId?: AreaId | null;
  completedAt?: Date | null;
  archivedAt?: Date | null;
};

export type NewGoal = { title: string; targetOn: LocalDate | null; areaId: AreaId | null };

/** An item linked to a goal, as the goal sees it. Only live, un-archived items are ever read. */
export type GoalItem = {
  id: ItemId;
  type: ItemType;
  title: string;
  status: ItemStatus;
  dueOn: LocalDate | null;
  areaId: AreaId | null;
  /** True for a series (a habit): it is never "done", so it is listed but not counted. */
  repeats: boolean;
};

/** One link, as the Goals list counts it. */
export type GoalLink = { goalId: GoalId; itemId: ItemId; status: ItemStatus; repeats: boolean };

/** The goal an item belongs to, by item id. */
export type GoalOf = Record<string, GoalId>;
