import { beforeAll, describe, expect, it } from "vitest";
import { createTestDb, type TestDb } from "./harness";

let db: TestDb;
let alice: string;

/** search_items with named limit and offset, as the app calls it; null leaves an argument to its default. */
const page = (q: string, limit: number | null, offset: number | null, tags: string[] | null = null) =>
  db.asUser(alice, async (tx) => {
    const { rows } = await tx.query<{ title: string }>(
      `select title from public.search_items(p_query => $1, p_tags => $2, p_limit => coalesce($3::int, 30), p_offset => coalesce($4::int, 0))`,
      [q, tags, limit, offset],
    );
    return rows.map((r) => r.title);
  });

const all = (q: string) => page(q, 60, 0);

beforeAll(async () => {
  db = await createTestDb();
  alice = await db.createUser();
  // 400 matches, oldest edit first; equal rank, so newest edit leads: "boat 399", "boat 398", ...
  const values = Array.from({ length: 400 }, (_, n) => `('${crypto.randomUUID()}', '${alice}', 'task', 'boat ${n}', now() - make_interval(mins => ${400 - n}))`);
  await db.seed(`insert into items (id, user_id, type, title, updated_at) values ${values.join(",")}`);
  // Tagged: every tenth boat.
  const tagId = crypto.randomUUID();
  await db.seed("insert into tags (id, user_id, name) values ($1, $2, 'harbour')", [tagId, alice]);
  await db.seed(
    "insert into item_tags (user_id, item_id, tag_id) select user_id, id, $2 from items where user_id = $1 and (substring(title from 6))::int % 10 = 0",
    [alice, tagId],
  );
});

describe("search_items paging (0021)", () => {
  it("keeps the old call: three arguments give the best 30", async () => {
    const rows = await db.asUser(alice, async (tx) => (await tx.query<{ title: string }>("select title from public.search_items('boat', null, null)")).rows);
    expect(rows).toHaveLength(30);
    expect(rows[0].title).toBe("boat 399");
  });

  it("pages in rank order with no gap and no repeat", async () => {
    const first = await page("boat", 30, 0);
    const second = await page("boat", 30, 30);
    expect(first[0]).toBe("boat 399");
    expect(second[0]).toBe("boat 369");
    expect(new Set([...first, ...second]).size).toBe(60);
    expect([...first, ...second]).toEqual(await all("boat"));
  });

  it("clamps the limit to 1..60", async () => {
    expect(await page("boat", 500, 0)).toHaveLength(60);
    expect(await page("boat", 0, 0)).toHaveLength(1);
    expect(await page("boat", -5, 0)).toHaveLength(1);
  });

  it("clamps the offset to 0..300", async () => {
    expect((await page("boat", 1, -10))[0]).toBe("boat 399");
    expect((await page("boat", 1, 300))[0]).toBe("boat 99");
    expect((await page("boat", 1, 5000))[0]).toBe("boat 99");
  });

  it("pages after the tag filter, not before it", async () => {
    const first = await page("boat", 30, 0, ["Harbour"]);
    const second = await page("boat", 30, 30, ["harbour"]);
    expect(first).toHaveLength(30);
    expect(second).toHaveLength(10);
    expect([...first, ...second].every((t) => Number(t.split(" ")[1]) % 10 === 0)).toBe(true);
  });

  it("leaves one function, invoker-run with an empty search path, denied to anon", async () => {
    const { rows } = await db.admin.query<{ args: string; secdef: boolean; config: string[] }>(
      "select pg_get_function_identity_arguments(oid) as args, prosecdef as secdef, proconfig as config from pg_proc where proname = 'search_items'",
    );
    expect(rows).toEqual([{ args: "p_query text, p_type item_type, p_tags text[], p_limit integer, p_offset integer", secdef: false, config: ['search_path=""'] }]);
    await expect(db.asAnon((tx) => tx.query("select * from public.search_items('boat', p_limit => 5)"))).rejects.toThrow(/permission denied/);
  });
});
