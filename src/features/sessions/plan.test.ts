import { describe, expect, it } from "vitest";
import type { LocalDate } from "@/domain/item";
import type { Busy } from "@/features/day/free-time";
import { planningDays, planSessions, splitTotal, type Part } from "./plan";

const d = (s: string) => s as LocalDate;
const at = (s: string) => new Date(`${s}:00Z`);
const busy = (from: string, to: string): Busy => [at(from).getTime(), at(to).getTime()];
const words = (sessions: ReturnType<typeof planSessions>) => sessions.map((s) => `${s.on.slice(5)} ${s.start / 60} ${s.length}`);

function plan(over: Partial<Parameters<typeof planSessions>[0]> = {}) {
  return planSessions({
    lengths: [60, 60, 60, 60],
    days: ["2026-10-05", "2026-10-06", "2026-10-07", "2026-10-08"].map(d),
    part: "afternoon" as Part,
    busy: [],
    now: at("2026-10-05T07:00"),
    timeZone: "UTC",
    ...over,
  });
}

describe("splitTotal", () => {
  it("cuts a total into sessions, what is left over last", () => {
    expect(splitTotal(240, 60)).toEqual([60, 60, 60, 60]);
    expect(splitTotal(240, 90)).toEqual([90, 90, 60]);
  });
  it("adds a leftover too short to sit down for to the last session", () => {
    expect(splitTotal(75, 60)).toEqual([75]);
    expect(splitTotal(60, 45)).toEqual([60]);
  });
  it("makes one session of a total shorter than a session", () => {
    expect(splitTotal(60, 120)).toEqual([60]);
  });
});

describe("planningDays", () => {
  it("runs from today to the day before it is due", () => {
    expect(planningDays(d("2026-10-05"), d("2026-10-08"))).toEqual(["2026-10-05", "2026-10-06", "2026-10-07"]);
  });
  it("is today when it is due today, and nothing once it was due", () => {
    expect(planningDays(d("2026-10-05"), d("2026-10-05"))).toEqual(["2026-10-05"]);
    expect(planningDays(d("2026-10-05"), d("2026-10-04"))).toEqual([]);
  });
  it("stops at six weeks", () => {
    expect(planningDays(d("2026-10-05"), d("2027-10-05"))).toHaveLength(42);
  });
});

describe("planSessions", () => {
  it("puts one on each day, in the part of the day asked for", () => {
    expect(words(plan())).toEqual(["10-05 13 60", "10-06 13 60", "10-07 13 60", "10-08 13 60"]);
    expect(words(plan({ part: "evening", lengths: [60] }))).toEqual(["10-05 17 60"]);
  });
  it("starts mornings at nine and leaves lunch for last", () => {
    expect(words(plan({ part: "morning", lengths: [60] }))).toEqual(["10-05 9 60"]);
    const most = [busy("2026-10-05T08:00", "2026-10-05T12:00"), busy("2026-10-05T13:00", "2026-10-05T22:00")];
    expect(words(plan({ lengths: [60], days: [d("2026-10-05")], busy: most }))).toEqual(["10-05 12 60"]);
  });
  it("spreads fewer sessions over more days", () => {
    expect(words(plan({ lengths: [60, 60] }))).toEqual(["10-05 13 60", "10-07 13 60"]);
  });
  it("never lands on something with a time, and looks outside that part of the day when it is full", () => {
    const day = [d("2026-10-05")];
    expect(words(plan({ lengths: [60], days: day, busy: [busy("2026-10-05T12:00", "2026-10-05T14:30")] }))).toEqual(["10-05 14.5 60"]);
    expect(words(plan({ lengths: [60], days: day, busy: [busy("2026-10-05T12:00", "2026-10-05T17:00")] }))).toEqual(["10-05 8 60"]);
  });
  it("leaves a break between two on one day", () => {
    expect(words(plan({ lengths: [60, 60], days: [d("2026-10-05")] }))).toEqual(["10-05 13 60", "10-05 14.25 60"]);
  });
  it("uses another day before doubling up, and passes over a day with no room", () => {
    const full = busy("2026-10-06T00:00", "2026-10-07T00:00");
    expect(words(plan({ lengths: [60, 60, 60], busy: [full] }))).toEqual(["10-05 13 60", "10-07 13 60", "10-08 13 60"]);
  });
  it("gives the first days the extra ones, never the last day before it is due", () => {
    expect(words(plan({ lengths: [60, 60, 60, 60, 60, 60] })).map((w) => w.slice(0, 5))).toEqual(["10-05", "10-05", "10-06", "10-06", "10-07", "10-08"]);
  });
  it("starts no earlier than now", () => {
    expect(words(plan({ lengths: [60], now: at("2026-10-05T14:10") }))).toEqual(["10-05 14.25 60"]);
  });
  it("leaves out what does not fit", () => {
    const rest = [busy("2026-10-05T08:00", "2026-10-05T20:30")];
    expect(words(plan({ days: [d("2026-10-05")], busy: rest }))).toEqual(["10-05 20.5 60"]);
  });
  it("keeps wall-clock times across a change of the clocks", () => {
    const got = plan({ timeZone: "America/New_York", days: [d("2026-10-31"), d("2026-11-01"), d("2026-11-02")], lengths: [60, 60, 60], now: at("2026-10-31T10:00") });
    expect(words(got)).toEqual(["10-31 13 60", "11-01 13 60", "11-02 13 60"]);
  });
});
