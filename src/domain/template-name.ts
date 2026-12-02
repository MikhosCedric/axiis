// The parts of templates a client component needs, with no zod, so classic zod stays out of client chunks.
// The payload's schema lives in ./template.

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

/** A template as a list shows it: no payload. */
export type TemplateSummary = { id: TemplateId; name: string; kind: TemplateKind };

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
