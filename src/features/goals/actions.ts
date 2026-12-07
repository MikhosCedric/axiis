"use server";

import { refresh } from "next/cache";
import { getNow, getTimeZone } from "@/features/day/server";
import type { ActionResult } from "@/features/today/commands";
import { getGoalsRepo } from "@/lib/goals";
import { getItemsRepo } from "@/lib/items";
import { addStep, createGoal, linkToGoal, setGoalArchived, setGoalCompleted, unlinkFromGoal, updateGoal, type GoalResult, type StepResult } from "./commands";

// The repos are bound to the signed-in user's session and RLS scopes every write, so ids from the client can
// only reach the caller's own rows. Inputs arrive untyped and are parsed by the commands.

function refreshed<R extends { ok: boolean }>(result: R): R {
  if (result.ok) refresh();
  return result;
}

export async function createGoalAction(input: { title: string; targetOn?: string | null; areaId?: string | null }): Promise<GoalResult> {
  return refreshed(await createGoal(await getGoalsRepo(), await getItemsRepo(), input));
}

export async function updateGoalAction(id: string, patch: { title?: string; targetOn?: string | null; areaId?: string | null }): Promise<ActionResult> {
  return refreshed(await updateGoal(await getGoalsRepo(), await getItemsRepo(), id, patch));
}

export async function completeGoalAction(id: string, completed: boolean): Promise<ActionResult> {
  return refreshed(await setGoalCompleted(await getGoalsRepo(), id, completed, await getNow()));
}

export async function archiveGoalAction(id: string, archived: boolean): Promise<ActionResult> {
  return refreshed(await setGoalArchived(await getGoalsRepo(), id, archived, await getNow()));
}

/** `keys` are item keys (an occurrence key links its series). */
export async function linkToGoalAction(goalId: string, keys: string[]): Promise<ActionResult> {
  return refreshed(await linkToGoal(await getGoalsRepo(), await getItemsRepo(), goalId, keys, await getTimeZone()));
}

export async function unlinkFromGoalAction(keys: string[]): Promise<ActionResult> {
  return refreshed(await unlinkFromGoal(await getGoalsRepo(), await getItemsRepo(), keys, await getTimeZone()));
}

export async function addStepAction(goalId: string, text: string): Promise<StepResult> {
  return refreshed(await addStep(await getGoalsRepo(), await getItemsRepo(), goalId, text, await getNow(), await getTimeZone()));
}
