import { z } from "zod";
import { TAGS_PER_ITEM, TAG_NAME_MAX } from "./tag";

/** An item title's longest, as the database allows (`items_title_length`) and `TITLE_MAX` in the capture model. */
const TITLE_MAX = 500;

/** Most templates one account keeps; the database refuses the next (migration 0019). */
export const TEMPLATES_PER_USER = 100;
/** Most lines a template keeps, so inserting one stays well inside the items rate limit (120 a minute). */
export const TEMPLATE_LINES_MAX = 50;
/** Longest template name, as the database allows. */
export const TEMPLATE_NAME_MAX = 80;
/** Largest payload, as JSON text, the database takes (`templates_payload_size`). */
export const TEMPLATE_PAYLOAD_MAX_BYTES = 16384;

export type TemplateId = string & { readonly __brand: "TemplateId" };
export type TemplateKind = "task" | "checklist";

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

/** A template as a list shows it: no payload. */
export type TemplateSummary = { id: TemplateId; name: string; kind: TemplateKind };

export type Template = TemplateSummary & { payload: TemplatePayload; createdAt: Date; updatedAt: Date };

/** The payload's size as the database measures it (`octet_length(payload::text)`), near enough: jsonb text adds a space after each colon and comma. */
export function payloadBytes(payload: TemplatePayload): number {
  const json = JSON.stringify(payload);
  const extra = (json.match(/[:,]/g) ?? []).length;
  return new TextEncoder().encode(json).length + extra;
}

/**
 * The template a typed name picks, as `/t packing` asks: the one named exactly that (any case), else the
 * first whose name starts with it, else the first that holds it. Null when none does.
 */
export function pickTemplate<T extends { name: string }>(templates: readonly T[], typed: string): T | null {
  const want = fold(typed);
  if (!want) return null;
  return (
    templates.find((t) => fold(t.name) === want) ??
    templates.find((t) => fold(t.name).startsWith(want)) ??
    templates.find((t) => fold(t.name).includes(want)) ??
    null
  );
}

const fold = (s: string) => s.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/\s+/g, " ").trim();

/** `/t packing`: the name typed after `/t`, or null when the line is not a template insert. A bare `/t` names nothing (""). */
export function templateCommand(line: string): string | null {
  const m = /^\/t(?:\s+(.*))?$/i.exec(line.trim());
  return m ? (m[1] ?? "").trim() : null;
}
