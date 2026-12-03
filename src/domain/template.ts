import { z } from "zod";
import { TAGS_PER_ITEM, TAG_NAME_MAX } from "./tag";
import { TEMPLATE_LINES_MAX, TEMPLATE_NAME_MAX, type TemplateSummary } from "./template-name";

export * from "./template-name";

/** An item title's longest, as the database allows (`items_title_length`) and `TITLE_MAX` in the capture model. */
const TITLE_MAX = 500;

export const templateNameSchema = z.string().trim().min(1).max(TEMPLATE_NAME_MAX);

/** What a template copies: the item's title, type, area and tags, and its open lines' titles, in order. */
export const templatePayloadSchema = z.object({
  title: z.string().trim().min(1).max(TITLE_MAX),
  type: z.enum(["task", "checklist"]),
  areaId: z.uuid().nullable(),
  tags: z.array(z.string().min(1).max(TAG_NAME_MAX)).max(TAGS_PER_ITEM),
  lines: z.array(z.object({ title: z.string().trim().min(1).max(TITLE_MAX) })).max(TEMPLATE_LINES_MAX),
});

export type TemplatePayload = z.infer<typeof templatePayloadSchema>;

export type Template = TemplateSummary & { payload: TemplatePayload; createdAt: Date; updatedAt: Date };

/** The payload's size as the database measures it (`octet_length(payload::text)`), near enough: jsonb text adds a space after each colon and comma. */
export function payloadBytes(payload: TemplatePayload): number {
  const json = JSON.stringify(payload);
  const extra = (json.match(/[:,]/g) ?? []).length;
  return new TextEncoder().encode(json).length + extra;
}
