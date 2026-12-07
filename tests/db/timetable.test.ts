import { beforeAll, describe, expect, it } from "vitest";
import { createTestDb, type TestDb } from "./harness";

let db: TestDb;

beforeAll(async () => {
  db = await createTestDb();
});

const INSERT = `insert into timetables (term_start, term_end) values ('2027-01-11', '2027-04-02')`;
const withColumn = (column: string, json: string) =>
  `insert into timetables (term_start, term_end, ${column}) values ('2027-01-01', '2027-02-01', '${json}'::jsonb)`;

describe("timetables", () => {
  it("are each user's own, one row each, and closed to anon", async () => {
    const a = await db.createUser();
    const b = await db.createUser();
    await db.asUser(a, (tx) => tx.query(INSERT));
    expect(await db.asUser(a, async (tx) => (await tx.query("select 1 from timetables")).rows)).toHaveLength(1);
    expect(await db.asUser(b, async (tx) => (await tx.query("select 1 from timetables")).rows)).toHaveLength(0);
    expect((await db.asUser(b, (tx) => tx.query("update timetables set term_end = '2027-05-01'"))).affectedRows).toBe(0);
    expect((await db.asUser(b, (tx) => tx.query("delete from timetables"))).affectedRows).toBe(0);
    await expect(db.asAnon((tx) => tx.query("select 1 from timetables"))).rejects.toThrow(/permission denied/);
    await expect(
      db.asUser(b, (tx) => tx.query(`insert into timetables (user_id, term_start, term_end) values ($1, '2027-01-01', '2027-02-01')`, [a])),
    ).rejects.toThrow(/row-level security/);
    await expect(db.asUser(a, (tx) => tx.query(INSERT))).rejects.toThrow(/duplicate key/);
  });

  it("refuses a term that ends before it starts or runs past 400 days", async () => {
    const u = await db.createUser();
    await expect(
      db.asUser(u, (tx) => tx.query(`insert into timetables (term_start, term_end) values ('2027-03-01', '2027-02-01')`)),
    ).rejects.toThrow(/term_order/);
    await expect(
      db.asUser(u, (tx) => tx.query(`insert into timetables (term_start, term_end) values ('2027-01-01', '2028-03-01')`)),
    ).rejects.toThrow(/term_length/);
  });

  it("holds breaks and classes only as arrays within their caps", async () => {
    const u = await db.createUser();
    await expect(db.asUser(u, (tx) => tx.query(withColumn("breaks", "{}")))).rejects.toThrow(/breaks_array/);
    const breaks = JSON.stringify(Array.from({ length: 31 }, () => ({ from: "2027-01-05", to: "2027-01-06", name: "x" })));
    await expect(db.asUser(u, (tx) => tx.query(withColumn("breaks", breaks)))).rejects.toThrow(/breaks_array/);
    const classes = JSON.stringify(Array.from({ length: 61 }, () => ({ id: "x", room: "" })));
    await expect(db.asUser(u, (tx) => tx.query(withColumn("classes", classes)))).rejects.toThrow(/classes_array/);
  });

  it("goes with the account", async () => {
    const u = await db.createUser();
    await db.asUser(u, (tx) => tx.query(INSERT));
    await db.admin.query("delete from auth.users where id = $1", [u]);
    expect((await db.admin.query("select 1 from timetables where user_id = $1", [u])).rows).toHaveLength(0);
  });
});
