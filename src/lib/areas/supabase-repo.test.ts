import { describe, expect, it } from "vitest";
import { postgrestStub, type MissingColumnCode } from "@/lib/supabase/postgrest-stub";
import { SupabaseAreasRepo } from "./supabase-repo";

const WORK = { id: "00000000-0000-4000-a000-000000000001", name: "Work", position: 1, color: null };

describe.each<MissingColumnCode>(["42703", "PGRST100", "PGRST204"])("SupabaseAreasRepo before 0020 (error %s)", (code) => {
  const repoWithout = () => {
    const { db, requests } = postgrestStub({ missing: ["archived_at"], code, rows: () => [WORK] });
    return { repo: new SupabaseAreasRepo(db), requests };
  };

  it("lists the areas without the archive filter", async () => {
    const { repo, requests } = repoWithout();
    expect(await repo.list()).toEqual([WORK]);
    expect(requests).toHaveLength(2);
    expect(requests[1].search).not.toContain("archived_at");
  });

  it("says there is no archive", async () => {
    const { repo } = repoWithout();
    expect(await repo.listArchived()).toBeNull();
  });

  it("asks only once per request", async () => {
    const { repo, requests } = repoWithout();
    await repo.listArchived();
    expect(await repo.list()).toEqual([WORK]);
    expect(await repo.listArchived()).toBeNull();
    expect(requests).toHaveLength(2);
  });
});

describe("SupabaseAreasRepo with the archive", () => {
  it("filters on archived_at", async () => {
    const { db, requests } = postgrestStub({ missing: [], rows: () => [WORK] });
    const repo = new SupabaseAreasRepo(db);
    expect(await repo.list()).toEqual([WORK]);
    expect(await repo.listArchived()).toEqual([WORK]);
    expect(requests.map((r) => r.params.get("archived_at"))).toEqual(["is.null", "not.is.null"]);
  });

  it("throws other errors", async () => {
    const { db } = postgrestStub({ missing: ["deleted_at"] });
    await expect(new SupabaseAreasRepo(db).list()).rejects.toThrow(/areas.list failed/);
  });
});
