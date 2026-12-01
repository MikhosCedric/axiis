import { describe, expect, it } from "vitest";
import { momentAt, parseCapture, previewWords, type CaptureArea } from "./capture-syntax";
import { captureLines, captureList, captureTask } from "./commands";
import { pastedLines, shortName } from "./capture-paste";
import { fakeRepo } from "./test-support";

// 21:00 on Wednesday 7 October in London.
const NOW = new Date("2026-10-07T20:00:00Z");
const LONDON = "Europe/London";
const WORK: CaptureArea = { id: "area-work" as CaptureArea["id"], name: "Work" };

describe("captureTask with the new phrases", () => {
  it("plans 'next week' on the first day of the user's week", async () => {
    const monday = fakeRepo();
    expect(await captureTask(monday.repo, "plan next week", NOW, LONDON)).toMatchObject({ ok: true, landed: { on: "2026-10-12" } });
    const sunday = fakeRepo();
    expect(await captureTask(sunday.repo, "plan next week", NOW, LONDON, null, undefined, 0)).toMatchObject({ ok: true, landed: { on: "2026-10-11" } });
  });

  it("plans 'in 2 hours' at the next quarter hour, tomorrow when it passes midnight", async () => {
    const soon = fakeRepo();
    const r = await captureTask(soon.repo, "call Sam in 3 hours", NOW, LONDON);
    expect(r).toMatchObject({ ok: true, title: "call Sam", landed: { on: "2026-10-08", day: "tomorrow", time: { start: 0, end: null } } });
    expect(soon.calls.create[0].schedule).toMatchObject({ kind: "timed", start: new Date("2026-10-07T23:00:00Z") });
  });

  it("stores a due date apart from the planned day, and the area it matched", async () => {
    const { repo, calls } = fakeRepo();
    const r = await captureTask(repo, "write report tomorrow due friday @work", NOW, LONDON, null, undefined, undefined, [WORK]);
    expect(r).toMatchObject({ ok: true, title: "write report", area: "Work" });
    expect(calls.create[0]).toMatchObject({ schedule: { kind: "day", on: "2026-10-08" }, dueOn: "2026-10-09", areaId: "area-work" });
  });

  it("a due date alone leaves the task in the Inbox", async () => {
    const { repo, calls } = fakeRepo();
    await captureTask(repo, "write report due friday", NOW, LONDON);
    expect(calls.create[0]).toMatchObject({ schedule: { kind: "unscheduled" }, dueOn: "2026-10-09" });
  });

  it("keeps an unknown @name in the title and sets no area", async () => {
    const { repo, calls } = fakeRepo();
    const r = await captureTask(repo, "file expenses @home", NOW, LONDON, null, undefined, undefined, [WORK]);
    expect(r).toMatchObject({ ok: true, title: "file expenses @home" });
    expect(calls.create[0]).not.toHaveProperty("areaId");
  });
});

describe("a pasted block", () => {
  it("drops list markers and blank lines, and leaves one line alone", () => {
    expect(pastedLines("- milk\n\n2. eggs\r\n[ ] bread")).toEqual(["milk", "eggs", "bread"]);
    expect(pastedLines("just one line")).toBeNull();
    expect(pastedLines("a\nb\n".repeat(20))).toBeNull();
  });
  it("shortens a long name on a word", () => {
    expect(shortName("Pack the car for the long drive to the coast")).toBe("Pack the car for the long…");
  });
  it("captureLines reads each line as a typed capture", async () => {
    const { repo, calls } = fakeRepo();
    const r = await captureLines(repo, ["call mum tomorrow", "buy milk"], NOW, LONDON);
    expect(r).toMatchObject({ ok: true, count: 2 });
    expect(calls.create.map((c) => c.title)).toEqual(["call mum", "buy milk"]);
  });
  it("captureList makes a checklist named by the first line", async () => {
    const { repo, calls } = fakeRepo();
    const r = await captureList(repo, ["Shopping", "milk", "eggs"]);
    expect(r).toMatchObject({ ok: true, type: "checklist", title: "Shopping", count: 2 });
    expect(calls.create.map((c) => [c.type, c.title])).toEqual([["checklist", "Shopping"], ["task", "milk"], ["task", "eggs"]]);
  });
  it("refuses one line or too many", async () => {
    const { repo } = fakeRepo();
    expect(await captureList(repo, ["only"])).toMatchObject({ ok: false });
    expect(await captureLines(repo, Array(31).fill("x"), NOW, LONDON)).toMatchObject({ ok: false });
  });
});

describe("the preview on a day the clocks go forward", () => {
  // Sunday 8 March 2026 in New York: at 02:00 EST the clocks go to 03:00 EDT, so 02:00 to 02:59 never shows.
  const NEW_YORK = "America/New_York";
  const SATURDAY_NOON = new Date("2026-03-07T17:00:00Z");
  const SUNDAY_0030 = new Date("2026-03-08T05:30:00Z");

  /** What the preview says for a line, and what the same line saves, both at a pinned moment and zone. */
  async function both(line: string, now: Date) {
    const { repo, calls } = fakeRepo();
    const result = await captureTask(repo, line, now, NEW_YORK);
    const preview = previewWords(parseCapture(line), "24", momentAt(now, NEW_YORK));
    return { result, preview, schedule: calls.create[0].schedule };
  }

  it("says the end the saved item has, not a time that does not exist", async () => {
    const { result, preview, schedule } = await both("call mum tomorrow 1:30 to 2:30", SATURDAY_NOON);
    expect(schedule).toEqual({ kind: "timed", start: new Date("2026-03-08T06:30:00Z"), end: new Date("2026-03-08T07:30:00Z") });
    expect(result).toMatchObject({ ok: true, landed: { time: { start: 90, end: 210 } } });
    expect(preview).toBe("tomorrow, 01:30 to 03:30");
    expect((await both("call mum 1:30 to 2:30", SUNDAY_0030)).preview).toBe("today, 01:30 to 03:30");
  });

  it("moves a start in the skipped hour forward, as the save does", async () => {
    const { result, preview } = await both("feed the cat tomorrow 2:30", SATURDAY_NOON);
    expect(result).toMatchObject({ ok: true, landed: { time: { start: 210, end: null } } });
    expect(preview).toBe("tomorrow, 03:30");
  });

  it("reads a repeat's first day, and 'in an hour', on that day's clock", async () => {
    const pills = await both("pills every day 2:30", SATURDAY_NOON);
    expect(pills.result).toMatchObject({ ok: true, landed: { on: "2026-03-08", time: { start: 210 } } });
    expect(pills.preview).toBe("Every day starting tomorrow, 03:30");
    const soon = await both("call Sam in 1 hour for 60m", SUNDAY_0030);
    expect(soon.result).toMatchObject({ ok: true, landed: { on: "2026-03-08", time: { start: 90, end: 210 } } });
    expect(soon.preview).toBe("today, 01:30 to 03:30");
  });

  it("keeps the length when the start is skipped and the end is not, rather than ending before it starts", async () => {
    const { schedule, preview, result } = await both("pills tomorrow 2:30 for 30m", SATURDAY_NOON);
    expect(schedule).toEqual({ kind: "timed", start: new Date("2026-03-08T07:30:00Z"), end: new Date("2026-03-08T08:00:00Z") });
    expect(result).toMatchObject({ ok: true, landed: { time: { start: 210, end: 240 } } });
    expect(preview).toBe("tomorrow, 03:30 to 04:00");
    // With no length typed, the default half hour after the moved start.
    expect((await both("feed the cat tomorrow 2:45", SATURDAY_NOON)).schedule).toEqual({
      kind: "timed",
      start: new Date("2026-03-08T07:45:00Z"),
      end: new Date("2026-03-08T08:15:00Z"),
    });
  });

  it("leaves an ordinary day as typed", async () => {
    expect((await both("call mum 1:30 to 2:30", SATURDAY_NOON)).preview).toBe("today, 01:30 to 02:30");
  });
});
