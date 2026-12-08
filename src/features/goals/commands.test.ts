import { describe, expect, it } from "vitest";
import type { LocalDate } from "@/domain/item";
import { area, fakeRepo, makeItem } from "@/features/today/test-support";
import { fakeGoalsRepo } from "@/lib/goals/fake";
import { addStep, createGoal, currentGoal, deleteGoal, goalFor, linkToGoal, restoreGoal, loadGoalChoices, loadGoalPage, loadGoals, setGoalArchived, setGoalCompleted, unlinkFromGoal, updateGoal } from "./commands";

const TZ = "UTC";
const today = "2026-12-07" as LocalDate;
const now = new Date("2026-12-07T09:00:00Z");

function setup() {
  const work = area("Work");
  const items = fakeRepo([], [work]);
  const goals = fakeGoalsRepo({
    facts: (id) => { const item = items.items.find((i) => i.id === id); return item ? { item, archived: items.archived.has(id) } : null; },
    // Soft-deleted items are still stored; a purged one is gone.
    exists: (id) => items.items.some((i) => i.id === id) || items.trash.some((i) => i.id === id),
  });
  return { items, goals, work };
}

async function oneGoal(s: ReturnType<typeof setup>, title = "Finish thesis") {
  const made = await createGoal(s.goals.repo, s.items.repo, { title });
  if (!made.ok) throw new Error(made.error);
  return made.id;
}

describe("createGoal", () => {
  it("trims the title and keeps a target date and an area", async () => {
    const s = setup();
    const made = await createGoal(s.goals.repo, s.items.repo, { title: "  Run a 10k ", targetOn: "2027-03-01", areaId: s.work.id });
    expect(made.ok).toBe(true);
    expect(s.goals.rows[0]).toMatchObject({ title: "Run a 10k", targetOn: "2027-03-01", areaId: s.work.id, completedAt: null, archivedAt: null });
  });
  it("refuses an empty or long title, a bad date and an area that is not there", async () => {
    const s = setup();
    expect(await createGoal(s.goals.repo, s.items.repo, { title: "  " })).toMatchObject({ ok: false });
    expect(await createGoal(s.goals.repo, s.items.repo, { title: "x".repeat(121) })).toMatchObject({ ok: false });
    expect(await createGoal(s.goals.repo, s.items.repo, { title: "A", targetOn: "soon" })).toMatchObject({ ok: false, error: expect.stringMatching(/date/) });
    expect(await createGoal(s.goals.repo, s.items.repo, { title: "A", areaId: "00000000-0000-4000-8000-0000000000ff" })).toMatchObject({ ok: false, error: expect.stringMatching(/area/) });
    expect(s.goals.rows).toHaveLength(0);
  });
  it("says goals are not ready when the tables are missing", async () => {
    const items = fakeRepo();
    const goals = fakeGoalsRepo({ facts: () => null, missing: true });
    expect(await createGoal(goals.repo, items.repo, { title: "A" })).toEqual({ ok: false, error: "Goals are not ready on this account yet." });
    expect(await loadGoals(goals.repo, items.repo, today)).toBeNull();
    expect(await loadGoalChoices(goals.repo, items.repo)).toBeNull();
  });
});

describe("linking", () => {
  it("links items, counts them, and moves an item that was in another goal", async () => {
    const s = setup();
    const a = makeItem({ title: "Chapter 1" });
    const b = makeItem({ title: "Chapter 2", status: "done" });
    s.items.items.push(a, b);
    const g1 = await oneGoal(s, "Thesis");
    const g2 = await oneGoal(s, "Other");
    expect(await linkToGoal(s.goals.repo, s.items.repo, g1, [a.id, b.id], TZ)).toEqual({ ok: true });
    expect((await loadGoals(s.goals.repo, s.items.repo, today))!.rows.find((r) => r.id === g1)!.progress).toEqual({ done: 1, total: 2, repeating: 0 });
    // Twice changes nothing.
    await linkToGoal(s.goals.repo, s.items.repo, g1, [a.id], TZ);
    expect(s.goals.linked.size).toBe(2);
    // Linking to another goal moves it.
    await linkToGoal(s.goals.repo, s.items.repo, g2, [a.id], TZ);
    expect(await goalFor(s.goals.repo, s.items.repo, a.id, TZ)).toBe(g2);
    expect((await loadGoalPage(s.goals.repo, s.items.repo, g1, today))!.groups.done.map((i) => i.title)).toEqual(["Chapter 2"]);
  });

  it("unlinks without touching the item", async () => {
    const s = setup();
    const a = makeItem({ title: "Chapter 1" });
    s.items.items.push(a);
    const g = await oneGoal(s);
    await linkToGoal(s.goals.repo, s.items.repo, g, [a.id], TZ);
    expect(await unlinkFromGoal(s.goals.repo, s.items.repo, [a.id], TZ)).toEqual({ ok: true });
    expect(await goalFor(s.goals.repo, s.items.repo, a.id, TZ)).toBeNull();
    expect(s.items.items).toContain(a);
    // Unlinking again is fine.
    expect(await unlinkFromGoal(s.goals.repo, s.items.repo, [a.id], TZ)).toEqual({ ok: true });
  });

  it("leaves archived and deleted items out of the count, and counts them again once back", async () => {
    const s = setup();
    const a = makeItem({ title: "A", type: "checklist" });
    const b = makeItem({ title: "B" });
    s.items.items.push(a, b);
    const g = await oneGoal(s);
    await linkToGoal(s.goals.repo, s.items.repo, g, [a.id, b.id], TZ);
    const total = async () => (await loadGoals(s.goals.repo, s.items.repo, today))!.rows[0].progress.total;
    expect(await total()).toBe(2);
    await s.items.repo.setArchived(a.id, true);
    expect(await total()).toBe(1);
    await s.items.repo.setArchived(a.id, false);
    expect(await total()).toBe(2);
  });

  it("links a series, counts it apart, and refuses a subtask", async () => {
    const s = setup();
    const series = makeItem({ title: "Run", recurrence: { kind: "series", rule: { freq: "daily", interval: 1, until: null, count: null } as never } });
    const parent = makeItem({ title: "Pack", type: "checklist" });
    const line = makeItem({ title: "Socks", parentId: parent.id });
    s.items.items.push(series, parent, line);
    const g = await oneGoal(s);
    expect(await linkToGoal(s.goals.repo, s.items.repo, g, [series.id], TZ)).toEqual({ ok: true });
    expect(await linkToGoal(s.goals.repo, s.items.repo, g, [line.id], TZ)).toMatchObject({ ok: false, error: expect.stringMatching(/subtask/i) });
    expect((await loadGoals(s.goals.repo, s.items.repo, today))!.rows[0].progress).toEqual({ done: 0, total: 0, repeating: 1 });
  });

  it("refuses an item or goal that is not there", async () => {
    const s = setup();
    const g = await oneGoal(s);
    expect(await linkToGoal(s.goals.repo, s.items.repo, g, ["00000000-0000-4000-8000-0000000000ee"], TZ)).toMatchObject({ ok: false });
    expect(await linkToGoal(s.goals.repo, s.items.repo, "nope", ["x"], TZ)).toMatchObject({ ok: false });
  });
});

describe("a goal's life", () => {
  it("completes, reopens, archives and restores, keeping its links", async () => {
    const s = setup();
    const a = makeItem({ title: "A" });
    s.items.items.push(a);
    const g = await oneGoal(s);
    await linkToGoal(s.goals.repo, s.items.repo, g, [a.id], TZ);

    await setGoalCompleted(s.goals.repo, g, true, now);
    expect((await loadGoals(s.goals.repo, s.items.repo, today))!.rows[0].state).toBe("completed");
    expect(await loadGoalChoices(s.goals.repo, s.items.repo)).toEqual([]);
    await setGoalCompleted(s.goals.repo, g, false, now);
    expect((await loadGoals(s.goals.repo, s.items.repo, today))!.rows[0].state).toBe("open");

    await setGoalArchived(s.goals.repo, g, true, now);
    const archived = (await loadGoals(s.goals.repo, s.items.repo, today))!;
    expect(archived.rows).toHaveLength(0);
    expect(archived.archived[0]).toMatchObject({ id: g, progress: { total: 1 } });
    await setGoalArchived(s.goals.repo, g, false, now);
    expect((await loadGoals(s.goals.repo, s.items.repo, today))!.rows[0].progress.total).toBe(1);
  });

  it("renames, sets and clears a date, and refuses a missing goal", async () => {
    const s = setup();
    const g = await oneGoal(s);
    expect(await updateGoal(s.goals.repo, s.items.repo, g, { title: "Thesis", targetOn: "2027-01-31" })).toEqual({ ok: true });
    expect(s.goals.rows[0]).toMatchObject({ title: "Thesis", targetOn: "2027-01-31" });
    await updateGoal(s.goals.repo, s.items.repo, g, { targetOn: null });
    expect(s.goals.rows[0].targetOn).toBeNull();
    expect(s.goals.rows[0].title).toBe("Thesis");
    expect(await updateGoal(s.goals.repo, s.items.repo, "00000000-0000-4000-8000-0000000000ee", { title: "x" })).toMatchObject({ ok: false });
  });

  it("an empty goal reads as nothing linked", async () => {
    const s = setup();
    const g = await oneGoal(s);
    const page = await loadGoalPage(s.goals.repo, s.items.repo, g, today);
    expect(page!.goal.progress).toEqual({ done: 0, total: 0, repeating: 0 });
    expect(page!.groups).toEqual({ open: [], done: [] });
    expect(await loadGoalPage(s.goals.repo, s.items.repo, "nope", today)).toBeNull();
  });
});

describe("addStep", () => {
  it("captures a task as any capture does, and puts it in the goal", async () => {
    const s = setup();
    const g = await oneGoal(s);
    const made = await addStep(s.goals.repo, s.items.repo, g, "Draft the intro tomorrow", now, TZ);
    expect(made).toMatchObject({ ok: true, title: "Draft the intro" });
    expect(s.items.items.map((i) => i.title)).toContain("Draft the intro");
    expect((await loadGoalPage(s.goals.repo, s.items.repo, g, today))!.groups.open.map((i) => i.title)).toEqual(["Draft the intro"]);
  });
  it("adds nothing for an empty line or a goal that is gone", async () => {
    const s = setup();
    const g = await oneGoal(s);
    expect(await addStep(s.goals.repo, s.items.repo, g, "  ", now, TZ)).toMatchObject({ ok: false });
    expect(await addStep(s.goals.repo, s.items.repo, "00000000-0000-4000-8000-0000000000ee", "x", now, TZ)).toMatchObject({ ok: false });
    expect(s.items.items).toHaveLength(0);
  });
});

describe("deleteGoal and restoreGoal", () => {
  it("deletes the goal and its links, leaves the items, and Undo puts both back", async () => {
    const s = setup();
    const a = makeItem({ title: "Chapter 1" });
    const b = makeItem({ title: "Chapter 2", status: "done" });
    s.items.items.push(a, b);
    const g = await oneGoal(s);
    await updateGoal(s.goals.repo, s.items.repo, g, { targetOn: "2027-01-31", areaId: s.work.id });
    await setGoalCompleted(s.goals.repo, g, true, now);
    await linkToGoal(s.goals.repo, s.items.repo, g, [a.id, b.id], TZ);

    const gone = await deleteGoal(s.goals.repo, g);
    expect(gone).toMatchObject({ ok: true, deleted: { id: g, title: "Finish thesis", targetOn: "2027-01-31", areaId: s.work.id, completedAt: now.toISOString(), archivedAt: null } });
    if (!gone.ok) throw new Error(gone.error);
    expect(gone.deleted.itemIds.sort()).toEqual([a.id, b.id].sort());
    expect(s.goals.rows).toHaveLength(0);
    expect(s.goals.linked.size).toBe(0);
    expect(s.items.items.map((i) => i.title)).toEqual(["Chapter 1", "Chapter 2"]);

    // Through JSON, as it goes to the page and back.
    expect(await restoreGoal(s.goals.repo, s.items.repo, JSON.parse(JSON.stringify(gone.deleted)))).toEqual({ ok: true, id: g });
    const page = await loadGoalPage(s.goals.repo, s.items.repo, g, today);
    expect(page!.goal).toMatchObject({ title: "Finish thesis", state: "completed", targetOn: "2027-01-31", areaId: s.work.id });
    expect(page!.goal.progress).toEqual({ done: 1, total: 2, repeating: 0 });
    // Twice changes nothing.
    expect(await restoreGoal(s.goals.repo, s.items.repo, gone.deleted)).toEqual({ ok: true, id: g });
    expect(s.goals.rows).toHaveLength(1);
  });

  it("relinks every item still stored when one was purged from the Bin in between", async () => {
    const s = setup();
    const [a, b, c] = ["Chapter 1", "Chapter 2", "Chapter 3"].map((title) => makeItem({ title }));
    s.items.items.push(a, b, c);
    const g = await oneGoal(s);
    await linkToGoal(s.goals.repo, s.items.repo, g, [a.id, b.id, c.id], TZ);
    const gone = await deleteGoal(s.goals.repo, g);
    if (!gone.ok) throw new Error(gone.error);
    await s.items.repo.softDelete(b.id);
    s.items.trash.splice(s.items.trash.findIndex((i) => i.id === b.id), 1);
    expect(await restoreGoal(s.goals.repo, s.items.repo, gone.deleted)).toEqual({ ok: true, id: g });
    expect((await s.goals.repo.linkedIds(g)).sort()).toEqual([a.id, c.id].sort());
  });

  it("keeps a soft-deleted item in the goal on Undo, so restoring it from the Bin restores the link", async () => {
    const s = setup();
    const a = makeItem({ title: "Chapter 1" });
    s.items.items.push(a);
    const g = await oneGoal(s);
    await linkToGoal(s.goals.repo, s.items.repo, g, [a.id], TZ);
    const gone = await deleteGoal(s.goals.repo, g);
    if (!gone.ok) throw new Error(gone.error);
    await s.items.repo.softDelete(a.id);
    expect(await restoreGoal(s.goals.repo, s.items.repo, gone.deleted)).toEqual({ ok: true, id: g });
    expect(await s.goals.repo.linkedIds(g)).toEqual([a.id]);
  });

  it("leaves an item in the goal it was moved to since, and drops an area deleted meanwhile", async () => {
    const s = setup();
    const a = makeItem({ title: "Chapter 1" });
    s.items.items.push(a);
    const g = await oneGoal(s);
    const other = await oneGoal(s, "Other");
    await linkToGoal(s.goals.repo, s.items.repo, g, [a.id], TZ);
    const gone = await deleteGoal(s.goals.repo, g);
    if (!gone.ok) throw new Error(gone.error);
    await linkToGoal(s.goals.repo, s.items.repo, other, [a.id], TZ);
    expect(await restoreGoal(s.goals.repo, s.items.repo, { ...gone.deleted, areaId: "00000000-0000-4000-8000-0000000000ff" })).toEqual({ ok: true, id: g });
    expect(s.goals.rows.find((r) => r.id === g)!.areaId).toBeNull();
    expect(await goalFor(s.goals.repo, s.items.repo, a.id, TZ)).toBe(other);
  });

  it("refuses a goal that is not there, and says goals are not ready when the tables are missing", async () => {
    const s = setup();
    expect(await deleteGoal(s.goals.repo, "00000000-0000-4000-8000-0000000000ee")).toEqual({ ok: false, error: "That goal is not here any more." });
    expect(await deleteGoal(s.goals.repo, "nope")).toMatchObject({ ok: false });
    expect(await restoreGoal(s.goals.repo, s.items.repo, { id: "nope" })).toMatchObject({ ok: false });
    const missing = fakeGoalsRepo({ facts: () => null, missing: true });
    expect(await deleteGoal(missing.repo, "00000000-0000-4000-8000-0000000000ee")).toEqual({ ok: false, error: "Goals are not ready on this account yet." });
  });
});

describe("currentGoal", () => {
  it("names the goal an item is in, completed or archived ones included, and null for none or missing tables", async () => {
    const s = setup();
    const a = makeItem({ title: "Chapter 1" });
    s.items.items.push(a);
    expect(await currentGoal(s.goals.repo, s.items.repo, a.id, TZ)).toBeNull();
    const g = await oneGoal(s);
    await linkToGoal(s.goals.repo, s.items.repo, g, [a.id], TZ);
    await setGoalArchived(s.goals.repo, g, true, now);
    expect(await currentGoal(s.goals.repo, s.items.repo, a.id, TZ)).toEqual({ id: g, title: "Finish thesis" });
    const missing = fakeGoalsRepo({ facts: () => null, missing: true });
    expect(await currentGoal(missing.repo, s.items.repo, a.id, TZ)).toBeNull();
  });
});
