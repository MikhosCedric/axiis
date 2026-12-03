import { describe, expect, it } from "vitest";
import type { ItemId, LocalDate } from "@/domain/item";
import { parseRule } from "@/domain/recurrence";
import { instantAt } from "@/lib/dates";
import { feedWindow, planFeed, type FeedItem } from "./plan";

// Pinned far from any real today: 1 December 2026, noon UTC. The window runs 1 November 2026 to 30 May 2027, so
// it holds the night Europe/London goes forward, 28 March 2027.
const now = new Date("2026-12-01T12:00:00Z");
const id = (n: number) => `f0000000-0000-4000-8000-${String(n).padStart(12, "0")}` as ItemId;
const d = (s: string) => s as LocalDate;
const rule = (raw: string) => {
  const r = parseRule(raw);
  if (!r) throw new Error(raw);
  return r;
};

function item(n: number, over: Partial<FeedItem>): FeedItem {
  return { id: id(n), title: `Item ${n}`, status: "open", schedule: { kind: "unscheduled" }, rule: null, override: null, area: null, ...over };
}
const timedAt = (date: string, hh: number, mm: number, minutes: number, zone: string) => {
  const start = instantAt(d(date), hh * 60 + mm, zone);
  return { kind: "timed" as const, start, end: new Date(start.getTime() + minutes * 60_000) };
};

describe("feedWindow", () => {
  it("runs from 30 days back through 180 ahead, in the user's zone", () => {
    const w = feedWindow(now, "Asia/Tokyo");
    expect(w.fromDate).toBe("2026-11-01");
    expect(w.toDate).toBe("2027-05-31");
    expect(w.from.toISOString()).toBe("2026-10-31T15:00:00.000Z");
  });
});

describe("planFeed: items that do not repeat", () => {
  const zone = "UTC";

  it("shows open timed and day-only items in the window, titles and area only", () => {
    const events = planFeed(
      [
        item(1, { title: "Dentist", area: "Health", schedule: timedAt("2026-12-03", 9, 30, 45, zone) }),
        item(2, { title: "Pay rent", schedule: { kind: "day", on: d("2026-12-31") } }),
        item(3, { title: "  ", schedule: { kind: "day", on: d("2026-12-02") } }),
      ],
      { now, timeZone: zone },
    );
    expect(events).toEqual([
      { uid: `${id(1)}@axiis`, summary: "Dentist", categories: ["Health"], when: { kind: "timed", start: new Date("2026-12-03T09:30:00Z"), end: new Date("2026-12-03T10:15:00Z") } },
      { uid: `${id(2)}@axiis`, summary: "Pay rent", categories: [], when: { kind: "date", on: "2026-12-31" } },
      { uid: `${id(3)}@axiis`, summary: "Untitled", categories: [], when: { kind: "date", on: "2026-12-02" } },
    ]);
  });

  it("leaves out done (unless asked), dropped, unscheduled and out-of-window items", () => {
    const items = [
      item(1, { status: "done", schedule: { kind: "day", on: d("2026-12-02") } }),
      item(2, { status: "dropped", schedule: { kind: "day", on: d("2026-12-02") } }),
      item(3, {}),
      item(4, { schedule: { kind: "day", on: d("2026-10-31") } }),
      item(5, { schedule: { kind: "day", on: d("2027-05-31") } }),
      item(6, { schedule: timedAt("2027-06-01", 9, 0, 60, zone) }),
    ];
    expect(planFeed(items, { now, timeZone: zone })).toEqual([]);
    expect(planFeed(items, { now, timeZone: zone, includeDone: true }).map((e) => e.uid)).toEqual([`${id(1)}@axiis`]);
  });

  it("keeps the first and last days of the window", () => {
    const items = [item(1, { schedule: { kind: "day", on: d("2026-11-01") } }), item(2, { schedule: { kind: "day", on: d("2027-05-30") } })];
    expect(planFeed(items, { now, timeZone: zone })).toHaveLength(2);
  });

  it("treats an override whose series is gone as an ordinary item", () => {
    const events = planFeed([item(1, { override: { seriesId: id(99), originalOn: d("2026-12-05") }, schedule: { kind: "day", on: d("2026-12-05") } })], {
      now,
      timeZone: zone,
    });
    expect(events.map((e) => e.uid)).toEqual([`${id(1)}@axiis`]);
  });
});

describe("planFeed: series as RRULE", () => {
  it("emits one VEVENT with an RRULE from the first occurrence in the window to the last, in a zone with no clock change", () => {
    const zone = "Asia/Tokyo";
    const events = planFeed([item(1, { title: "Stretch", schedule: timedAt("2026-01-01", 9, 0, 30, zone), rule: rule("FREQ=DAILY") })], { now, timeZone: zone });
    expect(events).toEqual([
      {
        uid: `${id(1)}@axiis`,
        summary: "Stretch",
        categories: [],
        when: { kind: "timed", start: new Date("2026-11-01T00:00:00Z"), end: new Date("2026-11-01T00:30:00Z") },
        rrule: "FREQ=DAILY;UNTIL=20270530T000000Z",
      },
    ]);
  });

  it("names weekdays, interval and week start for a weekly rule", () => {
    const zone = "UTC";
    const [master] = planFeed([item(1, { schedule: timedAt("2026-11-02", 18, 0, 60, zone), rule: rule("FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,TH") })], { now, timeZone: zone });
    expect(master.rrule).toMatch(/^FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,TH;WKST=MO;UNTIL=2027\d{4}T180000Z$/);
    expect(master.when).toEqual({ kind: "timed", start: new Date("2026-11-02T18:00:00Z"), end: new Date("2026-11-02T19:00:00Z") });
  });

  it("writes a day-only series as an all-day RRULE across the clock change, with EXDATE for skipped and done days and RECURRENCE-ID for a moved one", () => {
    const zone = "Europe/London";
    const series = item(1, { title: "Bins out", area: "Home", schedule: { kind: "day", on: d("2026-11-02") }, rule: rule("FREQ=WEEKLY;BYDAY=MO;UNTIL=20270405") });
    const skipped = item(2, { status: "dropped", schedule: { kind: "day", on: d("2026-11-09") }, override: { seriesId: id(1), originalOn: d("2026-11-09") } });
    const done = item(3, { status: "done", schedule: { kind: "day", on: d("2026-11-16") }, override: { seriesId: id(1), originalOn: d("2026-11-16") } });
    const moved = item(4, { title: "Bins out late", schedule: { kind: "day", on: d("2026-11-24") }, override: { seriesId: id(1), originalOn: d("2026-11-23") } });
    const events = planFeed([series, skipped, done, moved], { now, timeZone: zone });
    expect(events).toEqual([
      {
        uid: `${id(1)}@axiis`,
        summary: "Bins out",
        categories: ["Home"],
        when: { kind: "date", on: "2026-11-02" },
        rrule: "FREQ=WEEKLY;BYDAY=MO;WKST=MO;UNTIL=20270405",
        exdates: ["2026-11-09", "2026-11-16"],
      },
      { uid: `${id(1)}@axiis`, summary: "Bins out late", categories: [], when: { kind: "date", on: "2026-11-24" }, recurrenceId: "2026-11-23" },
    ]);
  });

  it("puts a done occurrence back as a RECURRENCE-ID when done items are asked for", () => {
    const zone = "UTC";
    const series = item(1, { schedule: { kind: "day", on: d("2026-11-02") }, rule: rule("FREQ=DAILY;COUNT=10") });
    const done = item(2, { status: "done", schedule: { kind: "day", on: d("2026-11-03") }, override: { seriesId: id(1), originalOn: d("2026-11-03") } });
    const events = planFeed([series, done], { now, timeZone: zone, includeDone: true });
    expect(events[0].exdates).toBeUndefined();
    expect(events[0].rrule).toBe("FREQ=DAILY;UNTIL=20261111");
    expect(events[1].recurrenceId).toBe("2026-11-03");
  });

  it("gives an override its own event when the rule no longer lands on its date", () => {
    const zone = "UTC";
    const series = item(1, { schedule: { kind: "day", on: d("2026-11-02") }, rule: rule("FREQ=WEEKLY;BYDAY=MO") });
    const stray = item(2, { schedule: { kind: "day", on: d("2026-11-05") }, override: { seriesId: id(1), originalOn: d("2026-11-04") } });
    const events = planFeed([series, stray], { now, timeZone: zone });
    expect(events.map((e) => [e.uid, e.recurrenceId]).sort()).toEqual([
      [`${id(1)}@axiis`, undefined],
      [`${id(1)}~2026-11-04@axiis`, undefined],
    ]);
  });

  it("leaves out a series that has ended before the window", () => {
    const zone = "UTC";
    expect(planFeed([item(1, { schedule: { kind: "day", on: d("2026-01-01") }, rule: rule("FREQ=DAILY;COUNT=5") })], { now, timeZone: zone })).toEqual([]);
  });
});

describe("planFeed: series expanded", () => {
  it("expands a timed series whose wall-clock time crosses a clock change, keeping 09:00 local on both sides", () => {
    const zone = "Europe/London";
    const events = planFeed([item(1, { title: "Standup", schedule: timedAt("2026-11-02", 9, 0, 15, zone), rule: rule("FREQ=DAILY") })], { now, timeZone: zone });
    expect(events.every((e) => e.rrule === undefined)).toBe(true);
    expect(events).toHaveLength(210);
    const on = (date: string) => events.find((e) => e.uid === `${id(1)}~${date}@axiis`)?.when;
    expect(on("2027-03-27")).toEqual({ kind: "timed", start: new Date("2027-03-27T09:00:00Z"), end: new Date("2027-03-27T09:15:00Z") });
    expect(on("2027-03-28")).toEqual({ kind: "timed", start: new Date("2027-03-28T08:00:00Z"), end: new Date("2027-03-28T08:15:00Z") });
  });

  it("expands a weekly series whose UTC weekday differs from the local one", () => {
    const zone = "Asia/Tokyo";
    // Monday 08:00 in Tokyo is Sunday 23:00 UTC: BYDAY=MO read in UTC would be a day late.
    const events = planFeed([item(1, { schedule: timedAt("2026-11-02", 8, 0, 60, zone), rule: rule("FREQ=WEEKLY;BYDAY=MO;COUNT=3") })], { now, timeZone: zone });
    expect(events.map((e) => (e.when.kind === "timed" ? e.when.start.toISOString() : ""))).toEqual([
      "2026-11-01T23:00:00.000Z",
      "2026-11-08T23:00:00.000Z",
      "2026-11-15T23:00:00.000Z",
    ]);
    expect(events.every((e) => e.rrule === undefined)).toBe(true);
  });

  it("drops skipped occurrences and shows moved ones under the occurrence's own UID", () => {
    const zone = "Europe/London";
    const series = item(1, { schedule: timedAt("2027-03-26", 9, 0, 30, zone), rule: rule("FREQ=DAILY;COUNT=4") });
    const skipped = item(2, { status: "dropped", schedule: timedAt("2027-03-27", 9, 0, 30, zone), override: { seriesId: id(1), originalOn: d("2027-03-27") } });
    const moved = item(3, { title: "Later", schedule: timedAt("2027-03-28", 11, 0, 30, zone), override: { seriesId: id(1), originalOn: d("2027-03-28") } });
    const events = planFeed([series, skipped, moved], { now, timeZone: zone });
    expect(events.map((e) => [e.uid, e.summary])).toEqual([
      [`${id(1)}~2027-03-26@axiis`, "Item 1"],
      [`${id(1)}~2027-03-29@axiis`, "Item 1"],
      [`${id(1)}~2027-03-28@axiis`, "Later"],
    ]);
    expect(events.some((e) => e.recurrenceId !== undefined)).toBe(false);
  });
});
