import { describe, expect, it } from "vitest";
import type { Item } from "@/domain/item";
import { fakeNotesRepo, type NotesStore } from "@/lib/notes/fake";
import { area, fakeRepo, makeItem } from "@/features/today/test-support";
import { searchItems } from "./commands";

const work = area("Work");
const home = area("Home");

function world(items: Item[]) {
  const fake = fakeRepo(items, [home]);
  // Work is archived: not among the live areas, but in the archived set.
  fake.repo.listAreaSets = async () => ({ active: [home], archived: [work] });
  const store: NotesStore = { items, bodyText: new Map(), links: [], tagged: fake };
  return { fake, notes: fakeNotesRepo(store) };
}

describe("searchItems and the archive", () => {
  it("still finds archived things, marked: in an archived area, an archived checklist, and its lines", async () => {
    const list = makeItem({ type: "checklist", title: "Ferry packing" });
    const items = [
      makeItem({ title: "Ferry receipts", areaId: work.id }),
      makeItem({ title: "Ferry times", areaId: home.id }),
      list,
      makeItem({ title: "Ferry ticket", parentId: list.id }),
    ];
    const { fake, notes } = world(items);
    await fake.repo.setArchived(list.id, true);
    const rows = await searchItems(notes, fake.repo, "ferry");
    const marked = Object.fromEntries(rows.map((r) => [r.title, r.archived ?? false]));
    expect(marked).toEqual({ "Ferry receipts": true, "Ferry times": false, "Ferry packing": true, "Ferry ticket": true });
  });
});
