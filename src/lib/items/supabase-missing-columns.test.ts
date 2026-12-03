import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { ItemId, LocalDate } from "@/domain/item";
import { postgrestStub, type MissingColumnCode, type StubRequest } from "@/lib/supabase/postgrest-stub";
import { estimateColumn, SupabaseItemsRepo } from "./supabase-repo";

const ID = "00000000-0000-4000-8000-0000000000c1" as ItemId;
const ROW = {
  id: ID,
  type: "task",
  title: "Write the report",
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
  created_at: "2031-03-12T09:00:00Z",
  updated_at: "2031-03-12T09:00:00Z",
};
const DAY = { date: "2031-03-12" as LocalDate, from: new Date("2031-03-12T00:00:00Z"), to: new Date("2031-03-13T00:00:00Z") };
const SHELVED = "00000000-0000-4000-a000-000000000002";
const itemRows = (r: StubRequest) => (r.table === "items" && r.method === "GET" ? [ROW] : []);

/** Every request that reached the database named none of the missing columns, after the first refusals. */
const last = (requests: StubRequest[]) => requests.at(-1)!.search;

beforeEach(() => estimateColumn.reset());
afterEach(() => estimateColumn.reset());

describe.each<MissingColumnCode>(["42703", "PGRST100", "PGRST204"])("SupabaseItemsRepo before 0018 and 0020 (error %s)", (code) => {
  const repoWithout = (missing: string[]) => {
    const { db, requests } = postgrestStub({ missing, code, rows: itemRows });
    return { repo: new SupabaseItemsRepo(db), requests };
  };

  const reads: [string, (repo: SupabaseItemsRepo) => Promise<unknown>][] = [
    ["listInbox", (r) => r.listInbox()],
    ["listChecklists", (r) => r.listChecklists()],
    ["listForDay (or filter)", (r) => r.listForDay(DAY)],
    ["listDue (or filter)", (r) => r.listDue(new Date("2031-03-01T00:00:00Z"))],
    ["listBehind", (r) => r.listBehind(DAY)],
    ["listChildren", (r) => r.listChildren(ID)],
    ["listSeries", (r) => r.listSeries()],
    ["get", (r) => r.get(ID)],
  ];

  it.each(reads)("%s reads without archived_at", async (_name, read) => {
    const { repo, requests } = repoWithout(["archived_at"]);
    await expect(read(repo)).resolves.toBeDefined();
    expect(last(requests)).not.toContain("archived_at");
  });

  it.each(reads)("%s reads without estimate_minutes", async (_name, read) => {
    const { repo, requests } = repoWithout(["estimate_minutes"]);
    await expect(read(repo)).resolves.toBeDefined();
    expect(last(requests)).not.toContain("estimate_minutes");
  });

  it.each(reads)("%s reads without either", async (_name, read) => {
    const { repo, requests } = repoWithout(["archived_at", "estimate_minutes"]);
    await expect(read(repo)).resolves.toBeDefined();
    expect(last(requests)).not.toMatch(/archived_at|estimate_minutes/);
  });

  it("get reads the item without estimate_minutes", async () => {
    const { repo } = repoWithout(["archived_at", "estimate_minutes"]);
    expect(await repo.get(ID)).toMatchObject({ id: ID, estimateMinutes: null });
  });

  it("the archive reads say there is none", async () => {
    const { repo } = repoWithout(["archived_at"]);
    expect(await repo.listArchivedChecklists()).toBeNull();
    expect((await repo.listAreaSets()).archived).toBeNull();
  });
});

describe("SupabaseItemsRepo counts before 0020", () => {
  it("counts without archived_at, though a refused HEAD has no error body", async () => {
    const { db, requests } = postgrestStub({ missing: ["archived_at"] });
    const repo = new SupabaseItemsRepo(db);
    expect(await repo.countInbox([SHELVED])).toBe(0);
    const head = requests.filter((r) => r.method === "HEAD");
    expect(head).toHaveLength(2);
    expect(head[1].params.get("archived_at")).toBeNull();
    // The or filter is kept.
    expect(head[1].params.get("or")).toBe(`(area_id.is.null,area_id.not.in.(${SHELVED}))`);
    // Later counts skip the column from the start.
    expect(await repo.countDueByToday("2031-03-12" as LocalDate)).toBe(0);
    expect(requests.at(-1)!.search).not.toContain("archived_at");
  });

  it("still fails when a count fails for another reason", async () => {
    const { db } = postgrestStub({ missing: ["status"] });
    await expect(new SupabaseItemsRepo(db).countInbox()).rejects.toThrow(/countInbox failed/);
  });

  it("runs a read again when a parallel read found the column missing first", async () => {
    const { db } = postgrestStub({ missing: ["archived_at"] });
    const repo = new SupabaseItemsRepo(db);
    await expect(Promise.all([repo.listInbox(), repo.countInbox(), repo.countDueByToday("2031-03-12" as LocalDate), repo.listChecklists()])).resolves.toEqual([
      [],
      0,
      0,
      [],
    ]);
  });
});
