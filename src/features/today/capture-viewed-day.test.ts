import { describe, expect, it } from "vitest";
import type { LocalDate } from "@/domain/item";
import { enqueue, flush, readOutbox, retitle, type Sender } from "@/lib/outbox";
import { momentAt, parseCapture, previewWords } from "./capture-syntax";
import { captureLines, captureTask } from "./commands";
import { fakeRepo } from "./test-support";

// 21:00 on Wednesday 7 October 2026 in London; the Day page shows Monday 15 March 2027.
const NOW = new Date("2026-10-07T20:00:00Z");
const LONDON = "Europe/London";
const VIEWED = "2027-03-15" as LocalDate;

/** What a line saves when typed on the viewed day's page. */
async function saved(line: string, viewed: LocalDate | null = VIEWED) {
  const { repo, calls } = fakeRepo();
  const result = await captureTask(repo, line, NOW, LONDON, null, undefined, undefined, undefined, viewed);
  return { result, schedule: calls.create[0]?.schedule, dueOn: calls.create[0]?.dueOn };
}

const preview = (line: string, viewed: LocalDate | null = VIEWED) => previewWords(parseCapture(line), "24", momentAt(NOW, LONDON), viewed);

describe("capture on a Day page for another day", () => {
  it("plans a time with no day for the day on the page", async () => {
    const { result, schedule } = await saved("call Sam 13:30");
    expect(schedule).toEqual({ kind: "timed", start: new Date("2027-03-15T13:30:00Z"), end: new Date("2027-03-15T14:00:00Z") });
    expect(result).toMatchObject({ ok: true, landed: { on: "2027-03-15", day: "Monday 15 March 2027", time: { start: 810, end: null } } });
    expect((await saved("standup 9:00 for 15m")).schedule).toEqual({
      kind: "timed",
      start: new Date("2027-03-15T09:00:00Z"),
      end: new Date("2027-03-15T09:15:00Z"),
    });
  });

  it("keeps today-relative words and dates meaning what they say", async () => {
    const on = async (line: string) => {
      const { schedule } = await saved(line);
      return schedule?.kind === "timed" ? schedule.start.toISOString().slice(0, 10) : schedule;
    };
    expect(await on("dentist today 9:00")).toBe("2026-10-07");
    expect(await on("dentist tomorrow 9:00")).toBe("2026-10-08");
    expect(await on("dentist monday 9:00")).toBe("2026-10-12");
    expect(await on("dentist 2027-01-04 9:00")).toBe("2027-01-04");
    // "in an hour" is counted from now, not from the page.
    expect((await saved("call Sam in 1 hour")).result).toMatchObject({ ok: true, landed: { on: "2026-10-07" } });
    // A due date is read from today too.
    expect((await saved("report 9:00 due friday")).dueOn).toBe("2026-10-09");
  });

  it("leaves a line with no time where it went before: the Inbox", async () => {
    expect((await saved("buy milk")).schedule).toEqual({ kind: "unscheduled" });
    expect((await saved("buy milk")).result).toMatchObject({ ok: true, landed: null });
  });

  it("starts a timed repeat with no day on the day on the page", async () => {
    expect((await saved("standup every weekday 9:00")).result).toMatchObject({ ok: true, landed: { on: "2027-03-15" } });
    // From a Saturday, the first weekday after it.
    expect((await saved("standup every weekday 9:00", "2027-03-13" as LocalDate)).result).toMatchObject({ ok: true, landed: { on: "2027-03-15" } });
  });

  it("plans as before with no viewed day", async () => {
    expect((await saved("call Sam 13:30", null)).result).toMatchObject({ ok: true, landed: { on: "2026-10-07" } });
  });

  it("reads each pasted line the same way", async () => {
    const { repo, calls } = fakeRepo();
    await captureLines(repo, ["call Sam 13:30", "dentist tomorrow 9:00", "buy milk"], NOW, LONDON, null, undefined, undefined, VIEWED);
    expect(calls.create.map(({ schedule }) => (schedule?.kind === "timed" ? schedule.start.toISOString() : schedule?.kind))).toEqual([
      "2027-03-15T13:30:00.000Z",
      // 09:00 summer time in London.
      "2026-10-08T08:00:00.000Z",
      "unscheduled",
    ]);
  });
});

describe("the preview on a Day page for another day", () => {
  it("says the day on the page for a time with no day", () => {
    expect(preview("call Sam 13:30")).toBe("Monday 15 March 2027, 13:30");
    expect(preview("standup 9:00 for 15m")).toBe("Monday 15 March 2027, 09:00 to 09:15");
    expect(preview("call Sam 13:30", "2026-10-08" as LocalDate)).toBe("tomorrow, 13:30");
    expect(preview("call Sam 13:30", "2026-10-07" as LocalDate)).toBe("today, 13:30");
  });

  it("says a named day as before, and nothing for a line with no time", () => {
    expect(preview("dentist tomorrow 9:00")).toBe("tomorrow, 09:00");
    expect(preview("buy milk")).toBeNull();
    expect(preview("call Sam 13:30", null)).toBe("today, 13:30");
  });

  it("says the day a timed repeat starts on", () => {
    expect(preview("standup every weekday 9:00")).toBe("Every weekday starting Monday 15 March 2027, 09:00");
    expect(preview("standup every weekday 9:00", "2027-03-13" as LocalDate)).toBe("Every weekday starting Monday 15 March 2027, 09:00");
  });

  it("reads a bare time on the viewed day's clock, as the save places it", async () => {
    // Viewing Sunday 8 March 2026 in New York, when 02:00 to 02:59 never shows, from the Saturday before.
    const ny = "America/New_York";
    const saturday = new Date("2026-03-07T17:00:00Z");
    const spring = "2026-03-08" as LocalDate;
    expect(previewWords(parseCapture("feed the cat 2:30"), "24", momentAt(saturday, ny), spring)).toBe("tomorrow, 03:30");
    const { repo } = fakeRepo();
    expect(await captureTask(repo, "feed the cat 2:30", saturday, ny, null, undefined, undefined, undefined, spring)).toMatchObject({
      ok: true,
      landed: { on: "2026-03-08", time: { start: 210 } },
    });
  });

  it("names the day before the moment is known", () => {
    expect(previewWords(parseCapture("call Sam 13:30"), "24", undefined, VIEWED)).toBe("Monday 15 March, 13:30");
  });
});

describe("a capture queued offline on a Day page", () => {
  function memory(): Storage {
    const data = new Map<string, string>();
    return {
      get length() {
        return data.size;
      },
      clear: () => data.clear(),
      getItem: (k) => data.get(k) ?? null,
      key: (i) => [...data.keys()][i] ?? null,
      removeItem: (k) => void data.delete(k),
      setItem: (k, v) => void data.set(k, v),
    };
  }

  it("keeps the day it was typed on, through an edit, and sends it", async () => {
    const store = memory();
    enqueue(store, "a", "call Sam 13:30", 1, "id1", VIEWED);
    enqueue(store, "a", "buy milk", 2, "id2");
    retitle(store, "a", "id1", "call Sam 14:00");
    expect(readOutbox(store, "a").map((e) => e.on)).toEqual([VIEWED, undefined]);
    const seen: (string | undefined)[] = [];
    const send: Sender = async (_title, entry) => {
      seen.push(entry.on);
      return { ok: true };
    };
    await flush(store, "a", send);
    expect(seen).toEqual([VIEWED, undefined]);
  });

  it("drops an entry whose day is not text", () => {
    const store = memory();
    store.setItem("axiis-outbox:a", JSON.stringify([{ id: "x", title: "t", at: 1, on: 5 }]));
    expect(readOutbox(store, "a")).toEqual([]);
  });
});
