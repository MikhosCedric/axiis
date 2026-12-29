import { quickItem } from "@/features/actions/quick-item";
import type { ItemId } from "@/domain/item";
import { idSchema } from "@/domain/item-schema";
import type { ActionResult } from "@/features/today/commands";
import type { Clock } from "@/lib/clock";
import { repeats } from "@/domain/item";
import { displayTitle } from "@/features/notes/model";
import { whenOf } from "@/features/tags/commands";
import { LISTS_LIMIT, type ItemsRepo } from "@/lib/items/repo";
import { LEFT_MAX, type ListsData } from "./model";

/** Every checklist with its progress and what is left on it, open first. One read counts the lines of all of them, one names the open ones. */
export async function loadLists(repo: ItemsRepo, timeZone: string, clock: Clock): Promise<ListsData> {
  const [items, areas, archived] = await Promise.all([repo.listChecklists(), repo.listAreas(), repo.listArchivedChecklists()]);
  const open = items.filter((i) => i.status === "open" && !repeats(i)).map((i) => i.id);
  const [counts, lines] = await Promise.all([repo.childCounts([...items, ...(archived ?? [])].map((i) => i.id)), repo.listOpenLines(open)]);
  const left = new Map<string, string[]>();
  for (const { parentId, title } of lines) {
    const named = left.get(parentId) ?? [];
    if (named.length < LEFT_MAX) left.set(parentId, [...named, title]);
  }
  const areaOf = new Map(areas.map((a) => [a.id as string, a]));
  return {
    rows: items.map((item) => ({
      quick: { ...quickItem(item, timeZone), title: displayTitle(item) },
      id: item.id,
      title: displayTitle(item),
      done: item.status === "done",
      repeats: repeats(item),
      // A series always has a schedule, so "no day" only ever hides a plain checklist's.
      when: item.schedule.kind === "unscheduled" ? null : whenOf(item, timeZone, clock),
      areaId: item.areaId,
      area: areaOf.get(item.areaId ?? "")?.name ?? null,
      areaColor: areaOf.get(item.areaId ?? "")?.color ?? null,
      progress: repeats(item) ? null : (counts[item.id] ?? { done: 0, total: 0 }),
      left: left.get(item.id)?.join(", ") ?? null,
    })),
    full: items.length >= LISTS_LIMIT,
    archived: archived && archived.map((item) => ({ id: item.id, title: displayTitle(item), progress: counts[item.id] ?? { done: 0, total: 0 } })),
  };
}

const MISSING = "That checklist is not here any more.";

/**
 * Archives a top-level checklist, or brings one back with `archived: false`. It leaves Lists and every
 * view for the Archived section, lines and all, and stays in Search. A repeating one is refused: its
 * times would leave with it. Asking twice changes nothing.
 */
export async function setChecklistArchived(repo: ItemsRepo, rawId: unknown, archived: boolean): Promise<ActionResult> {
  const id = idSchema.safeParse(rawId);
  if (!id.success) return { ok: false, error: MISSING };
  try {
    const item = await repo.get(id.data as ItemId);
    if (!item || item.type !== "checklist" || item.parentId !== null) return { ok: false, error: MISSING };
    if (item.recurrence.kind !== "none") return { ok: false, error: "A repeating checklist cannot be archived. Stop it repeating first." };
    if ((await repo.listArchivedChecklists()) === null) return { ok: false, error: "Archiving is not ready yet. Try again later." };
    await repo.setArchived(item.id, archived);
    return { ok: true };
  } catch {
    return { ok: false, error: "That did not save. Try again." };
  }
}
