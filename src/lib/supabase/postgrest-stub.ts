import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/** For tests only. Error bodies PostgREST really sends for a column the database does not have. */
export const missingColumnBodies = {
  /** Postgres's own error, for a column in `select`, a filter, an `or=(...)` filter or an `order`. */
  "42703": (table: string, column: string) => ({
    code: "42703",
    details: null,
    hint: null,
    message: `column ${table}.${column} does not exist`,
  }),
  /** PostgREST's schema-cache check. */
  PGRST204: (table: string, column: string) => ({
    code: "PGRST204",
    details: null,
    hint: null,
    message: `Could not find the '${column}' column of '${table}' in the schema cache`,
  }),
  /** PostgREST's parse error, naming the column only in the details. */
  PGRST100: (_table: string, column: string) => ({
    code: "PGRST100",
    details: `unexpected "${column}" expecting column name`,
    hint: null,
    message: '"failed to parse select parameter"',
  }),
} as const;

export type MissingColumnCode = keyof typeof missingColumnBodies;

export type StubRequest = { method: string; table: string; search: string; params: URLSearchParams };

/**
 * For tests only. A Supabase client over a PostgREST stand-in for a database that lacks `missing` columns. Any
 * request naming one (in `select`, a filter key, an `or`/`and` filter, or `order`) is refused with 400 and
 * `code`'s body. Like the real server, a refused `HEAD` (a `count` with `head: true`) has no body at all.
 * Other reads answer `rows` (or `[]`).
 */
export function postgrestStub({
  missing,
  code = "42703",
  rows = () => [],
}: {
  missing: readonly string[];
  code?: MissingColumnCode;
  rows?: (request: StubRequest) => unknown[];
}): { db: SupabaseClient; requests: StubRequest[] } {
  const requests: StubRequest[] = [];
  const db = createClient("http://db.test", "anon", {
    global: {
      fetch: async (input, init) => {
        const url = new URL(String(input));
        const method = (init?.method ?? "GET").toUpperCase();
        const table = url.pathname.split("/").at(-1) ?? "";
        const request = { method, table, search: decodeURIComponent(url.search), params: url.searchParams };
        requests.push(request);
        const named = [...url.searchParams].flatMap(([key, value]) => [key, value]).join(" ");
        const column = missing.find((c) => new RegExp(`\\b${c}\\b`).test(named));
        if (column) {
          if (method === "HEAD") return new Response(null, { status: 400, statusText: "Bad Request" });
          return new Response(JSON.stringify(missingColumnBodies[code](table, column)), {
            status: 400,
            headers: { "content-type": "application/json" },
          });
        }
        const found = rows(request);
        if (method === "HEAD") return new Response(null, { status: 200, headers: { "content-range": `*/${found.length}` } });
        const accept = new Headers(init?.headers).get("accept") ?? "";
        const body = accept.includes("vnd.pgrst.object") ? (found[0] ?? null) : found;
        return new Response(JSON.stringify(body), {
          status: 200,
          headers: { "content-type": "application/json", "content-range": `0-${Math.max(found.length - 1, 0)}/${found.length}` },
        });
      },
    },
  });
  return { db, requests };
}
