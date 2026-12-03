import { createHash, randomBytes } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { createTestDb, type TestDb, type Tx } from "./harness";

let db: TestDb;

beforeAll(async () => {
  db = await createTestDb();
});

const newToken = () => randomBytes(32).toString("base64url");
const hashOf = (token: string) => createHash("sha256").update(token, "utf8").digest("hex");

type Payload = { time_zone: string; items: { id: string; title: string; status: string; area: string | null; series_id: string | null }[] } | null;

const feedAsAnon = (token: string | null) =>
  db.asAnon(async (tx) => (await tx.query<{ feed: Payload }>("select public.calendar_feed_items($1) as feed", [token])).rows[0].feed);

/** A user with a feed link, an area and items around now, as that user. */
async function userWithFeed(prefix: string) {
  const userId = await db.createUser();
  const token = newToken();
  const ids = await db.asUser(userId, async (tx: Tx) => {
    await tx.query("insert into calendar_feeds (token_hash, time_zone) values ($1, 'Europe/London')", [hashOf(token)]);
    const area = (await tx.query<{ id: string }>("insert into areas (name) values ($1) returning id", [`${prefix} area`])).rows[0].id;
    const add = async (sql: string, params: unknown[] = []) => (await tx.query<{ id: string }>(`${sql} returning id`, params)).rows[0].id;
    return {
      timed: await add(
        "insert into items (type, title, area_id, start_at, end_at, body) values ('event', $1, $2, now() + interval '1 day', now() + interval '1 day 1 hour', '{\"secret\": true}')",
        [`${prefix} timed`, area],
      ),
      day: await add("insert into items (type, title, scheduled_on) values ('task', $1, current_date + 3)", [`${prefix} day`]),
      done: await add("insert into items (type, title, scheduled_on, status, completed_at) values ('task', $1, current_date, 'done', now())", [`${prefix} done`]),
      series: await add("insert into items (type, title, scheduled_on, rrule) values ('task', $1, current_date - 100, 'FREQ=WEEKLY')", [`${prefix} series`]),
      // Left out: a note, a deleted item, one long ago, one far ahead, one with no schedule.
      note: await add("insert into items (type, title) values ('note', $1)", [`${prefix} note`]),
      deleted: await add("insert into items (type, title, scheduled_on, deleted_at) values ('task', $1, current_date, now())", [`${prefix} deleted`]),
      old: await add("insert into items (type, title, scheduled_on) values ('task', $1, current_date - 60)", [`${prefix} old`]),
      far: await add("insert into items (type, title, scheduled_on) values ('task', $1, current_date + 400)", [`${prefix} far`]),
      waiting: await add("insert into items (type, title) values ('task', $1)", [`${prefix} waiting`]),
    };
  });
  return { userId, token, ids };
}

describe("calendar_feed_items", () => {
  it("answers anon for a live token with only that user's items in the window, and no bodies", async () => {
    const me = await userWithFeed("Mine");
    const other = await userWithFeed("Theirs");

    const feed = await feedAsAnon(me.token);
    expect(feed?.time_zone).toBe("Europe/London");
    const titles = feed!.items.map((i) => i.title).sort();
    expect(titles).toEqual(["Mine day", "Mine done", "Mine series", "Mine timed"]);
    expect(feed!.items.find((i) => i.title === "Mine timed")?.area).toBe("Mine area");
    expect(Object.keys(feed!.items[0]).sort()).toEqual(
      ["area", "end_at", "id", "original_on", "rrule", "scheduled_on", "series_id", "start_at", "status", "title"].sort(),
    );
    expect(JSON.stringify(feed)).not.toContain("secret");
    expect(JSON.stringify(feed)).not.toContain(other.ids.timed);

    const theirs = await feedAsAnon(other.token);
    expect(theirs!.items.map((i) => i.title).every((t) => t.startsWith("Theirs"))).toBe(true);
  });

  it("returns overrides of a series in any status, so a skipped day can be left out", async () => {
    const me = await userWithFeed("Skip");
    await db.asUser(me.userId, async (tx) => {
      await tx.query(
        "insert into items (type, title, scheduled_on, series_id, original_on, status) values ('task', 'Skipped', current_date + 4, $1, current_date + 4, 'dropped')",
        [me.ids.series],
      );
    });
    const feed = await feedAsAnon(me.token);
    expect(feed!.items.find((i) => i.title === "Skipped")).toMatchObject({ status: "dropped", series_id: me.ids.series });
  });

  it("leaves out archived checklists and their lines, archived series and their overrides, and items in an archived area", async () => {
    const me = await userWithFeed("Arch");
    await db.asUser(me.userId, async (tx) => {
      const add = async (sql: string, params: unknown[] = []) => (await tx.query<{ id: string }>(`${sql} returning id`, params)).rows[0].id;
      const list = await add("insert into items (type, title, scheduled_on) values ('checklist', 'Arch list', current_date + 1)");
      await add("insert into items (type, title, parent_id, scheduled_on) values ('task', 'Arch line', $1, current_date + 1)", [list]);
      await tx.query("update items set archived_at = now() where id = $1", [list]);
      const series = await add("insert into items (type, title, scheduled_on, rrule) values ('checklist', 'Arch weekly', current_date, 'FREQ=WEEKLY')");
      await add(
        "insert into items (type, title, scheduled_on, series_id, original_on) values ('checklist', 'Arch moved', current_date + 8, $1, current_date + 7)",
        [series],
      );
      await tx.query("update items set archived_at = now() where id = $1", [series]);
      const area = await add("insert into areas (name) values ('Arch hidden')");
      await add("insert into items (type, title, area_id, scheduled_on) values ('task', 'Arch in hidden', $1, current_date + 2)", [area]);
      await tx.query("update areas set archived_at = now() where id = $1", [area]);
    });
    const titles = (await feedAsAnon(me.token))!.items.map((i) => i.title).sort();
    expect(titles).toEqual(["Arch day", "Arch done", "Arch series", "Arch timed"]);
  });

  it("limits how fast a user rewrites their link", async () => {
    const userId = await db.createUser();
    await db.asUser(userId, (tx) => tx.query("insert into calendar_feeds (token_hash) values ($1)", [hashOf(newToken())]));
    await expect(
      db.asUser(userId, async (tx) => {
        for (let n = 0; n < 31; n++) await tx.query("update calendar_feeds set token_hash = $1", [hashOf(newToken())]);
      }),
    ).rejects.toThrow(/rate limited/);
  });

  it("returns null for a wrong, malformed or missing token, and once the link is replaced or turned off", async () => {
    const me = await userWithFeed("Gone");
    expect(await feedAsAnon(newToken())).toBeNull();
    expect(await feedAsAnon("short")).toBeNull();
    expect(await feedAsAnon(`${me.token}x`)).toBeNull();
    expect(await feedAsAnon(null)).toBeNull();
    // The hash itself is not a token.
    expect(await feedAsAnon(hashOf(me.token))).toBeNull();

    const next = newToken();
    await db.asUser(me.userId, (tx) => tx.query("update calendar_feeds set token_hash = $1", [hashOf(next)]));
    expect(await feedAsAnon(me.token)).toBeNull();
    expect(await feedAsAnon(next)).not.toBeNull();

    await db.asUser(me.userId, (tx) => tx.query("delete from calendar_feeds"));
    expect(await feedAsAnon(next)).toBeNull();
  });

  it("is executable by anon and authenticated, and runs with an empty search path as its owner", async () => {
    const { rows } = await db.admin.query<{ anon: boolean; auth: boolean; definer: boolean; config: string[] }>(
      `select has_function_privilege('anon', 'public.calendar_feed_items(text)', 'execute') as anon,
              has_function_privilege('authenticated', 'public.calendar_feed_items(text)', 'execute') as auth,
              p.prosecdef as definer, p.proconfig as config
       from pg_proc p where p.proname = 'calendar_feed_items'`,
    );
    expect(rows[0]).toEqual({ anon: true, auth: true, definer: true, config: ['search_path=""'] });
  });
});

describe("calendar_feeds", () => {
  it("lets an owner see that a link exists, never its hash, and keeps other users' rows out of reach", async () => {
    const me = await userWithFeed("Owner");
    const other = await userWithFeed("Stranger");

    const mine = await db.asUser(me.userId, async (tx) => (await tx.query<{ user_id: string }>("select user_id, time_zone, created_at from calendar_feeds")).rows);
    expect(mine.map((r) => r.user_id)).toEqual([me.userId]);
    await expect(db.asUser(me.userId, (tx) => tx.query("select token_hash from calendar_feeds"))).rejects.toThrow(/permission denied/);

    // Updating or deleting someone else's row touches nothing.
    await db.asUser(me.userId, (tx) => tx.query("update calendar_feeds set time_zone = 'UTC' where user_id = $1", [other.userId]));
    await db.asUser(me.userId, (tx) => tx.query("delete from calendar_feeds where user_id = $1", [other.userId]));
    expect(await feedAsAnon(other.token)).not.toBeNull();

    // Nor can a row be added for someone else, or a second one for yourself.
    await expect(
      db.asUser(me.userId, (tx) => tx.query("insert into calendar_feeds (user_id, token_hash) values ($1, $2)", [other.userId, hashOf(newToken())])),
    ).rejects.toThrow();
    await expect(db.asUser(me.userId, (tx) => tx.query("insert into calendar_feeds (token_hash) values ($1)", [hashOf(newToken())]))).rejects.toThrow();
  });

  it("refuses anon entirely, and dates a link by the database clock", async () => {
    await expect(db.asAnon((tx) => tx.query("select user_id from calendar_feeds"))).rejects.toThrow(/permission denied/);
    const userId = await db.createUser();
    const createdAt = await db.asUser(userId, async (tx) => {
      await tx.query("insert into calendar_feeds (token_hash) values ($1)", [hashOf(newToken())]);
      return (await tx.query<{ created_at: Date }>("select created_at from calendar_feeds")).rows[0].created_at;
    });
    expect(Math.abs(createdAt.getTime() - Date.now())).toBeLessThan(60_000);
  });

  it("refuses a hash that is not 64 hex characters", async () => {
    const userId = await db.createUser();
    await expect(db.asUser(userId, (tx) => tx.query("insert into calendar_feeds (token_hash) values ('plain-token')"))).rejects.toThrow(/check/);
  });
});
