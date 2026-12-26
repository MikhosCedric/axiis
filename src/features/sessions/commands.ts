import { z } from "zod";
import type { Item, ItemId, LocalDate } from "@/domain/item";
import { idSchema } from "@/domain/item-schema";
import { busyTimes } from "@/features/day/free-time";
import { deleteItem, parseItemId } from "@/features/detail/commands";
import { takesSessions } from "@/features/detail/model";
import type { ActionResult } from "@/features/today/commands";
import { TITLE_MAX } from "@/features/today/model";
import { addDays, dayRangeFor, parseLocalDate, spanAt, toLocalDate } from "@/lib/dates";
import { loadOccurrences } from "@/lib/items/occurrences";
import type { ItemsRepo } from "@/lib/items/repo";
import { saveFailure } from "@/lib/quota";
import { LENGTHS, PARTS, planningDays, planSessions, splitTotal, TOTALS, type Session } from "./plan";

const MISSING = "That item is not here any more.";
const NOT_SAVED = "Those sessions did not save. Try again.";
const NO_ROOM = "Nothing that long is free before it is due. Try shorter sessions.";
const NOT_NOW = "Sessions go on an open task that is due today or later.";

/** Most sessions one plan holds: the longest total in the shortest sessions. */
const MOST = Math.max(...TOTALS) / Math.min(...LENGTHS);
const minutes = z.number().int();
const choiceSchema = z.object({ total: minutes.min(1).max(1440), length: minutes.min(Math.min(...LENGTHS)).max(Math.max(...LENGTHS)), part: z.enum(PARTS) });
const sessionsSchema = z
  .array(z.object({ id: idSchema, on: z.string(), start: minutes.min(0).max(1439), length: minutes.min(1).max(1440) }))
  .min(1)
  .max(MOST);

export type SessionsResult = { ok: true; sessions: Session[]; asked: number } | { ok: false; error: string };

async function planned(repo: ItemsRepo, rawId: unknown, today: LocalDate): Promise<{ item: Item; due: LocalDate } | { error: string }> {
  const id = parseItemId(rawId);
  const item = id && (await repo.get(id));
  if (!item) return { error: MISSING };
  return takesSessions(item, today) && item.dueOn ? { item, due: item.dueOn } : { error: NOT_NOW };
}

/** Where sessions for a task would go before it is due. Reads the calendar and writes nothing. */
export async function proposeSessions(repo: ItemsRepo, rawId: unknown, rawChoice: unknown, now: Date, timeZone: string): Promise<SessionsResult> {
  const choice = choiceSchema.safeParse(rawChoice);
  if (!choice.success) return { ok: false, error: NO_ROOM };
  try {
    const today = toLocalDate(now, timeZone);
    const found = await planned(repo, rawId, today);
    if ("error" in found) return { ok: false, error: found.error };
    const days = planningDays(today, found.due);
    const toDate = addDays(days[days.length - 1], 1);
    // From the day before, so something that runs past midnight into today still counts.
    const fromDate = addDays(today, -1);
    const span = { from: dayRangeFor(fromDate, timeZone).from, to: dayRangeFor(toDate, timeZone).from, fromDate, toDate };
    const [stored, { occurrences }] = await Promise.all([repo.listRange(span), loadOccurrences(repo, span, timeZone)]);
    const lengths = splitTotal(choice.data.total, choice.data.length);
    const sessions = planSessions({ lengths, days, part: choice.data.part, busy: busyTimes([...stored, ...occurrences]), now, timeZone });
    return sessions.length > 0 ? { ok: true, sessions, asked: lengths.length } : { ok: false, error: NO_ROOM };
  } catch (error) {
    return { ok: false, error: saveFailure(error, "Your calendar could not be read. Try again.") };
  }
}

const NUMBERED = /, session (\d+)$/;

/**
 * Stores the sessions that were shown, as timed subtasks named after the task and numbered on from any it has. The
 * ids come from the page, so sending the same plan twice stores it once.
 */
export async function addSessions(repo: ItemsRepo, rawId: unknown, rawSessions: unknown, now: Date, timeZone: string): Promise<ActionResult> {
  const parsed = sessionsSchema.safeParse(rawSessions);
  if (!parsed.success) return { ok: false, error: NOT_SAVED };
  const sessions = parsed.data.flatMap((s) => {
    const on = parseLocalDate(s.on);
    return on ? [{ ...s, on }] : [];
  });
  if (sessions.length < parsed.data.length) return { ok: false, error: NOT_SAVED };
  try {
    const found = await planned(repo, rawId, toLocalDate(now, timeZone));
    if ("error" in found) return { ok: false, error: found.error };
    const { item } = found;
    const ids = new Set<string>(sessions.map((s) => s.id));
    const others = (await repo.listChildren(item.id)).filter((c) => !ids.has(c.id));
    const last = Math.max(0, ...others.map((c) => Number(NUMBERED.exec(c.title)?.[1] ?? 0)));
    for (const [i, s] of sessions.entries()) {
      const tail = `, session ${last + i + 1}`;
      await repo.create({
        id: s.id as ItemId,
        type: "task",
        title: item.title.slice(0, TITLE_MAX - tail.length) + tail,
        parentId: item.id,
        areaId: item.areaId,
        schedule: { kind: "timed", ...spanAt(s.on, s.start, s.start + s.length, timeZone) },
      });
    }
    return { ok: true };
  } catch (error) {
    return { ok: false, error: saveFailure(error, NOT_SAVED) };
  }
}

const idsSchema = z.array(idSchema).min(1).max(MOST);

/** Undoes `addSessions`: the sessions named go to the Bin. One that has gone already is passed over. */
export async function dropSessions(repo: ItemsRepo, rawIds: unknown, timeZone: string): Promise<ActionResult> {
  const ids = idsSchema.safeParse(rawIds);
  if (!ids.success) return { ok: false, error: MISSING };
  for (const id of ids.data) {
    const gone = await deleteItem(repo, id, timeZone);
    if (!gone.ok && gone.error !== MISSING) return gone;
  }
  return { ok: true };
}
