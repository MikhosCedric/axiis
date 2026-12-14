import { describe, expect, it } from "vitest";
import type { ItemId, LocalDate } from "@/domain/item";
import { parseRule } from "@/domain/recurrence";
import type { FeedItem } from "@/features/feed/plan";
import { instantAt } from "@/lib/dates";
import { remindersFor } from "./due";

const LONDON = "Europe/London";
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}` as ItemId;
const at = (date: string, minutes: number, zone = LONDON) => instantAt(date as LocalDate, minutes, zone);

function timed(n: number, date: string, minutes: number, more: Partial<FeedItem> = {}): FeedItem {
  const start = at(date, minutes);
  return { id: id(n), title: `Item ${n}`, status: "open", schedule: { kind: "timed", start, end: new Date(start.getTime() + 3_600_000) }, rule: null, override: null, area: null, ...more };
}
const tell = (items: FeedItem[], now: Date, due: { title: string; dueOn: LocalDate }[] = [], timeZone = LONDON, clock: "12" | "24" = "24") =>
  remindersFor({ items, due }, { now, timeZone, clock });

describe("an item about to start", () => {
  it("is told from ten minutes before until it starts, and not before or after", () => {
    const items = [timed(1, "2026-12-15", 600)];
    expect(tell(items, at("2026-12-15", 589))).toEqual([]);
    expect(tell(items, at("2026-12-15", 590))).toEqual([
      { key: `start:${id(1)}@${at("2026-12-15", 600).getTime()}`, title: "Item 1", body: "Starts at 10:00.", url: `/today?item=${id(1)}`, seconds: 600 },
    ]);
    expect(tell(items, at("2026-12-15", 599))).toHaveLength(1);
    expect(tell(items, at("2026-12-15", 600))).toEqual([]);
  });

  it("is written on the device's clock and in its zone", () => {
    const [r] = tell([timed(1, "2026-12-15", 600)], at("2026-12-15", 595), [], "Asia/Manila", "12");
    expect(r.body.replace(/\s/g, " ")).toBe("Starts at 6:00 PM.");
  });

  it("is left out once done, and keeps a long or empty title readable", () => {
    const now = at("2026-12-15", 595);
    expect(tell([timed(1, "2026-12-15", 600, { status: "done" })], now)).toEqual([]);
    expect(tell([timed(1, "2026-12-15", 600, { title: "x".repeat(300) })], now)[0].title).toHaveLength(80);
    expect(tell([timed(1, "2026-12-15", 600, { title: "  " })], now)[0].title).toBe("Untitled");
  });

  it("gets a new key when it moves, so it is told again at the new time", () => {
    const now = at("2026-12-15", 595);
    expect(tell([timed(1, "2026-12-15", 600)], now)[0].key).not.toBe(tell([timed(1, "2026-12-15", 601)], now)[0].key);
  });
});

describe("a class that repeats", () => {
  const weekly = () => timed(1, "2026-10-06", 600, { title: "Biology", rule: parseRule("FREQ=WEEKLY") });

  it("is told each week at its wall-clock time, across a clock change", () => {
    // 6 October is in summer time, 15 December is not.
    const [r, ...rest] = tell([weekly()], at("2026-12-15", 595));
    expect(rest).toEqual([]);
    expect(r).toMatchObject({ title: "Biology", body: "Starts at 10:00.", url: `/today?item=${encodeURIComponent(`${id(1)}~2026-12-15`)}` });
    expect(tell([weekly()], at("2026-12-16", 595))).toEqual([]);
  });

  it("is not told on a skipped day, nor at its old time when moved", () => {
    const override = { seriesId: id(1), originalOn: "2026-12-15" as LocalDate };
    const skipped = timed(2, "2026-12-15", 600, { status: "dropped", override });
    expect(tell([weekly(), skipped], at("2026-12-15", 595))).toEqual([]);
    const moved = timed(2, "2026-12-15", 720, { title: "Biology, moved", override });
    expect(tell([weekly(), moved], at("2026-12-15", 595))).toEqual([]);
    expect(tell([weekly(), moved], at("2026-12-15", 715)).map((r) => r.title)).toEqual(["Biology, moved"]);
  });

  it("is told before midnight for a start just after it", () => {
    const late = timed(1, "2026-12-01", 5, { rule: parseRule("FREQ=DAILY") });
    expect(tell([late], at("2026-12-15", 1438))).toHaveLength(1);
  });
});

describe("what is due", () => {
  const due = [
    { title: "Essay", dueOn: "2026-12-15" as LocalDate },
    { title: "Quiz", dueOn: "2026-12-16" as LocalDate },
    { title: "Later", dueOn: "2026-12-17" as LocalDate },
    { title: "Before", dueOn: "2026-12-14" as LocalDate },
  ];

  it("is one message in the eight o'clock hour, for today and tomorrow only", () => {
    expect(tell([], at("2026-12-15", 479), due)).toEqual([]);
    expect(tell([], at("2026-12-15", 480), due)).toEqual([
      { key: "due:2026-12-15", title: "Due today and tomorrow", body: "Today: Essay\nTomorrow: Quiz", url: "/due", seconds: 43200 },
    ]);
    expect(tell([], at("2026-12-15", 539), due)).toHaveLength(1);
    expect(tell([], at("2026-12-15", 540), due)).toEqual([]);
  });

  it("names only the day that has something, and says nothing when neither has", () => {
    expect(tell([], at("2026-12-15", 480), [due[0]])[0].title).toBe("Due today");
    expect(tell([], at("2026-12-15", 480), [due[1]])[0].title).toBe("Due tomorrow");
    expect(tell([], at("2026-12-15", 480), [due[2], due[3]])).toEqual([]);
  });

  it("counts what does not fit", () => {
    const many = Array.from({ length: 7 }, (_, i) => ({ title: `T${i}`, dueOn: "2026-12-15" as LocalDate }));
    expect(tell([], at("2026-12-15", 480), many)[0].body).toBe("Today: T0, T1, T2, T3, T4 and 2 more");
  });

  it("goes by the device's own morning", () => {
    expect(tell([], at("2026-12-15", 480, "Asia/Manila"), due, "Asia/Manila")).toHaveLength(1);
    expect(tell([], at("2026-12-15", 480, "Asia/Manila"), due, LONDON)).toEqual([]);
  });
});
