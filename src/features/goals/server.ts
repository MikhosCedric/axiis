import { cache } from "react";
import { getTimeZone, getTodayDate } from "@/features/day/server";
import { getGoalsRepo } from "@/lib/goals";
import { getItemsRepo } from "@/lib/items";
import { goalFor, loadGoalChoices, loadGoalPage, loadGoals, type GoalPage } from "./commands";
import type { GoalChoice, GoalsData } from "./model";
import type { GoalId } from "@/domain/goal";

/** Server only. Every goal with its progress, or null when goals are not there (no migration yet, or the read failed). */
export const getGoals = cache(async (): Promise<GoalsData | null> => {
  try {
    return await loadGoals(await getGoalsRepo(), await getItemsRepo(), await getTodayDate());
  } catch (error) {
    console.error(error);
    return null;
  }
});

/** Server only. One goal page, or null when there is no such goal or goals are not there. */
export async function getGoalPage(id: string): Promise<GoalPage | null> {
  try {
    return await loadGoalPage(await getGoalsRepo(), await getItemsRepo(), id, await getTodayDate());
  } catch (error) {
    console.error(error);
    return null;
  }
}

/** Server only. What the detail panel's Goal field needs, or null to leave the field out (goals not there, or the read failed). */
export async function getGoalField(itemKey: string): Promise<{ choices: GoalChoice[]; current: { id: GoalId; title: string } | null } | null> {
  try {
    const [goals, items] = [await getGoalsRepo(), await getItemsRepo()];
    const [choices, currentId, all] = await Promise.all([loadGoalChoices(goals, items), goalFor(goals, items, itemKey, await getTimeZone()), goals.list()]);
    if (choices === null || all === null) return null;
    const current = currentId ? all.find((g) => g.id === currentId) : undefined;
    return { choices, current: current ? { id: current.id, title: current.title } : null };
  } catch (error) {
    console.error(error);
    return null;
  }
}

/** Server only. The open goals a row's Add to goal offers, or null to leave it out (goals not there, or the read failed). */
export const getGoalChoices = cache(async (): Promise<GoalChoice[] | null> => {
  try {
    return await loadGoalChoices(await getGoalsRepo(), await getItemsRepo());
  } catch (error) {
    console.error(error);
    return null;
  }
});
