import type { Present, RestoreTable } from "@/features/restore/plan";

/** Persistence boundary for putting an exported file back. Rows are parsed before they get here. */
export interface RestoreRepo {
  present(): Promise<Present>;
  /** Adds the rows that are not there; one whose key is taken is left as it is. All or none: a refused row refuses the call. */
  insert(table: RestoreTable, rows: readonly Record<string, unknown>[]): Promise<void>;
}
