import { createClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import type { TemplateId } from "@/domain/template";
import { TemplatesMissingError } from "./repo";
import { SupabaseTemplatesRepo } from "./supabase-repo";

const ID = "00000000-0000-4000-b000-000000000001" as TemplateId;

/** A repo whose PostgREST requests are answered with `body` at `status`. */
function answering(status: number, body: unknown) {
  const db = createClient("http://db.test", "anon", {
    global: { fetch: async () => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } }) },
  });
  return new SupabaseTemplatesRepo(db);
}

const missingTable = { code: "PGRST205", message: "Could not find the table 'public.templates' in the schema cache" };

describe("SupabaseTemplatesRepo", () => {
  it("lists null while the table is missing, so the feature hides, and throws the missing error on other calls", async () => {
    const repo = answering(404, missingTable);
    expect(await repo.list()).toBeNull();
    await expect(repo.get(ID)).rejects.toBeInstanceOf(TemplatesMissingError);
    await expect(repo.remove(ID)).rejects.toBeInstanceOf(TemplatesMissingError);
  });

  it("fails on any other error", async () => {
    await expect(answering(500, { code: "XX000", message: "boom" }).list()).rejects.toThrow(/templates.list failed/);
  });

  it("parses a payload on read, and refuses one that does not match", async () => {
    const row = {
      id: ID,
      name: "Packing",
      kind: "checklist",
      created_at: "2030-03-11T09:00:00+00:00",
      updated_at: "2030-03-11T09:00:00+00:00",
      payload: { title: "Packing", type: "checklist", areaId: null, tags: [], lines: [{ title: "Passport" }] },
    };
    expect(await answering(200, [row]).get(ID)).toMatchObject({ name: "Packing", payload: { lines: [{ title: "Passport" }] } });
    expect(await answering(200, []).get(ID)).toBeNull();
    await expect(answering(200, [{ ...row, payload: { title: "x" } }]).get(ID)).rejects.toThrow();
  });
});
