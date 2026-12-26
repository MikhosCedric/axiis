import { describe, expect, it } from "vitest";
import type { RestoreBatch } from "./plan";
import { minutesFor, runRestore, type BatchResult } from "./run";
import { doneWords, planWords, waitWords } from "./words";

const batch = (table: RestoreBatch["table"], n: number): RestoreBatch => ({ table, rows: Array.from({ length: n }, () => ({})) });

/** Runs with a clock that moves only when the run sleeps. */
async function run(batches: RestoreBatch[], answers: BatchResult[] = []) {
  let clock = 0;
  const sleeps: number[] = [];
  const sent: number[] = [];
  const result = await runRestore(batches, async () => answers.shift() ?? { ok: true, refused: 0 }, {
    onRows: (n) => sent.push(n),
    now: () => clock,
    sleep: async (ms) => {
      sleeps.push(ms);
      clock += ms;
    },
  });
  return { result, sleeps, sent };
}

describe("runRestore", () => {
  it("does not pause for a file that fits in a minute", async () => {
    expect(await run([batch("areas", 12), batch("items", 50), batch("items", 50), batch("links", 50)])).toEqual({ result: { ok: true, refused: 0 }, sleeps: [], sent: [12, 62, 112, 162] });
  });

  it("waits out the minute before going over it", async () => {
    const batches = Array.from({ length: 5 }, () => batch("items", 50));
    expect((await run(batches)).sleeps).toEqual([62_000, 62_000]);
    expect(minutesFor(batches)).toBe(2);
  });

  it("sends the same rows again when asked to wait, and gives up after a while", async () => {
    const wait: BatchResult = { ok: false, error: "Stopped.", wait: true };
    expect(await run([batch("items", 1)], [wait, wait])).toMatchObject({ result: { ok: true }, sleeps: [15_000, 15_000] });
    expect((await run([batch("items", 1)], Array(9).fill(wait))).result).toEqual({ ok: false, error: "Stopped." });
  });

  it("stops at a refusal that waiting would not help", async () => {
    expect(await run([batch("items", 1), batch("items", 1)], [{ ok: false, error: "Full." }])).toEqual({ result: { ok: false, error: "Full." }, sleeps: [], sent: [] });
  });
});

describe("the words", () => {
  const plan = { batches: [batch("items", 2)], adds: { items: 2, areas: 1, tags: 0, goals: 0, templates: 0, timetable: true }, here: 1, trashed: 3 };
  it("say what a file adds and what stays", () => {
    expect(planWords(plan)).toBe("This adds 2 items, 1 area and your timetable. 1 item is already here. 3 are in Recently deleted, to restore there.");
    expect(planWords({ ...plan, batches: [], here: 12, trashed: 0 })).toBe("Nothing to put back. 12 items are already here.");
  });
  it("say how long, and what came back", () => {
    expect([0, 1, 4].map(waitWords)).toEqual(["Restoring. Keep Axiis open.", "Restoring. This takes about a minute. Keep Axiis open.", "Restoring. This takes about 4 minutes. Keep Axiis open."]);
    expect(doneWords(plan, 0)).toBe("Restored: 2 items, 1 area and your timetable.");
    expect(doneWords(plan, 1)).toBe("Restored. 1 row in the file could not be read and was left out.");
  });
});
