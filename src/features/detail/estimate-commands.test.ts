import { describe, expect, it } from "vitest";
import { parseItemKey } from "@/domain/item-key";
import { fakeRepo, makeItem } from "@/features/today/test-support";
import { loadDetail, setEstimate } from "./commands";

const LONDON = "Europe/London";
const NOW = new Date("2031-03-12T09:00:00Z");

describe("setEstimate", () => {
  it("sets and clears a task's estimate", async () => {
    const task = makeItem({ title: "Write the report" });
    const { repo } = fakeRepo([task]);
    expect(await setEstimate(repo, task.id, 90, LONDON)).toEqual({ ok: true });
    expect(task.estimateMinutes).toBe(90);
    expect(await setEstimate(repo, task.id, null, LONDON)).toEqual({ ok: true });
    expect(task.estimateMinutes).toBeNull();
  });

  it.each([0, 1441, 1.5, "30", undefined])("refuses %j", async (minutes) => {
    const task = makeItem();
    const { repo, calls } = fakeRepo([task]);
    expect(await setEstimate(repo, task.id, minutes, LONDON)).toEqual({ ok: false, error: "An estimate is from 1 minute to 24 hours." });
    expect(calls.update).toHaveLength(0);
  });

  it("refuses an event or a note, and an item that is not there", async () => {
    const event = makeItem({ type: "event" });
    const note = makeItem({ type: "note" });
    const { repo } = fakeRepo([event, note]);
    expect(await setEstimate(repo, event.id, 30, LONDON)).toMatchObject({ ok: false, error: "Only a task or checklist has an estimate." });
    expect(await setEstimate(repo, note.id, 30, LONDON)).toMatchObject({ ok: false });
    expect(await setEstimate(repo, "00000000-0000-4000-8000-00000000ffff", 30, LONDON)).toMatchObject({ ok: false, error: "That item is not here any more." });
  });

  it("saves nothing while the database has no estimate column", async () => {
    const task = makeItem();
    const fake = fakeRepo([task]);
    fake.schema.estimates = false;
    expect(await setEstimate(fake.repo, task.id, 30, LONDON)).toMatchObject({ ok: false });
    expect(fake.calls.update).toHaveLength(0);
  });
});

describe("loadDetail and the Estimate row", () => {
  it("offers an estimate on a task and a checklist, not on an event", async () => {
    const task = makeItem({ estimateMinutes: 45 });
    const list = makeItem({ type: "checklist" });
    const event = makeItem({ type: "event" });
    const { repo } = fakeRepo([task, list, event]);
    const view = (id: string) => loadDetail(repo, parseItemKey(id)!, NOW, LONDON, "24");
    expect((await view(task.id))?.estimate).toEqual({ minutes: 45 });
    expect((await view(list.id))?.estimate).toEqual({ minutes: null });
    expect((await view(event.id))?.estimate).toBeNull();
  });

  it("offers none while the database has no estimate column", async () => {
    const task = makeItem();
    const fake = fakeRepo([task]);
    fake.schema.estimates = false;
    expect((await loadDetail(fake.repo, parseItemKey(task.id)!, NOW, LONDON, "24"))?.estimate).toBeNull();
  });
});
