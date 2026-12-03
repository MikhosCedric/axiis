import { beforeAll, describe, expect, it } from "vitest";
import { createTestDb, type TestDb } from "./harness";

let db: TestDb;

beforeAll(async () => {
  db = await createTestDb();
});

describe("indexes that back product queries", () => {
  it.each(["links_user_to", "item_tags_user_tag", "items_user_start_at", "items_user_scheduled_on", "items_user_parent"])(
    "has %s",
    async (name) => {
      const { rows } = await db.admin.query<{ indexname: string }>("select indexname from pg_indexes where schemaname = 'public' and indexname = $1", [name]);
      expect(rows).toHaveLength(1);
    },
  );

  it("backs the Linked from read, links by target, with an index led by user and target", async () => {
    const { rows } = await db.admin.query<{ indexdef: string }>("select indexdef from pg_indexes where indexname = 'links_user_to'");
    expect(rows[0].indexdef).toMatch(/\(user_id, to_id\)/);
  });
});

describe("constraint names the app embeds by", () => {
  it("names links' source key links_user_id_from_id_fkey, which search-result counts embed through", async () => {
    const { rows } = await db.admin.query<{ def: string }>(
      "select pg_get_constraintdef(oid) as def from pg_constraint where conname = 'links_user_id_from_id_fkey' and conrelid = 'public.links'::regclass",
    );
    expect(rows.map((r) => r.def)).toEqual([expect.stringMatching(/FOREIGN KEY \(user_id, from_id\) REFERENCES (public\.)?items\(user_id, id\)/)]);
  });
});
