import type { ItemId, LocalDate } from "@/domain/item";
import { parseItemKey } from "@/domain/item-key";
import type { ActionResult } from "@/features/today/commands";
import { daysBetween } from "@/features/due/model";
import { toLocalDate } from "@/lib/dates";
import type { ItemsRepo } from "@/lib/items/repo";
import { buildCountdowns, PIN_LIMIT, targetDay, type CountdownLists, type CountdownSource } from "./model";
import type { CountdownStore } from "./store";

const NOT_FOUND = "That item could not be found.";
const NOT_READY = "Countdowns are not available yet. They need a database update that has not been applied.";

/** Everything pinned, worded for the person's day and zone. `ready` is false while the database lacks the column. */
export type CountdownsData = CountdownLists & { today: LocalDate; ready: boolean };

export async function loadCountdowns(store: CountdownStore, repo: ItemsRepo, now: Date, timeZone: string): Promise<CountdownsData> {
  const today = toLocalDate(now, timeZone);
  const [sources, areas] = await Promise.all([store.list(), repo.listAreas()]);
  if (sources === null) return { today, ready: false, upcoming: [], ended: [] };
  const lookup = new Map(areas.map((a) => [a.id as string, { name: a.name, color: a.color }]));
  return { today, ready: true, ...buildCountdowns(sources, today, timeZone, lookup) };
}

/** The ids of pins whose day has gone by (or whose item is done): they are taken off quietly when a new one is pinned. */
function ended(sources: readonly CountdownSource[], today: LocalDate, timeZone: string): string[] {
  return sources.filter((s) => {
    const target = targetDay(s, timeZone);
    return target === null || daysBetween(today, target) < 0 || s.done;
  }).map((s) => s.id);
}

/**
 * Pins an item with a date. The key may name a stored item only: a series and its occurrences have a date on every
 * time they happen, so there is no one day to count to. Pinning again changes nothing. Pins that have ended are
 * taken off as part of this, so the list stays short without a job of its own.
 */
export async function pinCountdown(store: CountdownStore, repo: ItemsRepo, rawKey: unknown, now: Date, timeZone: string): Promise<ActionResult> {
  const key = parseItemKey(rawKey);
  if (!key) return { ok: false, error: NOT_FOUND };
  if (key.kind === "occurrence") return { ok: false, error: "A repeating item has a date every time, so it cannot count down to one." };
  const item = await repo.get(key.id);
  if (!item) return { ok: false, error: NOT_FOUND };
  if (item.type === "note") return { ok: false, error: "A note has no date to count down to." };
  if (item.recurrence.kind === "series") return { ok: false, error: "A repeating item has a date every time, so it cannot count down to one." };
  const source: CountdownSource = {
    id: item.id,
    type: item.type,
    title: item.title,
    done: item.status === "done",
    areaId: item.areaId,
    dueOn: item.dueOn,
    plannedOn: item.schedule.kind === "day" ? item.schedule.on : null,
    startsAt: item.schedule.kind === "timed" ? item.schedule.start : null,
    pinnedAt: now,
  };
  const target = targetDay(source, timeZone);
  const today = toLocalDate(now, timeZone);
  if (source.done) return { ok: false, error: "That one is done, so there is nothing to count down to." };
  if (target === null) return { ok: false, error: "Give it a date first, then pin it as a countdown." };
  if (daysBetween(today, target) < 0) return { ok: false, error: "That date has already passed." };
  const pinned = await store.list();
  if (pinned === null) return { ok: false, error: NOT_READY };
  if (!pinned.some((p) => p.id === item.id) && pinned.length >= PIN_LIMIT) {
    return { ok: false, error: `${PIN_LIMIT} countdowns is the most. Unpin one first.` };
  }
  const result = await store.setPinned(item.id, true, now);
  if (result === "not-ready") return { ok: false, error: NOT_READY };
  if (result === "missing") return { ok: false, error: NOT_FOUND };
  await store.unpinMany(ended(pinned, today, timeZone).filter((id) => id !== item.id));
  return { ok: true };
}

/** Takes the pin off. Unpinning what is not pinned is fine. */
export async function unpinCountdown(store: CountdownStore, rawKey: unknown): Promise<ActionResult> {
  const key = parseItemKey(rawKey);
  if (!key || key.kind !== "item") return { ok: false, error: NOT_FOUND };
  const result = await store.setPinned(key.id as ItemId, false);
  if (result === "not-ready") return { ok: false, error: NOT_READY };
  if (result === "missing") return { ok: false, error: NOT_FOUND };
  return { ok: true };
}

/** What the detail panel needs about one item: whether it can be pinned, and whether it is. Null hides the row. */
export type PinState = { pinned: boolean; canPin: boolean };

export async function pinState(store: CountdownStore, repo: ItemsRepo, rawKey: unknown, timeZone: string): Promise<PinState | null> {
  const key = parseItemKey(rawKey);
  if (!key || key.kind !== "item") return null;
  const item = await repo.get(key.id);
  if (!item || item.type === "note" || item.recurrence.kind === "series") return null;
  const pinned = await store.isPinned(item.id);
  if (pinned === null) return null;
  const target = targetDay(
    {
      dueOn: item.dueOn,
      plannedOn: item.schedule.kind === "day" ? item.schedule.on : null,
      startsAt: item.schedule.kind === "timed" ? item.schedule.start : null,
    },
    timeZone,
  );
  // A pinned item whose date was cleared keeps its row, so the pin can be taken off.
  return { pinned, canPin: target !== null };
}
