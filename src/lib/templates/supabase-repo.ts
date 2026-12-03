import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { TEMPLATES_PER_USER, templatePayloadSchema, type Template, type TemplateId, type TemplateSummary } from "@/domain/template";
import { TemplatesMissingError, type NewTemplate, type TemplatesRepo } from "./repo";

type QueryResult = { data: unknown; error: { message: string; code?: string } | null };

export class TemplatesRepoError extends Error {
  override name = "TemplatesRepoError";
}

/** PostgREST's "no such table in the schema cache", and Postgres's "relation does not exist". */
const MISSING_TABLE = new Set(["PGRST205", "42P01"]);

const SUMMARY_COLUMNS = "id,name,kind";
const FULL_COLUMNS = "id,name,kind,payload,created_at,updated_at";

const kind = z.enum(["task", "checklist"]);

const summaryRow = z
  .object({ id: z.string(), name: z.string(), kind })
  .transform((r): TemplateSummary => ({ id: r.id as TemplateId, name: r.name, kind: r.kind }));

/** The payload is the app's own JSON, read back through its schema: a row that does not match throws rather than inserting something odd. */
const fullRow = z
  .object({ id: z.string(), name: z.string(), kind, payload: templatePayloadSchema, created_at: z.string(), updated_at: z.string() })
  .transform(
    (r): Template => ({
      id: r.id as TemplateId,
      name: r.name,
      kind: r.kind,
      payload: r.payload,
      createdAt: new Date(r.created_at),
      updatedAt: new Date(r.updated_at),
    }),
  );

const missing = (result: QueryResult) => result.error !== null && MISSING_TABLE.has(result.error.code ?? "");

function unwrap<T>(operation: string, result: QueryResult, parse: (raw: unknown) => T): T {
  if (missing(result)) throw new TemplatesMissingError(`templates.${operation}: the table is missing`, { cause: result.error });
  if (result.error) throw new TemplatesRepoError(`templates.${operation} failed: ${result.error.message}`, { cause: result.error });
  return parse(result.data);
}

/** Row Level Security scopes every query to the client's signed-in user, and `user_id` defaults to `auth.uid()` on insert. */
export class SupabaseTemplatesRepo implements TemplatesRepo {
  constructor(private readonly db: SupabaseClient) {}

  async list(): Promise<TemplateSummary[] | null> {
    const result = await this.db.from("templates").select(SUMMARY_COLUMNS).order("name").order("id").limit(TEMPLATES_PER_USER * 2);
    if (missing(result)) return null;
    return unwrap("list", result, (raw) => z.array(summaryRow).parse(raw));
  }

  async get(id: TemplateId): Promise<Template | null> {
    const result = await this.db.from("templates").select(FULL_COLUMNS).eq("id", id).limit(1);
    return unwrap("get", result, (raw) => {
      const [row] = z.array(z.unknown()).parse(raw);
      return row === undefined ? null : fullRow.parse(row);
    });
  }

  async create({ name, kind, payload }: NewTemplate): Promise<TemplateSummary> {
    const result = await this.db.from("templates").insert({ name, kind, payload }).select(SUMMARY_COLUMNS).single();
    return unwrap("create", result, (raw) => summaryRow.parse(raw));
  }

  async rename(id: TemplateId, name: string): Promise<TemplateSummary> {
    const result = await this.db.from("templates").update({ name }).eq("id", id).select(SUMMARY_COLUMNS).single();
    return unwrap("rename", result, (raw) => summaryRow.parse(raw));
  }

  async remove(id: TemplateId): Promise<void> {
    const result = await this.db.from("templates").delete().eq("id", id);
    unwrap("remove", result, () => undefined);
  }
}
