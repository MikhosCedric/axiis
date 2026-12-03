import type { Area, Item, LocalDate, ShownItem } from "@/domain/item";
import { quickItem } from "@/features/actions/quick-item";
import { daysBetween, dueWords } from "@/features/due/model";
import { displayTitle } from "@/features/notes/model";
import { formatDayIn } from "@/features/today/format";
import { dayOf, weekRange } from "@/features/week/model";
import type { WeekStart } from "@/features/week/week-of";
import { dayRangeFor, toLocalDate } from "@/lib/dates";
import { loadOccurrences } from "@/lib/items/occurrences";
import { DONE_LIMIT, RANGE_LIMIT, type ItemsRepo } from "@/lib/items/repo";
import { DUE_SOON_DAYS, groupByArea, LOAD_TITLES, reviewWeeks, type DayLoad, type DoneGroup, type ReviewRow, type ReviewStep } from "./model";

/** Where the review stands: its day, its two weeks, and the reader's zone. */
export type ReviewContext = { now: Date; today: LocalDate; timeZone: string; thisWeek: LocalDate[]; nextWeek: LocalDate[] };

export function reviewContext(now: Date, timeZone: string, startsOn?: WeekStart): ReviewContext {
  const today = toLocalDate(now, timeZone);
  return { now, today, timeZone, ...reviewWeeks(today, startsOn) };
}

function rowOf(item: ShownItem, areas: Map<string, Area>, timeZone: string, meta: string | null): ReviewRow {
  const area = areas.get(item.areaId ?? "");
  return {
    quick: { ...quickItem(item, timeZone), title: displayTitle(item) },
    id: item.id as ReviewRow["id"],
    type: item.type,
    title: displayTitle(item),
    meta,
    day: dayOf(item, timeZone),
    areaId: item.areaId,
    area: area?.name ?? null,
    areaColor: area?.color ?? null,
  };
}

const areaMap = (areas: Area[]) => new Map(areas.map((a) => [a.id as string, a]));

/**
 * Tasks and checklists marked done since the week began, newest first, grouped by area. `full` when the read hit
 * its cap while still inside the week, so the count is a floor.
 */
export async function gatherDone(repo: ItemsRepo, ctx: ReviewContext): Promise<{ groups: DoneGroup[]; count: number; full: boolean }> {
  const since = dayRangeFor(ctx.thisWeek[0], ctx.timeZone).from;
  const [read, areas] = await Promise.all([repo.listDone(DONE_LIMIT), repo.listAreas()]);
  const byId = areaMap(areas);
  const inWeek = read.filter((i) => i.completedAt !== null && i.completedAt >= since && i.completedAt <= ctx.now);
  const rows = inWeek.map((i) => rowOf(i, byId, ctx.timeZone, null));
  const full = read.length >= DONE_LIMIT && read[read.length - 1].completedAt! >= since;
  return { groups: groupByArea(rows, areas.map((a) => a.id)), count: rows.length, full };
}

/** Open tasks and checklists planned for a day before today, oldest first: what the Left over strip lists. */
export async function gatherLeftover(repo: ItemsRepo, ctx: ReviewContext): Promise<ReviewRow[]> {
  const [items, areas] = await Promise.all([repo.listBehind(dayRangeFor(ctx.today, ctx.timeZone)), repo.listAreas()]);
  const byId = areaMap(areas);
  return items.map((i) => {
    const day = dayOf(i, ctx.timeZone);
    return rowOf(i, byId, ctx.timeZone, day ? `Planned ${formatDayIn(day, ctx.today)}` : null);
  });
}

/** Open items with no day, newest first: the Inbox. */
export async function gatherInbox(repo: ItemsRepo, ctx: ReviewContext): Promise<ReviewRow[]> {
  const [items, areas] = await Promise.all([repo.listInbox(), repo.listAreas()]);
  const byId = areaMap(areas);
  return items.filter((i) => i.status === "open").map((i) => rowOf(i, byId, ctx.timeZone, null));
}

/**
 * Open tasks and checklists due before the end of the next `DUE_SOON_DAYS` days, soonest first. A date already
 * behind us counts too: it is still open and still due.
 */
export async function gatherDueSoon(repo: ItemsRepo, ctx: ReviewContext): Promise<ReviewRow[]> {
  const [items, areas] = await Promise.all([repo.listDue(ctx.now), repo.listAreas()]);
  const byId = areaMap(areas);
  return items
    .filter((i): i is Item & { dueOn: LocalDate } => i.status === "open" && i.dueOn !== null && daysBetween(ctx.today, i.dueOn) < DUE_SOON_DAYS)
    .map((i) => {
      const day = dayOf(i, ctx.timeZone);
      const planned = day && day !== i.dueOn ? ` · Planned ${formatDayIn(day, ctx.today)}` : "";
      return rowOf(i, byId, ctx.timeZone, `${dueWords(i.dueOn, ctx.today, false)}${planned}`);
    });
}

/**
 * How full each day of the coming week is: open items planned there (repeating ones included), notes and
 * subtasks left out, with the first few titles. Timed items come by start, then the ones with no time.
 */
export async function gatherNextWeek(repo: ItemsRepo, ctx: ReviewContext): Promise<{ days: DayLoad[]; full: boolean }> {
  const span = weekRange(ctx.nextWeek, ctx.timeZone);
  const [stored, { occurrences }] = await Promise.all([repo.listRange(span), loadOccurrences(repo, span, ctx.timeZone)]);
  const shown = [...stored, ...occurrences].filter((i) => i.status === "open" && i.type !== "note" && i.parentId === null);
  const at = (i: ShownItem) => (i.schedule.kind === "timed" ? i.schedule.start.getTime() : Infinity);
  const days = ctx.nextWeek.map((date) => {
    const on = shown.filter((i) => dayOf(i, ctx.timeZone) === date).sort((a, b) => at(a) - at(b));
    return { date, count: on.length, titles: on.slice(0, LOAD_TITLES).map(displayTitle) };
  });
  return { days, full: stored.length >= RANGE_LIMIT };
}

/** What one step shows. Only the step on screen is read. */
export type ReviewData =
  | { step: "done"; groups: DoneGroup[]; count: number; full: boolean }
  | { step: "leftover"; rows: ReviewRow[] }
  | { step: "inbox"; rows: ReviewRow[] }
  | { step: "due"; rows: ReviewRow[] }
  | { step: "next"; days: DayLoad[]; full: boolean }
  | { step: "finish" };

export async function loadReview(repo: ItemsRepo, step: ReviewStep, ctx: ReviewContext): Promise<ReviewData> {
  switch (step) {
    case "done":
      return { step, ...(await gatherDone(repo, ctx)) };
    case "leftover":
      return { step, rows: await gatherLeftover(repo, ctx) };
    case "inbox":
      return { step, rows: await gatherInbox(repo, ctx) };
    case "due":
      return { step, rows: await gatherDueSoon(repo, ctx) };
    case "next":
      return { step, ...(await gatherNextWeek(repo, ctx)) };
    case "finish":
      return { step };
  }
}
