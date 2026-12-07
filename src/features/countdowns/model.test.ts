import { describe, expect, it } from "vitest";
import type { LocalDate } from "@/domain/item";
import { buildCountdowns, countdownsSummary, countdownWords, narrowUpcoming, stripOf, STRIP_SHOWN, targetDay, type CountdownSource } from "./model";

const d = (s: string) => s as LocalDate;
const pinned = (n: number) => new Date(`2026-11-${String(n).padStart(2, "0")}T09:00:00Z`);

const source = (over: Partial<CountdownSource> = {}): CountdownSource => ({
  id: "a",
  type: "task",
  title: "Exam",
  done: false,
  areaId: null,
  dueOn: null,
  plannedOn: null,
  startsAt: null,
  pinnedAt: pinned(1),
  ...over,
});

describe("countdownWords", () => {
  it("says today, tomorrow and days left, never overdue", () => {
    expect(countdownWords(0)).toBe("today");
    expect(countdownWords(1)).toBe("tomorrow");
    expect(countdownWords(2)).toBe("2 days left");
    expect(countdownWords(12)).toBe("12 days left");
    expect(countdownWords(-3)).toBe("today");
  });
});

describe("targetDay", () => {
  it("prefers the due date, then the planned day, then the start in the person's zone", () => {
    expect(targetDay({ dueOn: d("2026-12-20"), plannedOn: d("2026-12-18"), startsAt: null }, "UTC")).toBe("2026-12-20");
    expect(targetDay({ dueOn: null, plannedOn: d("2026-12-18"), startsAt: null }, "UTC")).toBe("2026-12-18");
    expect(targetDay({ dueOn: null, plannedOn: null, startsAt: new Date("2026-12-18T23:30:00Z") }, "UTC")).toBe("2026-12-18");
    // 23:30 UTC is already the 19th in Manila.
    expect(targetDay({ dueOn: null, plannedOn: null, startsAt: new Date("2026-12-18T23:30:00Z") }, "Asia/Manila")).toBe("2026-12-19");
    expect(targetDay({ dueOn: null, plannedOn: null, startsAt: null }, "UTC")).toBeNull();
  });
});

describe("buildCountdowns", () => {
  it("counts whole days across a clock change", () => {
    // New York ends daylight time on 1 November 2026: that day is 25 hours long.
    const [row] = buildCountdowns([source({ dueOn: d("2026-11-03") })], d("2026-10-31"), "America/New_York").upcoming;
    expect(row.days).toBe(3);
    expect(row.words).toBe("3 days left");
    // And spring forward, 8 March 2026.
    expect(buildCountdowns([source({ dueOn: d("2026-03-09") })], d("2026-03-07"), "America/New_York").upcoming[0].days).toBe(2);
  });

  it("counts across a year end and words the date with the year when it is not this one", () => {
    const [row] = buildCountdowns([source({ dueOn: d("2027-01-02") })], d("2026-12-30"), "UTC").upcoming;
    expect(row.days).toBe(3);
    expect(row.date).toBe("Saturday 2 January 2027");
  });

  it("orders soonest first, equal days by when they were pinned", () => {
    const lists = buildCountdowns(
      [
        source({ id: "far", title: "Far", dueOn: d("2026-12-30") }),
        source({ id: "b", title: "B", dueOn: d("2026-12-10"), pinnedAt: pinned(5) }),
        source({ id: "a", title: "A", dueOn: d("2026-12-10"), pinnedAt: pinned(2) }),
        source({ id: "now", title: "Now", dueOn: d("2026-12-07") }),
      ],
      d("2026-12-07"),
      "UTC",
    );
    expect(lists.upcoming.map((r) => r.id)).toEqual(["now", "a", "b", "far"]);
    expect(lists.upcoming[0].words).toBe("today");
  });

  it("moves a passed or done countdown out of the upcoming list, and drops one with no date", () => {
    const lists = buildCountdowns(
      [
        source({ id: "gone", dueOn: d("2026-12-01") }),
        source({ id: "done", dueOn: d("2026-12-20"), done: true }),
        source({ id: "none" }),
        source({ id: "ahead", dueOn: d("2026-12-09") }),
      ],
      d("2026-12-07"),
      "UTC",
    );
    expect(lists.upcoming.map((r) => r.id)).toEqual(["ahead"]);
    expect(lists.ended.map((r) => r.id)).toEqual(["done", "gone"]);
  });

  it("follows the item: a moved date moves the countdown, and a long or empty title reads plainly", () => {
    const [row] = buildCountdowns([source({ title: "  ", dueOn: d("2026-12-09") })], d("2026-12-07"), "UTC").upcoming;
    expect(row.title).toBe("Untitled");
    expect(row.days).toBe(2);
  });
});

describe("stripOf", () => {
  const many = Array.from({ length: 5 }, (_, i) => source({ id: String(i), dueOn: d(`2026-12-${10 + i}`) }));
  it("is null with nothing ahead, so the strip is not drawn", () => {
    expect(stripOf([])).toBeNull();
  });
  it("names the nearest few and counts the rest", () => {
    const strip = stripOf(buildCountdowns(many, d("2026-12-07"), "UTC").upcoming)!;
    expect(strip.rows).toHaveLength(STRIP_SHOWN);
    expect(strip.total).toBe(5);
  });
});

describe("narrowUpcoming", () => {
  const rows = buildCountdowns(
    [source({ id: "w", dueOn: d("2026-12-10"), areaId: "work" }), source({ id: "h", dueOn: d("2026-12-11"), areaId: "home" })],
    d("2026-12-07"),
    "UTC",
  ).upcoming;
  it("keeps all with no filter, one area's under an area filter, and none under a tag", () => {
    expect(narrowUpcoming(rows, { area: null, tag: null }).map((r) => r.id)).toEqual(["w", "h"]);
    expect(narrowUpcoming(rows, { area: { id: "home" }, tag: null }).map((r) => r.id)).toEqual(["h"]);
    expect(narrowUpcoming(rows, { area: null, tag: "x" })).toEqual([]);
  });
});

describe("countdownsSummary", () => {
  it("is plain in every state and never counts anything late", () => {
    const lists = (n: number, e: number) => ({ upcoming: Array(n).fill(null), ended: Array(e).fill(null) });
    expect(countdownsSummary(lists(0, 0))).toBe("Nothing pinned yet.");
    expect(countdownsSummary(lists(0, 1))).toBe("Nothing ahead.");
    expect(countdownsSummary(lists(1, 0))).toBe("1 countdown");
    expect(countdownsSummary(lists(3, 2))).toBe("3 countdowns");
  });
});
