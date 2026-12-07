import type { SupabaseClient } from "@supabase/supabase-js";
import { storedRow } from "@/features/timetable/schema";
import type { Stored } from "@/features/timetable/model";
import { TimetableMissingError, type TimetableRepo } from "./repo";

export class TimetableRepoError extends Error {
  override name = "TimetableRepoError";
}

/** PostgREST's "no such table in the schema cache", and Postgres's "relation does not exist". */
const MISSING_TABLE = new Set(["PGRST205", "42P01"]);
const COLUMNS = "term_start,term_end,breaks,classes";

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

  async save({ term, breaks, classes }: Stored): Promise<void> {
    const { error } = await this.db
      .from("timetables")
      .upsert({ term_start: term.start, term_end: term.end, breaks, classes }, { onConflict: "user_id" });
    if (error) this.fail("save", error);
  }
}
