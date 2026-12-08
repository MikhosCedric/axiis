import { describe, expect, it } from "vitest";
import type { Area, AreaId, Item, ItemId, LocalDate } from "@/domain/item";
import type { Rule } from "@/domain/recurrence";
import { fakeRepo, makeItem } from "@/features/today/test-support";
import { addDays, instantAt } from "@/lib/dates";
import type { ItemsRepo } from "@/lib/items/repo";
import { loadYear } from "./load";

const d = (s: string) => s as LocalDate;
const NY = "America/New_York";
const NOW = new Date("2027-06-15T16:00:00Z");
const DAILY: Rule = { freq: "daily", interval: 1, end: { kind: "never" } };
const work: Area = { id: "a0000000-0000-4000-a000-000000000001" as AreaId, name: "Work", position: 0, color: null };
const home: Area = { id: "a0000000-0000-4000-a000-000000000002" as AreaId, name: "Home", position: 1, color: null };

/** Counts every read the year makes, by method. */
function counted(repo: ItemsRepo) {
  const reads: Record<string, number> = {};
  const wrapped = Object.fromEntries(
    Object.entries(repo).map(([name, fn]) => [
      name,
      (...args: unknown[]) => {
        reads[name] = (reads[name] ?? 0) + 1;
        return (fn as (...a: unknown[]) => unknown)(...args);
      },
    ]),
  ) as unknown as ItemsRepo;
  return { repo: wrapped, reads };
}

const id = (i: number) => `00000000-0000-4000-a000-${String(i).padStart(12, "0")}` as ItemId;

/** A busy year: three items a day for 300 days, and 50 daily series. */
function busyYear(): Item[] {
  const days = Array.from({ length: 300 }, (_, i) => addDays(d("2027-01-01"), i));
  const planned = days.flatMap((on, i) => [0, 1, 2].map((k) => makeItem({ id: id(i * 3 + k), title: `Item ${i}-${k}`, schedule: { kind: "day", on } })));
  const series = Array.from({ length: 50 }, (_, i) =>
    makeItem({
      id: id(10_000 + i),
      title: `Series ${i}`,
      schedule: { kind: "timed", start: instantAt(d("2026-11-01"), 8 * 60 + i, NY), end: instantAt(d("2026-11-01"), 9 * 60, NY) },
      recurrence: { kind: "series", rule: DAILY },
    }),
  );
  return [...planned, ...series];
}

describe("loadYear", () => {
  it("makes one bounded read of the year's items and one of its series and overrides, never one per day or month", async () => {
    const { repo, reads } = counted(fakeRepo(busyYear()).repo);
    const started = performance.now();
    const data = await loadYear(repo, 2027, NOW, NY);
    const took = performance.now() - started;
    expect(reads).toEqual({ listRange: 1, listSeries: 1, listOverrides: 1 });
    // 365 days of 50 daily series, plus what the capped read returned.
    expect(data.days.find((x) => x.date === "2027-12-31")?.count).toBe(50);
    expect(data.full).toBe(true);
    // A busy year stays fast: well under a second on any machine CI runs on.
    expect(took).toBeLessThan(1500);
  });

  it("narrows items, countdowns and goal targets by the filter, and tolerates every extra being absent", async () => {
    const items = [
      makeItem({ id: id(1), title: "Work thing", areaId: work.id, schedule: { kind: "day", on: d("2027-02-02") } }),
      makeItem({ id: id(2), title: "Home thing", areaId: home.id, schedule: { kind: "day", on: d("2027-02-02") } }),
    ];
    const extras = {
      term: null,
      countdowns: [
        { on: d("2027-03-01"), title: "Work exam", areaId: work.id as string },
        { on: d("2027-03-02"), title: "Home trip", areaId: home.id as string },
      ],
      goals: [{ on: d("2027-04-01"), title: "No area", areaId: null }],
    };
    const data = await loadYear(fakeRepo(items, [work, home]).repo, 2027, NOW, NY, { area: null, tag: null, hidden: [home.id] }, extras);
    const by = new Map(data.days.map((x) => [x.date, x]));
    expect(by.get(d("2027-02-02"))?.count).toBe(1);
    expect(by.get(d("2027-03-01"))?.countdowns).toEqual(["Work exam"]);
    expect(by.has(d("2027-03-02"))).toBe(false);
    expect(by.get(d("2027-04-01"))?.goals).toEqual(["No area"]);

    const bare = await loadYear(fakeRepo([]).repo, 2027, NOW, NY);
    expect(bare.days).toEqual([]);
    expect(bare.full).toBe(false);
    expect(bare.today).toBe("2027-06-15");
  });
});
