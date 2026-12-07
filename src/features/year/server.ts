import { cache } from "react";
import { getCountdowns } from "@/features/countdowns/server";
import { getNow, getTimeZone } from "@/features/day/server";
import type { ViewFilter } from "@/features/filter/model";
import { getGoals } from "@/features/goals/server";
import { getReadRepo } from "@/lib/items";
import { getTimetableRepo } from "@/lib/timetable";
import { loadYear, type YearExtras } from "./load";

/**
 * Server only. The term and breaks, the countdowns and the goals' targets, each read once through its own module.
 * Each tolerates its data being absent: no table yet, nothing set, or a failed read is the same as nothing.
 */
const getYearExtras = cache(async (): Promise<YearExtras> => {
  const [stored, countdowns, goals] = await Promise.all([
    getTimetableRepo()
      .then((repo) => repo.get())
      .catch(() => null),
    getCountdowns(),
    getGoals(),
  ]);
  return {
    term: stored ? { term: stored.term, breaks: stored.breaks } : null,
    countdowns: countdowns ? [...countdowns.upcoming, ...countdowns.ended].map((c) => ({ on: c.target, title: c.title, areaId: c.areaId })) : [],
    goals: goals
      ? goals.rows.flatMap((g) => (g.targetOn && g.state !== "archived" ? [{ on: g.targetOn, title: g.title, areaId: g.areaId }] : []))
      : [],
  };
});

/** One load per year and filter per request. The filter may still be on its way; the year's reads start without it. */
export const getYear = cache(async (year: number, filter: ViewFilter | Promise<ViewFilter>) =>
  loadYear(await getReadRepo(), year, await getNow(), await getTimeZone(), filter, getYearExtras()),
);
