import { describe, expect, it } from "vitest";
import type { Item, LocalDate, ShownItem } from "@/domain/item";
import { makeItem } from "@/features/today/test-support";
import { buildToday } from "@/features/today/model";
import { dayRangeFor } from "@/lib/dates";
import { dayGlance, glanceLine, relativeDay, spanLine } from "./glance";

const zone = "UTC";
const date = "2026-10-23" as LocalDate;
const at = (hh: number, mm = 0) => new Date(`${date}T${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}:00Z`);
const timed = (title: string, from: number, to: number, over: Partial<Item> = {}) =>
  makeItem({ title, schedule: { kind: "timed", start: at(from), end: at(to) }, ...over });
const anyTime = (title: string, over: Partial<Item> = {}) => makeItem({ title, schedule: { kind: "day", on: date }, ...over });

function view(items: ShownItem[], now: Date, inbox: ShownItem[] = []) {
  return buildToday({ scheduled: items, unscheduled: inbox }, dayRangeFor(date, zone), now);
}

describe("relativeDay", () => {
  it("names a date from today", () => {
    expect(relativeDay(date, date)).toBe("Today");
    expect(relativeDay("2026-10-24" as LocalDate, date)).toBe("Tomorrow");
    expect(relativeDay("2026-10-22" as LocalDate, date)).toBe("Yesterday");
    expect(relativeDay("2026-10-26" as LocalDate, date)).toBe("In 3 days");
    expect(relativeDay("2026-10-20" as LocalDate, date)).toBe("3 days ago");
  });
});

describe("dayGlance", () => {
  const now = at(14, 20);
  const day = [
    timed("Run", 7, 8, { status: "done", completedAt: at(8) }),
    timed("Dentist", 12, 13),
    timed("Focus block", 14, 15),
    timed("Call the plumber", 18, 19),
    timed("Design sync", 16, 17, { type: "event" }),
    anyTime("Groceries"),
    anyTime("Send the invoice", { dueOn: date }),
  ];

  it("counts what is done, what has passed and what is due, and orders what comes next", () => {
    const g = dayGlance(view(day, now), date, date, now);
    expect(g).toMatchObject({ when: "Today", done: 1, total: 6, events: 1, passed: 1, due: 1 });
    expect(g.next.map((e) => e.item.title)).toEqual(["Focus block", "Design sync", "Send the invoice"]);
    expect(glanceLine(g)).toBe("Today · 1 of 6 done · 1 due");
  });

  it("Focus keeps now, the next three by time and everything due, and counts what it folds away", () => {
    const inbox = [makeItem({ title: "Gift", dueOn: date }), makeItem({ title: "Lease" })];
    const g = dayGlance(view(day, now, inbox), date, date, now);
    expect(g.focus.map((e) => e.item.title)).toEqual(["Focus block", "Design sync", "Call the plumber", "Send the invoice", "Gift"]);
    // Dentist has passed and Groceries has no time and no due date: both fold away, with the Lease in the Inbox.
    expect(g.folded).toEqual({ planned: 2, inbox: 1 });
  });

  it("counts an Inbox item due today, and never one due later", () => {
    const inbox = [makeItem({ title: "Gift", dueOn: date }), makeItem({ title: "Later", dueOn: "2026-10-30" as LocalDate })];
    const g = dayGlance(view([], now, inbox), date, date, now);
    expect(g.due).toBe(1);
    expect(g.next.map((e) => e.item.title)).toEqual(["Gift"]);
  });

  it("says nothing is left once every planned item is done", () => {
    const done = { status: "done" as const, completedAt: at(9) };
    const g = dayGlance(view([timed("Run", 7, 8, done), anyTime("Water", done)], now), date, date, now);
    expect(glanceLine(g)).toBe("Today · Nothing left today");
    expect(g.next).toEqual([]);
  });

  it("never counts an event as something to do: it happens, and then it is over", () => {
    const lecture = timed("Lecture", 9, 10, { type: "event" });
    const lab = timed("Lab", 16, 17, { type: "event" });
    const only = dayGlance(view([lecture, lab], now), date, date, now);
    expect(only).toMatchObject({ done: 0, total: 0, events: 2, passed: 0 });
    expect(glanceLine(only)).toBe("Today · 2 events");
    expect(only.next.map((e) => e.item.title)).toEqual(["Lab"]);
    const read = timed("Read", 11, 12, { status: "done", completedAt: at(12) });
    expect(glanceLine(dayGlance(view([lecture, read, lab], now), date, date, now))).toBe("Today · 1 of 1 done");
  });

  it("on another day nothing has passed", () => {
    const tomorrow = "2026-10-24" as LocalDate;
    const g = dayGlance(view(day.slice(1, 3), now), tomorrow, date, now);
    // The day shown is tomorrow, so 12:00 has not passed even though now is later in the day.
    expect(g.passed).toBe(0);
    expect(glanceLine(g)).toBe("Tomorrow · 0 of 2 done");
  });

  it("on an empty day says so", () => {
    expect(glanceLine(dayGlance(view([], now), date, date, now))).toBe("Today · Nothing planned");
  });
});

describe("spanLine", () => {
  it("counts what is open, and what is due only when something is", () => {
    expect(spanLine({ open: 5, due: 2 })).toBe("5 open · 2 due");
    expect(spanLine({ open: 5, due: 0 })).toBe("5 open");
    expect(spanLine({ open: 0, due: 0 })).toBe("Nothing open");
    expect(spanLine({ open: 1, due: 0 }, " in Work")).toBe("1 open in Work");
  });
});
