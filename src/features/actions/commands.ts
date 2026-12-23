import { z } from "zod";
import type { ItemId, LocalDate } from "@/domain/item";
import { idSchema } from "@/domain/item-schema";
import { parseItemKey } from "@/domain/item-key";
import { byName, tagColors, type TagColors, type TagName } from "@/domain/tag";
import { byUse } from "@/features/tags/model";
import type { ActionResult } from "@/features/today/commands";
import { daySpan, loadOccurrences, resolveKey } from "@/lib/items/occurrences";
import type { ItemsRepo } from "@/lib/items/repo";
import { saveFailure } from "@/lib/quota";
import { setTime } from "@/features/detail/commands";
import { firstDay, takesDue } from "@/features/detail/model";
import { firstFree } from "@/features/day/free-time";
import { DEFAULT_MINUTES } from "@/features/score/drop";
import { dayRangeFor, parseLocalDate, toLocalDate } from "@/lib/dates";
import { itemsMarkdown, type TextItem } from "./copy-text";

const MISSING = "That item is not here any more.";
const NOT_SAVED = "That change did not save. Try again.";

/** As many as one delete can take: an item and the subtasks it may hold, or a series and the one it was deleted from. */
const restoreSchema = z.array(idSchema).min(1).max(500);

/**
 * Undoes a delete: the items it took are live again, in the order given back
 * (a delete lists subtasks before their parent, so the parent returns first).
 * Running it again changes nothing.
 */
export async function restoreItems(repo: ItemsRepo, rawIds: unknown): Promise<ActionResult> {
  const ids = restoreSchema.safeParse(rawIds);
  if (!ids.success) return { ok: false, error: MISSING };
  try {
    for (const id of [...ids.data].reverse()) await repo.restore(id as ItemId);
    return { ok: true };
  } catch (error) {
    return { ok: false, error: saveFailure(error, NOT_SAVED) };
  }
}

export type FreeTimeResult = { ok: true; start: number } | { ok: false; error: string };

/**
 * Gives an item the first free time on the day it is on: long enough for the time it has, else its estimate,
 * else half an hour. A day that has passed has no free time, and a day too full for it says so; neither writes.
 */
export async function placeFree(repo: ItemsRepo, rawKey: unknown, now: Date, timeZone: string): Promise<FreeTimeResult> {
  const key = parseItemKey(rawKey);
  if (!key) return { ok: false, error: MISSING };
  try {
    const found = await resolveKey(repo, key, timeZone);
    if (!found) return { ok: false, error: MISSING };
    const { item } = found;
    const date = firstDay(item.schedule, timeZone);
    if (item.type === "note" || !date) return { ok: false, error: "It needs a day before it can have a time." };
    if (date < toLocalDate(now, timeZone)) return { ok: false, error: "That day has passed. Plan it for today first." };
    const length =
      item.schedule.kind === "timed"
        ? Math.round((item.schedule.end.getTime() - item.schedule.start.getTime()) / 60_000)
        : (item.estimateMinutes ?? DEFAULT_MINUTES);
    const [{ scheduled }, { occurrences }] = await Promise.all([
      repo.listForDay(dayRangeFor(date, timeZone)),
      loadOccurrences(repo, daySpan(date, timeZone), timeZone),
    ]);
    const start = firstFree([...scheduled, ...occurrences], { date, length, now, timeZone, except: item.id });
    if (start === null) return { ok: false, error: `Nothing that long is free ${date === toLocalDate(now, timeZone) ? "for the rest of today" : "on that day"}.` };
    const saved = await setTime(repo, rawKey, { start, length }, timeZone);
    return saved.ok ? { ok: true, start } : saved;
  } catch (error) {
    return { ok: false, error: saveFailure(error, NOT_SAVED) };
  }
}

export type DuplicateResult = { ok: true; id: ItemId } | { ok: false; error: string };

/**
 * Makes a copy of what is shown, as a one-off: the same type, title, body,
 * area, place in time, due date and tags, and the same subtasks, open. One
 * time a series happens is copied as that day, without storing it; a series'
 * own row is copied as its first time. A subtask's copy sits under the same
 * parent.
 */
export async function duplicateItem(repo: ItemsRepo, rawKey: unknown, timeZone: string): Promise<DuplicateResult> {
  const key = parseItemKey(rawKey);
  if (!key) return { ok: false, error: MISSING };
  try {
    const found = await resolveKey(repo, key, timeZone);
    if (!found) return { ok: false, error: MISSING };
    const source = found.item;
    const stored = found.kind === "stored" ? found.item : null;
    const owner =
      found.kind === "virtual" ? found.series.id : source.recurrence.kind === "override" ? source.recurrence.seriesId : (stored!.id as ItemId);
    const [children, tags] = await Promise.all([
      stored && stored.recurrence.kind !== "series" ? repo.listChildren(stored.id) : [],
      repo.tagsForItems([owner]),
    ]);
    const copy = await repo.create({
      type: source.type,
      title: source.title,
      body: source.body,
      areaId: source.areaId,
      parentId: source.parentId,
      schedule: source.schedule,
      dueOn: source.dueOn,
    });
    for (const child of children) {
      await repo.create({ type: child.type, title: child.title, parentId: copy.id, areaId: child.areaId, schedule: child.schedule });
    }
    const names = byName(tags[owner] ?? []).map((t) => t.name);
    if (names.length) await repo.addTags(copy.id, names);
    return { ok: true, id: copy.id };
  } catch (error) {
    return { ok: false, error: saveFailure(error, NOT_SAVED) };
  }
}

export type TagChoices = { on: TagName[]; known: TagName[]; colors: TagColors };

/**
 * The tags on an item (its series' for one time it happens, since tags belong
 * to the whole series), and every tag by use with its colour, for a row's tag chooser.
 */
export async function tagChoices(repo: ItemsRepo, rawKey: unknown, timeZone: string): Promise<TagChoices | null> {
  const key = parseItemKey(rawKey);
  if (!key) return null;
  const [found, tags] = await Promise.all([resolveKey(repo, key, timeZone), repo.listTags()]);
  if (!found) return null;
  const owner =
    found.kind === "virtual" ? found.series.id : found.item.recurrence.kind === "override" ? found.item.recurrence.seriesId : found.item.id;
  const on = byName((await repo.tagsForItems([owner]))[owner] ?? []).map((t) => t.name);
  return { on, known: byUse(tags), colors: tagColors(tags) };
}

/** As many items as one copy or one change of due dates takes: a page of chosen rows. */
const keysSchema = z.array(z.string()).min(1).max(500);

export type TextResult = { ok: true; text: string; count: number } | { ok: false; error: string };

/**
 * What is shown, as Markdown text to copy, in the order given: each item with its done box, its due date and
 * its lines (a checklist's or a task's subtasks, dropped ones left out). One time a series happens is copied as
 * that day shows it. Keys that name nothing are left out; when none is left, it says so.
 */
export async function itemsText(repo: ItemsRepo, rawKeys: unknown, timeZone: string, now: Date = new Date()): Promise<TextResult> {
  const parsed = keysSchema.safeParse(rawKeys);
  if (!parsed.success) return { ok: false, error: MISSING };
  const keys = parsed.data.map(parseItemKey).filter((k) => k !== null);
  try {
    const found = await Promise.all(
      keys.map(async (key): Promise<TextItem | null> => {
        const hit = await resolveKey(repo, key, timeZone);
        if (!hit) return null;
        const item = hit.item;
        const children = hit.kind === "stored" && item.recurrence.kind !== "series" ? await repo.listChildren(hit.item.id as ItemId) : [];
        return {
          type: item.type,
          title: item.title,
          done: item.status === "done",
          dueOn: item.dueOn,
          lines: children.filter((c) => c.status !== "dropped").map((c) => ({ title: c.title, done: c.status === "done" })),
        };
      }),
    );
    const items = found.filter((i) => i !== null);
    if (items.length === 0) return { ok: false, error: MISSING };
    return { ok: true, text: itemsMarkdown(items, toLocalDate(now, timeZone)), count: items.length };
  } catch {
    return { ok: false, error: "That could not be read. Try again." };
  }
}

const dueChangeSchema = z.array(z.object({ id: idSchema, on: z.string().nullable() })).min(1).max(500);

export type DueChange = { id: string; on: LocalDate | null };
export type DuesResult = { ok: true; before: DueChange[]; skipped: number } | { ok: false; error: string };

/**
 * Sets the due date of many items at once (null clears it), as the detail panel's Due does for one. An item that
 * cannot hold one (a note, an event, anything that repeats, a gone one) is counted as skipped, not an error.
 * `before` holds each changed item's old date, so passing it back undoes the change.
 */
export async function setDues(repo: ItemsRepo, rawChanges: unknown): Promise<DuesResult> {
  const parsed = dueChangeSchema.safeParse(rawChanges);
  if (!parsed.success) return { ok: false, error: MISSING };
  const changes: DueChange[] = [];
  for (const c of parsed.data) {
    const on = c.on === null ? null : parseLocalDate(c.on);
    if (c.on !== null && !on) return { ok: false, error: "That date is not one a calendar can show." };
    changes.push({ id: c.id, on });
  }
  try {
    const before: DueChange[] = [];
    let skipped = 0;
    for (const change of changes) {
      const item = await repo.get(change.id as ItemId);
      if (!item || !takesDue(item)) {
        skipped += 1;
        continue;
      }
      const was = item.dueOn;
      if (was !== change.on) await repo.update(item.id, { dueOn: change.on });
      before.push({ id: item.id, on: was });
    }
    return { ok: true, before, skipped };
  } catch (error) {
    return { ok: false, error: saveFailure(error, NOT_SAVED) };
  }
}
