import { beforeAll, describe, expect, it } from "vitest";
import { createTestDb, type TestDb } from "./harness";

let db: TestDb;

beforeAll(async () => {
  db = await createTestDb();
});

const DATE = "2026-10-06";
const FROM = "2026-10-05T22:00:00Z";
const TO = "2026-10-06T22:00:00Z";

describe("archive (0020)", () => {
  it("adds archived_at to areas and items, null by default", async () => {
    const { rows } = await db.admin.query<{ table_name: string; is_nullable: string; data_type: string }>(
      "select table_name, is_nullable, data_type from information_schema.columns where table_schema = 'public' and column_name = 'archived_at' and table_name in ('areas', 'items') order by table_name",
    );
    expect(rows).toEqual([
      { table_name: "areas", is_nullable: "YES", data_type: "timestamp with time zone" },
      { table_name: "items", is_nullable: "YES", data_type: "timestamp with time zone" },
    ]);
    const me = await db.createUser();
    const archived = await db.asUser(me, async (tx) => (await tx.query<{ archived_at: string | null }>("select archived_at from areas")).rows);
    expect(archived.every((r) => r.archived_at === null)).toBe(true);
  });

  it("has partial indexes for the archived rows", async () => {
    const { rows } = await db.admin.query<{ indexname: string; indexdef: string }>(
      "select indexname, indexdef from pg_indexes where schemaname = 'public' and indexname in ('items_user_archived', 'areas_user_archived') order by indexname",
    );
    expect(rows.map((r) => r.indexname)).toEqual(["areas_user_archived", "items_user_archived"]);
    for (const r of rows) expect(r.indexdef).toMatch(/WHERE \(\(archived_at IS NOT NULL\) AND \(deleted_at IS NULL\)\)/);
  });

  it("archives only a top-level item", async () => {
    const me = await db.createUser();
    const line = await db.asUser(me, async (tx) => {
      const list = (await tx.query<{ id: string }>("insert into items (type, title) values ('checklist', 'Coats') returning id")).rows[0].id;
      const child = (await tx.query<{ id: string }>("insert into items (type, title, parent_id) values ('task', 'Scarf', $1) returning id", [list])).rows[0].id;
      await tx.query("update items set archived_at = now() where id = $1", [list]);
      return child;
    });
    await expect(db.asUser(me, (tx) => tx.query("update items set archived_at = now() where id = $1", [line]))).rejects.toThrow(/items_archived_top_level/);
  });

  it("lets a user archive only their own rows: RLS is unchanged", async () => {
    const me = await db.createUser();
    const other = await db.createUser();
    const result = await db.asUser(me, (tx) => tx.query("update areas set archived_at = now() where user_id = $1", [other]));
    expect(result.affectedRows).toBe(0);
    const theirs = await db.asUser(other, async (tx) => (await tx.query<{ n: number }>("select count(*)::int as n from areas where archived_at is not null")).rows[0].n);
    expect(theirs).toBe(0);
  });

  it("keeps an archived area's name taken", async () => {
    const me = await db.createUser();
    await db.asUser(me, (tx) => tx.query("update areas set archived_at = now() where name = 'Work'"));
    await expect(db.asUser(me, (tx) => tx.query("insert into areas (name) values ('work')"))).rejects.toThrow(/areas_user_name_live/);
  });

  it("leaves archived items and items of archived areas out of open_counts_by_area", async () => {
    const me = await db.createUser();
    const counts = await db.asUser(me, async (tx) => {
      const id = async (name: string) => (await tx.query<{ id: string }>("select id from areas where name = $1", [name])).rows[0].id;
      const [work, home] = [await id("Work"), await id("Home")];
      for (const areaId of [work, work, home]) await tx.query("insert into items (type, title, area_id, scheduled_on) values ('task', 't', $1, $2)", [areaId, DATE]);
      await tx.query("insert into items (type, title, area_id, scheduled_on, archived_at) values ('checklist', 'shelved', $1, $2, now())", [work, DATE]);
      await tx.query("update areas set archived_at = now() where id = $1", [home]);
      return (
        await tx.query<{ name: string; open: number }>(
          "select a.name, c.open from public.open_counts_by_area($1, $2, $3) c join areas a on a.id = c.area_id order by a.name",
          [FROM, TO, DATE],
        )
      ).rows;
    });
    expect(counts).toEqual([{ name: "Work", open: 2 }]);
  });
});
