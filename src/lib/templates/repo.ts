import type { Template, TemplateId, TemplateKind, TemplatePayload, TemplateSummary } from "@/domain/template";

/** Thrown by a call when the `templates` table is not there yet (migration 0019 not applied), so the feature can hide itself. */
export class TemplatesMissingError extends Error {
  override name = "TemplatesMissingError";
}

export type NewTemplate = { name: string; kind: TemplateKind; payload: TemplatePayload };

/**
 * Persistence boundary for templates. Name rules and limits live in the template commands; this port stores
 * what it is given and parses what it reads.
 */
export interface TemplatesRepo {
  /** Every template, by name, without payloads; null when the table is not there yet. */
  list(): Promise<TemplateSummary[] | null>;
  /** One template with its payload, parsed; null when there is none with that id. Throws when the payload does not parse. */
  get(id: TemplateId): Promise<Template | null>;
  create(input: NewTemplate): Promise<TemplateSummary>;
  rename(id: TemplateId, name: string): Promise<TemplateSummary>;
  /** Deletes it for good. One already gone counts as deleted. */
  remove(id: TemplateId): Promise<void>;
}
