import { beforeAll, describe, expect, it } from "vitest";
import { createTestDb, type TestDb } from "./harness";

let db: TestDb;

beforeAll(async () => {
  db = await createTestDb();
});

const QUOTA = { code: "54000", message: expect.stringMatching(/^quota exceeded/) };
const RATE_LIMITED = { code: "54R01", message: expect.stringMatching(/^rate limited/) };

const payload = (lines = 2) =>
  JSON.stringify({ title: "Packing", type: "checklist", areaId: null, tags: [], lines: Array.from({ length: lines }, (_, i) => ({ title: `Line ${i}` })) });

const insertOne = (name = "Packing", body = payload()) =>
  `insert into templates (name, kind, payload) values ('${name}', 'checklist', '${body}'::jsonb) returning id`;

const count = async (user: string) =>
  (await db.admin.query<{ n: number }>("select count(*)::int as n from templates where user_id = $1", [user])).rows[0].n;

describe("templates", () => {
  it("are each user's own: another user can neither read, change nor delete them, and anon sees nothing", async () => {
    const a = await db.createUser();
    const b = await db.createUser();
    const id = await db.asUser(a, async (tx) => (await tx.query<{ id: string }>(insertOne())).rows[0].id);

    expect(await db.asUser(a, async (tx) => (await tx.query("select id from templates")).rows)).toHaveLength(1);
    expect(await db.asUser(b, async (tx) => (await tx.query("select id from templates")).rows)).toHaveLength(0);
    expect((await db.asUser(b, (tx) => tx.query("update templates set name = 'Mine' where id = $1", [id]))).affectedRows).toBe(0);
    expect((await db.asUser(b, (tx) => tx.query("delete from templates where id = $1", [id]))).affectedRows).toBe(0);
    await expect(db.asAnon((tx) => tx.query("select id from templates"))).rejects.toThrow(/permission denied/);
    // One user cannot insert a row in another's name.
    await expect(
      db.asUser(b, (tx) => tx.query(`insert into templates (user_id, name, kind, payload) values ($1, 'x', 'task', '{}'::jsonb)`, [a])),
    ).rejects.toThrow(/row-level security/);

    expect((await db.asUser(a, (tx) => tx.query("update templates set name = 'Trip' where id = $1", [id]))).affectedRows).toBe(1);
    expect((await db.asUser(a, (tx) => tx.query("delete from templates where id = $1", [id]))).affectedRows).toBe(1);
  });

  it("refuse a name that is empty or too long, a kind that is not a task or checklist, and a payload that is not an object", async () => {
    const user = await db.createUser();
    const tryInsert = (sql: string) => db.asUser(user, (tx) => tx.query(sql));
    await expect(tryInsert(insertOne(""))).rejects.toThrow(/templates_name_length/);
    await expect(tryInsert(insertOne("x".repeat(81)))).rejects.toThrow(/templates_name_length/);
    await expect(tryInsert("insert into templates (name, kind, payload) values ('x', 'note', '{}'::jsonb)")).rejects.toThrow(/templates_kind/);
    await expect(tryInsert("insert into templates (name, kind, payload) values ('x', 'task', '[]'::jsonb)")).rejects.toThrow(/templates_payload_object/);
  });

  it("refuse a payload over 16 KB", async () => {
    const user = await db.createUser();
    const big = JSON.stringify({ title: "x", type: "task", areaId: null, tags: [], lines: [{ title: "y".repeat(16400) }] });
    await expect(db.asUser(user, (tx) => tx.query(insertOne("Big", big)))).rejects.toThrow(/templates_payload_size/);
    // 50 lines of 300 characters fits.
    const fits = JSON.stringify({ title: "x", type: "task", areaId: null, tags: [], lines: Array.from({ length: 50 }, () => ({ title: "y".repeat(300) })) });
    await db.asUser(user, (tx) => tx.query(insertOne("Fits", fits)));
    expect(await count(user)).toBe(1);
  });

  it("stop at 100 an account and keep none of a refused insert", async () => {
    const user = await db.createUser();
    await db.seed(
      "insert into templates (user_id, name, kind, payload, created_at) select $1, 't' || g, 'task', '{}'::jsonb, now() - interval '1 day' from generate_series(1, 100) g",
      [user],
    );
    await expect(db.asUser(user, (tx) => tx.query(insertOne()))).rejects.toMatchObject(QUOTA);
    expect(await count(user)).toBe(100);
    // Another account is not affected.
    const other = await db.createUser();
    await db.asUser(other, (tx) => tx.query(insertOne()));
  });

  it("take 30 inserts a minute an account and refuse the next, even after deletes", async () => {
    const user = await db.createUser();
    for (let i = 0; i < 30; i += 10) {
      await db.asUser(user, (tx) =>
        tx.query("insert into templates (name, kind, payload) select 'r' || g, 'task', '{}'::jsonb from generate_series(1, 10) g"),
      );
      await db.asUser(user, (tx) => tx.query("delete from templates"));
    }
    await expect(db.asUser(user, (tx) => tx.query(insertOne()))).rejects.toMatchObject(RATE_LIMITED);
    expect(await count(user)).toBe(0);
  });

  it("take 120 updates a minute an account and refuse the next", async () => {
    const user = await db.createUser();
    const id = await db.asUser(user, async (tx) => (await tx.query<{ id: string }>(insertOne())).rows[0].id);
    for (let i = 0; i < 120; i++) await db.asUser(user, (tx) => tx.query("update templates set name = $2 where id = $1", [id, `n${i}`]));
    await expect(db.asUser(user, (tx) => tx.query("update templates set name = 'over' where id = $1", [id]))).rejects.toMatchObject(RATE_LIMITED);
  });

  it("keep created_at as the database set it, and move updated_at on a change", async () => {
    const user = await db.createUser();
    const id = await db.asUser(user, async (tx) => (await tx.query<{ id: string }>(insertOne())).rows[0].id);
    await db.seed("update templates set created_at = now() - interval '1 day', updated_at = now() - interval '1 day' where id = $1", [id]);
    const before = (await db.admin.query<{ c: Date }>("select created_at as c from templates where id = $1", [id])).rows[0].c;
    await db.asUser(user, (tx) => tx.query("update templates set name = 'Trip', created_at = now() + interval '1 day' where id = $1", [id]));
    const after = (await db.admin.query<{ c: Date; u: Date }>("select created_at as c, updated_at as u from templates where id = $1", [id])).rows[0];
    expect(after.c).toEqual(before);
    expect(after.u.getTime()).toBeGreaterThan(before.getTime());
  });

  it("go with the account", async () => {
    const user = await db.createUser();
    await db.asUser(user, (tx) => tx.query(insertOne()));
    await db.admin.query("delete from auth.users where id = $1", [user]);
    expect(await count(user)).toBe(0);
  });
});
