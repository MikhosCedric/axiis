import { createClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import type { ItemId } from "@/domain/item";
import { estimateColumn, SupabaseItemsRepo } from "./supabase-repo";

const AREA = "00000000-0000-4000-a000-000000000001";
const SHELVED = "00000000-0000-4000-a000-000000000002";
const area = (id: string, name: string, archived_at: string | null) => ({ id, name, position: 1, color: null, archived_at });

/**
 * A repo over a stub PostgREST. With `archive: false` it answers as a database without migration 0020:
 * any request that names `archived_at` is refused with Postgres's "column does not exist".
 */
function stub({ archive }: { archive: boolean }) {
  const requests: URL[] = [];
  const db = createClient("http://db.test", "anon", {
    global: {
      fetch: async (input) => {
        const url = new URL(String(input));
        requests.push(url);
        const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
        if (!archive && url.search.includes("archived_at")) return json({ code: "42703", message: "column items.archived_at does not exist" }, 400);
        if (url.pathname.endsWith("/areas")) return json(archive ? [area(AREA, "Work", null), area(SHELVED, "Old", "2026-10-06T00:00:00+00:00")] : [{ id: AREA, name: "Work", position: 1, color: null }]);
        return json([]);
      },
    },
  });
  return { repo: new SupabaseItemsRepo(db), requests };
}

describe("SupabaseItemsRepo and the archive (migration 0020)", () => {
  it("splits the areas in one read", async () => {
    const { repo, requests } = stub({ archive: true });
    const sets = await repo.listAreaSets();
    expect(sets.active.map((a) => a.name)).toEqual(["Work"]);
    expect(sets.archived?.map((a) => a.name)).toEqual(["Old"]);
    expect(requests).toHaveLength(1);
  });

  it("leaves archived items out of the list reads and counts, but not out of get", async () => {
    const { repo, requests } = stub({ archive: true });
    await repo.listInbox();
    await repo.listChecklists();
    await repo.countInbox([SHELVED]);
    await repo.get("00000000-0000-4000-8000-000000000001" as ItemId);
    const [inbox, lists, count, get] = requests.map((u) => u.searchParams);
    expect([inbox.get("archived_at"), lists.get("archived_at"), count.get("archived_at")]).toEqual(["is.null", "is.null", "is.null"]);
    expect(count.get("or")).toBe(`(area_id.is.null,area_id.not.in.(${SHELVED}))`);
    expect(get.get("archived_at")).toBeNull();
  });

  it("keeps working without the column: reads run again without it, and the archive reads say there is none", async () => {
    const { repo, requests } = stub({ archive: false });
    expect(await repo.listInbox()).toEqual([]);
    expect(requests).toHaveLength(2);
    expect(requests[1].searchParams.get("archived_at")).toBeNull();
    // Later reads skip the column from the start.
    await repo.listChecklists();
    expect(requests).toHaveLength(3);
    expect(await repo.listArchivedChecklists()).toBeNull();
    const sets = await repo.listAreaSets();
    expect(sets).toEqual({ active: [{ id: AREA, name: "Work", position: 1, color: null }], archived: null });
  });

  it("drops each missing column on its own when neither 0018 nor 0020 is applied", async () => {
    estimateColumn.reset();
    const selects: string[] = [];
    const db = createClient("http://db.test", "anon", {
      global: {
        fetch: async (input) => {
          const url = new URL(String(input));
          selects.push(url.search);
          const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
          if (url.search.includes("estimate_minutes")) return json({ code: "42703", message: "column items.estimate_minutes does not exist" }, 400);
          if (url.search.includes("archived_at")) return json({ code: "42703", message: "column items.archived_at does not exist" }, 400);
          return json([]);
        },
      },
    });
    const repo = new SupabaseItemsRepo(db);
    expect(await repo.listInbox()).toEqual([]);
    const last = selects.at(-1)!;
    expect(last).not.toContain("estimate_minutes");
    expect(last).not.toContain("archived_at");
    expect(selects.length).toBeLessThanOrEqual(4);
    estimateColumn.reset();
  });

  it("finds out from the areas read too", async () => {
    const { repo } = stub({ archive: false });
    expect((await repo.listAreaSets()).archived).toBeNull();
    expect(await repo.listArchivedChecklists()).toBeNull();
  });
});
