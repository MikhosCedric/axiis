import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { ItemType, LocalDate } from "@/domain/item";
import type { ItemsRepo } from "@/lib/items/repo";
import { missingColumn } from "@/lib/supabase/missing-column";
import { PIN_LIMIT, type CountdownSource } from "./model";

export const PIN_COLUMN = "countdown_pinned_at";

/**
 * Where pins are kept. The pin is a column on the item (migration 0024), so this reads and writes that column and
 * nothing else; the item itself is the repo's. Every method answers `null`/`"not-ready"` while the column is missing,
 * so a deploy that runs ahead of its migration loses the feature, never a page.
 */
export interface CountdownStore {
  /** Every pinned, live item with its dates, or null while the column is missing. */
  list(): Promise<CountdownSource[] | null>;
  /** Whether the item is pinned, or null while the column is missing. */
  isPinned(id: string): Promise<boolean | null>;
  setPinned(id: string, pinned: boolean, at?: Date): Promise<"ok" | "not-ready" | "missing">;
  /** Takes the pin off many items at once (the passed ones). */
  unpinMany(ids: readonly string[]): Promise<void>;
}

const row = z.object({
  id: z.string(),
  type: z.enum(["task", "event", "note", "checklist"]),
  title: z.string(),
  status: z.string(),
  area_id: z.string().nullable(),
  scheduled_on: z.string().nullable(),
  start_at: z.string().nullable(),
  due_on: z.string().nullable(),
  countdown_pinned_at: z.string(),
});

const SELECT = `id,type,title,status,area_id,scheduled_on,start_at,due_on,${PIN_COLUMN}`;

/** How long a missing column is taken as missing before a read asks again, so applying the migration is noticed. */
const RECHECK_MS = 60_000;
const known: { missingAt: number | null } = { missingAt: null };

/** Test seam: forgets what was learned about the column. */
export function forgetPinColumn() {
  known.missingAt = null;
}

const off = () => known.missingAt !== null && Date.now() - known.missingAt < RECHECK_MS;

/** Reads and writes `items.countdown_pinned_at` through the signed-in client; row-level security scopes it to the person. */
export class SupabaseCountdownStore implements CountdownStore {
  constructor(private readonly db: SupabaseClient) {}

  private lost(error: unknown): boolean {
    if (!missingColumn(error, PIN_COLUMN)) return false;
    known.missingAt = Date.now();
    return true;
  }

  async list(): Promise<CountdownSource[] | null> {
    if (off()) return null;
    const { data, error } = await this.db
      .from("items")
      .select(SELECT)
      .not(PIN_COLUMN, "is", null)
      .is("deleted_at", null)
      .order(PIN_COLUMN, { ascending: true })
      .limit(PIN_LIMIT);
    if (error) {
      if (this.lost(error)) return null;
      throw new Error("Could not read countdowns", { cause: error });
    }
    known.missingAt = null;
    return (data ?? []).flatMap((raw) => {
      const r = row.safeParse(raw);
      if (!r.success) return [];
      const v = r.data;
      return [
        {
          id: v.id,
          type: v.type as ItemType,
          title: v.title,
          done: v.status === "done",
          areaId: v.area_id,
          dueOn: v.due_on as LocalDate | null,
          plannedOn: v.scheduled_on as LocalDate | null,
          startsAt: v.start_at ? new Date(v.start_at) : null,
          pinnedAt: new Date(v.countdown_pinned_at),
        },
      ];
    });
  }

  async isPinned(id: string): Promise<boolean | null> {
    if (off()) return null;
    const { data, error } = await this.db.from("items").select(PIN_COLUMN).eq("id", id).maybeSingle();
    if (error) {
      if (this.lost(error)) return null;
      throw new Error("Could not read a countdown", { cause: error });
    }
    known.missingAt = null;
    return !!(data as Record<string, unknown> | null)?.[PIN_COLUMN];
  }

  async setPinned(id: string, pinned: boolean, at: Date = new Date()): Promise<"ok" | "not-ready" | "missing"> {
    if (off()) return "not-ready";
    const { data, error } = await this.db
      .from("items")
      .update({ [PIN_COLUMN]: pinned ? at.toISOString() : null })
      .eq("id", id)
      .is("deleted_at", null)
      .select("id");
    if (error) {
      if (this.lost(error)) return "not-ready";
      throw new Error("Could not save a countdown", { cause: error });
    }
    return data && data.length > 0 ? "ok" : "missing";
  }

  async unpinMany(ids: readonly string[]): Promise<void> {
    if (ids.length === 0 || off()) return;
    const { error } = await this.db.from("items").update({ [PIN_COLUMN]: null }).in("id", [...ids]);
    if (error && !this.lost(error)) throw new Error("Could not clear countdowns", { cause: error });
  }
}

/**
 * The same, in memory, over an items repo: the browser-test build (whose items are in memory too), the dev harness and
 * the command tests. Pins are held per repo object, so two fake accounts never share one.
 */
export function memoryCountdownStore(repo: ItemsRepo, ready = { value: true }): CountdownStore & { pins: Map<string, Date> } {
  const pins = new Map<string, Date>();
  return {
    pins,
    async list() {
      if (!ready.value) return null;
      const sources: CountdownSource[] = [];
      for (const [id, pinnedAt] of pins) {
        const item = await repo.get(id as never);
        if (!item) continue;
        sources.push({
          id,
          type: item.type,
          title: item.title,
          done: item.status === "done",
          areaId: item.areaId,
          dueOn: item.dueOn,
          plannedOn: item.schedule.kind === "day" ? item.schedule.on : null,
          startsAt: item.schedule.kind === "timed" ? item.schedule.start : null,
          pinnedAt,
        });
      }
      return sources;
    },
    async isPinned(id) {
      return ready.value ? pins.has(id) : null;
    },
    async setPinned(id, pinned, at = new Date()) {
      if (!ready.value) return "not-ready";
      if (!(await repo.get(id as never))) return "missing";
      if (pinned) pins.set(id, at);
      else pins.delete(id);
      return "ok";
    },
    async unpinMany(ids) {
      for (const id of ids) pins.delete(id);
    },
  };
}

const held = new WeakMap<object, CountdownStore>();

/** One in-memory store per repo object, for the fake account, which keeps its repo for the life of the server. It starts with `pinned`. */
export function memoryStoreFor(repo: ItemsRepo, pinned: readonly string[] = []): CountdownStore {
  const known = held.get(repo);
  if (known) return known;
  const store = memoryCountdownStore(repo);
  for (const id of pinned) store.pins.set(id, new Date());
  held.set(repo, store);
  return store;
}
