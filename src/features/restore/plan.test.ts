import { describe, expect, it } from "vitest";
import { isUuid } from "@/domain/item";
import { idFor, planRestore, readBackup, type Backup, type Present } from "./plan";

const ME = "6f1c2a9e-4b7d-4c8e-9a1f-2d3e4f5a6b7c";
const OTHER = "0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d";
const uid = (n: number) => `1b6e1c5d-2f3a-4e8b-8c7d-${String(n).padStart(12, "0")}`;
const at = "2026-12-01T09:00:00.000Z";

const item = (n: number, over: Partial<Backup["items"][number]> = {}): Backup["items"][number] => ({
  id: uid(n), type: "task", title: `Task ${n}`, body: null, status: "open", areaId: null, parentId: null, position: 0, startAt: null, endAt: null,
  scheduledOn: null, dueOn: null, rrule: null, seriesId: null, originalOn: null, estimateMinutes: null, countdownPinnedAt: null, completedAt: null,
  createdAt: at, updatedAt: at, deletedAt: null, archivedAt: null, ...over,
});
const area = (n: number, name: string, over: Partial<Backup["areas"][number]> = {}): Backup["areas"][number] => ({ id: uid(n), name, position: n, color: null, createdAt: at, updatedAt: at, deletedAt: null, archivedAt: null, ...over });
const backup = (over: Partial<Backup> = {}): Backup => ({ exportedAt: at, user: { id: ME, email: null, createdAt: null }, areas: [], items: [], links: [], tags: [], itemTags: [], templates: [], goals: [], goalItems: [], timetables: [], ...over });
const present = (over: Partial<Present> = {}): Present => ({ userId: ME, areas: [], tags: [], items: [], trashed: [], repeating: [], nested: [], overrides: [], goals: [], templates: [], timetable: false, ...over });
const rows = (plan: ReturnType<typeof planRestore>, table: string) => plan.batches.filter((b) => b.table === table).flatMap((b) => b.rows) as Record<string, unknown>[];

describe("readBackup", () => {
  it("turns away what is not an export", () => {
    for (const text of ["", "[]", "{}", '{"version":1}', JSON.stringify({ version: 1, user: { id: ME }, areas: [], items: [null], links: [], tags: [], itemTags: [] })]) {
      expect(readBackup(text, ME)).toMatchObject({ ok: false });
    }
    expect(readBackup(JSON.stringify({ ...backup(), version: 2 }), ME)).toEqual({ ok: false, error: expect.stringContaining("newer Axiis") });
  });

  it("reads a file from before templates, goals and the timetable", () => {
    const { templates, goals, goalItems, timetables, ...old } = backup({ items: [item(1)] });
    void [templates, goals, goalItems, timetables];
    expect(readBackup(JSON.stringify({ ...old, version: 1 }), ME)).toMatchObject({ ok: true, backup: { goals: [], timetables: [] } });
  });

  it("keeps the ids of the account's own file and changes another's", () => {
    const text = JSON.stringify({ ...backup({ items: [item(1), item(2, { parentId: uid(1) })] }), version: 1 });
    expect(readBackup(text, ME)).toMatchObject({ backup: { items: [{ id: uid(1) }, { parentId: uid(1) }] } });
    expect(readBackup(text, OTHER)).toMatchObject({ backup: { items: [{ id: idFor(uid(1), OTHER) }, { parentId: idFor(uid(1), OTHER) }] } });
  });
});

describe("idFor", () => {
  it("makes valid ids, the same each time, and never one for two rows", () => {
    const made = Array.from({ length: 500 }, () => idFor(crypto.randomUUID(), OTHER));
    expect(made.every(isUuid)).toBe(true);
    expect(new Set(made).size).toBe(500);
    expect(idFor(uid(1), OTHER)).toBe(idFor(uid(1), OTHER));
    expect(idFor(uid(1), OTHER)).not.toBe(idFor(uid(1), ME));
  });
});

describe("planRestore", () => {
  it("leaves out what was deleted when the file was made, with its steps", () => {
    const plan = planRestore(backup({ items: [item(1, { deletedAt: at }), item(2, { parentId: uid(1) }), item(3)] }), present(), 12);
    expect(rows(plan, "items").map((i) => i.id)).toEqual([uid(3)]);
  });

  it("sends a step after the item it belongs to", () => {
    const plan = planRestore(backup({ items: [item(1, { parentId: uid(2) }), item(2)] }), present(), 12);
    expect(plan.batches.map((b) => (b.rows as { id: string }[]).map((r) => r.id))).toEqual([[uid(2)], [uid(1)]]);
  });

  it("lets a step stand alone when its item now repeats, and a changed occurrence when its series no longer does", () => {
    const file = backup({ items: [item(1), item(2, { parentId: uid(1) }), item(3, { rrule: "FREQ=DAILY" }), item(4, { seriesId: uid(3), originalOn: "2026-12-02", scheduledOn: "2026-12-03" })] });
    const plan = planRestore(file, present({ items: [uid(1), uid(3)], repeating: [uid(1)] }), 12);
    expect(rows(plan, "items")).toMatchObject([{ id: uid(2), parentId: null }, { id: uid(4), seriesId: null, originalOn: null }]);
  });

  it("does not add a second stand-in for the same occurrence", () => {
    const file = backup({ items: [item(3, { rrule: "FREQ=DAILY" }), item(4, { seriesId: uid(3), originalOn: "2026-12-02" })] });
    expect(planRestore(file, present({ items: [uid(3)], repeating: [uid(3)], overrides: [`${uid(3)} 2026-12-02`] }), 12).batches).toEqual([]);
  });

  it("takes an area of the same name as the same one, and brings a removed one back as new", () => {
    const file = backup({ areas: [area(1, "Work"), area(2, "Biology")], items: [item(5, { areaId: uid(1) }), item(6, { areaId: uid(2) })] });
    const plan = planRestore(file, present({ areas: [{ id: uid(9), name: "work", live: true, archived: false }, { id: uid(2), name: "Biology", live: false, archived: false }] }), 12);
    const [made] = rows(plan, "areas");
    expect(made).toMatchObject({ name: "Biology" });
    expect(made.id).not.toBe(uid(2));
    expect(rows(plan, "items").map((i) => i.areaId)).toEqual([uid(9), made.id]);
  });

  it("stops at the most areas Axiis keeps; the items come back without one", () => {
    const file = backup({ areas: [area(1, "A"), area(2, "B")], items: [item(5, { areaId: uid(2) })] });
    const plan = planRestore(file, present(), 1);
    expect(plan.adds.areas).toBe(1);
    expect(rows(plan, "items")[0].areaId).toBeNull();
  });

  it("splits a long list, and long notes sooner", () => {
    const many = backup({ items: Array.from({ length: 120 }, (_, i) => item(i + 1)) });
    expect(planRestore(many, present(), 12).batches.map((b) => b.rows.length)).toEqual([50, 50, 20]);
    const long = backup({ items: [1, 2, 3].map((n) => item(n, { type: "note", body: "x".repeat(150_000) })) });
    expect(planRestore(long, present(), 12).batches.map((b) => b.rows.length)).toEqual([1, 1, 1]);
  });
});
