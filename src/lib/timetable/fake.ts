import type { Stored } from "@/features/timetable/model";
import { TimetableMissingError, type TimetableRepo } from "./repo";

/** In-memory TimetableRepo for tests, dev harnesses and the browser-test account. `missing` acts as a database without migration 0023. */
export function fakeTimetableRepo({ missing = false, seed = null }: { missing?: boolean; seed?: Stored | null } = {}) {
  const box: { row: Stored | null; saves: number } = { row: seed ? structuredClone(seed) : null, saves: 0 };
  const repo: TimetableRepo = {
    async get() {
      if (missing) throw new TimetableMissingError("timetables table is missing");
      return box.row ? structuredClone(box.row) : null;
    },
    async save(next) {
      if (missing) throw new TimetableMissingError("timetables table is missing");
      box.row = structuredClone(next);
      box.saves++;
    },
  };
  return { repo, box };
}
