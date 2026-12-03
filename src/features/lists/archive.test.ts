import { describe, expect, it } from "vitest";
import type { LocalDate } from "@/domain/item";
import { fakeRepo, makeItem } from "@/features/today/test-support";
import type { Clock } from "@/lib/clock";
import { loadLists, setChecklistArchived } from "./commands";

const TZ = "UTC";
const clock: Clock = "24";

describe("setChecklistArchived", () => {
  it("takes a checklist off Lists into Archived, lines counted, and back", async () => {
    const list = makeItem({ type: "checklist", title: "Winter coats" });
    const fake = fakeRepo([list, makeItem({ title: "Wool scarf", parentId: list.id, status: "done" }), makeItem({ type: "checklist", title: "Groceries" })]);

    expect(await setChecklistArchived(fake.repo, list.id, true)).toEqual({ ok: true });
    let data = await loadLists(fake.repo, TZ, clock);
    expect(data.rows.map((r) => r.title)).toEqual(["Groceries"]);
    expect(data.archived).toEqual([{ id: list.id, title: "Winter coats", progress: { done: 1, total: 1 } }]);

    expect(await setChecklistArchived(fake.repo, list.id, false)).toEqual({ ok: true });
    data = await loadLists(fake.repo, TZ, clock);
    expect(data.rows.map((r) => r.title).sort()).toEqual(["Groceries", "Winter coats"]);
    expect(data.archived).toEqual([]);
  });

  it("leaves an archived checklist out of the day, the Inbox and Due", async () => {
    const on = "2099-05-20" as LocalDate;
    const planned = makeItem({ type: "checklist", title: "Planned", schedule: { kind: "day", on }, dueOn: on });
    const waiting = makeItem({ type: "checklist", title: "Waiting" });
    const fake = fakeRepo([planned, waiting]);
    await setChecklistArchived(fake.repo, planned.id, true);
    await setChecklistArchived(fake.repo, waiting.id, true);
    const day = await fake.repo.listForDay({ date: on, from: new Date(`${on}T00:00:00Z`), to: new Date(`${on}T23:59:59Z`) });
    expect([...day.scheduled, ...day.unscheduled]).toEqual([]);
    expect(await fake.repo.listInbox()).toEqual([]);
    expect(await fake.repo.countInbox()).toBe(0);
    expect(await fake.repo.listDue(new Date(0))).toEqual([]);
    // The detail panel still opens it.
    expect((await fake.repo.get(planned.id))?.title).toBe("Planned");
  });

  it("refuses what is not a top-level checklist, and a repeating one", async () => {
    const task = makeItem({ title: "A task" });
    const list = makeItem({ type: "checklist", title: "List" });
    const line = makeItem({ title: "Line", parentId: list.id });
    const series = makeItem({
      type: "checklist",
      title: "Weekly shop",
      schedule: { kind: "day", on: "2099-05-20" as LocalDate },
      recurrence: { kind: "series", rule: { freq: "weekly", interval: 1, byDay: ["MO"], end: { kind: "never" } } },
    });
    const fake = fakeRepo([task, list, line, series]);
    const missing = { ok: false, error: "That checklist is not here any more." };
    expect(await setChecklistArchived(fake.repo, task.id, true)).toEqual(missing);
    expect(await setChecklistArchived(fake.repo, line.id, true)).toEqual(missing);
    expect(await setChecklistArchived(fake.repo, "not-an-id", true)).toEqual(missing);
    expect(await setChecklistArchived(fake.repo, series.id, true)).toEqual({ ok: false, error: "A repeating checklist cannot be archived. Stop it repeating first." });
    expect(fake.archived.size).toBe(0);
  });

  it("offers no archive before migration 0020", async () => {
    const list = makeItem({ type: "checklist", title: "List" });
    const fake = fakeRepo([list]);
    fake.withoutArchive();
    expect((await loadLists(fake.repo, TZ, clock)).archived).toBeNull();
    expect(await setChecklistArchived(fake.repo, list.id, true)).toEqual({ ok: false, error: "Archiving is not ready yet. Try again later." });
  });
});
