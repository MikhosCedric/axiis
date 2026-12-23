import { describe, expect, it } from "vitest";
import type { LocalDate } from "@/domain/item";
import { occurrenceKey } from "@/domain/item-key";
import type { Rule } from "@/domain/recurrence";
import { deleteItem } from "@/features/detail/commands";
import { area, fakeRepo, makeItem } from "@/features/today/test-support";
import { duplicateItem, itemsText, placeFree, restoreItems, setDues, tagChoices } from "./commands";

const TZ = "UTC";
const d = (s: string) => s as LocalDate;
const daily: Rule = { freq: "daily", interval: 1, end: { kind: "never" } };

describe("placeFree", () => {
  const DAY = d("2026-11-02");
  const at = (h: number, m = 0) => new Date(Date.UTC(2026, 10, 2, h, m));
  const timed = (from: Date, to: Date, over = {}) => makeItem({ schedule: { kind: "timed", start: from, end: to }, ...over });
  const task = (over = {}) => makeItem({ schedule: { kind: "day", on: DAY }, ...over });
  const morning = at(6);

  it("takes the first gap its estimate fits in, and keeps that length", async () => {
    const item = task({ estimateMinutes: 60 });
    const fake = fakeRepo([item, timed(at(8), at(9)), timed(at(9, 30), at(11))]);
    expect(await placeFree(fake.repo, item.id, morning, TZ)).toEqual({ ok: true, start: 11 * 60 });
    expect(fake.items[0].schedule).toEqual({ kind: "timed", start: at(11), end: at(12) });
  });

  it("starts at the next quarter hour today, and at 08:00 on a later day", async () => {
    const item = task();
    expect(await placeFree(fakeRepo([item]).repo, item.id, at(13, 5), TZ)).toEqual({ ok: true, start: 13 * 60 + 15 });
    expect(await placeFree(fakeRepo([item]).repo, item.id, new Date("2026-11-01T13:05:00Z"), TZ)).toEqual({ ok: true, start: 8 * 60 });
  });

  it("works around something that repeats, and not around the item itself", async () => {
    const standup = timed(new Date("2026-10-05T08:00:00Z"), new Date("2026-10-05T08:30:00Z"), { recurrence: { kind: "series", rule: daily } });
    const item = timed(at(8, 30), at(9, 30));
    expect(await placeFree(fakeRepo([standup, item]).repo, item.id, morning, TZ)).toEqual({ ok: true, start: 8 * 60 + 30 });
  });

  it("says so and writes nothing when the day is full, has passed, or there is no day", async () => {
    const item = task();
    const full = fakeRepo([item, timed(at(8), at(22))]);
    expect(await placeFree(full.repo, item.id, morning, TZ)).toMatchObject({ ok: false, error: "Nothing that long is free for the rest of today." });
    expect(full.items[0].schedule).toEqual({ kind: "day", on: DAY });
    expect((await placeFree(fakeRepo([item]).repo, item.id, new Date("2026-11-03T09:00:00Z"), TZ)).ok).toBe(false);
    const loose = makeItem();
    expect((await placeFree(fakeRepo([loose]).repo, loose.id, morning, TZ)).ok).toBe(false);
    expect((await placeFree(fakeRepo([]).repo, "nope", morning, TZ)).ok).toBe(false);
  });
});

describe("restoreItems", () => {
  it("brings back what a delete took, subtasks and all, as it was", async () => {
    const parent = makeItem({ title: "Pack", type: "checklist", schedule: { kind: "day", on: d("2026-11-02") } });
    const line = makeItem({ title: "Passport", parentId: parent.id });
    const fake = fakeRepo([parent, line]);
    const done = await deleteItem(fake.repo, parent.id, TZ);
    if (!done.ok) throw new Error(done.error);
    expect(fake.items).toEqual([]);

    expect(await restoreItems(fake.repo, done.deleted)).toEqual({ ok: true });
    expect(fake.items.map((i) => i.id)).toEqual([parent.id, line.id]);
    expect(fake.items[0]).toMatchObject({ title: "Pack", schedule: { kind: "day", on: "2026-11-02" } });
  });

  it("changes nothing the second time", async () => {
    const item = makeItem();
    const fake = fakeRepo([item]);
    await fake.repo.softDelete(item.id);
    await restoreItems(fake.repo, [item.id]);
    expect(await restoreItems(fake.repo, [item.id])).toEqual({ ok: true });
    expect(fake.items).toHaveLength(1);
  });

  it("brings back a series deleted every time, with the occurrence it was deleted from", async () => {
    const series = makeItem({ schedule: { kind: "day", on: d("2026-10-05") }, recurrence: { kind: "series", rule: daily } });
    const fake = fakeRepo([series]);
    const key = occurrenceKey(series.id, d("2026-10-07"));
    const done = await deleteItem(fake.repo, key, TZ, "all");
    if (!done.ok) throw new Error(done.error);
    expect(await restoreItems(fake.repo, done.deleted)).toEqual({ ok: true });
    expect(fake.items.map((i) => i.id)).toEqual([series.id]);
  });

  it("refuses anything but a list of ids, and writes nothing", async () => {
    const fake = fakeRepo([]);
    for (const bad of [[], "x", ["not-an-id"], null]) expect((await restoreItems(fake.repo, bad)).ok).toBe(false);
  });

  it("says so when the save fails", async () => {
    const fake = fakeRepo([]);
    fake.repo.restore = async () => {
      throw new Error("network");
    };
    expect(await restoreItems(fake.repo, [makeItem().id])).toEqual({ ok: false, error: "That change did not save. Try again." });
  });
});

describe("duplicateItem", () => {
  it("copies a one-off with its area, day, due date, body, tags and open subtasks", async () => {
    const work = area("Work");
    const item = makeItem({
      title: "Pack",
      type: "checklist",
      areaId: work.id,
      body: { type: "doc" },
      dueOn: d("2026-11-04"),
      schedule: { kind: "day", on: d("2026-11-02") },
    });
    const line = makeItem({ title: "Passport", parentId: item.id, status: "done" });
    const fake = fakeRepo([item, line], [work]);
    fake.tag(item.id, "travel");

    const result = await duplicateItem(fake.repo, item.id, TZ);
    if (!result.ok) throw new Error(result.error);
    const copy = fake.items.find((i) => i.id === result.id)!;
    expect(copy).toMatchObject({
      title: "Pack",
      type: "checklist",
      areaId: work.id,
      body: { type: "doc" },
      dueOn: "2026-11-04",
      schedule: { kind: "day", on: "2026-11-02" },
      recurrence: { kind: "none" },
      status: "open",
    });
    expect(fake.items.filter((i) => i.parentId === copy.id)).toEqual([expect.objectContaining({ title: "Passport", status: "open" })]);
    expect((await fake.repo.tagsForItems([copy.id]))[copy.id]?.map((t) => t.name)).toEqual(["travel"]);
    expect(item.title).toBe("Pack");
  });

  it("copies one time a series happens as a one-off on that day, storing nothing for the series", async () => {
    const series = makeItem({
      title: "Standup",
      schedule: { kind: "timed", start: new Date("2026-10-05T09:00:00Z"), end: new Date("2026-10-05T09:15:00Z") },
      recurrence: { kind: "series", rule: daily },
    });
    const fake = fakeRepo([series]);
    fake.tag(series.id, "team");

    const result = await duplicateItem(fake.repo, occurrenceKey(series.id, d("2026-10-07")), TZ);
    if (!result.ok) throw new Error(result.error);
    expect(fake.items.filter((i) => i.recurrence.kind === "override")).toEqual([]);
    const copy = fake.items.find((i) => i.id === result.id)!;
    expect(copy).toMatchObject({
      title: "Standup",
      recurrence: { kind: "none" },
      schedule: { kind: "timed", start: new Date("2026-10-07T09:00:00Z"), end: new Date("2026-10-07T09:15:00Z") },
    });
    expect((await fake.repo.tagsForItems([copy.id]))[copy.id]?.map((t) => t.name)).toEqual(["team"]);
  });

  it("keeps a subtask's copy under the same parent", async () => {
    const parent = makeItem();
    const child = makeItem({ title: "Call", parentId: parent.id });
    const fake = fakeRepo([parent, child]);
    const result = await duplicateItem(fake.repo, child.id, TZ);
    if (!result.ok) throw new Error(result.error);
    expect(fake.items.find((i) => i.id === result.id)?.parentId).toBe(parent.id);
  });

  it("refuses a key that names nothing, and writes nothing", async () => {
    const fake = fakeRepo([]);
    expect((await duplicateItem(fake.repo, "nope", TZ)).ok).toBe(false);
    expect((await duplicateItem(fake.repo, makeItem().id, TZ)).ok).toBe(false);
    expect(fake.calls.create).toEqual([]);
  });
});

describe("tagChoices", () => {
  it("lists the item's tags, and every tag most used first", async () => {
    const a = makeItem();
    const b = makeItem();
    const fake = fakeRepo([a, b]);
    fake.tag(a.id, "home", "errands");
    fake.tag(b.id, "errands");
    expect(await tagChoices(fake.repo, b.id, TZ)).toMatchObject({ on: ["errands"], known: ["errands", "home"] });
  });

  it("gives one time a series happens the series' tags", async () => {
    const series = makeItem({ schedule: { kind: "day", on: d("2026-10-05") }, recurrence: { kind: "series", rule: daily } });
    const fake = fakeRepo([series]);
    fake.tag(series.id, "team");
    expect((await tagChoices(fake.repo, occurrenceKey(series.id, d("2026-10-07")), TZ))?.on).toEqual(["team"]);
    expect(await tagChoices(fake.repo, "nope", TZ)).toBeNull();
  });
});

describe("itemsText", () => {
  const now = new Date("2026-10-06T09:00:00Z");

  it("copies items in the order given, with their lines and due date, leaving dropped lines out", async () => {
    const list = makeItem({ title: "Pack", type: "checklist", dueOn: d("2026-10-08") });
    const lines = [
      makeItem({ title: "Passport", parentId: list.id, position: 0, status: "done" }),
      makeItem({ title: "Old line", parentId: list.id, position: 1, status: "dropped" }),
      makeItem({ title: "Adapter", parentId: list.id, position: 2 }),
    ];
    const other = makeItem({ title: "Call the plumber", status: "done" });
    const fake = fakeRepo([list, ...lines, other]);
    expect(await itemsText(fake.repo, [other.id, list.id], TZ, now)).toEqual({
      ok: true,
      count: 2,
      text: "- [x] Call the plumber\n- [ ] Pack (due Thursday 8 October)\n  - [x] Passport\n  - [ ] Adapter",
    });
  });

  it("copies one time a series happens without storing it, and leaves out keys that name nothing", async () => {
    const series = makeItem({ title: "Standup", schedule: { kind: "day", on: d("2026-10-05") }, recurrence: { kind: "series", rule: daily } });
    const fake = fakeRepo([series]);
    const result = await itemsText(fake.repo, [occurrenceKey(series.id, d("2026-10-07")), "00000000-0000-4000-8000-000000000999"], TZ, now);
    expect(result).toEqual({ ok: true, count: 1, text: "- [ ] Standup" });
    expect(fake.items).toHaveLength(1);
  });

  it("says so when nothing is left to copy", async () => {
    const fake = fakeRepo([]);
    expect((await itemsText(fake.repo, ["00000000-0000-4000-8000-000000000999"], TZ, now)).ok).toBe(false);
    expect((await itemsText(fake.repo, [], TZ, now)).ok).toBe(false);
    expect((await itemsText(fake.repo, "nope", TZ, now)).ok).toBe(false);
  });
});

describe("setDues", () => {
  it("sets many due dates, gives back the old ones, and skips what cannot hold one", async () => {
    const a = makeItem({ title: "A", dueOn: d("2026-10-01") });
    const b = makeItem({ title: "B", type: "checklist" });
    const event = makeItem({ title: "Sync", type: "event" });
    const series = makeItem({ title: "Standup", schedule: { kind: "day", on: d("2026-10-05") }, recurrence: { kind: "series", rule: daily } });
    const fake = fakeRepo([a, b, event, series]);
    const result = await setDues(fake.repo, [a, b, event, series].map((i) => ({ id: i.id, on: "2026-10-09" })));
    expect(result).toEqual({ ok: true, skipped: 2, before: [{ id: a.id, on: "2026-10-01" }, { id: b.id, on: null }] });
    expect(fake.items.map((i) => i.dueOn)).toEqual(["2026-10-09", "2026-10-09", null, null]);

    if (!result.ok) throw new Error(result.error);
    expect((await setDues(fake.repo, result.before)).ok).toBe(true);
    expect(fake.items.map((i) => i.dueOn)).toEqual(["2026-10-01", null, null, null]);
  });

  it("clears with null, and refuses a date no calendar has", async () => {
    const a = makeItem({ dueOn: d("2026-10-01") });
    const fake = fakeRepo([a]);
    expect(await setDues(fake.repo, [{ id: a.id, on: null }])).toEqual({ ok: true, skipped: 0, before: [{ id: a.id, on: "2026-10-01" }] });
    expect(fake.items[0].dueOn).toBeNull();
    expect((await setDues(fake.repo, [{ id: a.id, on: "2026-02-30" }])).ok).toBe(false);
    expect((await setDues(fake.repo, [])).ok).toBe(false);
  });
});
