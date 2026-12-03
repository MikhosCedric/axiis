import { createClient } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { estimateColumn, SupabaseItemsRepo } from "./supabase-repo";

const ROW = {
  id: "00000000-0000-4000-8000-0000000000c1",
  type: "task",
  title: "Write the report",
  status: "open",
  area_id: null,
  parent_id: null,
  position: 0,
  start_at: null,
  end_at: null,
  scheduled_on: null,
  due_on: null,
  rrule: null,
  series_id: null,
  original_on: null,
  completed_at: null,
  created_at: "2031-03-12T09:00:00Z",
  updated_at: "2031-03-12T09:00:00Z",
};

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

/** A database with or without `estimate_minutes`, recording each request's select and body. */
function database(has: boolean) {
  const requests: { select: string; body: unknown }[] = [];
  const db = createClient("http://db.test", "anon", {
    global: {
      fetch: async (input, init) => {
        const url = new URL(String(input));
        const select = url.searchParams.get("select") ?? "";
        const body = init?.body ? JSON.parse(String(init.body)) : null;
        requests.push({ select, body });
        const write = body !== null && typeof body === "object" && "estimate_minutes" in body;
        if (!has && write) return json({ code: "PGRST204", message: "Could not find the 'estimate_minutes' column of 'items' in the schema cache" }, 400);
        if (!has && select.includes("estimate_minutes")) return json({ code: "42703", message: "column items.estimate_minutes does not exist" }, 400);
        const row = has ? { ...ROW, estimate_minutes: 45 } : ROW;
        const accept = new Headers(init?.headers).get("accept") ?? "";
        return json(accept.includes("vnd.pgrst.object") ? row : [row]);
      },
    },
  });
  return { repo: new SupabaseItemsRepo(db), requests };
}

beforeEach(() => estimateColumn.reset());
afterEach(() => estimateColumn.reset());

describe("SupabaseItemsRepo and migration 0018's estimate column", () => {
  it("reads without the column when the database does not have it, and says estimates are not ready", async () => {
    const { repo, requests } = database(false);
    const inbox = await repo.listInbox();
    expect(inbox[0].estimateMinutes).toBeNull();
    expect(requests.map((r) => r.select.includes("estimate_minutes"))).toEqual([true, false]);
    // Known missing now: the next read asks without it straight away.
    await repo.listChecklists();
    expect(requests[2].select).not.toContain("estimate_minutes");
    expect(await repo.estimatesReady()).toBe(false);
  });

  it("reads the estimate when the column is there", async () => {
    const { repo, requests } = database(true);
    expect((await repo.listInbox())[0].estimateMinutes).toBe(45);
    expect(requests).toHaveLength(1);
    expect(requests[0].select).toContain("estimate_minutes");
  });

  it("makes an item without its estimate before 0018, and with it after", async () => {
    const before = database(false);
    const made = await before.repo.create({ type: "task", title: "Write the report", estimateMinutes: 30 });
    expect(made.estimateMinutes).toBeNull();
    expect(before.requests.map((r) => "estimate_minutes" in (r.body as object))).toEqual([true, false]);
    estimateColumn.reset();
    const after = database(true);
    const stored = await after.repo.create({ type: "task", title: "Write the report", estimateMinutes: 45 });
    expect(after.requests).toHaveLength(1);
    expect(after.requests[0].body).toMatchObject({ estimate_minutes: 45 });
    expect(stored.estimateMinutes).toBe(45);
    expect(await after.repo.estimatesReady()).toBe(true);
  });

  it("asks once whether the column is there when nothing has been read yet", async () => {
    const { repo, requests } = database(true);
    expect(await repo.estimatesReady()).toBe(true);
    expect(await repo.estimatesReady()).toBe(true);
    expect(requests).toHaveLength(1);
  });

  it("fails on any other error, and does not take the column for missing", async () => {
    const db = createClient("http://db.test", "anon", {
      global: { fetch: async () => json({ code: "42501", message: "permission denied for table items" }, 403) },
    });
    await expect(new SupabaseItemsRepo(db).listInbox()).rejects.toThrow(/listInbox failed/);
    expect(estimateColumn.missingAt).toBeNull();
  });
});
