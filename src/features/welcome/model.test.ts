import { describe, expect, it } from "vitest";
import type { LocalDate } from "@/domain/item";
import type { Landed } from "@/features/today/commands";
import { HOURS_SHOWN, landingOf } from "./model";

const on = "2026-12-24" as LocalDate;
const at = (start: number, end: number | null): Landed => ({ on, day: "today", time: { start, end } });
const hours = (landed: Landed) => {
  const l = landingOf({ landed });
  if (l.place !== "hours") throw new Error("not on the hours");
  return l;
};

describe("landingOf", () => {
  it("draws a timed task on the hours around it, with one before", () => {
    const l = hours(at(16 * 60, 17 * 60));
    expect(l.hours).toEqual([15, 16, 17, 18].map((h) => h * 60));
    expect([l.top, l.height]).toEqual([0.25, 0.25]);
  });

  it("keeps the hours and the block inside the day at both ends of it", () => {
    for (const [start, end] of [[0, 30], [5, null], [23 * 60 + 45, 24 * 60], [23 * 60, 60], [20 * 60, 24 * 60]] as const) {
      const l = hours(at(start, end));
      expect(l.hours).toHaveLength(HOURS_SHOWN);
      expect(l.hours[0]).toBeGreaterThanOrEqual(0);
      expect(l.hours[HOURS_SHOWN - 1]).toBeLessThan(24 * 60);
      expect(l.top).toBeGreaterThanOrEqual(0);
      expect(l.top + l.height).toBeLessThanOrEqual(1);
    }
  });

  it("puts a task with no time on its day, and one with no day in the Inbox with its due date", () => {
    expect(landingOf({ landed: { on, day: "tomorrow", time: null } })).toEqual({ place: "day", day: "tomorrow" });
    expect(landingOf({ landed: null, due: "Friday 25 December" })).toEqual({ place: "inbox", due: "Friday 25 December" });
    expect(landingOf({ landed: null })).toEqual({ place: "inbox", due: null });
  });
});
