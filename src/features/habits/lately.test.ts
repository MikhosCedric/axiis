import { describe, expect, it } from "vitest";
import type { ItemId, ItemStatus, LocalDate, Schedule } from "@/domain/item";
import type { Rule } from "@/domain/recurrence";
import { addDays, instantAt } from "@/lib/dates";
import type { SeriesSource } from "@/lib/items/expand";
import { LATELY_DOTS, lately, latelyFrom, latelyView, type HabitMark } from "./lately";

const ID = "00000000-0000-4000-8000-0000000000aa" as ItemId;
const d = (s: string) => s as LocalDate;
const never = { kind: "never" } as const;
const daily: Rule = { freq: "daily", interval: 1, end: never };
const onDay = (on: string): Schedule => ({ kind: "day", on: d(on) });
const at = (on: string, minutes: number, tz: string): Schedule => ({
  kind: "timed",
  start: instantAt(d(on), minutes, tz),
  end: instantAt(d(on), minutes + 30, tz),
});
const series = (schedule: Schedule, rule: Rule = daily): SeriesSource => ({ id: ID, schedule, rule });
const mark = (originalOn: string, status: ItemStatus, on: string | null = originalOn): HabitMark => ({
  originalOn: d(originalOn),
  status,
  on: on === null ? null : d(on),
});
const done = (...dates: string[]) => dates.map((o) => mark(o, "done"));
/** Every date from `from` to `to`, inclusive. */
function days(from: string, to: string): string[] {
  const out: string[] = [];
  for (let x = d(from); x <= d(to); x = addDays(x, 1)) out.push(x);
  return out;
}
const states = (l: ReturnType<typeof lately>) => l?.dots.map((x) => `${x.on.slice(5)} ${x.state}`);

describe("lately, the dots", () => {
  it("draws done, missed and skipped, oldest first, leaving today out until it is done", () => {
    const l = lately(series(onDay("2030-03-01")), [...done("2030-03-01", "2030-03-03"), mark("2030-03-04", "dropped")], d("2030-03-05"), "UTC");
    expect(states(l)).toEqual(["03-01 done", "03-02 missed", "03-03 done", "03-04 skipped"]);
  });

  it("draws today once it is done or skipped", () => {
    expect(states(lately(series(onDay("2030-03-04")), done("2030-03-05"), d("2030-03-05"), "UTC"))).toEqual(["03-04 missed", "03-05 done"]);
    expect(states(lately(series(onDay("2030-03-04")), [mark("2030-03-05", "dropped")], d("2030-03-05"), "UTC"))).toEqual([
      "03-04 missed",
      "03-05 skipped",
    ]);
  });

  it("keeps the latest fourteen", () => {
    const l = lately(series(onDay("2030-01-01")), [], d("2030-03-05"), "UTC")!;
    expect(l.dots).toHaveLength(LATELY_DOTS);
    expect(l.dots.at(-1)!.on).toBe("2030-03-04");
    expect(l.dots[0].on).toBe("2030-02-19");
  });

  it("is null before anything has happened", () => {
    expect(lately(series(onDay("2030-03-05")), [], d("2030-03-05"), "UTC")).toBeNull();
    expect(lately(series(onDay("2030-04-01")), [], d("2030-03-05"), "UTC")).toBeNull();
  });

  it("draws only what happened since a series started recently", () => {
    const l = lately(series(onDay("2030-03-02")), done("2030-03-02", "2030-03-03", "2030-03-04"), d("2030-03-05"), "UTC")!;
    expect(l.dots.map((x) => x.on)).toEqual(["2030-03-02", "2030-03-03", "2030-03-04"]);
    expect(l).toMatchObject({ run: 3, runSince: null, done: 3, counted: 3 });
  });

  it("stops at an end date", () => {
    const rule: Rule = { freq: "daily", interval: 1, end: { kind: "until", on: d("2030-03-02") } };
    expect(states(lately(series(onDay("2030-03-01"), rule), [], d("2030-03-05"), "UTC"))).toEqual(["03-01 missed", "03-02 missed"]);
  });
});

describe("lately, overrides", () => {
  it("counts a time moved to another day by the date it stands for", () => {
    // Monday's time moved to Tuesday and done there still counts for Monday.
    const l = lately(series(onDay("2030-03-01")), [mark("2030-03-03", "done", "2030-03-04")], d("2030-03-05"), "UTC");
    expect(states(l)).toEqual(["03-01 missed", "03-02 missed", "03-03 done", "03-04 missed"]);
  });

  it("does not count a time moved to today or later as missed while it is still open", () => {
    const l = lately(series(onDay("2030-03-01")), [...done("2030-03-01"), mark("2030-03-02", "open", "2030-03-07")], d("2030-03-05"), "UTC");
    expect(states(l)).toEqual(["03-01 done", "03-03 missed", "03-04 missed"]);
  });

  it("counts an open override whose day has passed as missed", () => {
    expect(states(lately(series(onDay("2030-03-04")), [mark("2030-03-04", "open")], d("2030-03-05"), "UTC"))).toEqual(["03-04 missed"]);
  });

  it("ignores an override for a date the rule no longer makes", () => {
    const weekly: Rule = { freq: "weekly", interval: 1, byDay: ["MO"], end: never };
    const l = lately(series(onDay("2030-03-04"), weekly), done("2030-03-05", "2030-03-04"), d("2030-03-12"), "UTC");
    expect(states(l)).toEqual(["03-04 done", "03-11 missed"]);
  });
});

describe("lately, skipped times", () => {
  it("neither counts a skipped time as missed nor lets it break the run", () => {
    const l = lately(
      series(onDay("2030-03-01")),
      [...done("2030-03-01", "2030-03-02", "2030-03-04"), mark("2030-03-03", "dropped")],
      d("2030-03-05"),
      "UTC",
    )!;
    expect(l).toMatchObject({ run: 3, done: 3, counted: 3 });
  });

  it("is still drawn when every time was skipped", () => {
    const l = lately(series(onDay("2030-03-03")), [mark("2030-03-03", "dropped"), mark("2030-03-04", "dropped")], d("2030-03-05"), "UTC")!;
    expect(l).toMatchObject({ run: 0, done: 0, counted: 0 });
    expect(latelyView(l, d("2030-03-05"))).toMatchObject({ run: null, share: null });
  });
});

describe("lately, the run", () => {
  it("counts back from the latest time to the last one not done", () => {
    const l = lately(series(onDay("2030-03-01")), done("2030-03-01", "2030-03-03", "2030-03-04"), d("2030-03-05"), "UTC")!;
    expect(l.run).toBe(2);
  });

  it("is not broken by today while today is still to come", () => {
    expect(lately(series(onDay("2030-03-03")), done("2030-03-03", "2030-03-04"), d("2030-03-05"), "UTC")!.run).toBe(2);
  });

  it("is zero when the latest time was not done", () => {
    expect(lately(series(onDay("2030-03-03")), done("2030-03-03"), d("2030-03-05"), "UTC")!.run).toBe(0);
  });

  it("says since when, rather than a number, once it reaches back past what was read", () => {
    const today = d("2030-06-15");
    const from = latelyFrom(daily, today);
    const l = lately(series(onDay("2030-01-01")), done(...days(from, "2030-06-14")), today, "UTC")!;
    expect(l.runSince).toBe(from);
    expect(latelyView(l, today).run).toBe(`Done every time since Friday 17 May`);
  });

  it("gives a number when the run starts with the series, inside what was read", () => {
    const today = d("2030-06-15");
    const l = lately(series(onDay("2030-06-01")), done(...days("2030-06-01", "2030-06-14")), today, "UTC")!;
    expect(l).toMatchObject({ run: 14, runSince: null });
  });
});

describe("lately, the share", () => {
  it("counts the last thirty days, today included once done", () => {
    const today = d("2030-06-30");
    const all = days("2030-06-01", "2030-06-30");
    const l = lately(series(onDay("2030-05-01")), done(...all.filter((_, i) => i % 4 !== 0)), today, "UTC")!;
    // Days 1, 5, 9, ... 29 of June were not done: 8 of 30.
    expect(l).toMatchObject({ done: 22, counted: 30 });
    expect(latelyView(l, today).share).toBe("22 of 30 in the last 30 days");
  });

  it("leaves today out while it is still to come", () => {
    const l = lately(series(onDay("2030-05-01")), done(...days("2030-06-01", "2030-06-29")), d("2030-06-30"), "UTC")!;
    expect(l).toMatchObject({ done: 29, counted: 29 });
  });

  it("counts weekly times in the same thirty days", () => {
    const weekly: Rule = { freq: "weekly", interval: 1, byDay: ["MO", "TH"], end: never };
    const l = lately(series(onDay("2030-01-07"), weekly), done("2030-06-03", "2030-06-06", "2030-06-13"), d("2030-06-14"), "UTC")!;
    // Mondays and Thursdays from 16 May to 14 June: 16, 20, 23, 27, 30 May, 3, 6, 10, 13 June.
    expect(l).toMatchObject({ done: 3, counted: 9, run: 1 });
    expect(l.dots).toHaveLength(LATELY_DOTS);
  });
});

describe("lately, rules", () => {
  it("reads far enough back for fourteen monthly times on the nth weekday", () => {
    const rule: Rule = { freq: "monthly", interval: 1, onThe: { nth: 2, day: "TU" }, end: never };
    const l = lately(series(onDay("2028-01-11"), rule), done("2030-05-14"), d("2030-06-12"), "UTC")!;
    expect(l.dots).toHaveLength(LATELY_DOTS);
    expect(l.dots.at(-1)).toEqual({ on: "2030-06-11", state: "missed" });
    expect(l.dots.at(-2)).toEqual({ on: "2030-05-14", state: "done" });
    expect(l.dots[0].on).toBe("2029-05-08");
  });

  it("reads the last Friday of each month", () => {
    const rule: Rule = { freq: "monthly", interval: 1, onThe: { nth: -1, day: "FR" }, end: never };
    const l = lately(series(onDay("2030-01-25"), rule), [], d("2030-04-01"), "UTC")!;
    expect(l.dots.map((x) => x.on)).toEqual(["2030-01-25", "2030-02-22", "2030-03-29"]);
  });

  it("steps weekly rules with an interval", () => {
    const rule: Rule = { freq: "weekly", interval: 2, byDay: ["WE"], end: never };
    const l = lately(series(onDay("2030-01-02"), rule), [], d("2030-02-14"), "UTC")!;
    expect(l.dots.map((x) => x.on)).toEqual(["2030-01-02", "2030-01-16", "2030-01-30", "2030-02-13"]);
  });

  it("does not look back further than thirty years for a rare yearly rule", () => {
    const rule: Rule = { freq: "yearly", interval: 99, end: never };
    expect(latelyFrom(rule, d("2030-06-01"))).toBe(addDays(d("2030-06-01"), -(366 * 30 - 1)));
  });
});

describe("lately, time zones and daylight saving", () => {
  it("counts a timed series late in the evening on its local date", () => {
    const tz = "America/New_York";
    // 23:30 in New York is the next day in UTC.
    const l = lately(series(at("2030-03-01", 23 * 60 + 30, tz)), done("2030-03-01", "2030-03-02"), d("2030-03-03"), tz);
    expect(states(l)).toEqual(["03-01 done", "03-02 done"]);
  });

  it("counts one time a day across the spring change", () => {
    const tz = "America/New_York";
    // The clocks go forward on Sunday 10 March 2030.
    const l = lately(series(at("2030-03-08", 2 * 60 + 30, tz)), done("2030-03-08", "2030-03-09", "2030-03-10", "2030-03-11"), d("2030-03-12"), tz)!;
    expect(l.dots.map((x) => x.on)).toEqual(["2030-03-08", "2030-03-09", "2030-03-10", "2030-03-11"]);
    expect(l.run).toBe(4);
  });

  it("counts one time a day across the autumn change", () => {
    const tz = "Europe/London";
    // The clocks go back on Sunday 27 October 2030; 01:30 happens twice that night.
    const l = lately(series(at("2030-10-25", 90, tz)), done("2030-10-25", "2030-10-26", "2030-10-28"), d("2030-10-29"), tz)!;
    expect(states(l)).toEqual(["10-25 done", "10-26 done", "10-27 missed", "10-28 done"]);
  });

  it("counts an any-time series by day", () => {
    const tz = "Pacific/Auckland";
    const l = lately(series(onDay("2030-04-05")), done("2030-04-06"), d("2030-04-08"), tz);
    // Auckland leaves daylight saving on 7 April 2030; days are still days.
    expect(states(l)).toEqual(["04-05 missed", "04-06 done", "04-07 missed"]);
  });
});

describe("latelyView", () => {
  const today = d("2030-03-05");
  it("words the run plainly", () => {
    const base = { dots: [], done: 0, counted: 0, runSince: null };
    expect(latelyView({ ...base, run: 0 }, today).run).toBeNull();
    expect(latelyView({ ...base, run: 1 }, today).run).toBe("Done the last time");
    expect(latelyView({ ...base, run: 5 }, today).run).toBe("Done 5 times in a row");
  });

  it("names each dot by its date and state, for a screen reader", () => {
    const v = latelyView({ dots: [{ on: d("2030-03-04"), state: "missed" }], run: 0, runSince: null, done: 0, counted: 1 }, today);
    expect(v.dots[0].label).toBe("Mon 4 Mar, not done");
    expect(v.share).toBe("0 of 1 in the last 30 days");
  });

  it("never shouts", () => {
    const v = latelyView({ dots: [], run: 30, runSince: null, done: 30, counted: 30 }, today);
    expect(`${v.run} ${v.share}`).not.toMatch(/!/);
  });
});
