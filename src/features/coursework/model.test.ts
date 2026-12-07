import { describe, expect, it } from "vitest";
import type { ItemId, LocalDate } from "@/domain/item";
import { makeItem } from "@/features/today/test-support";
import { WORK_MAX, type ClassMeta } from "@/features/timetable/model";
import { CLASSES_BYTES_MAX, classesBytes, courseworkSummary, groupCoursework, linkOf, withExam, withLink, withoutLink } from "./model";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}` as ItemId;
const A = id(900001);
const B = id(900002);
const classes: ClassMeta[] = [
  { id: A, room: "B12" },
  { id: B, room: "" },
];

describe("links", () => {
  it("puts an item in one class at a time, keeping its exam mark when it moves", () => {
    const one = withLink(classes, A, id(1));
    if ("error" in one) throw new Error(one.error);
    const marked = withExam(one.classes, id(1), true)!;
    const moved = withLink(marked, B, id(1));
    if ("error" in moved) throw new Error(moved.error);
    expect(linkOf(moved.classes, id(1))).toEqual({ classId: B, exam: true });
    expect(moved.classes[0]!.work).toEqual([]);
    expect(linkOf(withoutLink(moved.classes, id(1)), id(1))).toBeNull();
  });

  it("refuses a class that is not in the list, and one that is full", () => {
    expect(withLink(classes, id(5), id(1))).toEqual({ error: "That class is not here any more." });
    const full = [{ id: A, room: "", work: Array.from({ length: WORK_MAX }, (_, i) => ({ id: id(i) })) }];
    expect("error" in withLink(full, A, id(99999))).toBe(true);
  });

  it("sets an exam mark only on linked work", () => {
    expect(withExam(classes, id(1), true)).toBeNull();
  });
});

describe("size", () => {
  it("never counts fewer bytes than Postgres stores as text", () => {
    // Postgres writes `[{"id": "…", "room": "B12"}]`: a space after each colon and comma.
    const pg = (c: ClassMeta[]) => new TextEncoder().encode(JSON.stringify(c).replace(/([:,])/g, "$1 ")).length;
    const sample: ClassMeta[] = [{ id: A, room: "Hall: 2, east — é", work: [{ id: id(1), exam: true }, { id: id(2) }] }];
    expect(classesBytes(sample)).toBeGreaterThanOrEqual(pg(sample));
  });

  it("leaves room for realistic use: eight classes with thirty pieces of coursework each, one in six an exam", () => {
    const realistic: ClassMeta[] = Array.from({ length: 8 }, (_, c) => ({
      id: id(800000 + c),
      room: "Room 101, North",
      work: Array.from({ length: 30 }, (_, w) => (w % 6 === 0 ? { id: id(c * 100 + w), exam: true } : { id: id(c * 100 + w) })),
    }));
    expect(classesBytes(realistic)).toBeLessThan(CLASSES_BYTES_MAX);
  });

  it("refuses a link that would pass what the database stores", () => {
    const crowded: ClassMeta[] = Array.from({ length: 6 }, (_, c) => ({
      id: id(700000 + c),
      room: "",
      work: Array.from({ length: WORK_MAX - 1 }, (_, w) => ({ id: id(c * 1000 + w), exam: true })),
    }));
    expect(withLink(crowded, id(700000), id(999999))).toEqual({ error: "The timetable has no room for more coursework. Take out some that is done first." });
  });
});

describe("grouping", () => {
  const at = (s: string) => new Date(s);
  const d = (s: string) => s as LocalDate;

  it("orders open work soonest due first, then soonest planned, undated last; done newest first; notes apart; dropped left out", () => {
    const linked = [
      { item: makeItem({ title: "Undated" }), exam: false },
      { item: makeItem({ title: "Due later", dueOn: d("2030-03-20") }), exam: false },
      { item: makeItem({ title: "Due sooner", dueOn: d("2030-03-10") }), exam: true },
      { item: makeItem({ title: "Planned", schedule: { kind: "day", on: d("2030-03-05") } }), exam: false },
      { item: makeItem({ title: "Old done", status: "done", completedAt: at("2030-03-01T10:00Z") }), exam: false },
      { item: makeItem({ title: "New done", status: "done", completedAt: at("2030-03-03T10:00Z") }), exam: false },
      { item: makeItem({ title: "Dropped", status: "dropped" }), exam: false },
      { item: makeItem({ title: "Old note", type: "note", updatedAt: at("2030-03-01T10:00Z") }), exam: false },
      { item: makeItem({ title: "New note", type: "note", updatedAt: at("2030-03-02T10:00Z") }), exam: false },
    ];
    const groups = groupCoursework(linked);
    expect(groups.open.map((r) => r.title)).toEqual(["Due sooner", "Due later", "Planned", "Undated"]);
    expect(groups.open[0]!.exam).toBe(true);
    expect(groups.done.map((r) => r.title)).toEqual(["New done", "Old done"]);
    expect(groups.notes.map((r) => r.title)).toEqual(["New note", "Old note"]);
    expect(courseworkSummary(groups)).toBe("4 open · 2 done · 2 notes");
  });

  it("says plainly when there is nothing", () => {
    expect(courseworkSummary({ open: [], done: [], notes: [] })).toBe("No coursework yet");
  });
});
