import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { ITEM_STATUSES, ITEM_TYPES, type AreaId, type ItemId } from "@/domain/item";
import { localDateSchema } from "@/domain/item-schema";
import { GOAL_LINKS_PER_USER, GOALS_PER_USER, type Goal, type GoalId, type GoalItem, type GoalLink, type GoalOf, type GoalPatch, type NewGoal } from "@/domain/goal";
import { GoalsMissingError, type GoalsRepo } from "./repo";

type QueryResult = { data: unknown; error: { message: string; code?: string } | null };

export class GoalsRepoError extends Error {
  override name = "GoalsRepoError";
}

/** PostgREST's "no such table in the schema cache", and Postgres's "relation does not exist". */
const MISSING_TABLE = new Set(["PGRST205", "42P01"]);

const GOAL_COLUMNS = "id,title,target_on,area_id,completed_at,archived_at,created_at";

const timestamp = z.iso.datetime({ offset: true }).transform((s) => new Date(s));

const goalRow = z
  .object({
    id: z.uuid(),
    title: z.string(),
    target_on: z.nullable(localDateSchema),
    area_id: z.uuid().nullable(),
    completed_at: timestamp.nullable(),
    archived_at: timestamp.nullable(),
    created_at: timestamp,
  })
  .transform(
    (r): Goal => ({
      id: r.id as GoalId,
      title: r.title,
      targetOn: r.target_on,
      areaId: r.area_id as AreaId | null,
      completedAt: r.completed_at,
      archivedAt: r.archived_at,
      createdAt: r.created_at,
    }),
  );

// A link row with the item it points at. PostgREST gives the embedded row as an object (or, for a many-to-one it
// could not prove, an array of one), so both are read.
const one = <T extends z.ZodType>(t: T) => z.union([t, z.array(t).length(1).transform((a) => a[0])]);

const linkedItem = z.object({
  id: z.uuid(),
  type: z.enum(ITEM_TYPES),
  title: z.string(),
  status: z.enum(ITEM_STATUSES),
  due_on: z.nullable(localDateSchema),
  area_id: z.uuid().nullable(),
  rrule: z.string().nullable(),
  created_at: timestamp,
});

const itemRow = z.object({ goal_id: z.uuid(), item_id: z.uuid(), items: one(linkedItem) });

const missing = (result: QueryResult) => result.error !== null && MISSING_TABLE.has(result.error.code ?? "");

function unwrap<T>(operation: string, result: QueryResult, parse: (raw: unknown) => T): T {
  if (missing(result)) throw new GoalsMissingError(`goals.${operation}: the table is missing`, { cause: result.error });
  if (result.error) throw new GoalsRepoError(`goals.${operation} failed: ${result.error.message}`, { cause: result.error });
  return parse(result.data);
}

const RANK = { open: 0, done: 1, dropped: 2 } as const;
/** The embed: only live, un-archived, top-level items, and inner, so a link whose item is filtered out is not returned. */
const EMBED = "items:items!goal_items_item_fk!inner(id,type,title,status,due_on,area_id,rrule,created_at)";

/** Row Level Security scopes every query to the client's signed-in user, and `user_id` defaults to `auth.uid()` on insert. */
export class SupabaseGoalsRepo implements GoalsRepo {
  constructor(private readonly db: SupabaseClient) {}

  private linkQuery(columns: string) {
    return this.db
      .from("goal_items")
      .select(`goal_id,item_id,${columns}`)
      .is("items.deleted_at", null)
      .is("items.archived_at", null)
      .is("items.parent_id", null);
  }

  async list(): Promise<Goal[] | null> {
    const result = await this.db.from("goals").select(GOAL_COLUMNS).order("created_at", { ascending: false }).order("id").limit(GOALS_PER_USER * 2);
    if (missing(result)) return null;
    return unwrap("list", result, (raw) => z.array(goalRow).parse(raw));
  }

  async get(id: GoalId): Promise<Goal | null> {
    const result = await this.db.from("goals").select(GOAL_COLUMNS).eq("id", id).limit(1);
    return unwrap("get", result, (raw) => {
      const [row] = z.array(z.unknown()).parse(raw);
      return row === undefined ? null : goalRow.parse(row);
    });
  }

  async create({ title, targetOn, areaId }: NewGoal): Promise<Goal> {
    const result = await this.db.from("goals").insert({ title, target_on: targetOn, area_id: areaId }).select(GOAL_COLUMNS).single();
    return unwrap("create", result, (raw) => goalRow.parse(raw));
  }

  async update(id: GoalId, patch: GoalPatch): Promise<Goal> {
    const columns: Record<string, unknown> = {};
    if (patch.title !== undefined) columns.title = patch.title;
    if (patch.targetOn !== undefined) columns.target_on = patch.targetOn;
    if (patch.areaId !== undefined) columns.area_id = patch.areaId;
    if (patch.completedAt !== undefined) columns.completed_at = patch.completedAt && patch.completedAt.toISOString();
    if (patch.archivedAt !== undefined) columns.archived_at = patch.archivedAt && patch.archivedAt.toISOString();
    const result = await this.db.from("goals").update(columns).eq("id", id).select(GOAL_COLUMNS).single();
    return unwrap("update", result, (raw) => goalRow.parse(raw));
  }

  async links(): Promise<GoalLink[]> {
    const result = await this.linkQuery(EMBED).limit(GOAL_LINKS_PER_USER);
    return unwrap("links", result, (raw) =>
      z.array(itemRow).parse(raw).map((r): GoalLink => ({ goalId: r.goal_id as GoalId, itemId: r.item_id as ItemId, status: r.items.status, repeats: r.items.rrule !== null })),
    );
  }

  async itemsOf(goalId: GoalId): Promise<GoalItem[]> {
    const result = await this.linkQuery(EMBED).eq("goal_id", goalId).limit(GOAL_LINKS_PER_USER);
    return unwrap("itemsOf", result, (raw) =>
      z
        .array(itemRow)
        .parse(raw)
        .map((r) => r.items)
        .sort((a, b) => RANK[a.status] - RANK[b.status] || a.created_at.getTime() - b.created_at.getTime())
        .map(
          (i): GoalItem => ({
            id: i.id as ItemId,
            type: i.type,
            title: i.title,
            status: i.status,
            dueOn: i.due_on,
            areaId: i.area_id as AreaId | null,
            repeats: i.rrule !== null,
          }),
        ),
    );
  }

  async goalOf(itemIds: readonly ItemId[]): Promise<GoalOf> {
    if (itemIds.length === 0) return {};
    const result = await this.db.from("goal_items").select("goal_id,item_id").in("item_id", [...itemIds]);
    return unwrap("goalOf", result, (raw) =>
      Object.fromEntries(z.array(z.object({ goal_id: z.uuid(), item_id: z.uuid() })).parse(raw).map((r) => [r.item_id, r.goal_id as GoalId])),
    );
  }

  async link(goalId: GoalId, itemIds: readonly ItemId[]): Promise<void> {
    if (itemIds.length === 0) return;
    // The item is the primary key, so an upsert moves an item that is in another goal.
    const result = await this.db.from("goal_items").upsert(itemIds.map((item_id) => ({ goal_id: goalId, item_id })), { onConflict: "item_id" });
    unwrap("link", result, () => undefined);
  }

  async unlink(itemIds: readonly ItemId[]): Promise<void> {
    if (itemIds.length === 0) return;
    const result = await this.db.from("goal_items").delete().in("item_id", [...itemIds]);
    unwrap("unlink", result, () => undefined);
  }

  async storedItems(itemIds: readonly ItemId[]): Promise<ItemId[]> {
    if (itemIds.length === 0) return [];
    // No `deleted_at` filter: a soft-deleted item can still be linked.
    const result = await this.db.from("items").select("id").in("id", [...itemIds]);
    return unwrap("storedItems", result, (raw) => z.array(z.object({ id: z.uuid() })).parse(raw).map((r) => r.id as ItemId));
  }

  async linkedIds(goalId: GoalId): Promise<ItemId[]> {
    const result = await this.db.from("goal_items").select("item_id").eq("goal_id", goalId).limit(GOAL_LINKS_PER_USER);
    return unwrap("linkedIds", result, (raw) => z.array(z.object({ item_id: z.uuid() })).parse(raw).map((r) => r.item_id as ItemId));
  }

  async remove(id: GoalId): Promise<void> {
    const result = await this.db.from("goals").delete().eq("id", id);
    unwrap("remove", result, () => undefined);
  }

  async restore(goal: Goal): Promise<Goal> {
    const result = await this.db
      .from("goals")
      .insert({
        id: goal.id,
        title: goal.title,
        target_on: goal.targetOn,
        area_id: goal.areaId,
        completed_at: goal.completedAt && goal.completedAt.toISOString(),
        archived_at: goal.archivedAt && goal.archivedAt.toISOString(),
      })
      .select(GOAL_COLUMNS)
      .single();
    return unwrap("restore", result, (raw) => goalRow.parse(raw));
  }
}
