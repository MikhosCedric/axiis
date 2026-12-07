import { describe, expect, it } from "vitest";
import type { Area, AreaId, ItemId, LocalDate } from "@/domain/item";
import type { Goal, GoalId, GoalItem, GoalLink } from "@/domain/goal";
import { buildGoalRows, goalsSummary, groupItems, progressOf, progressShare, progressWords, targetWords } from "./model";

const today = "2026-12-07" as LocalDate;
const g = (n: number, extra: Partial<Goal> = {}): Goal => ({
  id: `g${n}` as GoalId,
  title: `Goal ${n}`,
  targetOn: null,
  areaId: null,
  completedAt: null,
  archivedAt: null,
  createdAt: new Date(2026, 0, n),
  ...extra,
});
const link = (goal: number, status: GoalLink["status"], repeats = false): GoalLink => ({ goalId: `g${goal}` as GoalId, itemId: `i${Math.random()}` as ItemId, status, repeats });

describe("progressOf", () => {
  it("counts done of all, leaves dropped items out and keeps a repeating one apart", () => {
    const p = progressOf([
      { status: "done", repeats: false },
      { status: "open", repeats: false },
      { status: "dropped", repeats: false },
      { status: "open", repeats: true },
    ]);
    expect(p).toEqual({ done: 1, total: 2, repeating: 1 });
  });
  it("reads an empty goal as nothing done", () => {
    expect(progressOf([])).toEqual({ done: 0, total: 0, repeating: 0 });
    expect(progressShare({ done: 0, total: 0, repeating: 0 })).toBe(0);
  });
});

describe("progressWords", () => {
  it("says it plainly and never counts anything as behind", () => {
    expect(progressWords({ done: 0, total: 0, repeating: 0 })).toBe("Nothing linked yet");
    expect(progressWords({ done: 7, total: 12, repeating: 0 })).toBe("7 of 12 done");
    expect(progressWords({ done: 0, total: 3, repeating: 0 })).toBe("0 of 3 done");
    expect(progressWords({ done: 3, total: 3, repeating: 0 })).toBe("All 3 done");
    expect(progressWords({ done: 1, total: 1, repeating: 0 })).toBe("The one item is done");
    expect(progressWords({ done: 1, total: 4, repeating: 2 })).toBe("1 of 4 done · 2 repeating");
    expect(progressWords({ done: 0, total: 0, repeating: 1 })).toBe("Nothing to finish yet · 1 repeating");
  });
});

describe("targetWords", () => {
  it("names the date, and is null with none", () => {
    expect(targetWords(null, today)).toBeNull();
    expect(targetWords("2026-12-20" as LocalDate, today)).toMatch(/^Aiming for .*20/);
  });
  it("never says late or overdue for a date in the past", () => {
    expect(targetWords("2026-01-02" as LocalDate, today)).not.toMatch(/late|overdue|behind|past/i);
  });
});

describe("buildGoalRows", () => {
  const areas: Area[] = [{ id: "a1" as AreaId, name: "Work", position: 0, color: "slate" }];
  it("counts each goal's links, puts open goals first and archived ones apart", () => {
    const data = buildGoalRows(
      [g(3, { areaId: "a1" as AreaId }), g(2, { completedAt: new Date() }), g(1, { archivedAt: new Date() }), g(0)],
      [link(3, "done"), link(3, "open"), link(2, "done"), link(1, "open")],
      areas,
      today,
    );
    expect(data.rows.map((r) => r.id)).toEqual(["g3", "g0", "g2"]);
    expect(data.rows[0]).toMatchObject({ area: "Work", areaColor: "slate", progress: { done: 1, total: 2 } });
    expect(data.rows[1].progress).toEqual({ done: 0, total: 0, repeating: 0 });
    expect(data.archived.map((r) => r.id)).toEqual(["g1"]);
  });
  it("forgets an area that is gone", () => {
    expect(buildGoalRows([g(1, { areaId: "gone" as AreaId })], [], areas, today).rows[0]).toMatchObject({ areaId: null, area: null });
  });
});

describe("groupItems", () => {
  const item = (status: GoalItem["status"], repeats = false): GoalItem => ({ id: "x" as ItemId, type: "task", title: "t", status, dueOn: null, areaId: null, repeats });
  it("splits open from done, drops dropped and keeps a repeating item under open", () => {
    const groups = groupItems([item("open"), item("done"), item("dropped"), item("done", true)]);
    expect(groups.open).toHaveLength(2);
    expect(groups.done).toHaveLength(1);
  });
});

describe("goalsSummary", () => {
  it("reads in plain words", () => {
    expect(goalsSummary({ rows: [] })).toBe("No goals yet");
    expect(goalsSummary(buildGoalRows([g(1)], [], [], today))).toBe("1 open");
    expect(goalsSummary(buildGoalRows([g(1), g(2, { completedAt: new Date() })], [], [], today))).toBe("1 open · 1 completed");
  });
});
