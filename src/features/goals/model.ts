import type { AreaColor } from "@/domain/area-color";
import type { Area, AreaId, LocalDate } from "@/domain/item";
import type { Goal, GoalId, GoalItem, GoalLink } from "@/domain/goal";
import { formatDayIn } from "@/features/today/format";

export const GOALS_PATH = "/goals";
export const goalHref = (id: string) => `${GOALS_PATH}/${id}`;

/** How far along a goal is: the items that can be finished, and how many are. A repeating item (a habit) is not counted. */
export type GoalProgress = { done: number; total: number; repeating: number };

type Countable = { status: "open" | "done" | "dropped"; repeats: boolean };

/**
 * Counts what a goal's linked items say. Dropped items are left out, as every view leaves them out; a series
 * is kept apart, since it is never finished. Soft-deleted and archived items never reach here: the repo
 * leaves them out, so putting an item in the Bin or the archive lowers the total and bringing it back raises it.
 */
export function progressOf(items: readonly Countable[]): GoalProgress {
  let done = 0;
  let total = 0;
  let repeating = 0;
  for (const i of items) {
    if (i.status === "dropped") continue;
    if (i.repeats) {
      repeating += 1;
      continue;
    }
    total += 1;
    if (i.status === "done") done += 1;
  }
  return { done, total, repeating };
}

/** Progress for every goal from the links, in one pass. A goal with none is absent. */
export function progressByGoal(links: readonly GoalLink[]): Map<GoalId, GoalProgress> {
  const by = new Map<GoalId, Countable[]>();
  for (const l of links) by.set(l.goalId, [...(by.get(l.goalId) ?? []), l]);
  return new Map([...by].map(([id, items]) => [id, progressOf(items)]));
}

export const NO_PROGRESS: GoalProgress = { done: 0, total: 0, repeating: 0 };

/** The progress line: "7 of 12 done". Never "behind", never a streak. */
export function progressWords({ done, total, repeating }: GoalProgress): string {
  const habits = repeating === 0 ? "" : repeating === 1 ? " · 1 repeating" : ` · ${repeating} repeating`;
  if (total === 0) return repeating === 0 ? "Nothing linked yet" : `Nothing to finish yet${habits}`;
  if (done === total) return `${total === 1 ? "The one item is done" : `All ${total} done`}${habits}`;
  return `${done} of ${total} done${habits}`;
}

/** The share of 1 for the mark. Nothing to finish reads as nothing done. */
export function progressShare({ done, total }: GoalProgress): number {
  return total === 0 ? 0 : done / total;
}

/** The target date in words: "Aiming for 9 November". It never counts days past. */
export function targetWords(targetOn: LocalDate | null, today: LocalDate): string | null {
  return targetOn === null ? null : `Aiming for ${formatDayIn(targetOn, today)}`;
}

export type GoalState = "open" | "completed" | "archived";
export const goalState = (g: Pick<Goal, "completedAt" | "archivedAt">): GoalState => (g.archivedAt ? "archived" : g.completedAt ? "completed" : "open");

/** One goal on the Goals page, ready to draw. */
export type GoalRow = {
  id: GoalId;
  title: string;
  state: GoalState;
  targetOn: LocalDate | null;
  target: string | null;
  areaId: AreaId | null;
  area: string | null;
  areaColor: AreaColor | null;
  progress: GoalProgress;
};

export type GoalsData = {
  /** Open goals, then completed ones, newest first within each. */
  rows: GoalRow[];
  archived: GoalRow[];
};

const ORDER: Record<GoalState, number> = { open: 0, completed: 1, archived: 2 };

export function buildGoalRows(goals: readonly Goal[], links: readonly GoalLink[], areas: readonly Area[], today: LocalDate): GoalsData {
  const progress = progressByGoal(links);
  const areaOf = new Map(areas.map((a) => [a.id as string, a]));
  const rows = goals.map((g): GoalRow => {
    const area = g.areaId ? areaOf.get(g.areaId) : undefined;
    return {
      id: g.id,
      title: g.title,
      state: goalState(g),
      targetOn: g.targetOn,
      target: targetWords(g.targetOn, today),
      areaId: area ? g.areaId : null,
      area: area?.name ?? null,
      areaColor: area?.color ?? null,
      progress: progress.get(g.id) ?? NO_PROGRESS,
    };
  });
  // The input is newest first; a stable sort keeps that within each state.
  const sorted = [...rows].sort((a, b) => ORDER[a.state] - ORDER[b.state]);
  return { rows: sorted.filter((r) => r.state !== "archived"), archived: sorted.filter((r) => r.state === "archived") };
}

export type GoalItemsGroups = { open: GoalItem[]; done: GoalItem[] };

/** A goal page's two groups. Dropped items are left out, and a repeating one stays under open: it is never finished. */
export function groupItems(items: readonly GoalItem[]): GoalItemsGroups {
  const live = items.filter((i) => i.status !== "dropped");
  return {
    open: live.filter((i) => i.repeats || i.status === "open"),
    done: live.filter((i) => !i.repeats && i.status === "done"),
  };
}

/** The line under the Goals title: "3 open · 1 completed". */
export function goalsSummary(data: Pick<GoalsData, "rows">): string {
  if (data.rows.length === 0) return "No goals yet";
  const completed = data.rows.filter((r) => r.state === "completed").length;
  const open = data.rows.length - completed;
  if (completed === 0) return `${open} open`;
  return `${open === 0 ? "None" : open} open · ${completed} completed`;
}

/** A goal a person can link an item to: not completed or archived. */
export type GoalChoice = { id: GoalId; title: string; areaColor: AreaColor | null };
