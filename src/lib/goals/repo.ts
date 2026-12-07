import type { ItemId } from "@/domain/item";
import type { Goal, GoalId, GoalItem, GoalLink, GoalOf, GoalPatch, NewGoal } from "@/domain/goal";

/** Thrown by a call when the goals tables are not there yet (migration 0025 not applied), so the feature can hide itself. */
export class GoalsMissingError extends Error {
  override name = "GoalsMissingError";
}

/**
 * Persistence boundary for goals. Limits and wording live in the goal commands; this port stores what it is
 * given and parses what it reads. Items keep no goal column: a goal and its links are two tables, and every
 * read of linked items leaves out soft-deleted and archived ones.
 */
export interface GoalsRepo {
  /** Every goal, archived ones included, newest first; null when the tables are not there yet. */
  list(): Promise<Goal[] | null>;
  get(id: GoalId): Promise<Goal | null>;
  create(input: NewGoal): Promise<Goal>;
  update(id: GoalId, patch: GoalPatch): Promise<Goal>;
  /** Every link to a live, un-archived item, at most `GOAL_LINKS_PER_USER`, for the Goals list's counts. */
  links(): Promise<GoalLink[]>;
  /** The items in one goal: live, un-archived, top-level, open first, then done, then dropped; each by creation. */
  itemsOf(goalId: GoalId): Promise<GoalItem[]>;
  /** The goal each of these items belongs to; items in none are absent. */
  goalOf(itemIds: readonly ItemId[]): Promise<GoalOf>;
  /** Puts items in the goal, taking each out of any other goal. Asking twice changes nothing. */
  link(goalId: GoalId, itemIds: readonly ItemId[]): Promise<void>;
  /** Takes items out of whatever goal they are in. One in none counts as out. */
  unlink(itemIds: readonly ItemId[]): Promise<void>;
}
