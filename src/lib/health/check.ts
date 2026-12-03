import type { SupabaseClient } from "@supabase/supabase-js";
import { EXPECTED_SCHEMA, expectationName, type SchemaExpectation } from "../../../supabase/expected-schema";

/**
 * What GET /api/health answers. Probes go through the anon key with no session, so they touch no user's rows:
 * anon has no grant on any table or function, and Postgres resolves names before it checks grants, so
 *
 * - `42501` (permission denied) means the table, column or function exists;
 * - `42703`, `PGRST204` or `PGRST100` means a column is missing, `PGRST205` or `42P01` a table, `PGRST202` or
 *   `42883` a function;
 * - anything else (no answer, a timeout, PostgREST's own 5xx codes) means the check could not tell.
 */
export type Health = {
  ok: boolean;
  db: "up" | "down" | "skipped";
  schema: "ok" | "missing" | "unknown" | "skipped";
  /** Names from supabase/expected-schema.ts the database lacks, when `schema` is `missing`. */
  missing?: string[];
  version: string;
};

type Probe = "present" | "missing" | "unknown";

const PRESENT = new Set(["42501"]);
const MISSING = new Set(["42703", "PGRST204", "PGRST100", "PGRST205", "42P01", "PGRST202", "42883"]);
const TIMEOUT_MS = 4000;

function classify(error: { code?: string } | null): Probe {
  if (!error) return "present";
  const code = error.code ?? "";
  if (PRESENT.has(code)) return "present";
  if (MISSING.has(code)) return "missing";
  return "unknown";
}

async function probe(db: SupabaseClient, e: SchemaExpectation): Promise<Probe> {
  const signal = AbortSignal.timeout(TIMEOUT_MS);
  // limit(0): even with a grant, no row comes back. GET for the functions: a read-only transaction. No retries: the
  // monitor asks again on its own schedule, and a quick answer beats a late one.
  const { error } =
    e.kind === "rpc"
      ? await db.rpc(e.fn, e.args, { get: true }).abortSignal(signal).retry(false)
      : await db
          .from(e.table)
          .select(e.kind === "column" ? e.column : "*")
          .limit(0)
          .abortSignal(signal)
          .retry(false);
  return classify(error);
}

/** The database answers when Postgres itself refuses anon on a table from the first migration (or, with a grant, returns nothing). */
async function databaseUp(db: SupabaseClient): Promise<boolean> {
  const { error } = await db.from("areas").select("id").limit(0).abortSignal(AbortSignal.timeout(TIMEOUT_MS)).retry(false);
  return classify(error) === "present";
}

export async function checkHealth(
  db: SupabaseClient,
  { version, expected = EXPECTED_SCHEMA }: { version: string; expected?: readonly SchemaExpectation[] },
): Promise<Health> {
  // A thrown fetch (supabase-js normally returns it as an error) counts as down, never as a 500.
  const up = await databaseUp(db).catch(() => false);
  if (!up) return { ok: false, db: "down", schema: "unknown", version };

  const results = await Promise.all(expected.map((e) => probe(db, e).catch((): Probe => "unknown")));
  const missing = expected.filter((_, i) => results[i] === "missing").map(expectationName);
  if (missing.length > 0) return { ok: false, db: "up", schema: "missing", missing, version };
  if (results.includes("unknown")) return { ok: false, db: "up", schema: "unknown", version };
  return { ok: true, db: "up", schema: "ok", version };
}
