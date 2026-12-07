import type { Stored } from "@/features/timetable/model";

/** Thrown by a call when the `timetables` table is not there yet (migration 0023 not applied), so the feature can hide itself. */
export class TimetableMissingError extends Error {
  override name = "TimetableMissingError";
}

/** Persistence boundary for the one timetable an account keeps. Rules and limits live in the timetable commands. */
export interface TimetableRepo {
  /** The saved term, breaks and class list; null when none is set yet. Throws `TimetableMissingError` when the table is not there. */
  get(): Promise<Stored | null>;
  /** Writes the whole row, making it when there is none. */
  save(next: Stored): Promise<void>;
}
