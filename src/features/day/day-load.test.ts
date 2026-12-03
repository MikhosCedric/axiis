import { describe, expect, it } from "vitest";
import type { Item, LocalDate } from "@/domain/item";
import { makeItem } from "@/features/today/test-support";
import { spanAt } from "@/lib/dates";
import { columnWords, dayLoad, loadWords, overWords } from "./day-load";

const LONDON = "Europe/London";
const DAY = "2031-06-11" as LocalDate;

const at = (date: LocalDate, from: number, to: number, over: Partial<Item> = {}) =>
  makeItem({ schedule: { kind: "timed", ...spanAt(date, from, to, LONDON) }, ...over });
const onDay = (estimateMinutes: number | null, over: Partial<Item> = {}) => makeItem({ schedule: { kind: "day", on: DAY }, estimateMinutes, ...over });

describe("dayLoad", () => {
  it("is null when nothing on the day takes time", () => {
    expect(dayLoad([], DAY, LONDON)).toBeNull();
    expect(dayLoad([onDay(null)], DAY, LONDON)).toBeNull();
  });

  it("adds timed items and the estimates of open untimed tasks, and takes the timed ones from 07:00 to 22:00", () => {
    const load = dayLoad([at(DAY, 9 * 60, 10 * 60), at(DAY, 14 * 60, 15 * 60 + 30), onDay(60)], DAY, LONDON)!;
    expect(load).toEqual({ planned: 210, free: 15 * 60 - 150, over: 0 });
    expect(loadWords(load)).toBe("3h 30m planned · 12h 30m free");
    expect(overWords(load)).toBeNull();
  });

  it("counts overlapping timed items once", () => {
    const load = dayLoad([at(DAY, 9 * 60, 11 * 60), at(DAY, 10 * 60, 12 * 60), at(DAY, 10 * 60 + 30, 11 * 60)], DAY, LONDON)!;
    expect(load.planned).toBe(180);
    expect(load.free).toBe(15 * 60 - 180);
  });

  it("leaves out done, dropped, notes, events and items on other days from the estimates", () => {
    const load = dayLoad(
      [
        onDay(30),
        onDay(40, { status: "done" }),
        onDay(50, { status: "dropped" }),
        onDay(60, { type: "event" }),
        makeItem({ schedule: { kind: "day", on: "2031-06-12" as LocalDate }, estimateMinutes: 70 }),
        makeItem({ schedule: { kind: "unscheduled" }, estimateMinutes: 80 }),
        onDay(25, { type: "checklist" }),
      ],
      DAY,
      LONDON,
    )!;
    expect(load.planned).toBe(55);
  });

  it("counts a timed item's real length, not its estimate, and a done or dropped one as done or gone", () => {
    expect(dayLoad([at(DAY, 9 * 60, 10 * 60, { estimateMinutes: 300 })], DAY, LONDON)!.planned).toBe(60);
    expect(dayLoad([at(DAY, 9 * 60, 10 * 60, { status: "done" })], DAY, LONDON)!.planned).toBe(60);
    expect(dayLoad([at(DAY, 9 * 60, 10 * 60, { status: "dropped" })], DAY, LONDON)).toBeNull();
  });

  it("widens the hours to hold a late item, and counts only the part on this day of one past midnight", () => {
    const late = dayLoad([at(DAY, 23 * 60, 25 * 60)], DAY, LONDON)!;
    // 23:00 to midnight is on this day; the grid then draws 07:00 to midnight.
    expect(late).toEqual({ planned: 60, free: 17 * 60 - 60, over: 0 });
  });

  it("says plainly when the estimates need more than is free", () => {
    // 08:00 to 21:00 timed: the grid draws 07:00 to 22:00, so two hours are free.
    const load = dayLoad([at(DAY, 8 * 60, 21 * 60), onDay(180)], DAY, LONDON)!;
    expect(load).toEqual({ planned: 16 * 60, free: 120, over: 60 });
    expect(overWords(load)).toBe("About 1h more than the day holds");
    expect(columnWords(load)).toEqual({ planned: "16h planned", rest: "about 1h over" });
    const full = dayLoad([at(DAY, 0, 24 * 60)], DAY, LONDON)!;
    expect(loadWords(full)).toBe("24h planned · no time free");
    expect(columnWords(full).rest).toBe("no time free");
    const slight = dayLoad([at(DAY, 8 * 60, 21 * 60), onDay(124)], DAY, LONDON)!;
    expect(overWords(slight)).toBe("About 5m more than the day holds");
  });

  it("counts real time on the day the clocks go forward, and the day they go back", () => {
    // 29 March 2026: 01:00 becomes 02:00 in London, so 00:30 to 03:30 on the clock is two hours.
    const spring = "2026-03-29" as LocalDate;
    const forward = dayLoad([at(spring, 30, 210)], spring, LONDON)!;
    expect(forward.planned).toBe(120);
    // The grid draws from 00:00 to 22:00 on the clock, which is 21 real hours that day.
    expect(forward.free).toBe(21 * 60 - 120);
    // 25 October 2026: 02:00 becomes 01:00, so 00:30 to 03:30 on the clock is four hours.
    const autumn = "2026-10-25" as LocalDate;
    const back = dayLoad([at(autumn, 30, 210)], autumn, LONDON)!;
    expect(back.planned).toBe(240);
    expect(back.free).toBe(23 * 60 - 240);
  });
});
