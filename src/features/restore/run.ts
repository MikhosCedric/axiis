import type { RestoreBatch, RestoreTable } from "./plan";

/** `wait`: the database asked for a pause (its per-minute limits), so the same batch goes again later. */
export type BatchResult = { ok: true; refused: number } | { ok: false; error: string; wait?: boolean };

/** Rows of each table sent in a minute, a little under what the database takes (migrations 0014, 0019 and 0025), so other saves still fit. */
export const PER_MINUTE: Record<RestoreTable, number> = {
  areas: 24,
  tags: 50,
  items: 100,
  links: 100,
  itemTags: Infinity,
  goals: 24,
  goalItems: 100,
  templates: 24,
  timetables: 10,
};
/** A little over the database's 60 seconds, as the two clocks start at different moments. */
const WINDOW_MS = 62_000;
const RETRY_MS = 15_000;
const TRIES = 6;

/** Whole minutes the pauses come to, for the sentence on screen; 0 when there are none. */
export function minutesFor(batches: readonly RestoreBatch[]): number {
  const rows = new Map<RestoreTable, number>();
  for (const b of batches) rows.set(b.table, (rows.get(b.table) ?? 0) + b.rows.length);
  return [...rows].reduce((sum, [table, n]) => sum + Math.ceil(n / PER_MINUTE[table] || 0) - (Number.isFinite(PER_MINUTE[table]) ? 1 : 0), 0);
}

export type RunResult = { ok: true; refused: number } | { ok: false; error: string };

/**
 * Sends the batches in order, pausing to stay inside the database's per-minute limits. A batch the database has
 * already stored adds nothing, so one with no answer is simply sent again, and so is a whole file.
 */
export async function runRestore(
  batches: readonly RestoreBatch[],
  send: (batch: RestoreBatch) => Promise<BatchResult>,
  {
    onRows,
    now = () => Date.now(),
    sleep = (ms) => new Promise<void>((resolve) => setTimeout(resolve, ms)),
  }: { onRows: (sent: number) => void; now?: () => number; sleep?: (ms: number) => Promise<void> },
): Promise<RunResult> {
  const windows = new Map<RestoreTable, { from: number; rows: number }>();
  let sent = 0;
  let refused = 0;
  for (const batch of batches) {
    let window = windows.get(batch.table);
    if (window && window.rows + batch.rows.length > PER_MINUTE[batch.table]) {
      await sleep(Math.max(0, window.from + WINDOW_MS - now()));
      window = undefined;
    }
    if (!window) windows.set(batch.table, (window = { from: now(), rows: 0 }));
    window.rows += batch.rows.length;

    for (let attempt = 1; ; attempt++) {
      const result = await send(batch);
      if (result.ok) {
        refused += result.refused;
        break;
      }
      if (!result.wait || attempt === TRIES) return { ok: false, error: result.error };
      await sleep(RETRY_MS);
    }
    sent += batch.rows.length;
    onRows(sent);
  }
  return { ok: true, refused };
}
