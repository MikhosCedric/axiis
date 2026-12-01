import { beforeAll, describe, expect, it } from "vitest";
import { createTestDb, type TestDb } from "./harness";

let db: TestDb;
let alice: string;
let bob: string;

const search = (userId: string, q: string, type: string | null = null, tags: string[] | null = null) =>
  db.asUser(userId, async (tx) => {
    const { rows } = await tx.query<{ title: string }>("select title from public.search_items($1, $2::public.item_type, $3)", [q, type, tags]);
    return rows.map((r) => r.title);
  });

/** One item for `userId`, edited `daysAgo` days ago. Seeded with triggers off, past the per-minute limits. */
async function item(userId: string, title: string, daysAgo: number, extra: { type?: string; body?: string; seriesId?: string } = {}) {
  const id = crypto.randomUUID();
  await db.seed(
    `insert into items (id, user_id, type, title, body_text, series_id, original_on, scheduled_on, rrule, updated_at)
     values ($1, $2, $3, $4, $5, $6, case when $6::uuid is null then null else date '2026-10-02' end,
             case when $6::uuid is null then null else date '2026-10-02' end, null, now() - make_interval(days => $7))`,
    [id, userId, extra.type ?? "task", title, extra.body ?? null, extra.seriesId ?? null, daysAgo],
  );
  return id;
}

async function tag(userId: string, itemId: string, name: string) {
  let tagId = (await db.admin.query<{ id: string }>("select id from tags where user_id = $1 and lower(name) = lower($2)", [userId, name])).rows[0]?.id;
  if (!tagId) {
    tagId = crypto.randomUUID();
    await db.seed("insert into tags (id, user_id, name) values ($1, $2, $3)", [tagId, userId, name]);
  }
  await db.seed("insert into item_tags (user_id, item_id, tag_id) values ($1, $2, $3)", [userId, itemId, tagId]);
}

beforeAll(async () => {
  db = await createTestDb();
  alice = await db.createUser();
  bob = await db.createUser();

  // Ranking: more mentions of the word rank higher; equal ranks put the newest edit first.
  await item(alice, "kayak", 30, { body: "kayak kayak kayak paddle" });
  await item(alice, "kayak trip", 2, { body: "a short paddle" });
  await item(alice, "kayak again", 1, { body: "a short paddle" });
  await item(alice, "kayak note", 5, { type: "note", body: "paddle" });
  const gone = await item(alice, "kayak gone", 0, { body: "paddle" });
  await db.seed("update items set deleted_at = now() where id = $1", [gone]);
  await item(bob, "kayak of bob", 0, { body: "paddle paddle" });

  // Tags: 31 newer items match "ferry" with no tag; the one tagged match is the oldest.
  for (let n = 0; n < 31; n++) await item(alice, `ferry ${n}`, 1);
  const booked = await item(alice, "ferry booked", 60);
  await tag(alice, booked, "Trip");
  await tag(alice, booked, "garden");
  const series = await item(alice, "water the ferns", 90);
  await db.seed("update items set rrule = 'FREQ=DAILY', scheduled_on = date '2026-10-01' where id = $1", [series]);
  await tag(alice, series, "garden");
  await item(alice, "ferry by the ferns", 70, { seriesId: series });
  // Bob's tag of the same name never reaches Alice's search.
  const bobs = await item(bob, "ferry bob", 0);
  await tag(bob, bobs, "trip");
});

describe("search_items", () => {
  it("puts the best match first, then the newest edit among equal ranks", async () => {
    expect(await search(alice, "kayak")).toEqual(["kayak", "kayak again", "kayak trip", "kayak note"]);
  });

  it("leaves out deleted items and other users' rows", async () => {
    const titles = await search(alice, "kayak");
    expect(titles).not.toContain("kayak gone");
    expect(titles).not.toContain("kayak of bob");
    expect(await search(bob, "paddle")).toEqual(["kayak of bob"]);
  });

  it("keeps to one type when asked", async () => {
    expect(await search(alice, "paddle", "note")).toEqual(["kayak note"]);
  });

  it("reads websearch syntax", async () => {
    expect(await search(alice, '"short paddle" -again')).toEqual(["kayak trip"]);
  });

  it("returns at most 30 hits", async () => {
    expect(await search(alice, "ferry")).toHaveLength(30);
  });

  it("applies the tag filter in the query, so an older tagged match is found past 30 newer ones", async () => {
    expect(await search(alice, "ferry", null, ["TRIP"])).toEqual(["ferry booked"]);
    expect(await search(alice, "ferry", null, ["trip", "Garden"])).toEqual(["ferry booked"]);
  });

  it("counts an override as carrying its series' tags", async () => {
    expect(await search(alice, "ferry", null, ["garden"])).toEqual(["ferry booked", "ferry by the ferns"]);
  });

  it("finds nothing for a tag that does not exist, and treats empty tags as none", async () => {
    expect(await search(alice, "ferry", null, ["trip", "nope"])).toEqual([]);
    expect(await search(alice, "ferry", null, [])).toHaveLength(30);
  });

  it("never matches another user's tag", async () => {
    expect(await search(bob, "ferry", null, ["trip"])).toEqual(["ferry bob"]);
    expect(await search(bob, "ferry", null, ["garden"])).toEqual([]);
  });

  it("is denied to anon, and executable by authenticated only", async () => {
    await expect(db.asAnon((tx) => tx.query("select * from public.search_items('ferry')"))).rejects.toThrow(/permission denied/);
    const { rows } = await db.admin.query<{ secdef: boolean; config: string[] }>(
      "select prosecdef as secdef, proconfig as config from pg_proc where proname = 'search_items'",
    );
    expect(rows).toEqual([{ secdef: false, config: ['search_path=""'] }]);
  });
});
