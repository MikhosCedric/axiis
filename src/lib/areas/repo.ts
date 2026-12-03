import type { AreaColor } from "@/domain/area-color";
import type { Area, AreaId } from "@/domain/item";

/**
 * Persistence boundary for the user's areas. Name rules and limits live in the
 * account commands; this port only stores what it is given.
 */
export interface AreasRepo {
  /** Live areas that are not archived, ordered by position. */
  list(): Promise<Area[]>;
  /** Archived live areas, ordered by position, or null while the database has no archive (migration 0020). */
  listArchived(): Promise<Area[] | null>;
  /** Sets `archived_at` on a live area. Its items keep their `area_id`; the views leave them out. */
  archive(id: AreaId): Promise<void>;
  /** Clears `archived_at`. Null when there is no archived live area with that id. */
  unarchive(id: AreaId): Promise<Area | null>;
  /** Appends a live area after the last one, with a colour or None. */
  create(name: string, color?: AreaColor | null): Promise<Area>;
  rename(id: AreaId, name: string): Promise<Area>;
  /** Null clears it back to None. */
  setColor(id: AreaId, color: AreaColor | null): Promise<Area>;
  /** Sets `deleted_at`. Items keep their `area_id` and show under "No area". */
  softDelete(id: AreaId): Promise<void>;
  /** Clears `deleted_at` on a removed area, keeping its position, so an Undo puts it back where it stood. Null when there is no removed area with that id. */
  restore(id: AreaId): Promise<Area | null>;
  /** A removed area's name, for checking a restore against the live names. Null when there is no removed area with that id. */
  removedName(id: AreaId): Promise<string | null>;
  /** Gives each listed area the position of its index. Safe to run again after a partial failure. */
  reorder(ids: AreaId[]): Promise<void>;
}
