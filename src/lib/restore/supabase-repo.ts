import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { overrideKey, type Present, type RestoreTable } from "@/features/restore/plan";
import type { RestoreRepo } from "./repo";

export class RestoreRepoError extends Error {
  override name = "RestoreRepoError";
}

/** Each table's name in the database and the key a row that is already there is known by. */
export const TARGETS: Record<RestoreTable, { table: string; key: string }> = {
  areas: { table: "areas", key: "id" },
  tags: { table: "tags", key: "id" },
  items: { table: "items", key: "id" },
  links: { table: "links", key: "id" },
  itemTags: { table: "item_tags", key: "item_id,tag_id" },
  goals: { table: "goals", key: "id" },
  goalItems: { table: "goal_items", key: "item_id" },
  templates: { table: "templates", key: "id" },
  timetables: { table: "timetables", key: "user_id" },
};

const PAGE = 1000;
const named = z.object({ id: z.string(), name: z.string() });
const areaRow = named.extend({ deleted_at: z.string().nullable(), archived_at: z.string().nullable() });
const itemRow = z.object({
  id: z.string(),
  parent_id: z.string().nullable(),
  series_id: z.string().nullable(),
  original_on: z.string().nullable(),
  rrule: z.string().nullable(),
  deleted_at: z.string().nullable(),
});
const idRow = z.object({ id: z.string() });

/** Row Level Security scopes every query to the signed-in user, and `user_id` defaults to `auth.uid()` on insert. */
export class SupabaseRestoreRepo implements RestoreRepo {
  constructor(
    private readonly db: SupabaseClient,
    private readonly userId: string,
  ) {}

  private async all<T>(table: string, columns: string, row: z.ZodType<T>, orderBy = "id"): Promise<T[]> {
    const out: T[] = [];
    for (;;) {
      const { data, error } = await this.db.from(table).select(columns).order(orderBy).range(out.length, out.length + PAGE - 1);
      if (error) throw new RestoreRepoError(`${table}.present failed: ${error.message}`, { cause: error });
      if (!data?.length) return out;
      out.push(...data.map((r) => row.parse(r)));
    }
  }

  async present(): Promise<Present> {
    const [areas, tags, items, goals, templates, timetables] = await Promise.all([
      this.all("areas", "id,name,deleted_at,archived_at", areaRow),
      this.all("tags", "id,name", named),
      this.all("items", "id,parent_id,series_id,original_on,rrule,deleted_at", itemRow),
      this.all("goals", "id", idRow),
      this.all("templates", "id", idRow),
      this.all("timetables", "id:user_id", idRow, "user_id"),
    ]);
    return {
      userId: this.userId,
      areas: areas.map((a) => ({ id: a.id, name: a.name, live: a.deleted_at === null, archived: a.archived_at !== null })),
      tags,
      items: items.map((i) => i.id),
      trashed: items.filter((i) => i.deleted_at !== null).map((i) => i.id),
      repeating: items.filter((i) => i.rrule !== null).map((i) => i.id),
      nested: items.filter((i) => i.parent_id !== null).map((i) => i.id),
      overrides: items.flatMap((i) => (i.series_id !== null && i.original_on !== null && i.deleted_at === null ? [overrideKey(i.series_id, i.original_on)] : [])),
      goals: goals.map((g) => g.id),
      templates: templates.map((t) => t.id),
      timetable: timetables.length > 0,
    };
  }

  async insert(table: RestoreTable, rows: readonly Record<string, unknown>[]): Promise<void> {
    const target = TARGETS[table];
    const { error } = await this.db.from(target.table).upsert([...rows], { onConflict: target.key, ignoreDuplicates: true });
    if (error) throw new RestoreRepoError(`${target.table}.insert failed: ${error.message}`, { cause: error });
  }
}
