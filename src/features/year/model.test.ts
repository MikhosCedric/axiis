import { describe, expect, it } from "vitest";
import type { ItemId, LocalDate } from "@/domain/item";
import type { YearMonth } from "@/features/month/model";
import { makeItem } from "@/features/today/test-support";
import { instantAt } from "@/lib/dates";
import {
  buildYear,
  dayDetails,
  dayWords,
  densityOf,
  parseYear,
  smallMonth,
  termMark,
  yearAnchor,
  yearHref,
  yearMonths,
  yearNavTarget,
  yearRange,
  yearStep,
  yearSummary,
} from "./model";

const d = (s: string) => s as LocalDate;
const LONDON = "Europe/London";
const NY = "America/New_York";
let n = 0;
const item = (over: Parameters<typeof makeItem>[0]) => makeItem({ id: `00000000-0000-4000-a000-${String(++n).padStart(12, "0")}` as ItemId, ...over });
const onDay = (on: string, over: Parameters<typeof makeItem>[0] = {}) => item({ schedule: { kind: "day", on: d(on) }, ...over });
const timed = (on: string, startMin: number, endMin: number, zone: string, over: Parameters<typeof makeItem>[0] = {}) =>
  item({ schedule: { kind: "timed", start: instantAt(d(on), startMin, zone), end: instantAt(d(on), endMin, zone) }, ...over });

describe("the year's address", () => {
  it("reads ?y= as a four-digit year inside the span Axiis plans on, and nothing else", () => {
    expect(parseYear("2027")).toBe(2027);
    expect(parseYear(["2028", "2029"])).toBe(2028);
    expect([parseYear("27"), parseYear("1969"), parseYear("2201"), parseYear("2027x"), parseYear(undefined), parseYear("")]).toEqual([null, null, null, null, null, null]);
  });

  it("is /year for this year and /year?y= for another", () => {
    expect(yearHref(2026, d("2026-12-08"))).toBe("/year");
    expect(yearHref(2027, d("2026-12-08"))).toBe("/year?y=2027");
  });

  it("steps a year either way, back to this year, and holds at the ends of the span", () => {
    const today = d("2026-12-31");
    expect(yearNavTarget("next", 2026, today)).toBe(2027);
    expect(yearNavTarget("previous", 2026, today)).toBe(2025);
    expect(yearNavTarget("today", 2031, today)).toBe(2026);
    expect(yearNavTarget("previous", 1970, today)).toBe(1970);
    expect(yearNavTarget("next", 2200, today)).toBe(2200);
  });

  it("anchors on today in this year and on 1 January in any other", () => {
    expect(yearAnchor(2026, d("2026-12-08"))).toBe("2026-12-08");
    expect(yearAnchor(2027, d("2026-12-08"))).toBe("2027-01-01");
  });
});

describe("the twelve small months", () => {
  it("lists January to December", () => {
    expect(yearMonths(2027)).toEqual(["2027-01", "2027-02", "2027-03", "2027-04", "2027-05", "2027-06", "2027-07", "2027-08", "2027-09", "2027-10", "2027-11", "2027-12"]);
  });

  it("draws six weeks each, blank outside the month, so every day of the year is drawn once", () => {
    const all = yearMonths(2027).flatMap((m) => smallMonth(m).flat().filter((x) => x !== null));
    expect(all).toHaveLength(365);
    expect(new Set(all).size).toBe(365);
    for (const m of yearMonths(2027)) expect(smallMonth(m)).toHaveLength(6);
  });

  it("holds 29 February in a leap year, and 366 days", () => {
    const feb = smallMonth("2028-02" as YearMonth).flat();
    expect(feb).toContain("2028-02-29");
    expect(yearMonths(2028).flatMap((m) => smallMonth(m).flat().filter(Boolean))).toHaveLength(366);
    expect(smallMonth("2027-02" as YearMonth).flat()).not.toContain("2027-02-29");
  });

  it("starts each week on the reader's week start", () => {
    // 1 September 2027 is a Wednesday.
    expect(smallMonth("2027-09" as YearMonth, 1)[0]).toEqual([null, null, d("2027-09-01"), d("2027-09-02"), d("2027-09-03"), d("2027-09-04"), d("2027-09-05")]);
    expect(smallMonth("2027-09" as YearMonth, 0)[0]).toEqual([null, null, null, d("2027-09-01"), d("2027-09-02"), d("2027-09-03"), d("2027-09-04")]);
  });
});

describe("yearRange", () => {
  it("runs from local midnight a day before 1 January to local midnight on the next 1 January", () => {
    const r = yearRange(2027, NY);
    expect(r.fromDate).toBe("2026-12-31");
    expect(r.toDate).toBe("2028-01-01");
    expect(r.from.toISOString()).toBe("2026-12-31T05:00:00.000Z");
    expect(r.to.toISOString()).toBe("2028-01-01T05:00:00.000Z");
  });
});

describe("density", () => {
  it("steps as none, one, two or three, four or five, six or more", () => {
    expect([0, 1, 2, 3, 4, 5, 6, 40].map(densityOf)).toEqual([0, 1, 2, 2, 3, 3, 4, 4]);
  });
});

describe("termMark", () => {
  const term = { start: d("2027-01-10"), end: d("2027-03-31") };
  const breaks = [{ from: d("2027-02-14"), to: d("2027-02-20"), name: "Half term" }];
  it("shades the term, leaves the breaks as gaps, and is nothing outside the term or without one", () => {
    expect(termMark(d("2027-01-10"), term, breaks)).toBe("term");
    expect(termMark(d("2027-03-31"), term, breaks)).toBe("term");
    expect(termMark(d("2027-02-14"), term, breaks)).toBe("break");
    expect(termMark(d("2027-02-20"), term, breaks)).toBe("break");
    expect(termMark(d("2027-02-21"), term, breaks)).toBe("term");
    expect(termMark(d("2027-01-09"), term, breaks)).toBeNull();
    expect(termMark(d("2027-04-01"), term, breaks)).toBeNull();
    expect(termMark(d("2027-02-15"), null, breaks)).toBeNull();
  });
});

describe("buildYear", () => {
  const today = d("2027-06-15");
  const byDate = (data: ReturnType<typeof buildYear>) => new Map(data.days.map((x) => [x.date, x]));

  it("counts day-only and timed items on their days, open and done, and leaves notes and dropped items out", () => {
    const data = buildYear({
      year: 2027,
      today,
      timeZone: LONDON,
      scheduled: [
        onDay("2027-03-02"),
        onDay("2027-03-02", { status: "done", completedAt: new Date() }),
        timed("2027-03-02", 9 * 60, 10 * 60, LONDON),
        onDay("2027-03-02", { type: "note" }),
        onDay("2027-03-02", { status: "dropped" }),
        onDay("2027-03-03", { status: "done", completedAt: new Date() }),
      ],
    });
    const days = byDate(data);
    expect(days.get(d("2027-03-02"))).toMatchObject({ count: 3, open: 2, density: 2 });
    expect(days.get(d("2027-03-03"))).toMatchObject({ count: 1, open: 0, density: 1 });
    expect([data.planned, data.open, data.done]).toEqual([4, 2, 2]);
    expect(yearSummary(data)).toBe("2 open · 2 done");
  });

  it("draws an event on its day, over once the day has gone, and never counts it as open or done", () => {
    const lecture = { title: "Lecture", type: "event" as const };
    const data = buildYear({ year: 2027, today, timeZone: LONDON, scheduled: [timed("2027-06-14", 540, 600, LONDON, lecture), timed("2027-06-16", 540, 600, LONDON, lecture)] });
    expect(byDate(data).get(d("2027-06-14"))).toMatchObject({ count: 1, open: 0 });
    expect(byDate(data).get(d("2027-06-16"))).toMatchObject({ count: 1, open: 1 });
    expect([data.planned, data.open, data.done]).toEqual([2, 0, 0]);
  });

  it("puts a timed item on its local day across a change of clocks", () => {
    // Clocks go back on 31 October 2027 in London; 00:30 local is still 31 October, not the 30th in UTC terms.
    const data = buildYear({ year: 2027, today, timeZone: LONDON, scheduled: [timed("2027-10-31", 30, 90, LONDON), timed("2027-03-28", 30, 150, LONDON)] });
    const days = byDate(data);
    expect(days.get(d("2027-10-31"))?.count).toBe(1);
    expect(days.get(d("2027-03-28"))?.count).toBe(1);
    expect(days.has(d("2027-10-30"))).toBe(false);
    expect(days.has(d("2027-03-27"))).toBe(false);
  });

  it("counts an event that runs past midnight on each day it covers, and only the year's days", () => {
    const overnight = item({ schedule: { kind: "timed", start: instantAt(d("2026-12-31"), 22 * 60, NY), end: instantAt(d("2027-01-01"), 2 * 60, NY) } });
    const data = buildYear({ year: 2027, today, timeZone: NY, scheduled: [overnight] });
    expect(byDate(data).get(d("2027-01-01"))?.count).toBe(1);
    expect(byDate(data).has(d("2026-12-31"))).toBe(false);
    // It started last year, so this year's total leaves it out.
    expect(data.planned).toBe(0);
  });

  it("rolls over at the year's end: 31 December is in, 1 January after is not", () => {
    const data = buildYear({ year: 2027, today, timeZone: LONDON, scheduled: [onDay("2027-12-31"), onDay("2028-01-01"), onDay("2026-12-31")] });
    expect(data.days.map((x) => x.date)).toEqual(["2027-12-31"]);
  });

  it("places an occurrence with no day of its own on the date it stands for", () => {
    const occ = item({ schedule: { kind: "unscheduled" }, recurrence: { kind: "override", seriesId: "00000000-0000-4000-a000-999999999999" as ItemId, originalOn: d("2027-05-05") } });
    expect(byDate(buildYear({ year: 2027, today, timeZone: LONDON, scheduled: [occ] })).get(d("2027-05-05"))?.count).toBe(1);
  });

  it("shades the term and its breaks, marks countdowns and goal targets, and tolerates each being absent", () => {
    const data = buildYear({
      year: 2027,
      today,
      timeZone: LONDON,
      scheduled: [],
      term: { term: { start: d("2027-01-10"), end: d("2027-01-20") }, breaks: [{ from: d("2027-01-14"), to: d("2027-01-15"), name: "" }] },
      countdowns: [{ on: d("2027-01-12"), title: "Chemistry exam" }, { on: d("2028-01-12"), title: "Next year" }],
      goals: [{ on: d("2027-09-01"), title: "Finish the thesis" }],
    });
    const days = byDate(data);
    expect(days.get(d("2027-01-10"))?.term).toBe("term");
    expect(days.get(d("2027-01-14"))?.term).toBe("break");
    expect(days.has(d("2027-01-21"))).toBe(false);
    expect(days.get(d("2027-01-12"))?.countdowns).toEqual(["Chemistry exam"]);
    expect(days.get(d("2027-09-01"))?.goals).toEqual(["Finish the thesis"]);
    expect(data.term).toEqual({ start: "2027-01-10", end: "2027-01-20", breaks: 1 });
    expect(dayDetails(days.get(d("2027-01-12")))).toEqual(["Nothing planned", "in term", "countdown: Chemistry exam"]);

    const bare = buildYear({ year: 2027, today, timeZone: LONDON, scheduled: [], term: null });
    expect(bare.days).toEqual([]);
    expect(bare.term).toBeNull();
    expect(yearSummary(bare)).toBe("Nothing open");
  });

  it("ignores a term that does not reach this year", () => {
    const data = buildYear({ year: 2027, today, timeZone: LONDON, scheduled: [], term: { term: { start: d("2026-01-10"), end: d("2026-03-20") }, breaks: [] } });
    expect(data.term).toBeNull();
    expect(data.days).toEqual([]);
  });
});

describe("dayWords", () => {
  it("says how many, and how many are done, without judging the rest", () => {
    expect(dayWords(undefined)).toBe("Nothing planned");
    expect(dayWords({ count: 1, open: 1 })).toBe("1 item");
    expect(dayWords({ count: 1, open: 0 })).toBe("1 item, done");
    expect(dayWords({ count: 3, open: 0 })).toBe("3 items, all done");
    expect(dayWords({ count: 3, open: 1 })).toBe("3 items, 2 done");
  });
});

describe("yearStep", () => {
  it("moves a day or a week as the Month does, across months", () => {
    expect(yearStep("ArrowRight", d("2027-01-31"))).toBe("2027-02-01");
    expect(yearStep("ArrowLeft", d("2027-03-01"))).toBe("2027-02-28");
    expect(yearStep("ArrowDown", d("2027-01-28"))).toBe("2027-02-04");
    expect(yearStep("ArrowUp", d("2028-03-01"))).toBe("2028-02-23");
  });

  it("keeps Page Up and Down on the same day of the month, or the last day it has", () => {
    expect(yearStep("PageDown", d("2027-01-31"))).toBe("2027-02-28");
    expect(yearStep("PageDown", d("2028-01-31"))).toBe("2028-02-29");
    expect(yearStep("PageUp", d("2027-03-15"))).toBe("2027-02-15");
  });

  it("goes to the ends of the week with Home and End, inside the small month, on the reader's week start", () => {
    // 15 September 2027 is a Wednesday.
    expect(yearStep("Home", d("2027-09-15"), 1)).toBe("2027-09-13");
    expect(yearStep("End", d("2027-09-15"), 1)).toBe("2027-09-19");
    expect(yearStep("Home", d("2027-09-15"), 0)).toBe("2027-09-12");
    // The week of 1 September starts in August: Home stops at the 1st.
    expect(yearStep("Home", d("2027-09-02"), 1)).toBe("2027-09-01");
    expect(yearStep("End", d("2027-09-29"), 1)).toBe("2027-09-30");
  });

  it("stays in the year: no step past 31 December or before 1 January, and other keys mean nothing", () => {
    expect(yearStep("ArrowRight", d("2027-12-31"))).toBeNull();
    expect(yearStep("ArrowDown", d("2027-12-28"))).toBeNull();
    expect(yearStep("ArrowLeft", d("2027-01-01"))).toBeNull();
    expect(yearStep("PageUp", d("2027-01-20"))).toBeNull();
    expect(yearStep("x", d("2027-06-01"))).toBeNull();
  });
});
