import { describe, expect, it } from "vitest";
import type { ItemId, LocalDate } from "@/domain/item";
import { occurrenceKey } from "@/domain/item-key";
import { memoryCountdownStore } from "@/features/countdowns/store";
import { area, fakeRepo, makeItem } from "@/features/today/test-support";
import { addClass, saveBreaks, saveTerm, updateClass } from "@/features/timetable/commands";
import { WORK_MAX } from "@/features/timetable/model";
import { CLASSES_BYTES_MAX, classesBytes } from "./model";
import { fakeTimetableRepo } from "@/lib/timetable/fake";
import { addClassStep, classFieldFor, linkToClass, loadClassPage, setExam, unlinkFromClass } from "./commands";
import { countdownPins } from "./pins";

const TZ = "Europe/London";
const work = area("Study");
// A Monday morning, before the first class of the week.
const NOW = new Date("2030-03-04T08:00:00Z");
const maths = { name: "Maths", days: ["MO", "WE"], start: 540, length: 60, room: "B12", areaId: work.id };
const history = { name: "History", days: ["TU"], start: 600, length: 90, room: "", areaId: null };

async function world() {
  const items = fakeRepo([], [work]);
  const tt = fakeTimetableRepo();
  await saveTerm(items.repo, tt.repo, { start: "2030-03-04", end: "2030-03-29" }, TZ);
  await addClass(items.repo, tt.repo, maths, TZ);
  await addClass(items.repo, tt.repo, history, TZ);
  const [mathsId, historyId] = tt.box.row!.classes.map((c) => c.id);
  const store = memoryCountdownStore(items.repo);
  const pins = countdownPins(store, items.repo, NOW, TZ);
  const task = async (title: string, over: Parameters<typeof makeItem>[0] = {}) => {
    const made = makeItem({ title, type: "task", ...over });
    items.items.push(made);
    return made;
  };
  const page = async (id = mathsId) => (await loadClassPage(items.repo, tt.repo, id, NOW, TZ))!;
  return { ...items, tt, store, pins, mathsId, historyId, task, page };
}

describe("linking coursework", () => {
  it("lists a linked task on the class page, and moving it to another class takes it off the first", async () => {
    const w = await world();
    const essay = await w.task("Essay");
    expect(await linkToClass(w.repo, w.tt.repo, essay.id, w.mathsId, TZ)).toEqual({ ok: true });
    expect((await w.page()).groups.open.map((r) => r.title)).toEqual(["Essay"]);
    expect(await linkToClass(w.repo, w.tt.repo, essay.id, w.historyId, TZ)).toEqual({ ok: true });
    expect((await w.page()).groups.open).toEqual([]);
    expect((await w.page(w.historyId)).groups.open.map((r) => r.title)).toEqual(["Essay"]);
  });

  it("links a repeating task as its series, from one time it happens", async () => {
    const w = await world();
    const reading = await w.task("Weekly reading", {
      schedule: { kind: "day", on: "2030-03-05" as LocalDate },
      recurrence: { kind: "series", rule: { freq: "weekly", interval: 1, byDay: [], end: { kind: "never" } } },
    });
    expect(await linkToClass(w.repo, w.tt.repo, occurrenceKey(reading.id, "2030-03-12" as LocalDate), w.mathsId, TZ)).toEqual({ ok: true });
    const open = (await w.page()).groups.open;
    expect(open.map((r) => [r.title, r.repeats])).toEqual([["Weekly reading", true]]);
  });

  it("refuses a subtask and an event", async () => {
    const w = await world();
    const parent = await w.task("Project");
    const child = await w.task("Part", { parentId: parent.id });
    const trip = await w.task("Trip", { type: "event" });
    expect(await linkToClass(w.repo, w.tt.repo, child.id, w.mathsId, TZ)).toEqual({ ok: false, error: "A subtask is part of its task. Link the task instead." });
    expect(await linkToClass(w.repo, w.tt.repo, trip.id, w.mathsId, TZ)).toEqual({ ok: false, error: "Only a task, checklist or note can be coursework." });
  });

  it("unlinks, leaving the item as it was", async () => {
    const w = await world();
    const essay = await w.task("Essay");
    await linkToClass(w.repo, w.tt.repo, essay.id, w.mathsId, TZ);
    expect(await unlinkFromClass(w.repo, w.tt.repo, essay.id, TZ)).toEqual({ ok: true });
    expect((await w.page()).groups.open).toEqual([]);
    expect(await w.repo.get(essay.id)).not.toBeNull();
  });

  it("keeps its coursework when the class is edited", async () => {
    const w = await world();
    const essay = await w.task("Essay");
    await linkToClass(w.repo, w.tt.repo, essay.id, w.mathsId, TZ);
    expect(await updateClass(w.repo, w.tt.repo, w.mathsId, { ...maths, room: "C3" }, TZ)).toEqual({ ok: true });
    await saveBreaks(w.repo, w.tt.repo, [{ from: "2030-03-11", to: "2030-03-15", name: "Reading week" }], TZ);
    expect((await w.page()).groups.open.map((r) => r.title)).toEqual(["Essay"]);
  });

  it("drops an item in the Bin from the page, and restoring it brings it back", async () => {
    const w = await world();
    const essay = await w.task("Essay");
    await linkToClass(w.repo, w.tt.repo, essay.id, w.mathsId, TZ);
    await w.repo.softDelete(essay.id);
    expect((await w.page()).groups.open).toEqual([]);
    await w.repo.restore(essay.id);
    expect((await w.page()).groups.open.map((r) => r.title)).toEqual(["Essay"]);
  });

  it("makes room in a full class from links whose items are gone for good, but not from ones in the Bin", async () => {
    const w = await world();
    const row = w.tt.box.row!;
    const binned = await w.task("Binned");
    await w.repo.softDelete(binned.id);
    const gone = Array.from({ length: WORK_MAX - 1 }, (_, i) => ({ id: `11111111-0000-4000-8000-${String(i).padStart(12, "0")}` as ItemId }));
    w.tt.box.row = { ...row, classes: row.classes.map((c) => (c.id === w.mathsId ? { ...c, work: [{ id: binned.id }, ...gone] } : c)) };
    const essay = await w.task("Essay");
    expect(await linkToClass(w.repo, w.tt.repo, essay.id, w.mathsId, TZ)).toEqual({ ok: true });
    const kept = w.tt.box.row!.classes.find((c) => c.id === w.mathsId)!.work!.map((l) => l.id);
    expect(kept).toEqual([binned.id, essay.id]);
  });
});

describe("the next step", () => {
  it("captures a task as the capture field does, files it in the class's area and links it", async () => {
    const w = await world();
    const result = await addClassStep(w.repo, w.tt.repo, w.mathsId, "Problem set 3 friday", NOW, TZ);
    expect(result).toMatchObject({ ok: true, title: "Problem set 3" });
    const made = await w.repo.get((result as { id: ItemId }).id);
    expect(made?.schedule).toEqual({ kind: "day", on: "2030-03-08" });
    expect(made?.areaId).toBe(work.id);
    expect((await w.page()).groups.open.map((r) => r.title)).toEqual(["Problem set 3"]);
  });

  it("refuses a class that is not there", async () => {
    const w = await world();
    expect(await addClassStep(w.repo, w.tt.repo, "00000000-0000-4000-8000-000000000000", "Read", NOW, TZ)).toEqual({ ok: false, error: "That class is not here any more." });
  });
});

describe("an exam", () => {
  it("pins the task as a countdown, and clearing the mark unpins it", async () => {
    const w = await world();
    const exam = await w.task("Midterm", { dueOn: "2030-03-20" as LocalDate });
    await linkToClass(w.repo, w.tt.repo, exam.id, w.mathsId, TZ);
    expect(await setExam(w.repo, w.tt.repo, w.pins, exam.id, true, TZ)).toEqual({ ok: true });
    expect(w.store.pins.has(exam.id)).toBe(true);
    expect((await w.page()).groups.open[0]?.exam).toBe(true);
    expect(await setExam(w.repo, w.tt.repo, w.pins, exam.id, false, TZ)).toEqual({ ok: true });
    expect(w.store.pins.has(exam.id)).toBe(false);
    expect((await w.page()).groups.open[0]?.exam).toBe(false);
  });

  it("is refused, changing nothing, when there is no date to count down to", async () => {
    const w = await world();
    const exam = await w.task("Final");
    await linkToClass(w.repo, w.tt.repo, exam.id, w.mathsId, TZ);
    const result = await setExam(w.repo, w.tt.repo, w.pins, exam.id, true, TZ);
    expect(result).toEqual({ ok: false, error: "Give it a date first, then pin it as a countdown." });
    expect((await w.page()).groups.open[0]?.exam).toBe(false);
  });

  it("needs the task linked first, and is never a note", async () => {
    const w = await world();
    const exam = await w.task("Quiz", { dueOn: "2030-03-20" as LocalDate });
    expect(await setExam(w.repo, w.tt.repo, w.pins, exam.id, true, TZ)).toEqual({ ok: false, error: "Link it to a class first." });
    const note = await w.task("Notes", { type: "note" });
    await linkToClass(w.repo, w.tt.repo, note.id, w.mathsId, TZ);
    expect(await setExam(w.repo, w.tt.repo, w.pins, note.id, true, TZ)).toEqual({ ok: false, error: "Only a one-off task or checklist can be an exam." });
  });

  it("keeps its mark when moved to another class", async () => {
    const w = await world();
    const exam = await w.task("Midterm", { dueOn: "2030-03-20" as LocalDate });
    await linkToClass(w.repo, w.tt.repo, exam.id, w.mathsId, TZ);
    await setExam(w.repo, w.tt.repo, w.pins, exam.id, true, TZ);
    await linkToClass(w.repo, w.tt.repo, exam.id, w.historyId, TZ);
    expect((await w.page(w.historyId)).groups.open[0]?.exam).toBe(true);
  });
});

describe("the class page", () => {
  it("says when it next meets, passing over a break", async () => {
    const w = await world();
    await saveBreaks(w.repo, w.tt.repo, [{ from: "2030-03-04", to: "2030-03-10", name: "Late start" }], TZ);
    const page = await w.page();
    expect(page.cls.name).toBe("Maths");
    expect(page.area?.name).toBe("Study");
    // Monday 11 March 09:00 in London is 09:00 UTC (summer time starts on 31 March).
    expect(page.next?.start.toISOString()).toBe("2030-03-11T09:00:00.000Z");
  });

  it("is null for an id that is not a class", async () => {
    const w = await world();
    const essay = await w.task("Essay");
    expect(await loadClassPage(w.repo, w.tt.repo, essay.id, NOW, TZ)).toBeNull();
    expect(await loadClassPage(w.repo, w.tt.repo, "nope", NOW, TZ)).toBeNull();
  });
});

describe("the detail panel's class row", () => {
  it("offers the classes for a task, links back for a class, and is absent for an event", async () => {
    const w = await world();
    const essay = await w.task("Essay");
    const trip = await w.task("Trip", { type: "event" });
    const field = await classFieldFor(w.repo, w.tt.repo, essay.id, TZ);
    expect(field).toMatchObject({ kind: "work", current: null, canExam: true });
    expect(field?.kind === "work" && field.choices.map((c) => c.name)).toEqual(["Maths", "History"]);
    expect(await classFieldFor(w.repo, w.tt.repo, occurrenceKey(w.mathsId as ItemId, "2030-03-06" as LocalDate), TZ)).toEqual({ kind: "class", classId: w.mathsId });
    expect(await classFieldFor(w.repo, w.tt.repo, trip.id, TZ)).toBeNull();
  });

  it("is absent with no timetable", async () => {
    const items = fakeRepo([], [work]);
    const essay = makeItem({ title: "Essay" });
    items.items.push(essay);
    expect(await classFieldFor(items.repo, fakeTimetableRepo().repo, essay.id, TZ)).toBeNull();
  });
});

describe("writes that overlap", () => {
  it("keeps a link made while a class is being edited", async () => {
    const w = await world();
    const essay = await w.task("Essay");
    const [edited, linked] = await Promise.all([
      updateClass(w.repo, w.tt.repo, w.mathsId, { ...maths, room: "C3" }, TZ),
      linkToClass(w.repo, w.tt.repo, essay.id, w.mathsId, TZ),
    ]);
    expect([edited, linked]).toEqual([{ ok: true }, { ok: true }]);
    const after = w.tt.box.row!.classes.find((c) => c.id === w.mathsId)!;
    expect(after.room).toBe("C3");
    expect(after.work?.map((l) => l.id)).toEqual([essay.id]);
  });

  it("keeps a link made while a class is being added", async () => {
    const w = await world();
    const essay = await w.task("Essay");
    const art = { name: "Art", days: ["TH"], start: 780, length: 60, room: "", areaId: null };
    const [added, linked] = await Promise.all([addClass(w.repo, w.tt.repo, art, TZ), linkToClass(w.repo, w.tt.repo, essay.id, w.historyId, TZ)]);
    expect([added, linked]).toEqual([{ ok: true }, { ok: true }]);
    expect(w.tt.box.row!.classes).toHaveLength(3);
    expect(w.tt.box.row!.classes.find((c) => c.id === w.historyId)!.work?.map((l) => l.id)).toEqual([essay.id]);
  });
});

describe("the size the database stores", () => {
  /** Fills Maths with links until the class list is within `room` bytes of what migration 0023 takes. */
  function fill(w: Awaited<ReturnType<typeof world>>, room: number) {
    const row = w.tt.box.row!;
    const work: { id: ItemId }[] = [];
    const classes = () => row.classes.map((c) => (c.id === w.mathsId ? { ...c, work } : c));
    while (classesBytes(classes()) < CLASSES_BYTES_MAX - room) work.push({ id: crypto.randomUUID() as ItemId });
    work.pop();
    w.tt.box.row = { ...row, classes: classes() };
  }

  const liveEvents = async (w: Awaited<ReturnType<typeof world>>) => (await w.repo.listSeries()).length;

  it("refuses a class the list has no room for, before making its event", async () => {
    const w = await world();
    fill(w, 60);
    const events = await liveEvents(w);
    const art = { name: "Art", days: ["TH"], start: 780, length: 60, room: "A room with a long name here", areaId: null };
    const result = await addClass(w.repo, w.tt.repo, art, TZ);
    expect(result.ok).toBe(false);
    expect(await liveEvents(w)).toBe(events);
    expect(w.tt.box.row!.classes).toHaveLength(2);
  });

  it("refuses a longer room the list has no room for, before changing the class", async () => {
    const w = await world();
    fill(w, 20);
    const before = (await w.repo.get(w.mathsId as ItemId))!.title;
    const result = await updateClass(w.repo, w.tt.repo, w.mathsId, { ...maths, name: "Further maths", room: "The long lecture theatre, east" }, TZ);
    expect(result.ok).toBe(false);
    expect((await w.repo.get(w.mathsId as ItemId))!.title).toBe(before);
    expect(classesBytes(w.tt.box.row!.classes)).toBeLessThanOrEqual(CLASSES_BYTES_MAX);
  });
});
