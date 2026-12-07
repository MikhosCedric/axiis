import { beforeAll, describe, expect, it } from "vitest";
import { createTestDb, type TestDb } from "./harness";

let db: TestDb;

beforeAll(async () => {
  db = await createTestDb();
});

const addTask = (userId: string, pinned: string | null = null) =>
  db.asUser(userId, async (tx) => {
    const { rows } = await tx.query<{ id: string; countdown_pinned_at: Date | null }>(
      "insert into items (type, title, due_on, countdown_pinned_at) values ('task', 'Exam', '2026-12-19', $1) returning id, countdown_pinned_at",
      [pinned],
    );
    return rows[0];
  });

const pinnedOf = (userId: string, id: string) =>
  db.asUser(userId, async (tx) => (await tx.query<{ countdown_pinned_at: Date | null }>("select countdown_pinned_at from items where id = $1", [id])).rows[0]?.countdown_pinned_at);

describe("items.countdown_pinned_at (0024)", () => {
  it("is null for an item made without a pin", async () => {
    const me = await db.createUser();
    const { countdown_pinned_at } = await addTask(me);
    expect(countdown_pinned_at).toBeNull();
  });

  it("pins and unpins, and keeps the time it was pinned", async () => {
    const me = await db.createUser();
    const { id } = await addTask(me);
    await db.asUser(me, (tx) => tx.query("update items set countdown_pinned_at = '2026-12-01T09:00:00Z' where id = $1", [id]));
    expect((await pinnedOf(me, id))?.toISOString()).toBe("2026-12-01T09:00:00.000Z");
    await db.asUser(me, (tx) => tx.query("update items set countdown_pinned_at = null where id = $1", [id]));
    expect(await pinnedOf(me, id)).toBeNull();
  });

  it("survives the item changing type, and leaves existing rows as they were", async () => {
    const me = await db.createUser();
    const { id } = await addTask(me, "2026-12-01T09:00:00Z");
    await db.asUser(me, (tx) => tx.query("update items set type = 'event' where id = $1", [id]));
    expect(await pinnedOf(me, id)).not.toBeNull();
  });

  it("leaves another user's pins alone", async () => {
    const me = await db.createUser();
    const other = await db.createUser();
    const { id } = await addTask(other, "2026-12-01T09:00:00Z");
    const result = await db.asUser(me, (tx) => tx.query("update items set countdown_pinned_at = null where id = $1", [id]));
    expect(result.affectedRows).toBe(0);
    expect(await pinnedOf(other, id)).not.toBeNull();
  });

  it("has a partial index over pinned rows only", async () => {
    const me = await db.createUser();
    const { rows } = await db.asUser(me, (tx) => tx.query<{ indexdef: string }>("select indexdef from pg_indexes where indexname = 'items_user_countdown'"));
    expect(rows).toHaveLength(1);
    expect(rows[0].indexdef.toLowerCase()).toContain("where");
  });
});
