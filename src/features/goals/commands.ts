import { z } from "zod";
import { GOAL_LINKS_PER_USER, GOAL_TITLE_MAX, type Goal, type GoalId } from "@/domain/goal";
import type { AreaId, ItemId } from "@/domain/item";
import { parseItemKey } from "@/domain/item-key";
import { localDateSchema } from "@/domain/item-schema";
import { captureTask, type ActionResult } from "@/features/today/commands";
import { GoalsMissingError, type GoalsRepo } from "@/lib/goals/repo";
import { resolveKey } from "@/lib/items/occurrences";
import type { ItemsRepo } from "@/lib/items/repo";
import { saveFailure } from "@/lib/quota";
import type { LocalDate } from "@/domain/item";
import { buildGoalRows, goalState, groupItems, NO_PROGRESS, progressOf, targetWords, type GoalChoice, type GoalItemsGroups, type GoalRow, type GoalsData } from "./model";

const MISSING_GOAL = "That goal is not here any more.";
const MISSING_ITEM = "That item is not here any more.";
const NOT_READY = "Goals are not ready on this account yet.";
const NOT_SAVED = "That did not save. Try again.";
const BAD_TITLE = `A goal needs a name of up to ${GOAL_TITLE_MAX} characters.`;
const BAD_DATE = "That date is not one Axiis can plan on.";
const BAD_AREA = "That area is not here any more.";
const ONLY_TOP = "A subtask is part of its task. Link the task instead.";

const goalIdSchema = z.uuid();
const titleSchema = z.string().trim().min(1).max(GOAL_TITLE_MAX);

/** The sentence for a failed goal write: not ready when the tables are missing, else the database's own refusal or the fallback. */
function failure(error: unknown, fallback = NOT_SAVED): string {
  return error instanceof GoalsMissingError ? NOT_READY : saveFailure(error, fallback);
}

export type GoalResult = { ok: true; id: GoalId } | { ok: false; error: string };

/** Every goal with its progress, or null when the account has no goals tables yet (the places then hide Goals). */
export async function loadGoals(goals: GoalsRepo, items: ItemsRepo, today: LocalDate): Promise<GoalsData | null> {
  const list = await goals.list();
  if (list === null) return null;
  const [links, areas] = await Promise.all([goals.links(), items.listAreas()]);
  return buildGoalRows(list, links, areas, today);
}

export type GoalPage = {
  goal: GoalRow;
  groups: GoalItemsGroups;
  /** What the goal's own screen needs to edit it. */
  areas: { id: AreaId; name: string; color: GoalRow["areaColor"] }[];
};

/** One goal with its items in two groups, or null when there is no such goal. */
export async function loadGoalPage(goals: GoalsRepo, items: ItemsRepo, rawId: unknown, today: LocalDate): Promise<GoalPage | null> {
  const id = goalIdSchema.safeParse(rawId);
  if (!id.success) return null;
  const goal = await goals.get(id.data as GoalId);
  if (!goal) return null;
  const [linked, areas] = await Promise.all([goals.itemsOf(goal.id), items.listAreas()]);
  const area = areas.find((a) => a.id === goal.areaId);
  return {
    goal: {
      id: goal.id,
      title: goal.title,
      state: goalState(goal),
      targetOn: goal.targetOn,
      target: targetWords(goal.targetOn, today),
      areaId: area ? goal.areaId : null,
      area: area?.name ?? null,
      areaColor: area?.color ?? null,
      progress: linked.length === 0 ? NO_PROGRESS : progressOf(linked),
    },
    groups: groupItems(linked),
    areas: areas.map((a) => ({ id: a.id, name: a.name, color: a.color })),
  };
}

/** The goals an item can be put in: open ones, newest first. Null when goals are not there yet. */
export async function loadGoalChoices(goals: GoalsRepo, items: ItemsRepo): Promise<GoalChoice[] | null> {
  const list = await goals.list();
  if (list === null) return null;
  const areas = await items.listAreas();
  const color = new Map(areas.map((a) => [a.id as string, a.color]));
  return list.filter((g) => goalState(g) === "open").map((g) => ({ id: g.id, title: g.title, areaColor: color.get(g.areaId ?? "") ?? null }));
}

const newGoalSchema = z.object({
  title: titleSchema,
  targetOn: z.nullable(localDateSchema).optional(),
  areaId: z.nullable(z.uuid()).optional(),
});

async function areaExists(items: ItemsRepo, areaId: string | null | undefined): Promise<boolean> {
  if (!areaId) return true;
  return (await items.listAreas()).some((a) => a.id === areaId);
}

/** Makes a goal. The title is trimmed; a target date and an area are optional. */
export async function createGoal(goals: GoalsRepo, items: ItemsRepo, raw: unknown): Promise<GoalResult> {
  const parsed = newGoalSchema.safeParse(raw);
  if (!parsed.success) {
    const date = parsed.error.issues.some((i) => i.path[0] === "targetOn");
    return { ok: false, error: date ? BAD_DATE : BAD_TITLE };
  }
  const { title, targetOn = null, areaId = null } = parsed.data;
  try {
    if (!(await areaExists(items, areaId))) return { ok: false, error: BAD_AREA };
    const made = await goals.create({ title, targetOn: targetOn as LocalDate | null, areaId: areaId as AreaId | null });
    return { ok: true, id: made.id };
  } catch (error) {
    return { ok: false, error: failure(error) };
  }
}

const patchSchema = z.object({
  title: titleSchema.optional(),
  targetOn: z.nullable(localDateSchema).optional(),
  areaId: z.nullable(z.uuid()).optional(),
});

/** Renames a goal, or changes its target date or area. A key left out stays as it is; null clears a date or an area. */
export async function updateGoal(goals: GoalsRepo, items: ItemsRepo, rawId: unknown, raw: unknown): Promise<ActionResult> {
  const id = goalIdSchema.safeParse(rawId);
  if (!id.success) return { ok: false, error: MISSING_GOAL };
  const parsed = patchSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: parsed.error.issues.some((i) => i.path[0] === "targetOn") ? BAD_DATE : BAD_TITLE };
  try {
    if (!(await goals.get(id.data as GoalId))) return { ok: false, error: MISSING_GOAL };
    if (!(await areaExists(items, parsed.data.areaId))) return { ok: false, error: BAD_AREA };
    await goals.update(id.data as GoalId, parsed.data as Parameters<GoalsRepo["update"]>[1]);
    return { ok: true };
  } catch (error) {
    return { ok: false, error: failure(error) };
  }
}

/** Marks a goal completed now, or open again with `completed: false`. Its items are not touched. */
export async function setGoalCompleted(goals: GoalsRepo, rawId: unknown, completed: boolean, now: Date): Promise<ActionResult> {
  return stamp(goals, rawId, { completedAt: completed ? now : null });
}

/** Puts a goal away, or brings it back with `archived: false`. Its links stay, so restoring it restores its progress. */
export async function setGoalArchived(goals: GoalsRepo, rawId: unknown, archived: boolean, now: Date): Promise<ActionResult> {
  return stamp(goals, rawId, { archivedAt: archived ? now : null });
}

async function stamp(goals: GoalsRepo, rawId: unknown, patch: { completedAt: Date | null } | { archivedAt: Date | null }): Promise<ActionResult> {
  const id = goalIdSchema.safeParse(rawId);
  if (!id.success) return { ok: false, error: MISSING_GOAL };
  try {
    if (!(await goals.get(id.data as GoalId))) return { ok: false, error: MISSING_GOAL };
    await goals.update(id.data as GoalId, patch);
    return { ok: true };
  } catch (error) {
    return { ok: false, error: failure(error) };
  }
}

/**
 * The stored item a key's goal attaches to: the item itself, or the series for one time it happens, as tags and
 * notes attach. Null when it is not there, and a message when it cannot be linked.
 */
async function owner(items: ItemsRepo, rawKey: unknown, timeZone: string): Promise<{ id: ItemId } | { error: string }> {
  const key = parseItemKey(rawKey);
  if (!key) return { error: MISSING_ITEM };
  const found = await resolveKey(items, key, timeZone);
  if (!found) return { error: MISSING_ITEM };
  if (found.kind === "virtual") return { id: found.series.id };
  const { item } = found;
  if (item.recurrence.kind === "override") return { id: item.recurrence.seriesId };
  if (item.parentId !== null) return { error: ONLY_TOP };
  return { id: item.id };
}

/** Puts items in a goal, taking each out of any other goal it was in. Asking twice changes nothing. */
export async function linkToGoal(goals: GoalsRepo, items: ItemsRepo, rawGoal: unknown, rawKeys: unknown, timeZone: string): Promise<ActionResult> {
  const goalId = goalIdSchema.safeParse(rawGoal);
  const keys = z.array(z.string()).min(1).max(50).safeParse(rawKeys);
  if (!goalId.success) return { ok: false, error: MISSING_GOAL };
  if (!keys.success) return { ok: false, error: MISSING_ITEM };
  try {
    const goal = await goals.get(goalId.data as GoalId);
    if (!goal) return { ok: false, error: MISSING_GOAL };
    const ids: ItemId[] = [];
    for (const key of keys.data) {
      const found = await owner(items, key, timeZone);
      if ("error" in found) return { ok: false, error: found.error };
      if (!ids.includes(found.id)) ids.push(found.id);
    }
    await goals.link(goal.id, ids);
    return { ok: true };
  } catch (error) {
    return { ok: false, error: failure(error) };
  }
}

/** Takes items out of whatever goal they are in. The items stay as they are. */
export async function unlinkFromGoal(goals: GoalsRepo, items: ItemsRepo, rawKeys: unknown, timeZone: string): Promise<ActionResult> {
  const keys = z.array(z.string()).min(1).max(50).safeParse(rawKeys);
  if (!keys.success) return { ok: false, error: MISSING_ITEM };
  try {
    const ids: ItemId[] = [];
    for (const key of keys.data) {
      const found = await owner(items, key, timeZone);
      if ("error" in found) return { ok: false, error: found.error };
      ids.push(found.id);
    }
    await goals.unlink(ids);
    return { ok: true };
  } catch (error) {
    return { ok: false, error: failure(error) };
  }
}

export type StepResult = { ok: true; id: ItemId; title: string } | { ok: false; error: string };

/**
 * Adds the next step to a goal: a task, captured as a line is anywhere else (so a day or a #tag typed in it is
 * understood), and put in the goal. With no day it lands in the Inbox.
 */
export async function addStep(goals: GoalsRepo, items: ItemsRepo, rawGoal: unknown, raw: unknown, now: Date, timeZone: string): Promise<StepResult> {
  const goalId = goalIdSchema.safeParse(rawGoal);
  if (!goalId.success) return { ok: false, error: MISSING_GOAL };
  let goal: Goal | null;
  try {
    goal = await goals.get(goalId.data as GoalId);
  } catch (error) {
    return { ok: false, error: failure(error) };
  }
  if (!goal) return { ok: false, error: MISSING_GOAL };
  const areas = await items.listAreas();
  const made = await captureTask(items, raw, now, timeZone, null, undefined, undefined, areas);
  if (!made.ok) return { ok: false, error: made.error };
  try {
    await goals.link(goal.id, [made.id]);
  } catch (error) {
    return { ok: false, error: `${made.title} is in the Inbox, but could not be put in the goal. ${failure(error)}` };
  }
  return { ok: true, id: made.id, title: made.title };
}

/** What a deleted goal was, kept by the page so Undo can put it back: plain JSON, since it goes to the client and back. */
export type DeletedGoal = {
  id: string;
  title: string;
  targetOn: string | null;
  areaId: string | null;
  completedAt: string | null;
  archivedAt: string | null;
  itemIds: string[];
};

export type DeleteGoalResult = { ok: true; deleted: DeletedGoal } | { ok: false; error: string };

/** Deletes a goal for good. Its items stay where they are; only the goal and its links go. */
export async function deleteGoal(goals: GoalsRepo, rawId: unknown): Promise<DeleteGoalResult> {
  const id = goalIdSchema.safeParse(rawId);
  if (!id.success) return { ok: false, error: MISSING_GOAL };
  try {
    const goal = await goals.get(id.data as GoalId);
    if (!goal) return { ok: false, error: MISSING_GOAL };
    const itemIds = await goals.linkedIds(goal.id);
    await goals.remove(goal.id);
    return {
      ok: true,
      deleted: {
        id: goal.id,
        title: goal.title,
        targetOn: goal.targetOn,
        areaId: goal.areaId,
        completedAt: goal.completedAt?.toISOString() ?? null,
        archivedAt: goal.archivedAt?.toISOString() ?? null,
        itemIds,
      },
    };
  } catch (error) {
    return { ok: false, error: failure(error) };
  }
}

const deletedSchema = z.object({
  id: z.uuid(),
  title: titleSchema,
  targetOn: z.nullable(localDateSchema),
  areaId: z.nullable(z.uuid()),
  completedAt: z.nullable(z.iso.datetime({ offset: true })),
  archivedAt: z.nullable(z.iso.datetime({ offset: true })),
  itemIds: z.array(z.uuid()).max(GOAL_LINKS_PER_USER),
});

/**
 * Undoes a delete: the goal comes back under its own id with its date, area and stamps, and its items go back in
 * it, except any that were put in another goal since or purged from the Bin. Asking twice changes nothing.
 */
export async function restoreGoal(goals: GoalsRepo, items: ItemsRepo, raw: unknown): Promise<GoalResult> {
  const parsed = deletedSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: MISSING_GOAL };
  const d = parsed.data;
  try {
    const id = d.id as GoalId;
    if (!(await goals.get(id))) {
      // An area deleted meanwhile is left off rather than keeping the goal from coming back.
      const areaId = (await areaExists(items, d.areaId)) ? (d.areaId as AreaId | null) : null;
      await goals.restore({
        id,
        title: d.title,
        targetOn: d.targetOn as LocalDate | null,
        areaId,
        completedAt: d.completedAt ? new Date(d.completedAt) : null,
        archivedAt: d.archivedAt ? new Date(d.archivedAt) : null,
        createdAt: new Date(),
      });
    }
    // An item purged from the Bin meanwhile would fail the foreign key and keep every other item out.
    const ids = await goals.storedItems(d.itemIds as ItemId[]);
    const elsewhere = await goals.goalOf(ids);
    const back = ids.filter((i) => elsewhere[i] === undefined || elsewhere[i] === id);
    try {
      await goals.link(id, back);
    } catch (error) {
      return { ok: false, error: `${d.title} is back, but its items could not be put back in it. ${failure(error)}` };
    }
    return { ok: true, id };
  } catch (error) {
    return { ok: false, error: failure(error) };
  }
}

/** The goal an item is in, with its name, or null; for the row menu's Add to goal, where a completed or archived goal still shows as current. */
export async function currentGoal(goals: GoalsRepo, items: ItemsRepo, rawKey: unknown, timeZone: string): Promise<{ id: GoalId; title: string } | null> {
  try {
    const id = await goalFor(goals, items, rawKey, timeZone);
    const goal = id ? await goals.get(id) : null;
    return goal ? { id: goal.id, title: goal.title } : null;
  } catch {
    return null;
  }
}

/** The goal an item is in, by its key, or null. For the detail panel. */
export async function goalFor(goals: GoalsRepo, items: ItemsRepo, rawKey: unknown, timeZone: string): Promise<GoalId | null> {
  const found = await owner(items, rawKey, timeZone).catch(() => null);
  if (!found || "error" in found) return null;
  return (await goals.goalOf([found.id]))[found.id] ?? null;
}
