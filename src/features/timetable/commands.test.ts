import { describe, expect, it } from "vitest";
import type { LocalDate } from "@/domain/item";
import { occurrenceKey } from "@/domain/item-key";
import { deleteItem } from "@/features/detail/commands";
import { area, fakeRepo } from "@/features/today/test-support";
import { loadOccurrences } from "@/lib/items/occurrences";
import { fakeTimetableRepo } from "@/lib/timetable/fake";
import { TimetableMissingError } from "@/lib/timetable/repo";
import { formatInTimeZone } from "./test-clock";
import { addClass, loadTimetable, removeClass, saveBreaks, saveTerm, suggestedTerm, updateClass } from "./commands";

const d = (s: string) => s as LocalDate;
const TZ = "Europe/London";
const work = area("Work");

function world() {
  const items = fakeRepo([], [work]);
  const tt = fakeTimetableRepo();
  const shown = async (from: string, to: string) =>
    (await loadOccurrences(items.repo, { from: new Date("2000-01-01"), to: new Date("2100-01-01"), fromDate: d(from), toDate: d(to) }, TZ)).occurrences
      .filter((o) => o.status === "open")
      .map((o) => `${o.title} ${o.recurrence.originalOn} ${o.schedule.kind === "timed" ? formatInTimeZone(o.schedule.start, TZ) : ""}`);
  return { ...items, tt, shown };
}

const maths = { name: "Maths", days: ["MO", "WE"], start: 540, length: 60, room: "B12", areaId: null };

describe("the term", () => {
  it("is set once, and classes need it", async () => {
    const w = world();
    expect(await addClass(w.repo, w.tt.repo, maths, TZ)).toEqual({ ok: false, error: "Set the term first, then add classes." });
    expect(await saveTerm(w.repo, w.tt.repo, { start: "2026-09-07", end: "2026-12-18" }, TZ)).toEqual({ ok: true });
    expect(await loadTimetable(w.repo, w.tt.repo, TZ)).toEqual({ term: { start: "2026-09-07", end: "2026-12-18" }, breaks: [], classes: [] });
  });

  it("refuses a term that ends first", async () => {
    const w = world();
    const result = await saveTerm(w.repo, w.tt.repo, { start: "2026-12-18", end: "2026-09-07" }, TZ);
    expect(result).toEqual({ ok: false, error: "The term ends before it starts." });
    expect(w.tt.box.saves).toBe(0);
  });

  it("suggests the next Monday", () => {
    expect(suggestedTerm(d("2026-12-07"))).toEqual({ start: "2026-12-07", end: "2027-02-26" });
    expect(suggestedTerm(d("2026-12-08")).start).toBe("2026-12-14");
  });
});

describe("a class", () => {
  it("fills the calendar from the term's first matching day to its last, at the same wall-clock time across the clocks changing", async () => {
    const w = world();
    await saveTerm(w.repo, w.tt.repo, { start: "2026-10-19", end: "2026-11-04" }, TZ);
    expect(await addClass(w.repo, w.tt.repo, { ...maths, days: ["MO", "SU"] }, TZ)).toEqual({ ok: true });
    // Summer time ends on Sunday 25 October 2026.
    expect(await w.shown("2026-10-01", "2026-12-31")).toEqual([
      "Maths · B12 2026-10-19 09:00",
      "Maths · B12 2026-10-25 09:00",
      "Maths · B12 2026-10-26 09:00",
      "Maths · B12 2026-11-01 09:00",
      "Maths · B12 2026-11-02 09:00",
    ]);
  });

  it("stops at the term's last day", async () => {
    const w = world();
    await saveTerm(w.repo, w.tt.repo, { start: "2026-12-14", end: "2027-01-06" }, TZ);
    await addClass(w.repo, w.tt.repo, { ...maths, room: "" }, TZ);
    const days = (await w.shown("2026-12-01", "2027-03-01")).map((s) => s.split(" ")[1]);
    expect(days).toEqual(["2026-12-14", "2026-12-16", "2026-12-21", "2026-12-23", "2026-12-28", "2026-12-30", "2027-01-04", "2027-01-06"]);
  });

  it("can sit just before midnight and run past it", async () => {
    const w = world();
    await saveTerm(w.repo, w.tt.repo, { start: "2026-12-28", end: "2027-01-03" }, TZ);
    await addClass(w.repo, w.tt.repo, { ...maths, name: "Night lab", days: ["FR"], start: 23 * 60 + 30, length: 60, room: "" }, TZ);
    expect(await w.shown("2026-12-28", "2027-01-04")).toEqual(["Night lab 2027-01-01 23:30"]);
    const [c] = (await loadTimetable(w.repo, w.tt.repo, TZ))!.classes;
    expect({ start: c.start, length: c.length }).toEqual({ start: 1410, length: 60 });
  });

  it("is stored as one repeating event, with no second store of occurrences", async () => {
    const w = world();
    await saveTerm(w.repo, w.tt.repo, { start: "2026-09-07", end: "2026-12-18" }, TZ);
    await addClass(w.repo, w.tt.repo, { ...maths, areaId: work.id }, TZ);
    expect(w.items).toHaveLength(1);
    expect(w.items[0]).toMatchObject({ type: "event", title: "Maths · B12", areaId: work.id, recurrence: { kind: "series" } });
  });

  it("refuses what it cannot make", async () => {
    const w = world();
    await saveTerm(w.repo, w.tt.repo, { start: "2026-09-07", end: "2026-09-09" }, TZ);
    expect(await addClass(w.repo, w.tt.repo, { ...maths, days: [] }, TZ)).toEqual({ ok: false, error: "Pick at least one weekday." });
    expect(await addClass(w.repo, w.tt.repo, { ...maths, days: ["SA"] }, TZ)).toEqual({ ok: false, error: "None of those weekdays falls inside the term." });
    expect(await addClass(w.repo, w.tt.repo, { nope: 1 }, TZ)).toMatchObject({ ok: false });
    expect(w.items).toHaveLength(0);
  });

  it("changes every day at once when edited, and keeps the existing this-one edits", async () => {
    const w = world();
    await saveTerm(w.repo, w.tt.repo, { start: "2026-09-07", end: "2026-09-18" }, TZ);
    await addClass(w.repo, w.tt.repo, maths, TZ);
    const id = w.items[0].id;
    // The existing per-day skip still works on a class.
    await deleteItem(w.repo, occurrenceKey(id, d("2026-09-09")), TZ, "one");
    expect(await updateClass(w.repo, w.tt.repo, id, { ...maths, name: "Algebra", days: ["TU"], start: 600, room: "C3" }, TZ)).toEqual({ ok: true });
    expect(await w.shown("2026-09-01", "2026-10-01")).toEqual(["Algebra · C3 2026-09-08 10:00", "Algebra · C3 2026-09-15 10:00"]);
    expect((await loadTimetable(w.repo, w.tt.repo, TZ))!.classes[0]).toMatchObject({ name: "Algebra", room: "C3", days: ["TU"], start: 600 });
  });

  it("goes when removed, with its skipped days", async () => {
    const w = world();
    await saveTerm(w.repo, w.tt.repo, { start: "2026-09-07", end: "2026-09-18" }, TZ);
    await addClass(w.repo, w.tt.repo, maths, TZ);
    await saveBreaks(w.repo, w.tt.repo, [{ from: "2026-09-14", to: "2026-09-14", name: "" }], TZ);
    expect(await removeClass(w.repo, w.tt.repo, w.items[0].id)).toEqual({ ok: true });
    expect(await w.shown("2026-09-01", "2026-10-01")).toEqual([]);
    expect((await loadTimetable(w.repo, w.tt.repo, TZ))!.classes).toEqual([]);
    expect(w.items.filter((i) => i.status === "dropped")).toHaveLength(0);
  });

  it("takes its event and skipped days away again when the timetable cannot be written, and says so", async () => {
    const w = world();
    await saveTerm(w.repo, w.tt.repo, { start: "2026-09-07", end: "2026-09-18" }, TZ);
    await saveBreaks(w.repo, w.tt.repo, [{ from: "2026-09-14", to: "2026-09-14", name: "" }], TZ);
    const modify = w.tt.repo.modify;
    w.tt.repo.modify = async () => {
      throw new Error("rate limited");
    };
    expect(await addClass(w.repo, w.tt.repo, maths, TZ)).toMatchObject({ ok: false });
    expect(w.items).toEqual([]);
    expect(await w.shown("2026-09-01", "2026-10-01")).toEqual([]);
    w.tt.repo.modify = modify;
    expect((await loadTimetable(w.repo, w.tt.repo, TZ))!.classes).toEqual([]);
  });
});

describe("breaks", () => {
  const setup = async () => {
    const w = world();
    await saveTerm(w.repo, w.tt.repo, { start: "2026-10-19", end: "2026-11-13" }, TZ);
    await addClass(w.repo, w.tt.repo, { ...maths, days: ["MO", "TH"], room: "" }, TZ);
    return w;
  };
  const dates = async (w: Awaited<ReturnType<typeof setup>>) => (await w.shown("2026-10-01", "2026-12-01")).map((s) => s.split(" ")[1]);

  it("skip the class days they cover, in every view and the feed's source", async () => {
    const w = await setup();
    expect(await saveBreaks(w.repo, w.tt.repo, [{ from: "2026-10-26", to: "2026-10-30", name: "Half term" }], TZ)).toEqual({ ok: true });
    expect(await dates(w)).toEqual(["2026-10-19", "2026-10-22", "2026-11-02", "2026-11-05", "2026-11-09", "2026-11-12"]);
  });

  it("apply to classes added later", async () => {
    const w = await setup();
    await saveBreaks(w.repo, w.tt.repo, [{ from: "2026-10-26", to: "2026-10-30", name: "" }], TZ);
    await addClass(w.repo, w.tt.repo, { ...maths, name: "Art", days: ["WE"], room: "" }, TZ);
    const art = (await w.shown("2026-10-01", "2026-12-01")).filter((s) => s.startsWith("Art")).map((s) => s.split(" ")[1]);
    expect(art).toEqual(["2026-10-21", "2026-11-04", "2026-11-11"]);
  });

  it("bring the days back when a break is removed or shortened", async () => {
    const w = await setup();
    await saveBreaks(w.repo, w.tt.repo, [{ from: "2026-10-26", to: "2026-11-06", name: "" }], TZ);
    expect(await dates(w)).toEqual(["2026-10-19", "2026-10-22", "2026-11-09", "2026-11-12"]);
    await saveBreaks(w.repo, w.tt.repo, [{ from: "2026-10-26", to: "2026-10-30", name: "" }], TZ);
    expect(await dates(w)).toEqual(["2026-10-19", "2026-10-22", "2026-11-02", "2026-11-05", "2026-11-09", "2026-11-12"]);
    await saveBreaks(w.repo, w.tt.repo, [], TZ);
    expect(await dates(w)).toHaveLength(8);
  });

  it("do not leave an old name behind when the class is edited and the break later goes", async () => {
    const w = await setup();
    await saveBreaks(w.repo, w.tt.repo, [{ from: "2026-10-26", to: "2026-10-30", name: "" }], TZ);
    await updateClass(w.repo, w.tt.repo, w.items[0].id, { ...maths, name: "Algebra", days: ["MO", "TH"], room: "" }, TZ);
    expect((await dates(w)).includes("2026-10-26")).toBe(false);
    await saveBreaks(w.repo, w.tt.repo, [], TZ);
    const all = await w.shown("2026-10-01", "2026-12-01");
    expect(all.every((s) => s.startsWith("Algebra "))).toBe(true);
    expect(all).toHaveLength(8);
  });

  it("leave a day skipped by hand alone when a break goes", async () => {
    const w = await setup();
    await deleteItem(w.repo, occurrenceKey(w.items[0].id, d("2026-11-12")), TZ, "one");
    await saveBreaks(w.repo, w.tt.repo, [{ from: "2026-10-26", to: "2026-10-30", name: "" }], TZ);
    await saveBreaks(w.repo, w.tt.repo, [], TZ);
    expect(await dates(w)).not.toContain("2026-11-12");
    expect(await dates(w)).toContain("2026-10-26");
  });

  it("are skipped again when the term is moved to take them in", async () => {
    const w = await setup();
    await saveBreaks(w.repo, w.tt.repo, [{ from: "2026-11-16", to: "2026-11-20", name: "" }], TZ);
    await saveTerm(w.repo, w.tt.repo, { start: "2026-10-19", end: "2026-11-27" }, TZ);
    expect((await dates(w)).filter((x) => x >= "2026-11-13")).toEqual(["2026-11-23", "2026-11-26"].filter(() => true));
  });

  it("refuse a break that ends first, and one past the cap", async () => {
    const w = await setup();
    expect(await saveBreaks(w.repo, w.tt.repo, [{ from: "2026-10-30", to: "2026-10-26", name: "" }], TZ)).toEqual({ ok: false, error: "The break ends before it starts." });
    const many = Array.from({ length: 31 }, () => ({ from: "2026-10-26", to: "2026-10-26", name: "" }));
    expect(await saveBreaks(w.repo, w.tt.repo, many, TZ)).toMatchObject({ ok: false });
  });
});

describe("the term moves its classes", () => {
  it("shortens and lengthens every class, and refuses a term a class cannot meet in", async () => {
    const w = world();
    await saveTerm(w.repo, w.tt.repo, { start: "2026-09-07", end: "2026-09-25" }, TZ);
    await addClass(w.repo, w.tt.repo, { ...maths, days: ["MO"], room: "" }, TZ);
    await saveTerm(w.repo, w.tt.repo, { start: "2026-09-14", end: "2026-09-21" }, TZ);
    expect((await w.shown("2026-09-01", "2026-10-30")).map((s) => s.split(" ")[1])).toEqual(["2026-09-14", "2026-09-21"]);
    const refused = await saveTerm(w.repo, w.tt.repo, { start: "2026-09-15", end: "2026-09-18" }, TZ);
    expect(refused).toEqual({ ok: false, error: "Maths has no day inside that term." });
    expect((await loadTimetable(w.repo, w.tt.repo, TZ))!.term.start).toBe("2026-09-14");
  });
});

describe("before migration 0023", () => {
  it("every call says the table is missing", async () => {
    const items = fakeRepo([], []);
    const tt = fakeTimetableRepo({ missing: true });
    await expect(loadTimetable(items.repo, tt.repo, TZ)).rejects.toBeInstanceOf(TimetableMissingError);
  });
});
