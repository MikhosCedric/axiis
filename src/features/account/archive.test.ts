import { describe, expect, it } from "vitest";
import { fakeAreasRepo } from "@/lib/areas/fake";
import { fakeRepo, makeItem } from "@/features/today/test-support";
import type { AreasRepo } from "@/lib/areas/repo";
import { loadArchived } from "./archived";
import { addArea, AREA_LIMIT, archiveArea, renameArea, unarchiveArea } from "./commands";
import { withoutArchive as exportWithout, missingArchive, EXPORT_TABLES } from "./export";

/** The repo as a database without migration 0020 answers it. */
const withoutArchiveRepo = (repo: AreasRepo): AreasRepo => ({ ...repo, listArchived: async () => null });

describe("archiveArea and unarchiveArea", () => {
  it("puts an area away and brings it back, keeping its place", async () => {
    const { repo, rows } = fakeAreasRepo(["Work", "Home", "Health"]);
    const home = rows[1].id;
    expect(await archiveArea(repo, home)).toEqual({ ok: true });
    expect((await repo.list()).map((a) => a.name)).toEqual(["Work", "Health"]);
    expect((await repo.listArchived())?.map((a) => a.name)).toEqual(["Home"]);
    // Asking twice changes nothing.
    expect(await archiveArea(repo, home)).toEqual({ ok: true });
    expect(await unarchiveArea(repo, home)).toEqual({ ok: true });
    expect((await repo.list()).map((a) => a.name)).toEqual(["Work", "Home", "Health"]);
    expect(await repo.listArchived()).toEqual([]);
    expect(await unarchiveArea(repo, home)).toEqual({ ok: true });
  });

  it("refuses an id that is not an area", async () => {
    const { repo } = fakeAreasRepo(["Work"]);
    expect(await archiveArea(repo, "nope")).toEqual({ ok: false, error: "That area is not here any more." });
    expect(await archiveArea(repo, "00000000-0000-4000-a000-000000000099")).toEqual({ ok: false, error: "That area is not here any more." });
    expect(await unarchiveArea(repo, "00000000-0000-4000-a000-000000000099")).toEqual({ ok: false, error: "That area is not here any more." });
  });

  it("frees a place among the live areas, and will not bring one back past the limit", async () => {
    const { repo, rows } = fakeAreasRepo(Array.from({ length: AREA_LIMIT }, (_, i) => `Area ${i + 1}`));
    await archiveArea(repo, rows[0].id);
    expect(await addArea(repo, "Studio")).toMatchObject({ ok: true });
    expect(await unarchiveArea(repo, rows[0].id)).toEqual({
      ok: false,
      error: `Axiis keeps up to ${AREA_LIMIT} areas. Remove or archive one to bring Area 1 back.`,
    });
  });

  it("keeps an archived area's name from a new or renamed area", async () => {
    const { repo, rows } = fakeAreasRepo(["Work", "Home"]);
    await archiveArea(repo, rows[0].id);
    const held = { ok: false, error: "Work is archived. Unarchive it in Settings to use it again." };
    expect(await addArea(repo, "work")).toEqual(held);
    expect(await renameArea(repo, rows[1].id, "WORK")).toEqual(held);
  });

  it("is not offered before migration 0020", async () => {
    const { repo, rows } = fakeAreasRepo(["Work"]);
    expect(await archiveArea(withoutArchiveRepo(repo), rows[0].id)).toEqual({ ok: false, error: "Archiving is not ready yet. Try again later." });
  });
});

describe("loadArchived", () => {
  it("lists each archived area with its top-level items, open first", async () => {
    const areas = fakeAreasRepo(["Work", "Home"]);
    const [work, home] = areas.rows;
    const parent = makeItem({ title: "Receipts", type: "checklist", areaId: work.id });
    const fake = fakeRepo([
      makeItem({ title: "Old report", areaId: work.id, status: "done" }),
      parent,
      makeItem({ title: "A line", areaId: work.id, parentId: parent.id }),
      makeItem({ title: "Water the ferns", areaId: home.id }),
    ]);
    fake.repo.listAreaSets = async () => ({ active: await areas.repo.list(), archived: await areas.repo.listArchived() });
    await archiveArea(areas.repo, work.id);
    const data = await loadArchived(fake.repo);
    expect(data.areas?.map((a) => [a.name, a.items.map((i) => i.title)])).toEqual([["Work", ["Receipts", "Old report"]]]);
  });

  it("says when there is no archive yet", async () => {
    const fake = fakeRepo();
    fake.withoutArchive();
    expect(await loadArchived(fake.repo)).toEqual({ areas: null, full: false });
  });
});

describe("export columns", () => {
  it("drop archived_at for a database without 0020, and spot its error", () => {
    expect(exportWithout(EXPORT_TABLES.areas.columns)).toBe("id,name,position,color,created_at,updated_at,deleted_at");
    expect(exportWithout(EXPORT_TABLES.items.columns)).not.toContain("archived_at");
    expect(missingArchive({ code: "42703", message: "column areas.archived_at does not exist" })).toBe(true);
    expect(missingArchive({ code: "42703", message: "column areas.colour does not exist" })).toBe(false);
    expect(missingArchive(null)).toBe(false);
  });
});
