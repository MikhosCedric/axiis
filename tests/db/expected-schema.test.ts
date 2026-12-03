import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { EXPECTED_SCHEMA } from "../../src/lib/health/expected-schema";

// Each line of src/lib/health/expected-schema.ts names a migration that really creates what it expects, so a typo there
// cannot make /api/health report a healthy database as broken (or the reverse).
const dir = join(__dirname, "../../supabase/migrations");

describe("src/lib/health/expected-schema.ts", () => {
  it.each(EXPECTED_SCHEMA.map((e) => [e.migration, e] as const))("matches %s", (migration, e) => {
    const file = readdirSync(dir).find((f) => f === `${migration}.sql`);
    expect(file, `${migration}.sql exists`).toBeDefined();
    const sql = readFileSync(join(dir, file!), "utf8").toLowerCase();
    if (e.kind === "column") expect(sql).toMatch(new RegExp(`alter table public\\.${e.table} add column ${e.column}\\b`));
    if (e.kind === "table") expect(sql).toContain(`create table public.${e.table} (`);
    if (e.kind === "rpc") {
      expect(sql).toMatch(new RegExp(`create (or replace )?function public\\.${e.fn}\\(`));
      for (const arg of Object.keys(e.args)) expect(sql).toContain(arg);
    }
  });
});
