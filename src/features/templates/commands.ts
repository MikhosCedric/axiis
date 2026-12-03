import { z } from "zod";
import type { AreaId, ItemId, LocalDate } from "@/domain/item";
import { parseItemKey } from "@/domain/item-key";
import { byName, parseTagName, type TagName } from "@/domain/tag";
import {
  payloadBytes,
  TEMPLATE_LINES_MAX,
  TEMPLATE_NAME_MAX,
  TEMPLATE_PAYLOAD_MAX_BYTES,
  TEMPLATES_PER_USER,
  templateNameSchema,
  type TemplateId,
  type TemplatePayload,
} from "@/domain/template";
import type { ActionResult } from "@/features/today/commands";
import { resolveKey } from "@/lib/items/occurrences";
import type { ItemsRepo } from "@/lib/items/repo";
import { saveFailure } from "@/lib/quota";
import { TemplatesMissingError, type TemplatesRepo } from "@/lib/templates/repo";

const MISSING_ITEM = "That item is not here any more.";
const MISSING_TEMPLATE = "That template is not here any more.";
const NOT_READY = "Templates are not ready on this account yet.";
const NOT_SAVED = "That did not save. Try again.";
const UNREADABLE = "That template could not be read, so nothing was added.";
const ONLY_THESE = "Only a checklist, or a task with subtasks, can be a template.";
const NEEDS_LINES = "Add a subtask first: a task is kept as a template with its subtasks.";
const TOO_MANY_LINES = `A template can hold up to ${TEMPLATE_LINES_MAX} lines.`;
const TOO_BIG = "That is too long to keep as a template. Shorten some lines and try again.";
const FULL = `You have ${TEMPLATES_PER_USER} templates, which is the most an account keeps. Delete one in Settings first.`;
const BAD_NAME = `A template needs a name of up to ${TEMPLATE_NAME_MAX} characters.`;

const templateIdSchema = z.uuid();

/** The sentence for a failed template write: not ready when the table is missing, else the database's own refusal or the fallback. */
function failure(error: unknown, fallback: string): string {
  return error instanceof TemplatesMissingError ? NOT_READY : saveFailure(error, fallback);
}

export type SaveTemplateResult = { ok: true; id: TemplateId; name: string } | { ok: false; error: string };

/**
 * Keeps an item as a template: a checklist with its lines, or a task with its subtasks. It copies the title,
 * type, area and tags, and each line's title in order, dropped lines left out and done ones kept open. One
 * time a series happens is kept from its series' lines. The template is named after the item.
 */
export async function saveTemplate(items: ItemsRepo, templates: TemplatesRepo, rawKey: unknown, timeZone: string): Promise<SaveTemplateResult> {
  const key = parseItemKey(rawKey);
  if (!key) return { ok: false, error: MISSING_ITEM };
  try {
    const found = await resolveKey(items, key, timeZone);
    if (!found) return { ok: false, error: MISSING_ITEM };
    const source = found.item;
    if ((source.type !== "task" && source.type !== "checklist") || source.parentId !== null) return { ok: false, error: ONLY_THESE };
    const holder = found.kind === "stored" ? (found.item.id as ItemId) : found.series.id;
    const owner = found.kind === "virtual" ? found.series.id : source.recurrence.kind === "override" ? source.recurrence.seriesId : holder;
    const [children, tags] = await Promise.all([items.listChildren(holder), items.tagsForItems([owner])]);
    const lines = children.filter((c) => c.status !== "dropped").map((c) => ({ title: c.title }));
    if (source.type === "task" && lines.length === 0) return { ok: false, error: NEEDS_LINES };
    if (lines.length > TEMPLATE_LINES_MAX) return { ok: false, error: TOO_MANY_LINES };
    const payload: TemplatePayload = {
      title: source.title,
      type: source.type,
      areaId: source.areaId,
      tags: byName(tags[owner] ?? []).map((t) => t.name),
      lines,
    };
    if (payloadBytes(payload) > TEMPLATE_PAYLOAD_MAX_BYTES) return { ok: false, error: TOO_BIG };
    const kept = await templates.list();
    if (kept === null) return { ok: false, error: NOT_READY };
    if (kept.length >= TEMPLATES_PER_USER) return { ok: false, error: FULL };
    const name = [...source.title.trim()].slice(0, TEMPLATE_NAME_MAX).join("").trim();
    const made = await templates.create({ name, kind: source.type, payload });
    return { ok: true, id: made.id, name: made.name };
  } catch (error) {
    return { ok: false, error: failure(error, NOT_SAVED) };
  }
}

export type InsertTemplateResult =
  | { ok: true; id: ItemId; title: string; lines: number; on: LocalDate | null }
  | { ok: false; error: string };

/**
 * Makes a fresh copy of a template: new items with new ids, open, the area kept when it is still there and the
 * tags put back. It is planned for `day` (the day a Day page shows) or left with no day. Each line is one
 * write, so the items cap and rate limit apply as to any other capture; if one is refused, what was made so
 * far goes to Recently deleted and the refusal is said.
 */
export async function insertTemplate(
  items: ItemsRepo,
  templates: TemplatesRepo,
  rawId: unknown,
  day: LocalDate | null,
): Promise<InsertTemplateResult> {
  const id = templateIdSchema.safeParse(rawId);
  if (!id.success) return { ok: false, error: MISSING_TEMPLATE };
  let template;
  try {
    template = await templates.get(id.data as TemplateId);
  } catch (error) {
    if (error instanceof TemplatesMissingError) return { ok: false, error: NOT_READY };
    if (error instanceof z.ZodError) return { ok: false, error: UNREADABLE };
    return { ok: false, error: "That template could not be read. Try again." };
  }
  if (!template) return { ok: false, error: MISSING_TEMPLATE };
  const { payload } = template;
  // What this insert has made so far, parent first, to put away if a later write is refused.
  const made: ItemId[] = [];
  try {
    const areas = await items.listAreas();
    const areaId = payload.areaId && areas.some((a) => a.id === payload.areaId) ? (payload.areaId as AreaId) : null;
    const parent = await items.create({
      type: payload.type,
      title: payload.title,
      areaId,
      schedule: day ? { kind: "day", on: day } : { kind: "unscheduled" },
    });
    made.push(parent.id);
    for (const line of payload.lines) {
      made.push((await items.create({ type: "task", title: line.title, parentId: parent.id, schedule: { kind: "unscheduled" } })).id);
    }
    const tags = payload.tags.map(parseTagName).filter((t): t is TagName => t !== null);
    if (tags.length) await items.addTags(parent.id, tags);
    return { ok: true, id: parent.id, title: payload.title, lines: payload.lines.length, on: day };
  } catch (error) {
    for (const id of made.reverse()) await items.softDelete(id).catch(() => {});
    return { ok: false, error: saveFailure(error, "That template was not added. Try again.") };
  }
}

/** Renames a template. The name is trimmed and must be 1 to 80 characters. */
export async function renameTemplate(templates: TemplatesRepo, rawId: unknown, rawName: unknown): Promise<ActionResult> {
  const id = templateIdSchema.safeParse(rawId);
  if (!id.success) return { ok: false, error: MISSING_TEMPLATE };
  const name = templateNameSchema.safeParse(rawName);
  if (!name.success) return { ok: false, error: BAD_NAME };
  try {
    await templates.rename(id.data as TemplateId, name.data);
    return { ok: true };
  } catch (error) {
    return { ok: false, error: failure(error, NOT_SAVED) };
  }
}

/** Deletes a template for good. What was made from it stays as it is. */
export async function deleteTemplate(templates: TemplatesRepo, rawId: unknown): Promise<ActionResult> {
  const id = templateIdSchema.safeParse(rawId);
  if (!id.success) return { ok: false, error: MISSING_TEMPLATE };
  try {
    await templates.remove(id.data as TemplateId);
    return { ok: true };
  } catch (error) {
    return { ok: false, error: failure(error, NOT_SAVED) };
  }
}
