import { z } from "zod";
import { AREA_COLORS } from "@/domain/area-color";
import { ESTIMATE_MAX, ESTIMATE_MIN } from "@/domain/estimate";
import { GOAL_TITLE_MAX } from "@/domain/goal";
import { ITEM_STATUSES, ITEM_TYPES } from "@/domain/item";
import { parseRule, serializeRule } from "@/domain/recurrence";
import { TAG_NAME_MAX } from "@/domain/tag";
import { templateNameSchema, templatePayloadSchema } from "@/domain/template";
import { AREA_NAME_MAX } from "@/features/account/commands";
import { NOTE_TITLE_MAX, parseBody } from "@/features/notes/doc";
import { breaksSchema, classesSchema } from "@/features/timetable/schema";
import { parseLocalDate } from "@/lib/dates";
import type { RestoreTable } from "./plan";

// The file is the reader's own to edit, so every row is parsed as if a stranger sent it. Row Level Security says whose
// rows they become; `created_at` is the database's own (migration 0007), so it is not sent.

const id = z.uuid();
const time = z.iso.datetime({ offset: true }).transform((s) => new Date(s).toISOString());
const date = z.string().refine((s) => parseLocalDate(s) !== null);
/** A colour this version does not know is no colour, not a lost row. */
const color = z.enum(AREA_COLORS).nullable().catch(null);
const place = z.number().finite();

const body = z.unknown().transform((raw, ctx) => {
  if (raw === null || raw === undefined) return { body: null, text: null };
  const parsed = parseBody(raw);
  if (parsed.ok) return { body: parsed.doc, text: parsed.text };
  ctx.addIssue({ code: "custom", message: `body is ${parsed.reason}` });
  return z.NEVER;
});

const rule = z.string().transform((raw, ctx) => {
  const parsed = parseRule(raw);
  if (parsed) return serializeRule(parsed);
  ctx.addIssue({ code: "custom", message: "not a rule" });
  return z.NEVER;
});

const ROWS: Record<RestoreTable, z.ZodType<Record<string, unknown>>> = {
  areas: z
    .object({ id, name: z.string().trim().min(1).max(AREA_NAME_MAX), position: place, color, archivedAt: time.nullish() })
    .transform((r) => ({ id: r.id, name: r.name, position: r.position, color: r.color, archived_at: r.archivedAt ?? null })),
  tags: z.object({ id, name: z.string().trim().min(1).max(TAG_NAME_MAX), color }),
  items: z
    .object({
      id,
      type: z.enum(ITEM_TYPES),
      title: z.string().max(NOTE_TITLE_MAX),
      body,
      status: z.enum(ITEM_STATUSES),
      areaId: id.nullable(),
      parentId: id.nullable(),
      position: place,
      startAt: time.nullable(),
      endAt: time.nullable(),
      scheduledOn: date.nullable(),
      dueOn: date.nullable(),
      rrule: rule.nullable(),
      seriesId: id.nullable(),
      originalOn: date.nullable(),
      estimateMinutes: z.number().int().min(ESTIMATE_MIN).max(ESTIMATE_MAX).nullish(),
      countdownPinnedAt: time.nullish(),
      completedAt: time.nullable(),
      archivedAt: time.nullish(),
    })
    .transform((r) => ({
      id: r.id,
      type: r.type,
      title: r.title,
      body: r.body.body,
      body_text: r.body.text,
      status: r.status,
      area_id: r.areaId,
      parent_id: r.parentId,
      position: r.position,
      start_at: r.startAt,
      end_at: r.endAt,
      scheduled_on: r.scheduledOn,
      due_on: r.dueOn,
      rrule: r.rrule,
      series_id: r.seriesId,
      original_on: r.originalOn,
      estimate_minutes: r.estimateMinutes ?? null,
      countdown_pinned_at: r.countdownPinnedAt ?? null,
      completed_at: r.completedAt,
      archived_at: r.archivedAt ?? null,
    })),
  links: z.object({ id, fromId: id, toId: id, kind: z.literal("reference") }).transform((r) => ({ id: r.id, from_id: r.fromId, to_id: r.toId, kind: r.kind })),
  itemTags: z.object({ itemId: id, tagId: id }).transform((r) => ({ item_id: r.itemId, tag_id: r.tagId })),
  goals: z
    .object({
      id,
      title: z.string().trim().min(1).max(GOAL_TITLE_MAX),
      targetOn: date.nullable(),
      areaId: id.nullable(),
      completedAt: time.nullable(),
      archivedAt: time.nullable(),
    })
    .transform((r) => ({ id: r.id, title: r.title, target_on: r.targetOn, area_id: r.areaId, completed_at: r.completedAt, archived_at: r.archivedAt })),
  goalItems: z.object({ goalId: id, itemId: id }).transform((r) => ({ goal_id: r.goalId, item_id: r.itemId })),
  templates: z
    .object({ id, name: templateNameSchema, kind: z.enum(["task", "checklist"]), payload: templatePayloadSchema })
    .transform((r) => ({ id: r.id, name: r.name, kind: r.kind, payload: r.payload })),
  timetables: z
    .object({ termStart: date, termEnd: date, breaks: breaksSchema, classes: classesSchema })
    .transform((r) => ({ term_start: r.termStart, term_end: r.termEnd, breaks: r.breaks, classes: r.classes })),
};

export const RESTORE_TABLES = Object.keys(ROWS) as RestoreTable[];
/** Far more than the page sends at once. */
export const BATCH_MAX = 500;

/** The rows as the database takes them, and how many were not rows Axiis could have made. */
export function readRows(table: RestoreTable, raw: readonly unknown[]): { rows: Record<string, unknown>[]; refused: number } {
  const rows: Record<string, unknown>[] = [];
  for (const each of raw) {
    const parsed = ROWS[table].safeParse(each);
    if (parsed.success) rows.push(parsed.data);
  }
  return { rows, refused: raw.length - rows.length };
}
