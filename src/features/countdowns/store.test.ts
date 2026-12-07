import { createClient } from "@supabase/supabase-js";
import { beforeEach, describe, expect, it } from "vitest";
import { forgetPinColumn, SupabaseCountdownStore } from "./store";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

const ROW = {
  id: "00000000-0000-4000-8000-0000000000c1",
  type: "task",
  title: "Exam",
  status: "open",
  area_id: null,
  scheduled_on: null,
  start_at: null,
  due_on: "2026-12-19",
  countdown_pinned_at: "2026-12-01T09:00:00Z",
};

/** A database with or without `countdown_pinned_at`, counting the requests that reach it. */
function database(has: boolean) {
  const requests: string[] = [];
  const db = createClient("http://db.test", "anon", {
    global: {
      fetch: async (input, init) => {
        requests.push(`${init?.method ?? "GET"} ${new URL(String(input)).search}`);
        if (!has) return json({ code: "42703", message: "column items.countdown_pinned_at does not exist" }, 400);
        return json(init?.method === "PATCH" ? [{ id: ROW.id }] : [ROW]);
      },
    },
  });
  return { store: new SupabaseCountdownStore(db), requests };
}

beforeEach(() => forgetPinColumn());

describe("SupabaseCountdownStore and migration 0024's column", () => {
  it("reads the pinned rows when the database has the column", async () => {
    const { store } = database(true);
    const list = await store.list();
    expect(list).toHaveLength(1);
    expect(list![0]).toMatchObject({ id: ROW.id, title: "Exam", dueOn: "2026-12-19", done: false });
    expect(await store.setPinned(ROW.id, true)).toBe("ok");
  });

  it("answers not ready, and does not throw, when the column is missing", async () => {
    const { store, requests } = database(false);
    expect(await store.list()).toBeNull();
    expect(await store.isPinned(ROW.id)).toBeNull();
    expect(await store.setPinned(ROW.id, true)).toBe("not-ready");
    await expect(store.unpinMany([ROW.id])).resolves.toBeUndefined();
    // Known missing after the first answer: later calls do not ask again.
    expect(requests).toHaveLength(1);
  });
});
