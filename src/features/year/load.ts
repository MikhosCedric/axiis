import type { LocalDate } from "@/domain/item";
import { toLocalDate } from "@/lib/dates";
import { loadOccurrences } from "@/lib/items/occurrences";
import { RANGE_LIMIT, type ItemsRepo } from "@/lib/items/repo";
import { keeps, NO_FILTER, type ViewFilter } from "@/features/filter/model";
import { buildYear, yearRange, type DatedMark, type Term, type TermBreak, type YearData } from "./model";

/** What the other modules lend the year: each may be absent (no table yet, nothing set, a failed read). */
export type YearExtras = {
  term: { term: Term; breaks: readonly TermBreak[] } | null;
  countdowns: readonly (DatedMark & { areaId: string | null })[];
  goals: readonly (DatedMark & { areaId: string | null })[];
};

export const NO_EXTRAS: YearExtras = { term: null, countdowns: [], goals: [] };

/**
 * One bounded read of everything planned across the year, the series expanded once over the same span, and the
 * extras the caller read once each. No read per day or per month. The filter (the side panel's hidden areas, or an
 * `?area=`) narrows items and marks alike.
 */
export async function loadYear(
  repo: ItemsRepo,
  year: number,
  now: Date,
  timeZone: string,
  wanted: ViewFilter | PromiseLike<ViewFilter> = NO_FILTER,
  extras: YearExtras | PromiseLike<YearExtras> = NO_EXTRAS,
): Promise<YearData> {
  const span = yearRange(year, timeZone);
  const [stored, { occurrences }, filter, lent] = await Promise.all([repo.listRange(span), loadOccurrences(repo, span, timeZone), wanted, extras]);
  const kept = (item: { areaId: string | null }) => keeps(filter, item, undefined);
  const today: LocalDate = toLocalDate(now, timeZone);
  return buildYear({
    year,
    today,
    scheduled: [...stored, ...occurrences].filter(kept),
    timeZone,
    term: lent.term,
    countdowns: lent.countdowns.filter(kept),
    goals: lent.goals.filter(kept),
    full: stored.length >= RANGE_LIMIT,
  });
}
