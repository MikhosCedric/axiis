import { createHash, randomBytes } from "node:crypto";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createTestDb, type TestDb } from "./harness";

let db: TestDb;
const secret = randomBytes(32).toString("base64url");
let n = 0;
const address = () => `https://fcm.googleapis.com/fcm/send/${++n}`;
const keys = { p256dh: "B".repeat(87), auth: "a".repeat(22) };

beforeAll(async () => {
  db = await createTestDb();
  await db.admin.query("insert into reminder_job (secret_hash) values ($1)", [createHash("sha256").update(secret).digest("hex")]);
});
beforeEach(() => db.admin.query("delete from push_subscriptions").then(() => {}));

const save = (user: string, endpoint: string, k = keys) =>
  db.asUser(user, (tx) => tx.query("select save_push_subscription($1, $2, $3, 'Europe/London', '24')", [endpoint, k.p256dh, k.auth]));
type Person = { devices: { id: string; endpoint: string }[]; items: { title: string }[]; due: { title: string }[] };
const read = (s: string | null) => db.asAnon(async (tx) => (await tx.query<{ r: Person[] | null }>("select due_reminders($1) as r", [s])).rows[0].r);
const claim = (s: string, claims: unknown) => db.asAnon(async (tx) => (await tx.query<{ r: unknown[] | null }>("select claim_reminders($1, $2::jsonb) as r", [s, JSON.stringify(claims)])).rows[0].r);

describe("phone reminders (0026)", () => {
  it("answers nothing without the job's secret", async () => {
    await save(await db.createUser(), address());
    for (const wrong of [null, "", "x", randomBytes(32).toString("base64url")]) expect(await read(wrong)).toBeNull();
    expect(await claim("x".repeat(43), [])).toBeNull();
    const gone = await db.asAnon(async (tx) => (await tx.query<{ r: number | null }>("select forget_push_devices('nope', array[]::uuid[]) as r")).rows[0].r);
    expect(gone).toBeNull();
  });

  it("keeps the tables and the secret check away from everyone, and a person's devices to them", async () => {
    const [me, other] = [await db.createUser(), await db.createUser()];
    await save(me, address());
    for (const sql of ["select * from reminder_job", "select * from reminders_sent", "select is_reminder_job('x')"]) {
      await expect(db.asUser(me, (tx) => tx.query(sql))).rejects.toThrow(/permission denied/);
      await expect(db.asAnon((tx) => tx.query(sql))).rejects.toThrow(/permission denied/);
    }
    await expect(db.asAnon((tx) => tx.query("select * from push_subscriptions"))).rejects.toThrow(/permission denied/);
    await expect(db.asUser(me, (tx) => tx.query("insert into push_subscriptions (endpoint) values ('x')"))).rejects.toThrow(/permission denied/);
    expect((await db.asUser(me, (tx) => tx.query("select id from push_subscriptions"))).rows).toHaveLength(1);
    expect((await db.asUser(other, (tx) => tx.query("select id from push_subscriptions"))).rows).toHaveLength(0);
    await db.asUser(other, (tx) => tx.query("delete from push_subscriptions"));
    expect((await db.admin.query("select id from push_subscriptions")).rows).toHaveLength(1);
  });

  it("refuses an address that is not a browser's push service", async () => {
    const me = await db.createUser();
    for (const bad of ["https://evil.example/x", "http://fcm.googleapis.com/x", "https://fcm.googleapis.com.evil.example/x", "https://fcm.googleapis.com@evil.example/"]) {
      await expect(save(me, bad)).rejects.toThrow(/check constraint/);
    }
  });

  it("moves a shared phone to whoever turned reminders on last, but only with that browser's keys", async () => {
    const [first, second] = [await db.createUser(), await db.createUser()];
    const phone = address();
    await save(first, phone);
    await expect(save(second, phone, { p256dh: "C".repeat(87), auth: "b".repeat(22) })).rejects.toThrow(/another account/);
    await save(second, phone);
    expect((await db.admin.query("select user_id from push_subscriptions")).rows).toEqual([{ user_id: second }]);
  });

  it("keeps ten devices a person, dropping the oldest", async () => {
    const me = await db.createUser();
    const all = Array.from({ length: 12 }, address);
    for (const a of all) await save(me, a);
    const kept = (await db.admin.query<{ endpoint: string }>("select endpoint from push_subscriptions")).rows.map((r) => r.endpoint);
    expect(kept.sort()).toEqual(all.slice(2).sort());
  });

  it("gives what may be due to each person's own devices, and nothing else", async () => {
    const [me, other, noPhone] = [await db.createUser(), await db.createUser(), await db.createUser()];
    await save(me, address());
    await save(other, address());
    const soon = "now() + interval '5 minutes', now() + interval '1 hour'";
    const add = (user: string, columns: string, values: string) => db.asUser(user, (tx) => tx.query(`insert into items (type, title, ${columns}) values ('task', ${values})`));
    await add(me, "start_at, end_at", `'Soon', ${soon}`);
    await add(me, "start_at, end_at", "'Later', now() + interval '2 hours', now() + interval '3 hours'");
    await add(me, "start_at, end_at, status, completed_at", `'Finished', ${soon}, 'done', now()`);
    await add(me, "start_at, end_at, deleted_at", `'Deleted', ${soon}, now()`);
    await add(me, "start_at, end_at, rrule", "'Class', now() - interval '70 days', now() - interval '70 days' + interval '1 hour', 'FREQ=WEEKLY'");
    await add(me, "due_on", "'Essay', (now() at time zone 'UTC')::date + 1");
    await add(me, "due_on", "'Far', (now() at time zone 'UTC')::date + 9");
    await add(other, "start_at, end_at", `'Theirs', ${soon}`);
    await add(noPhone, "start_at, end_at", `'No phone', ${soon}`);
    const area = await db.asUser(me, async (tx) => (await tx.query<{ id: string }>("insert into areas (name) values ('Old') returning id")).rows[0].id);
    await add(me, "start_at, end_at, area_id", `'Archived away', ${soon}, '${area}'`);
    await db.asUser(me, (tx) => tx.query("update areas set archived_at = now() where id = $1", [area]));

    const people = (await read(secret))!;
    expect(people).toHaveLength(2);
    const mine = people.find((p) => p.items.some((i) => i.title === "Soon"))!;
    expect(mine.items.map((i) => i.title).sort()).toEqual(["Class", "Soon"]);
    expect(mine.due.map((d) => d.title)).toEqual(["Essay"]);
    expect(people.find((p) => p !== mine)!.items.map((i) => i.title)).toEqual(["Theirs"]);
  });

  it("hands each message out once, and forgets a device that is gone with all it was sent", async () => {
    const me = await db.createUser();
    await save(me, address());
    const device = (await read(secret))![0].devices[0].id;
    const one = [{ device, key: "start:a" }];
    expect(await claim(secret, [...one, ...one])).toEqual(one);
    expect(await claim(secret, one)).toEqual([]);
    expect(await claim(secret, [{ device: "00000000-0000-4000-8000-000000000000", key: "x" }])).toEqual([]);
    const gone = await db.asAnon(async (tx) => (await tx.query<{ r: number }>("select forget_push_devices($1, array[$2]::uuid[]) as r", [secret, device])).rows[0].r);
    expect(gone).toBe(1);
    expect((await db.admin.query("select * from reminders_sent")).rows).toEqual([]);
  });

  it("goes with the account", async () => {
    const me = await db.createUser();
    await save(me, address());
    await db.admin.query("delete from auth.users where id = $1", [me]);
    expect((await db.admin.query("select id from push_subscriptions")).rows).toEqual([]);
  });
});
