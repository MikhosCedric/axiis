import { createClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import { EXPECTED_SCHEMA } from "../../../supabase/expected-schema";
import { checkHealth } from "./check";

// Bodies as the hosted PostgREST really sends them to the anon key (checked against the project on 2026-12-03).
const denied = (what: string) => ({ status: 401, body: { code: "42501", details: null, hint: null, message: `permission denied for ${what}` } });
const noColumn = (table: string, column: string) => ({
  status: 400,
  body: { code: "42703", details: null, hint: null, message: `column ${table}.${column} does not exist` },
});
const noTable = (table: string) => ({
  status: 404,
  body: { code: "PGRST205", details: null, hint: null, message: `Could not find the table 'public.${table}' in the schema cache` },
});
const noFunction = (fn: string) => ({
  status: 404,
  body: { code: "PGRST202", details: null, hint: null, message: `Could not find the function public.${fn} in the schema cache` },
});

type Answer = { status: number; body: unknown } | "network-error";

/** A client whose every request goes to `answer`, given the table or `rpc/<fn>` and the select. */
function stubbed(answer: (target: string, select: string) => Answer) {
  const seen: string[] = [];
  const db = createClient("http://db.test", "anon", {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: async (input) => {
        const url = new URL(String(input));
        const target = url.pathname.replace(/^\/rest\/v1\//, "");
        const select = url.searchParams.get("select") ?? "";
        seen.push(`${target}?${select}`);
        const a = answer(target, select);
        if (a === "network-error") throw new TypeError("fetch failed");
        return new Response(JSON.stringify(a.body), { status: a.status, headers: { "content-type": "application/json" } });
      },
    },
  });
  return { db, seen };
}

const allPresent = (target: string) => (target.startsWith("rpc/") ? denied(`function ${target.slice(4)}`) : denied(`table ${target}`));

describe("checkHealth", () => {
  it("is ok when every expected column, table and function answers permission denied", async () => {
    const { db, seen } = stubbed(allPresent);
    expect(await checkHealth(db, { version: "abc1234" })).toEqual({ ok: true, db: "up", schema: "ok", version: "abc1234" });
    // One database probe, then one per expectation, each asking for no rows.
    expect(seen).toHaveLength(EXPECTED_SCHEMA.length + 1);
    expect(seen).toContain("items?estimate_minutes");
    expect(seen).toContain("rpc/search_items?");
  });

  it("is also ok if anon were ever granted access, since limit 0 returns no rows", async () => {
    const { db } = stubbed(() => ({ status: 200, body: [] }));
    expect((await checkHealth(db, { version: "v" })).ok).toBe(true);
  });

  it("names a column the database lacks (400, 42703)", async () => {
    const { db } = stubbed((target, select) =>
      target === "items" && select === "archived_at" ? noColumn("items", "archived_at") : allPresent(target),
    );
    expect(await checkHealth(db, { version: "v" })).toEqual({
      ok: false,
      db: "up",
      schema: "missing",
      missing: ["items.archived_at"],
      version: "v",
    });
  });

  it("names a table the database lacks (404, PGRST205) and a function (404, PGRST202)", async () => {
    const { db } = stubbed((target) =>
      target === "templates" ? noTable("templates") : target === "rpc/search_items" ? noFunction("search_items") : allPresent(target),
    );
    const health = await checkHealth(db, { version: "v" });
    expect(health.ok).toBe(false);
    expect(health.schema).toBe("missing");
    expect(health.missing).toEqual(["templates", "search_items()"]);
  });

  it("reports the database down when the API cannot be reached, without throwing", async () => {
    const { db, seen } = stubbed(() => "network-error");
    expect(await checkHealth(db, { version: "v" })).toEqual({ ok: false, db: "down", schema: "unknown", version: "v" });
    expect(seen).toHaveLength(1);
  });

  it("reports the database down when PostgREST answers but Postgres does not (503, PGRST001)", async () => {
    const { db } = stubbed(() => ({ status: 503, body: { code: "PGRST001", details: null, hint: null, message: "Database client error" } }));
    expect(await checkHealth(db, { version: "v" })).toMatchObject({ ok: false, db: "down" });
  });

  it("says unknown, not ok, when a probe gets an answer it cannot read", async () => {
    const { db } = stubbed((target) => (target === "calendar_feeds" ? { status: 500, body: { message: "upstream" } } : allPresent(target)));
    expect(await checkHealth(db, { version: "v" })).toEqual({ ok: false, db: "up", schema: "unknown", version: "v" });
  });
});
