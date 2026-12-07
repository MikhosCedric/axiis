import type { AreaId, Item, ItemId } from "@/domain/item";
import type { Goal, GoalId, GoalItem, GoalLink, GoalOf } from "@/domain/goal";
import { GoalsMissingError, type GoalsRepo } from "./repo";

/** What the fake needs to know of an item: the item, or null when it is soft-deleted or gone, and whether it is archived. */
export type ItemFacts = { item: Item; archived: boolean } | null;

const RANK = { open: 0, done: 1, dropped: 2 } as const;

/**
 * In-memory GoalsRepo for tests, dev harnesses and the browser-test account. `facts` reads an item as the
 * items store holds it. `exists` says whether an item is still stored, soft-deleted or not; by default, whether
 * `facts` reads it. Linking one that is not refuses the whole batch, as the foreign key does. `missing` acts as a
 * database without migration 0025: the list reads null and every other call throws.
 */
export function fakeGoalsRepo({
  facts,
  exists = async (id) => (await facts(id)) !== null,
  missing = false,
}: {
  facts: (id: ItemId) => ItemFacts | Promise<ItemFacts>;
  exists?: (id: ItemId) => boolean | Promise<boolean>;
  missing?: boolean;
}) {
  let seq = 0;
  const rows: Goal[] = [];
  /** item id -> goal id: one goal an item, as the primary key makes it. */
  const linked = new Map<ItemId, GoalId>();
  const there = () => {
    if (missing) throw new GoalsMissingError("goals tables are missing");
  };
  const live = async (id: ItemId) => {
    const f = await facts(id);
    return f && !f.archived && f.item.parentId === null ? f.item : null;
  };
  const toGoalItem = (i: Item): GoalItem => ({
    id: i.id,
    type: i.type,
    title: i.title,
    status: i.status,
    dueOn: i.dueOn,
    areaId: i.areaId as AreaId | null,
    repeats: i.recurrence.kind === "series",
  });

  const repo: GoalsRepo = {
    async list() {
      if (missing) return null;
      return [...rows].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime() || (a.id < b.id ? 1 : -1)).map((g) => ({ ...g }));
    },
    async get(id) {
      there();
      const row = rows.find((g) => g.id === id);
      return row ? { ...row } : null;
    },
    async create(input) {
      there();
      const row: Goal = {
        id: `00000000-0000-4000-a000-${String(++seq).padStart(12, "0")}` as GoalId,
        title: input.title,
        targetOn: input.targetOn,
        areaId: input.areaId,
        completedAt: null,
        archivedAt: null,
        createdAt: new Date(Date.now() + seq),
      };
      rows.push(row);
      return { ...row };
    },
    async update(id, patch) {
      there();
      const row = rows.find((g) => g.id === id);
      if (!row) throw new Error(`goal ${id} not found`);
      Object.assign(row, patch);
      return { ...row };
    },
    async links() {
      there();
      const out: GoalLink[] = [];
      for (const [itemId, goalId] of linked) {
        const item = await live(itemId);
        if (item) out.push({ goalId, itemId, status: item.status, repeats: item.recurrence.kind === "series" });
      }
      return out;
    },
    async itemsOf(goalId) {
      there();
      const items: Item[] = [];
      for (const [itemId, g] of linked) {
        if (g !== goalId) continue;
        const item = await live(itemId);
        if (item) items.push(item);
      }
      return items.sort((a, b) => RANK[a.status] - RANK[b.status] || a.createdAt.getTime() - b.createdAt.getTime()).map(toGoalItem);
    },
    async goalOf(itemIds) {
      there();
      const out: GoalOf = {};
      for (const id of itemIds) {
        const g = linked.get(id);
        if (g) out[id] = g;
      }
      return out;
    },
    async link(goalId, itemIds) {
      there();
      if (!rows.some((g) => g.id === goalId)) throw new Error(`goal ${goalId} not found`);
      for (const id of itemIds) if (!(await exists(id))) throw new Error(`item ${id} not found`);
      for (const id of itemIds) linked.set(id, goalId);
    },
    async unlink(itemIds) {
      there();
      for (const id of itemIds) linked.delete(id);
    },
    async storedItems(itemIds) {
      there();
      const out: ItemId[] = [];
      for (const id of itemIds) if (await exists(id)) out.push(id);
      return out;
    },
    async linkedIds(goalId) {
      there();
      return [...linked].filter(([, g]) => g === goalId).map(([itemId]) => itemId);
    },
    async remove(id) {
      there();
      const at = rows.findIndex((g) => g.id === id);
      if (at >= 0) rows.splice(at, 1);
      // The links go with the goal, as the foreign key's cascade does.
      for (const [itemId, g] of [...linked]) if (g === id) linked.delete(itemId);
    },
    async restore(goal) {
      there();
      if (rows.some((g) => g.id === goal.id)) throw new Error(`goal ${goal.id} is already there`);
      const row: Goal = { ...goal, createdAt: new Date(Date.now() + ++seq) };
      rows.push(row);
      return { ...row };
    },
  };
  return { repo, rows, linked };
}
