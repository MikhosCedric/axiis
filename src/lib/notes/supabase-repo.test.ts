import { createClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import type { ItemId } from "@/domain/item";
import { SupabaseNotesRepo } from "./supabase-repo";

const A = "00000000-0000-4000-8000-00000000000a" as ItemId;
const B = "00000000-0000-4000-8000-00000000000b" as ItemId;
const C = "00000000-0000-4000-8000-00000000000c" as ItemId;
const T = "2026-10-06T08:00:00+00:00";

const itemRow = (id: string, over: Record<string, unknown> = {}) => ({
  id,
  type: "note",
  title: "t",
  body: null,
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
  created_at: T,
  updated_at: T,
  ...over,
});

/** A repo whose PostgREST requests are recorded and answered from `replies` in order. */
function stubbed(replies: unknown[]) {
  const requests: { method: string; url: URL; body: unknown }[] = [];
  const db = createClient("http://db.test", "anon", {
    global: {
      fetch: async (input, init) => {
        requests.push({
          method: init?.method ?? "GET",
          url: new URL(String(input)),
          body: init?.body ? JSON.parse(String(init.body)) : null,
        });
        return new Response(JSON.stringify(replies.shift() ?? []), { status: 200, headers: { "content-type": "application/json" } });
      },
    },
  });
  return { repo: new SupabaseNotesRepo(db), requests };
}

/**
 * A repo whose RPC answers `rpc` (a PostgREST error code, or rows), and whose table reads are answered from
 * `replies` in order. Every request is recorded.
 */
function withRpc(rpc: string | unknown[], replies: unknown[] = []) {
  const requests: { method: string; url: URL; body: unknown }[] = [];
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  const db = createClient("http://db.test", "anon", {
    global: {
      fetch: async (input, init) => {
        const url = new URL(String(input));
        requests.push({ method: init?.method ?? "GET", url, body: init?.body ? JSON.parse(String(init.body)) : null });
        if (url.pathname.includes("/rpc/")) return typeof rpc === "string" ? json({ code: rpc, message: "no" }, 404) : json(rpc);
        return json(replies.shift() ?? []);
      },
    },
  });
  return { repo: new SupabaseNotesRepo(db), requests };
}

describe("SupabaseNotesRepo.search", () => {
  it("asks search_items for the best matches, with no type or tags unless given", async () => {
    const { repo, requests } = withRpc([itemRow(A, { body_text: "plant tulips before frost" })]);
    const hits = await repo.search('tulips "before frost"');
    expect(requests).toHaveLength(1);
    expect(requests[0].method).toBe("POST");
    expect(requests[0].url.pathname).toBe("/rest/v1/rpc/search_items");
    expect(requests[0].url.searchParams.get("select")).toContain("body_text");
    expect(requests[0].body).toEqual({ p_query: 'tulips "before frost"', p_type: null, p_tags: null });
    expect(hits).toEqual([expect.objectContaining({ snippet: "plant tulips before frost" })]);
    expect(hits[0].item.id).toBe(A);
  });

  it("passes the type and the tags to the function", async () => {
    const { repo, requests } = withRpc([]);
    await repo.search("x", { type: "note", tags: ["Trip", "garden"] });
    expect(requests[0].body).toEqual({ p_query: "x", p_type: "note", p_tags: ["Trip", "garden"] });
    await repo.search("x", { tags: [] });
    expect(requests[1].body).toEqual({ p_query: "x", p_type: null, p_tags: null });
  });

  it("falls back to the newest 30 websearch matches when search_items is not there yet", async () => {
    for (const code of ["PGRST202", "42883"]) {
      const { repo, requests } = withRpc(code, [[itemRow(A, { body_text: "plant tulips" })]]);
      const hits = await repo.search("tulips", { type: "note" });
      const q = requests[1].url.searchParams;
      expect(requests[1].url.pathname).toBe("/rest/v1/items");
      expect(q.get("search")).toBe("wfts(simple).tulips");
      expect(q.get("deleted_at")).toBe("is.null");
      expect(q.get("type")).toBe("eq.note");
      expect(q.get("order")).toBe("updated_at.desc");
      expect(q.get("limit")).toBe("30");
      expect(hits.map((h) => h.item.id)).toEqual([A]);
    }
  });

  it("in the fallback, keeps the hits carrying every tag, themselves or through their series", async () => {
    const SERIES = "00000000-0000-4000-8000-0000000000ee";
    const TRIP = "10000000-0000-4000-8000-0000000000a1";
    const GARDEN = "10000000-0000-4000-8000-0000000000a2";
    const override = itemRow(C, { type: "task", series_id: SERIES, original_on: "2026-10-02", scheduled_on: "2026-10-02", body_text: null });
    const { repo, requests } = withRpc("PGRST202", [
      [itemRow(A, { body_text: "" }), itemRow(B, { body_text: "" }), override],
      [
        { id: TRIP, name: "Trip" },
        { id: GARDEN, name: "garden" },
      ],
      [
        { item_id: A, tag_id: TRIP },
        { item_id: A, tag_id: GARDEN },
        { item_id: B, tag_id: TRIP },
        { item_id: SERIES, tag_id: TRIP },
        { item_id: SERIES, tag_id: GARDEN },
      ],
    ]);
    const hits = await repo.search("x", { tags: ["trip", "GARDEN"] });
    expect(hits.map((h) => h.item.id)).toEqual([A, C]);
    expect(requests[3].url.pathname).toBe("/rest/v1/item_tags");
    expect(requests[3].url.searchParams.get("item_id")).toBe(`in.(${A},${B},${C},${SERIES})`);
  });

  it("in the fallback, finds nothing for a tag that does not exist", async () => {
    const { repo } = withRpc("PGRST202", [[itemRow(A, { body_text: "" })], [{ id: "10000000-0000-4000-8000-0000000000a1", name: "trip" }]]);
    expect(await repo.search("x", { tags: ["trip", "nope"] })).toEqual([]);
  });

  it("fails on any other error from search_items", async () => {
    const { repo, requests } = withRpc("42501");
    await expect(repo.search("x")).rejects.toThrow(/notes.search failed/);
    expect(requests).toHaveLength(1);
  });
});

describe("SupabaseNotesRepo.listNotes", () => {
  it("reads live notes newest edit first, capped at 200 (201 when asked for more, to tell if more exist)", async () => {
    const { repo, requests } = stubbed([[], [], []]);
    await repo.listNotes();
    await repo.listNotes(51);
    await repo.listNotes(5000);
    const q = requests.map((r) => r.url.searchParams);
    expect(q[0].get("type")).toBe("eq.note");
    expect(q[0].get("deleted_at")).toBe("is.null");
    expect(q[0].get("order")).toBe("updated_at.desc,id.asc");
    expect(q.map((p) => p.get("limit"))).toEqual(["200", "51", "201"]);
  });
});

describe("SupabaseNotesRepo.linksFor", () => {
  it("reads links in both directions and drops ends that are deleted", async () => {
    const { repo, requests } = stubbed([
      [
        { id: "10000000-0000-4000-8000-000000000001", from_id: A, to_id: B },
        { id: "10000000-0000-4000-8000-000000000002", from_id: C, to_id: A },
        { id: "10000000-0000-4000-8000-000000000003", from_id: A, to_id: "00000000-0000-4000-8000-0000000000dd" },
      ],
      [itemRow(B, { type: "task" }), itemRow(C)],
    ]);
    const linked = await repo.linksFor(A);
    expect(requests[0].url.searchParams.get("or")).toBe(`(from_id.eq.${A},to_id.eq.${A})`);
    expect(requests[1].url.searchParams.get("deleted_at")).toBe("is.null");
    expect(linked.map((l) => [l.item.id, l.direction])).toEqual([
      [B, "outgoing"],
      [C, "incoming"],
    ]);
  });
});

describe("SupabaseNotesRepo.backlinksFor", () => {
  it("reads links by target, newest first and bounded, then their live sources", async () => {
    const { repo, requests } = stubbed([
      [
        { id: "10000000-0000-4000-8000-000000000001", from_id: B, to_id: A },
        { id: "10000000-0000-4000-8000-000000000002", from_id: "00000000-0000-4000-8000-0000000000dd", to_id: A },
        { id: "10000000-0000-4000-8000-000000000003", from_id: C, to_id: A },
      ],
      [itemRow(B, { type: "task" }), itemRow(C)],
    ]);
    const linked = await repo.backlinksFor(A, 1);
    const q = requests[0].url.searchParams;
    expect(requests[0].url.pathname).toBe("/rest/v1/links");
    expect(q.get("to_id")).toBe(`eq.${A}`);
    expect(q.get("order")).toBe("created_at.desc,id.asc");
    expect(q.get("limit")).toBe("100");
    expect(requests[1].url.searchParams.get("deleted_at")).toBe("is.null");
    expect(linked.map((l) => [l.item.id, l.direction])).toEqual([[B, "incoming"]]);
  });

  it("reads nothing more when nothing links here", async () => {
    const { repo, requests } = stubbed([[]]);
    expect(await repo.backlinksFor(A)).toEqual([]);
    expect(requests).toHaveLength(1);
  });
});

describe("SupabaseNotesRepo.backlinkCounts", () => {
  it("counts live sources per target in one bounded read through the source key", async () => {
    const { repo, requests } = stubbed([[{ to_id: A }, { to_id: A }, { to_id: B }]]);
    const counts = await repo.backlinkCounts([A, B, C]);
    const q = requests[0].url.searchParams;
    expect(q.get("select")).toBe("to_id,source:items!links_user_id_from_id_fkey!inner(id)");
    expect(q.get("to_id")).toBe(`in.(${A},${B},${C})`);
    expect(q.get("source.deleted_at")).toBe("is.null");
    expect(q.get("limit")).toBe("601");
    expect([...(counts ?? [])]).toEqual([
      [A, 2],
      [B, 1],
      [C, 0],
    ]);
  });

  it("gives no counts past the scan, and none on an error", async () => {
    const many = stubbed([Array.from({ length: 601 }, () => ({ to_id: A }))]);
    expect(await many.repo.backlinkCounts([A])).toBeNull();
    const failing = createClient("http://db.test", "anon", {
      global: {
        fetch: async () =>
          new Response(JSON.stringify({ code: "PGRST200", message: "no relationship" }), { status: 400, headers: { "content-type": "application/json" } }),
      },
    });
    expect(await new SupabaseNotesRepo(failing).backlinkCounts([A])).toBeNull();
  });
});

describe("SupabaseNotesRepo writes", () => {
  it("links with an insert that ignores an existing identical link", async () => {
    const { repo, requests } = stubbed([null]);
    await repo.link(A, B);
    expect(requests[0].method).toBe("POST");
    expect(requests[0].url.searchParams.get("on_conflict")).toBe("from_id,to_id,kind");
    expect(requests[0].body).toEqual({ from_id: A, to_id: B });
  });

  it("saves only a live note", async () => {
    const { repo, requests } = stubbed([itemRow(A, { body_text: "hi" })]);
    await repo.saveNote(A, { title: "T", body: { type: "doc" }, bodyText: "hi" });
    const q = requests[0].url.searchParams;
    expect(requests[0].method).toBe("PATCH");
    expect([q.get("id"), q.get("type"), q.get("deleted_at")]).toEqual([`eq.${A}`, "eq.note", "is.null"]);
    expect(requests[0].body).toEqual({ title: "T", body: { type: "doc" }, body_text: "hi" });
  });
});
