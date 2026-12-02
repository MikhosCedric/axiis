import type { AreaColor } from "@/domain/area-color";
import { displayTitle, hrefFor, TYPE_WORD } from "@/features/notes/model";
import { ARCHIVED_LIMIT, type ItemsRepo } from "@/lib/items/repo";

/** One archived area on the Archived page, with what it holds. */
export type ArchivedArea = {
  id: string;
  name: string;
  color: AreaColor | null;
  items: { id: string; title: string; kind: string; done: boolean; href: string }[];
};

/** Everything the Archived page draws. `areas` is null while the database has no archive (migration 0020). */
export type ArchivedData = { areas: ArchivedArea[] | null; full: boolean };

/** Archived areas, each with its top-level items, open first. Two reads: the areas, then their items together. */
export async function loadArchived(repo: ItemsRepo): Promise<ArchivedData> {
  const { archived } = await repo.listAreaSets();
  if (archived === null) return { areas: null, full: false };
  const items = await repo.listInAreas(archived.map((a) => a.id));
  return {
    areas: archived.map((area) => ({
      id: area.id,
      name: area.name,
      color: area.color,
      items: items
        .filter((i) => i.areaId === area.id)
        .map((i) => ({ id: i.id, title: displayTitle(i), kind: TYPE_WORD[i.type], done: i.status === "done", href: hrefFor(i) })),
    })),
    full: items.length >= ARCHIVED_LIMIT,
  };
}
