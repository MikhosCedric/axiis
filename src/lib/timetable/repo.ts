import type { Stored } from "@/features/timetable/model";

/** Thrown by a call when the `timetables` table is not there yet (migration 0023 not applied), so the feature can hide itself. */
export class TimetableMissingError extends Error {
  override name = "TimetableMissingError";
}

/**
 * Persistence boundary for the one timetable an account keeps. Rules and limits live in the timetable commands.
 *
 * The row is one document that several screens write (term, breaks, classes, coursework links), so a write is never
 * "save what was read a while ago". It is `modify`: read the row as it is now, apply the change, and write only if
 * nobody wrote in between, trying again if someone did. Two writes that overlap both land.
 */
export interface TimetableRepo {
  /** The saved term, breaks and class list; null when none is set yet. Throws `TimetableMissingError` when the table is not there. */
  get(): Promise<Stored | null>;
  /**
   * Applies `change` to the row as it is now and writes the result, making the row when there is none. `change` may
   * run more than once, so it must not have side effects; returning null writes nothing.
   */
  modify(change: (current: Stored | null) => Stored | null): Promise<void>;
}
