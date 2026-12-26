import type { RestoreRepo } from "@/lib/restore/repo";
import { RATE_MESSAGE, saveFailure } from "@/lib/quota";
import type { Present, RestoreTable } from "./plan";
import { BATCH_MAX, readRows, RESTORE_TABLES } from "./rows";
import type { BatchResult } from "./run";

const FAILED = "The restore stopped. What came back stays. Choose the same file again to carry on.";
const UNREADABLE = "Axiis could not read what is already here. Nothing was changed. Try again in a moment.";

export async function readPresent(repo: RestoreRepo): Promise<{ ok: true; present: Present } | { ok: false; error: string }> {
  try {
    return { ok: true, present: await repo.present() };
  } catch (error) {
    console.error(error);
    return { ok: false, error: UNREADABLE };
  }
}

/** Postgres's integrity errors (class 23): a row the table's own rules refuse. Another try would not help it. */
function brokeRule(error: unknown): boolean {
  const code = ((error as { cause?: { code?: unknown } } | null)?.cause ?? {}).code;
  return typeof code === "string" && code.startsWith("23");
}

/** Stores the rows; when one of them is refused, halves the lot until only that one is left out. Returns how many were. */
async function insert(repo: RestoreRepo, table: RestoreTable, rows: Record<string, unknown>[]): Promise<number> {
  if (rows.length === 0) return 0;
  try {
    await repo.insert(table, rows);
    return 0;
  } catch (error) {
    if (!brokeRule(error)) throw error;
    if (rows.length === 1) return 1;
    const half = Math.ceil(rows.length / 2);
    return (await insert(repo, table, rows.slice(0, half))) + (await insert(repo, table, rows.slice(half)));
  }
}

/** Adds one batch of a file's rows. Rows that are already there are left as they are, so the same batch can be sent twice. */
export async function restoreBatch(repo: RestoreRepo, table: unknown, raw: unknown): Promise<BatchResult> {
  const known = RESTORE_TABLES.find((t) => t === table);
  if (!known || !Array.isArray(raw) || raw.length > BATCH_MAX) return { ok: false, error: FAILED };
  const { rows, refused } = readRows(known, raw);
  try {
    return { ok: true, refused: refused + (await insert(repo, known, rows)) };
  } catch (error) {
    const message = saveFailure(error, FAILED);
    if (message !== RATE_MESSAGE) console.error(error);
    return { ok: false, error: message === RATE_MESSAGE ? FAILED : message, wait: message === RATE_MESSAGE };
  }
}
