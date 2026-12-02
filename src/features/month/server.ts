import { cache } from "react";
import { getClock, getNow, getTimeZone, getWeekStart } from "@/features/day/server";
import { getReadRepo } from "@/lib/items";
import { loadMonth } from "./load";
import type { YearMonth } from "./model";
import type { ViewFilter } from "@/features/filter/model";

/** One load per month and filter per request. The filter may still be on its way; the month's reads start without it. */
export const getMonth = cache(async (month: YearMonth, filter: ViewFilter | Promise<ViewFilter>) =>
  loadMonth(await getReadRepo(), month, await getNow(), await getTimeZone(), await getClock(), filter, await getWeekStart()),
);
