import { beforeAll, describe, expect, it } from "vitest";
import { createTestDb, type TestDb } from "./harness";

let db: TestDb;

beforeAll(async () => {
  db = await createTestDb();
});

// The day 6 October 2026 in a zone two hours ahead of UTC.
const FROM = "2026-10-05T22:00:00Z";
const TO = "2026-10-06T22:00:00Z";
const DATE = "2026-10-06";

const countsAs = (userId: string) =>
  db.asUser(userId, async (tx) => {
    const { rows } = await tx.query<{ name: string; open: number }>(
      "select a.name, c.open from public.open_counts_by_area($1, $2, $3) c join areas a on a.id = c.area_id order by a.name",
      [FROM, TO, DATE],
    );
    return rows;
  });

/** Two areas for `userId`, and an item per case below in each, as that user. */
async function seed(userId: string, cases: string[]) {
  await db.asUser(userId, async (tx) => {
    const area = async (name: string) =>
      (await tx.query<{ id: string }>("insert into areas (name) values ($1) returning id", [name])).rows[0].id;
    const [work, home] = [await area("Errands"), await area("Garden")];
    const parent = (await tx.query<{ id: string }>("insert into items (type, title) values ('task', 'Parent') returning id")).rows[0].id;
    for (const areaId of [work, home]) {
      for (const c of cases) {
        const sql: Record<string, string> = {
          timed: `insert into items (type, title, area_id, start_at, end_at) values ('task', 't', $1, '${FROM}'::timestamptz + interval '9 hours', '${FROM}'::timestamptz + interval '10 hours')`,
          day: `insert into items (type, title, area_id, scheduled_on) values ('task', 't', $1, '${DATE}')`,
          waiting: "insert into items (type, title, area_id) values ('task', 't', $1)",
          checklist: `insert into items (type, title, area_id, scheduled_on) values ('checklist', 't', $1, '${DATE}')`,
          // Not counted: an event (it happens, 0028), another day, done, a note, deleted, a series, a subtask with no schedule.
          event: `insert into items (type, title, area_id, start_at, end_at) values ('event', 't', $1, '${FROM}'::timestamptz + interval '9 hours', '${FROM}'::timestamptz + interval '10 hours')`,
          dayEvent: `insert into items (type, title, area_id, scheduled_on) values ('event', 't', $1, '${DATE}')`,
          otherDay: "insert into items (type, title, area_id, scheduled_on) values ('task', 't', $1, '2026-10-07')",
          lateTimed: `insert into items (type, title, area_id, start_at, end_at) values ('task', 't', $1, '${TO}', '${TO}'::timestamptz + interval '1 hour')`,
          done: `insert into items (type, title, area_id, scheduled_on, status, completed_at) values ('task', 't', $1, '${DATE}', 'done', now())`,
          note: "insert into items (type, title, area_id) values ('note', 't', $1)",
          deleted: `insert into items (type, title, area_id, scheduled_on, deleted_at) values ('task', 't', $1, '${DATE}', now())`,
          series: `insert into items (type, title, area_id, scheduled_on, rrule) values ('task', 't', $1, '${DATE}', 'FREQ=DAILY')`,
          subtask: `insert into items (type, title, area_id, parent_id) values ('task', 't', $1, '${parent}')`,
        };
        await tx.query(sql[c], [areaId]);
      }
    }
    // An open item with no area is never counted.
    await tx.query(`insert into items (type, title, scheduled_on) values ('task', 'no area', '${DATE}')`);
    // One more in Errands only, so the two areas differ.
    await tx.query(`insert into items (type, title, area_id, scheduled_on) values ('task', 't', $1, '${DATE}')`, [work]);
  });
}

describe("open_counts_by_area", () => {
  it("counts what the day shows open, per area, for the caller only", async () => {
    const me = await db.createUser();
    const other = await db.createUser();
    await seed(me, ["timed", "day", "waiting", "otherDay", "lateTimed", "done", "note", "deleted", "series", "subtask"]);
    await seed(other, ["day"]);

    expect(await countsAs(me)).toEqual([
      { name: "Errands", open: 4 },
      { name: "Garden", open: 3 },
    ]);
    expect(await countsAs(other)).toEqual([
      { name: "Errands", open: 2 },
      { name: "Garden", open: 1 },
    ]);
  });

  it("leaves events out: they happen, and are never work left to do", async () => {
    const me = await db.createUser();
    await seed(me, ["timed", "checklist", "event", "dayEvent"]);
    expect(await countsAs(me)).toEqual([
      { name: "Errands", open: 3 },
      { name: "Garden", open: 2 },
    ]);
  });

  it("is denied to anon, and executable by authenticated only", async () => {
    await expect(
      db.asAnon((tx) => tx.query("select * from public.open_counts_by_area($1, $2, $3)", [FROM, TO, DATE])),
    ).rejects.toThrow(/permission denied/);
    const { rows } = await db.admin.query<{ grantee: string }>(
      `select grantee from information_schema.routine_privileges
       where routine_schema = 'public' and routine_name = 'open_counts_by_area' and privilege_type = 'EXECUTE'`,
    );
    expect(rows.map((r) => r.grantee).filter((g) => g !== "postgres")).toEqual(["authenticated"]);
  });

  it("runs as the caller, so Row Level Security still applies", async () => {
    const { rows } = await db.admin.query<{ secdef: boolean }>("select prosecdef as secdef from pg_proc where proname = 'open_counts_by_area'");
    expect(rows).toEqual([{ secdef: false }]);
  });
});
