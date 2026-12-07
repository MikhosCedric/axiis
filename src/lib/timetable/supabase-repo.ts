import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { storedRow } from "@/features/timetable/schema";
import type { Stored } from "@/features/timetable/model";
import { TimetableMissingError, type TimetableRepo } from "./repo";

export class TimetableRepoError extends Error {
  override name = "TimetableRepoError";
}

/** PostgREST's "no such table in the schema cache", and Postgres's "relation does not exist". */
const MISSING_TABLE = new Set(["PGRST205", "42P01"]);
const COLUMNS = "term_start,term_end,breaks,classes";
/** Postgres's unique violation: another request made the row first. */
const ALREADY_THERE = "23505";
/** How many times a write that lost to another is tried again before giving up. */
const TRIES = 5;

const versioned = z.object({ updated_at: z.string() });

/** Row Level Security scopes every query to the signed-in user, and `user_id` defaults to `auth.uid()` on insert. */
export class SupabaseTimetableRepo implements TimetableRepo {
  constructor(private readonly db: SupabaseClient) {}

  private fail(operation: string, error: { message: string; code?: string }): never {
    if (MISSING_TABLE.has(error.code ?? "")) throw new TimetableMissingError(`timetables.${operation}: the table is missing`, { cause: error });
    throw new TimetableRepoError(`timetables.${operation} failed: ${error.message}`, { cause: error });
  }

  async get(): Promise<Stored | null> {
    const { data, error } = await this.db.from("timetables").select(COLUMNS).limit(1);
    if (error) this.fail("get", error);
    const [row] = (data ?? []) as unknown[];
    return row === undefined ? null : storedRow.parse(row);
  }

  /**
   * Optimistic: the write is conditional on `updated_at` still being what was read (the `set_updated_at` trigger moves
   * it on every write), so a write that another landed before is tried again on the newer row.
   */
  async modify(change: (current: Stored | null) => Stored | null): Promise<void> {
    for (let attempt = 0; attempt < TRIES; attempt++) {
      const { data, error } = await this.db.from("timetables").select(`${COLUMNS},updated_at`).limit(1);
      if (error) this.fail("modify", error);
      const [row] = (data ?? []) as unknown[];
      const next = change(row === undefined ? null : storedRow.parse(row));
      if (next === null) return;
      const values = { term_start: next.term.start, term_end: next.term.end, breaks: next.breaks, classes: next.classes };
      if (row === undefined) {
        const made = await this.db.from("timetables").insert(values);
        if (!made.error) return;
        if (made.error.code === ALREADY_THERE) continue;
        this.fail("modify", made.error);
      }
      const written = await this.db.from("timetables").update(values).eq("updated_at", versioned.parse(row).updated_at).select("user_id");
      if (written.error) this.fail("modify", written.error);
      if ((written.data ?? []).length > 0) return;
    }
    throw new TimetableRepoError("timetables.modify: the timetable kept changing while it was being saved");
  }
}
