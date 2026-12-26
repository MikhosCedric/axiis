import type { Area, AreaId, Item, ItemId } from "@/domain/item";
import type { Goal, GoalId } from "@/domain/goal";
import type { Tag, TagId } from "@/domain/tag";
import type { Template } from "@/domain/template";
import { overrideKey } from "@/features/restore/plan";
import { storedRow } from "@/features/timetable/schema";
import type { Stored } from "@/features/timetable/model";
import { areaFromRow, itemFromRow } from "@/lib/items/mappers";
import type { RestoreRepo } from "./repo";

/** The in-memory stores of a pretend account, which a restore writes to directly, as the database's tables are written. */
export type RestoreStores = {
  userId: string;
  areas: (Area & { deletedAt: Date | null; archivedAt?: Date | null })[];
  tags: Tag[];
  items: Item[];
  trash: Item[];
  archived: Map<ItemId, Date>;
  bodyText: Map<string, string>;
  links: { id: string; fromId: ItemId; toId: ItemId }[];
  itemTags: { itemId: ItemId; tagId: TagId }[];
  goals: Goal[];
  goalItems: Map<ItemId, GoalId>;
  templates: Template[];
  timetable: { row: Stored | null };
};

/** In-memory RestoreRepo for the browser-test account. The database's own rules are tested against real migrations (`tests/db/restore.test.ts`). */
export function fakeRestoreRepo(s: RestoreStores): RestoreRepo {
  const instant = (v: unknown) => (typeof v === "string" ? new Date(v) : null);
  const now = () => new Date().toISOString();
  return {
    async present() {
      const all = [...s.items, ...s.trash];
      return {
        userId: s.userId,
        areas: s.areas.map((a) => ({ id: a.id, name: a.name, live: a.deletedAt === null, archived: !!a.archivedAt })),
        tags: s.tags.map(({ id, name }) => ({ id, name })),
        items: all.map((i) => i.id),
        trashed: s.trash.map((i) => i.id),
        repeating: all.filter((i) => i.recurrence.kind === "series").map((i) => i.id),
        nested: all.filter((i) => i.parentId !== null).map((i) => i.id),
        overrides: s.items.flatMap((i) => (i.recurrence.kind === "override" ? [overrideKey(i.recurrence.seriesId, i.recurrence.originalOn)] : [])),
        goals: s.goals.map((g) => g.id),
        templates: s.templates.map((t) => t.id),
        timetable: s.timetable.row !== null,
      };
    },
    async insert(table, rows) {
      for (const row of rows) {
        const held = (list: readonly { id: string }[]) => list.some((each) => each.id === row.id);
        if (table === "areas" && !held(s.areas)) s.areas.push({ ...areaFromRow(row), id: row.id as AreaId, deletedAt: null, archivedAt: instant(row.archived_at) });
        else if (table === "tags" && !held(s.tags)) s.tags.push(row as unknown as Tag);
        else if (table === "items" && !held(s.items) && !held(s.trash)) {
          const item = itemFromRow({ ...row, created_at: now(), updated_at: now() });
          s.items.push(item);
          if (typeof row.body_text === "string") s.bodyText.set(item.id, row.body_text);
          const archivedAt = instant(row.archived_at);
          if (archivedAt) s.archived.set(item.id, archivedAt);
        } else if (table === "links" && !held(s.links)) s.links.push({ id: row.id as string, fromId: row.from_id as ItemId, toId: row.to_id as ItemId });
        else if (table === "itemTags") s.itemTags.push({ itemId: row.item_id as ItemId, tagId: row.tag_id as TagId });
        else if (table === "goals" && !held(s.goals))
          s.goals.push({
            id: row.id as GoalId,
            title: row.title as string,
            targetOn: row.target_on as Goal["targetOn"],
            areaId: row.area_id as AreaId | null,
            completedAt: instant(row.completed_at),
            archivedAt: instant(row.archived_at),
            createdAt: new Date(),
          });
        else if (table === "goalItems" && !s.goalItems.has(row.item_id as ItemId)) s.goalItems.set(row.item_id as ItemId, row.goal_id as GoalId);
        else if (table === "templates" && !held(s.templates)) s.templates.push({ ...(row as unknown as Template), createdAt: new Date(), updatedAt: new Date() });
        else if (table === "timetables" && s.timetable.row === null) s.timetable.row = storedRow.parse(row);
      }
    },
  };
}
