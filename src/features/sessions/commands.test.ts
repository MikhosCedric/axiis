import { describe, expect, it } from "vitest";
import type { Item, LocalDate } from "@/domain/item";
import { fakeRepo, makeItem } from "@/features/today/test-support";
import { addSessions, dropSessions, proposeSessions } from "./commands";

const NOW = new Date("2026-10-05T07:00:00Z");
const TZ = "UTC";
const d = (s: string) => s as LocalDate;
const essay = (over: Partial<Item> = {}) => makeItem({ title: "Essay on Rome", dueOn: d("2026-10-08"), ...over });
const choice = { total: 180, length: 60, part: "afternoon" };
const uuid = (n: number) => `00000000-0000-4000-a000-${String(n).padStart(12, "0")}`;

async function shown(repo: ReturnType<typeof fakeRepo>["repo"], id: string) {
  const got = await proposeSessions(repo, id, choice, NOW, TZ);
  if (!got.ok) throw new Error(got.error);
  return got.sessions.map((s, i) => ({ ...s, id: uuid(i + 1) }));
}

describe("proposeSessions", () => {
  it("finds free times before the due date, around classes and events, and stores nothing", async () => {
    const item = essay();
    const lunch = makeItem({ type: "event", schedule: { kind: "timed", start: new Date("2026-10-05T12:00:00Z"), end: new Date("2026-10-05T14:00:00Z") } });
    // A class every Tuesday from 12:00 to 15:00, first a week before.
    const cls = makeItem({
      type: "event",
      schedule: { kind: "timed", start: new Date("2026-09-29T12:00:00Z"), end: new Date("2026-09-29T15:00:00Z") },
      recurrence: { kind: "series", rule: { freq: "weekly", interval: 1, byDay: ["TU"], end: { kind: "never" } } },
    });
    const { repo, calls } = fakeRepo([item, lunch, cls]);
    expect(await proposeSessions(repo, item.id, choice, NOW, TZ)).toEqual({
      ok: true,
      asked: 3,
      sessions: [
        { on: "2026-10-05", start: 14 * 60, length: 60 },
        { on: "2026-10-06", start: 15 * 60, length: 60 },
        { on: "2026-10-07", start: 13 * 60, length: 60 },
      ],
    });
    expect(calls.create).toEqual([]);
  });

  it("counts something that began yesterday and is still on", async () => {
    const item = essay({ dueOn: d("2026-10-05") });
    const trip = makeItem({ type: "event", schedule: { kind: "timed", start: new Date("2026-10-04T20:00:00Z"), end: new Date("2026-10-05T18:00:00Z") } });
    const { repo } = fakeRepo([item, trip]);
    const got = await proposeSessions(repo, item.id, { ...choice, total: 60 }, NOW, TZ);
    expect(got).toMatchObject({ ok: true, sessions: [{ on: "2026-10-05", start: 18 * 60 }] });
  });

  it.each([
    ["no due date", { dueOn: null }],
    ["a due date that has gone", { dueOn: d("2026-10-04") }],
    ["done", { status: "done" as const }],
    ["an event", { type: "event" as const }],
  ])("refuses one with %s", async (_, over) => {
    const item = essay(over);
    const got = await proposeSessions(fakeRepo([item]).repo, item.id, choice, NOW, TZ);
    expect(got).toEqual({ ok: false, error: "Sessions go on an open task that is due today or later." });
  });

  it("says so when nothing is free", async () => {
    const item = essay({ dueOn: d("2026-10-05") });
    const { repo } = fakeRepo([item]);
    expect(await proposeSessions(repo, item.id, choice, new Date("2026-10-05T21:30:00Z"), TZ)).toEqual({
      ok: false,
      error: "Nothing that long is free before it is due. Try shorter sessions.",
    });
  });
});

describe("addSessions and dropSessions", () => {
  it("stores what was shown as timed subtasks, once however often it is sent", async () => {
    const item = essay({ areaId: "a" as never });
    const { repo, items } = fakeRepo([item]);
    const sessions = await shown(repo, item.id);
    expect(await addSessions(repo, item.id, sessions, NOW, TZ)).toEqual({ ok: true });
    expect(await addSessions(repo, item.id, sessions, NOW, TZ)).toEqual({ ok: true });
    const made = items.filter((i) => i.parentId === item.id);
    expect(made.map((i) => i.title)).toEqual(["Essay on Rome, session 1", "Essay on Rome, session 2", "Essay on Rome, session 3"]);
    expect(made[0]).toMatchObject({
      areaId: "a",
      type: "task",
      schedule: { kind: "timed", start: new Date("2026-10-05T13:00:00Z"), end: new Date("2026-10-05T14:00:00Z") },
    });
  });

  it("numbers on from the sessions it has", async () => {
    const item = essay();
    const { repo, items } = fakeRepo([item, makeItem({ title: "Essay on Rome, session 4", parentId: item.id })]);
    await addSessions(repo, item.id, (await shown(repo, item.id)).slice(0, 1), NOW, TZ);
    expect(items.at(-1)!.title).toBe("Essay on Rome, session 5");
  });

  it("keeps a very long title inside the limit", async () => {
    const item = essay({ title: "x".repeat(500) });
    const { repo, items } = fakeRepo([item]);
    expect(await addSessions(repo, item.id, (await shown(repo, item.id)).slice(0, 1), NOW, TZ)).toEqual({ ok: true });
    expect(items.at(-1)!.title).toHaveLength(500);
  });

  it("refuses what it cannot read and stores nothing", async () => {
    const item = essay();
    const { repo, calls } = fakeRepo([item]);
    for (const bad of [null, [], [{ id: "x", on: "2026-10-05", start: 0, length: 60 }], [{ id: uuid(1), on: "2026-10-05", start: 0, length: 60 }, { id: uuid(2), on: "soon", start: 0, length: 60 }]])
      expect((await addSessions(repo, item.id, bad, NOW, TZ)).ok).toBe(false);
    expect(calls.create).toEqual([]);
  });

  it("takes them away again, passing over one that has gone", async () => {
    const item = essay();
    const { repo, items } = fakeRepo([item]);
    const sessions = await shown(repo, item.id);
    await addSessions(repo, item.id, sessions, NOW, TZ);
    await repo.softDelete(sessions[0].id as never);
    expect(await dropSessions(repo, sessions.map((s) => s.id), TZ)).toEqual({ ok: true });
    expect(items.filter((i) => i.parentId === item.id)).toEqual([]);
    expect(items).toContain(item);
  });
});
