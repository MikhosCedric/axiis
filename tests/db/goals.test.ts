import { beforeAll, describe, expect, it } from "vitest";
import { createTestDb, type TestDb } from "./harness";

let db: TestDb;

beforeAll(async () => {
  db = await createTestDb();
});

const QUOTA = { code: "54000", message: expect.stringMatching(/^quota exceeded/) };

type Q = { query: <T = unknown>(sql: string, p?: unknown[]) => Promise<{ rows: T[] }> };
const goal = async (tx: Q, title = "Finish thesis") => (await tx.query<{ id: string }>("insert into goals (title) values ($1) returning id", [title])).rows[0].id;
const item = async (tx: Q, title = "Chapter 1") => (await tx.query<{ id: string }>("insert into items (type, title) values ('task', $1) returning id", [title])).rows[0].id;
const link = (tx: Q, g: string, i: string) => tx.query("insert into goal_items (goal_id, item_id) values ($1, $2)", [g, i]);

describe("goals (0025)", () => {
  it("are each user's own: nobody else can read, change or delete them, and anon sees nothing", async () => {
    const a = await db.createUser();
    const b = await db.createUser();
    const { g, i } = await db.asUser(a, async (tx) => {
      const g = await goal(tx);
      const i = await item(tx);
      await link(tx, g, i);
      return { g, i };
    });
    expect(await db.asUser(b, async (tx) => (await tx.query("select id from goals")).rows)).toHaveLength(0);
    expect(await db.asUser(b, async (tx) => (await tx.query("select item_id from goal_items")).rows)).toHaveLength(0);
    expect((await db.asUser(b, (tx) => tx.query("update goals set title = 'Mine' where id = $1", [g]))).affectedRows).toBe(0);
    expect((await db.asUser(b, (tx) => tx.query("delete from goal_items where item_id = $1", [i]))).affectedRows).toBe(0);
    await expect(db.asAnon((tx) => tx.query("select id from goals"))).rejects.toThrow(/permission denied/);
    await expect(db.asAnon((tx) => tx.query("select item_id from goal_items"))).rejects.toThrow(/permission denied/);
    await expect(db.asUser(b, (tx) => tx.query("insert into goals (user_id, title) values ($1, 'x')", [a]))).rejects.toThrow(/row-level security/);
  });

  it("cannot link another user's item or goal: integrity is a foreign key, not app code", async () => {
    const a = await db.createUser();
    const b = await db.createUser();
    const theirItem = await db.asUser(a, (tx) => item(tx));
    const theirGoal = await db.asUser(a, (tx) => goal(tx));
    const mine = await db.asUser(b, async (tx) => ({ g: await goal(tx, "Mine"), i: await item(tx, "Mine") }));
    await expect(db.asUser(b, (tx) => link(tx, mine.g, theirItem))).rejects.toThrow(/goal_items_item_fk/);
    await expect(db.asUser(b, (tx) => link(tx, theirGoal, mine.i))).rejects.toThrow(/goal_items_goal_fk/);
  });

  it("refuse an empty or over-long title", async () => {
    const me = await db.createUser();
    await expect(db.asUser(me, (tx) => goal(tx, ""))).rejects.toThrow(/goals_title_length/);
    await expect(db.asUser(me, (tx) => goal(tx, "x".repeat(121)))).rejects.toThrow(/goals_title_length/);
    await db.asUser(me, (tx) => goal(tx, "x".repeat(120)));
  });

  it("put an item in one goal at most; linking it to another is an update", async () => {
    const me = await db.createUser();
    const { g1, g2, i } = await db.asUser(me, async (tx) => {
      const g1 = await goal(tx, "One");
      const g2 = await goal(tx, "Two");
      const i = await item(tx);
      await link(tx, g1, i);
      return { g1, g2, i };
    });
    await expect(db.asUser(me, (tx) => link(tx, g2, i))).rejects.toThrow(/goal_items_pkey/);
    await db.asUser(me, (tx) => tx.query("update goal_items set goal_id = $1 where item_id = $2", [g2, i]));
    const rows = (await db.admin.query<{ goal_id: string }>("select goal_id from goal_items where item_id = $1", [i])).rows;
    expect(rows).toEqual([{ goal_id: g2 }]);
    expect(rows[0].goal_id).not.toBe(g1);
  });

  it("keep the link when an item is soft-deleted, and drop it when the item is removed for good", async () => {
    const me = await db.createUser();
    const i = await db.asUser(me, async (tx) => {
      const g = await goal(tx);
      const i = await item(tx);
      await link(tx, g, i);
      await tx.query("update items set deleted_at = now() where id = $1", [i]);
      return i;
    });
    expect((await db.admin.query("select 1 from goal_items where item_id = $1", [i])).rows).toHaveLength(1);
    await db.admin.query("delete from items where id = $1", [i]);
    expect((await db.admin.query("select 1 from goal_items where item_id = $1", [i])).rows).toHaveLength(0);
  });

  it("drop a goal's links and leave its items when the goal row is deleted", async () => {
    const me = await db.createUser();
    const { g, i } = await db.asUser(me, async (tx) => {
      const g = await goal(tx);
      const i = await item(tx);
      await link(tx, g, i);
      return { g, i };
    });
    await db.asUser(me, (tx) => tx.query("delete from goals where id = $1", [g]));
    expect((await db.admin.query("select 1 from goal_items where item_id = $1", [i])).rows).toHaveLength(0);
    expect((await db.admin.query("select 1 from items where id = $1", [i])).rows).toHaveLength(1);
  });

  it("can be put back under the same id after a delete, with their stamps, and linked again (the app's Undo)", async () => {
    const me = await db.createUser();
    const { g, i } = await db.asUser(me, async (tx) => {
      const g = await goal(tx);
      const i = await item(tx);
      await link(tx, g, i);
      return { g, i };
    });
    await db.asUser(me, async (tx) => {
      await tx.query("delete from goals where id = $1", [g]);
      await tx.query("insert into goals (id, title, completed_at, archived_at) values ($1, 'Finish thesis', now(), now())", [g]);
      await link(tx, g, i);
    });
    const back = await db.admin.query<{ completed: boolean; archived: boolean }>("select completed_at is not null as completed, archived_at is not null as archived from goals where id = $1", [g]);
    expect(back.rows).toEqual([{ completed: true, archived: true }]);
    expect((await db.admin.query("select 1 from goal_items where goal_id = $1 and item_id = $2", [g, i])).rows).toHaveLength(1);
  });

  it("keep an archived or completed goal's links", async () => {
    const me = await db.createUser();
    const i = await db.asUser(me, async (tx) => {
      const g = await goal(tx);
      const i = await item(tx);
      await link(tx, g, i);
      await tx.query("update goals set archived_at = now(), completed_at = now() where id = $1", [g]);
      return i;
    });
    expect((await db.admin.query("select 1 from goal_items where item_id = $1", [i])).rows).toHaveLength(1);
  });

  it("go with the account", async () => {
    const me = await db.createUser();
    await db.asUser(me, async (tx) => {
      const g = await goal(tx);
      const i = await item(tx);
      await link(tx, g, i);
    });
    await db.admin.query("delete from auth.users where id = $1", [me]);
    expect((await db.admin.query("select 1 from goals where user_id = $1", [me])).rows).toHaveLength(0);
    expect((await db.admin.query("select 1 from goal_items where user_id = $1", [me])).rows).toHaveLength(0);
  });

  it("stop at 100 goals an account", async () => {
    const me = await db.createUser();
    await db.seed("insert into goals (user_id, title, created_at) select $1, 'g' || n, now() - interval '1 day' from generate_series(1, 100) n", [me]);
    await expect(db.asUser(me, (tx) => goal(tx))).rejects.toMatchObject(QUOTA);
  });
});
