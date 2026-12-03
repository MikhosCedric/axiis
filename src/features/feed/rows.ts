import { z } from "zod";
import type { ItemId, LocalDate, Schedule } from "@/domain/item";
import { parseRule } from "@/domain/recurrence";
import type { FeedItem } from "./plan";

/** What `calendar_feed_items` returns for a live token. Null (a wrong or revoked token) is handled by the caller. */
const payloadSchema = z.object({
  time_zone: z.string(),
  items: z.array(z.unknown()),
});

const rowSchema = z.object({
  id: z.uuid(),
  title: z.string(),
  status: z.enum(["open", "done", "dropped"]),
  start_at: z.string().nullable(),
  end_at: z.string().nullable(),
  scheduled_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
  rrule: z.string().nullable(),
  series_id: z.uuid().nullable(),
  original_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
  area: z.string().nullable(),
});

export type FeedData = { timeZone: string; items: FeedItem[] };

function scheduleOf(row: z.infer<typeof rowSchema>): Schedule | null {
  if (row.start_at && row.end_at && !row.scheduled_on) {
    const start = new Date(row.start_at);
    const end = new Date(row.end_at);
    return Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start ? null : { kind: "timed", start, end };
  }
  if (row.scheduled_on && !row.start_at && !row.end_at) return { kind: "day", on: row.scheduled_on as LocalDate };
  if (!row.start_at && !row.end_at && !row.scheduled_on) return { kind: "unscheduled" };
  return null;
}

/** One row, or null when it is malformed: one bad row leaves itself out, never the whole feed. */
export function feedItemFromRow(raw: unknown): FeedItem | null {
  const parsed = rowSchema.safeParse(raw);
  if (!parsed.success) return null;
  const row = parsed.data;
  const schedule = scheduleOf(row);
  if (!schedule) return null;
  const rule = row.rrule === null ? null : parseRule(row.rrule);
  if (row.rrule !== null && rule === null) return null;
  return {
    id: row.id as ItemId,
    title: row.title,
    status: row.status,
    schedule,
    rule,
    override: row.series_id && row.original_on ? { seriesId: row.series_id as ItemId, originalOn: row.original_on as LocalDate } : null,
    area: row.area,
  };
}

/** The function's answer, or null for a wrong or revoked token. Throws when the answer is not the expected shape. */
export function feedDataFromPayload(raw: unknown, resolveZone: (name: string) => string): FeedData | null {
  if (raw === null) return null;
  const payload = payloadSchema.parse(raw);
  return {
    timeZone: resolveZone(payload.time_zone),
    items: payload.items.map(feedItemFromRow).filter((i): i is FeedItem => i !== null),
  };
}
