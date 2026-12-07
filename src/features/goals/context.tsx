"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { GoalChoice } from "./model";

const GoalsContext = createContext<readonly GoalChoice[] | null>(null);

/** The account's open goals for every page in the shell, or null where goals are not offered. */
export function GoalsProvider({ goals, children }: { goals: readonly GoalChoice[] | null; children: ReactNode }) {
  return <GoalsContext.Provider value={goals}>{children}</GoalsContext.Provider>;
}

/** The open goals an item can be put in, or null when goals are hidden (no migration yet, or no provider: a dev harness). */
export function useGoalChoices(): readonly GoalChoice[] | null {
  return useContext(GoalsContext);
}
