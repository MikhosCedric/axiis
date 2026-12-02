import { beforeAll, describe, expect, it } from "vitest";
import { createTestDb, type TestDb } from "./harness";

let db: TestDb;

beforeAll(async () => {
  db = await createTestDb();
});

const addTask = (userId: string, estimate: number | null = null) =>
  db.asUser(userId, async (tx) => {
    const { rows } = await tx.query<{ id: string; estimate_minutes: number | null }>(
      "insert into items (type, title, estimate_minutes) values ('task', 'Write the report', $1) returning id, estimate_minutes",
      [estimate],
    );
    return rows[0];
  });

const setEstimate = (userId: string, id: string, estimate: number | null) =>
  db.asUser(userId, (tx) => tx.query("update items set estimate_minutes = $1 where id = $2", [estimate, id]));

const estimateOf = (userId: string, id: string) =>
  db.asUser(userId, async (tx) => (await tx.query<{ estimate_minutes: number | null }>("select estimate_minutes from items where id = $1", [id])).rows[0]?.estimate_minutes);

describe("items.estimate_minutes (0018)", () => {
  it("is null for an item made without one", async () => {
    const me = await db.createUser();
    const { estimate_minutes } = await addTask(me);
    expect(estimate_minutes).toBeNull();
  });

  it.each([1, 30, 90, 1440])("takes %i minutes, and null again", async (minutes) => {
    const me = await db.createUser();
    const { id } = await addTask(me, minutes);
    expect(await estimateOf(me, id)).toBe(minutes);
    await setEstimate(me, id, null);
    expect(await estimateOf(me, id)).toBeNull();
  });

  it.each([0, -5, 1441, 10_000])("refuses %i minutes", async (minutes) => {
    const me = await db.createUser();
    await expect(addTask(me, minutes)).rejects.toThrow(/items_estimate_range/);
    const { id } = await addTask(me, 30);
    await expect(setEstimate(me, id, minutes)).rejects.toThrow(/items_estimate_range/);
  });

  it("lets a task with an estimate become an event", async () => {
    const me = await db.createUser();
    const { id } = await addTask(me, 45);
    await db.asUser(me, (tx) => tx.query("update items set type = 'event' where id = $1", [id]));
    expect(await estimateOf(me, id)).toBe(45);
  });

  it("leaves another user's estimates alone", async () => {
    const me = await db.createUser();
    const other = await db.createUser();
    const { id } = await addTask(other, 20);
    const result = await setEstimate(me, id, 60);
    expect(result.affectedRows).toBe(0);
    expect(await estimateOf(other, id)).toBe(20);
  });
});
