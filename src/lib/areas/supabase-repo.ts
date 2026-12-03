import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { AreaColor } from "@/domain/area-color";
import type { Area, AreaId } from "@/domain/item";
import { AREA_COLUMNS, areaFromRow } from "@/lib/items/mappers";
import { missingColumn } from "@/lib/supabase/missing-column";
import type { AreasRepo } from "./repo";

type QueryResult = { data: unknown; error: { message: string; code?: string } | null };

export class AreasRepoError extends Error {
  override name = "AreasRepoError";
}

function unwrap<T>(operation: string, { data, error }: QueryResult, parse: (raw: unknown) => T): T {
  if (error) throw new AreasRepoError(`areas.${operation} failed: ${error.message}`, { cause: error });
  return parse(data);
}

const areaList = (raw: unknown) => z.array(z.unknown()).parse(raw).map(areaFromRow);

/** PostgREST refusing a select, filter or order that names `archived_at`: the database has no archive yet (migration 0020). */
const noArchive = (error: unknown) => missingColumn(error, "archived_at");

/** Row Level Security scopes every query to the client's signed-in user, and `user_id` defaults to `auth.uid()` on insert. */
export class SupabaseAreasRepo implements AreasRepo {
  constructor(private readonly db: SupabaseClient) {}

  /** Whether the database has `archived_at`. Assumed until a read is refused for the missing column. */
  private hasArchive = true;

  async list(): Promise<Area[]> {
    const live = () => this.db.from("areas").select(AREA_COLUMNS).is("deleted_at", null).order("position");
    if (!this.hasArchive) return unwrap("list", await live(), areaList);
    const result = await live().is("archived_at", null);
    if (!noArchive(result.error)) return unwrap("list", result, areaList);
    this.hasArchive = false;
    return unwrap("list", await live(), areaList);
  }

  async listArchived(): Promise<Area[] | null> {
    if (!this.hasArchive) return null;
    const result = await this.db.from("areas").select(AREA_COLUMNS).is("deleted_at", null).not("archived_at", "is", null).order("position");
    if (noArchive(result.error)) {
      this.hasArchive = false;
      return null;
    }
    return unwrap("listArchived", result, areaList);
  }

  async archive(id: AreaId): Promise<void> {
    const result = await this.db
      .from("areas")
      .update({ archived_at: new Date().toISOString() })
      .eq("id", id)
      .is("deleted_at", null)
      .is("archived_at", null);
    unwrap("archive", result, () => undefined);
  }

  async unarchive(id: AreaId): Promise<Area | null> {
    const result = await this.db
      .from("areas")
      .update({ archived_at: null })
      .eq("id", id)
      .is("deleted_at", null)
      .not("archived_at", "is", null)
      .select(AREA_COLUMNS);
    return unwrap("unarchive", result, (raw) => areaList(raw)[0] ?? null);
  }

  async create(name: string, color: AreaColor | null = null): Promise<Area> {
    // Archived areas count: one that comes back keeps its place, after which new ones go.
    const last = await this.db
      .from("areas")
      .select("position")
      .is("deleted_at", null)
      .order("position", { ascending: false })
      .limit(1);
    const position = unwrap("create", last, (raw) => z.array(z.object({ position: z.number() })).parse(raw)[0]?.position ?? 0) + 1;
    const result = await this.db.from("areas").insert({ name, position, ...(color && { color }) }).select(AREA_COLUMNS).single();
    return unwrap("create", result, areaFromRow);
  }

  async rename(id: AreaId, name: string): Promise<Area> {
    return this.update("rename", id, { name });
  }

  async setColor(id: AreaId, color: AreaColor | null): Promise<Area> {
    return this.update("setColor", id, { color });
  }

  private async update(operation: string, id: AreaId, patch: { name: string } | { color: AreaColor | null }): Promise<Area> {
    const result = await this.db
      .from("areas")
      .update(patch)
      .eq("id", id)
      .is("deleted_at", null)
      .select(AREA_COLUMNS)
      .single();
    return unwrap(operation, result, areaFromRow);
  }

  async softDelete(id: AreaId): Promise<void> {
    const result = await this.db
      .from("areas")
      .update({ deleted_at: new Date().toISOString() })
      .eq("id", id)
      .is("deleted_at", null);
    unwrap("softDelete", result, () => undefined);
  }

  async restore(id: AreaId): Promise<Area | null> {
    const result = await this.db
      .from("areas")
      .update({ deleted_at: null })
      .eq("id", id)
      .not("deleted_at", "is", null)
      .select(AREA_COLUMNS);
    return unwrap("restore", result, (raw) => areaList(raw)[0] ?? null);
  }

  async removedName(id: AreaId): Promise<string | null> {
    const result = await this.db.from("areas").select("name").eq("id", id).not("deleted_at", "is", null).limit(1);
    return unwrap("removedName", result, (raw) => z.array(z.object({ name: z.string() })).parse(raw)[0]?.name ?? null);
  }

  async reorder(ids: AreaId[]): Promise<void> {
    const results = await Promise.all(
      ids.map((id, index) => this.db.from("areas").update({ position: index + 1 }).eq("id", id).is("deleted_at", null)),
    );
    for (const result of results) unwrap("reorder", result, () => undefined);
  }
}
