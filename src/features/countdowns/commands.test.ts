import { describe, expect, it } from "vitest";
import type { AreaId, LocalDate } from "@/domain/item";
import { occurrenceKey } from "@/domain/item-key";
import { fakeRepo, makeItem } from "@/features/today/test-support";
import { loadCountdowns, pinCountdown, pinState, unpinCountdown } from "./commands";
import { PIN_LIMIT } from "./model";
import { memoryCountdownStore } from "./store";

const d = (s: string) => s as LocalDate;
const now = new Date("2026-12-07T10:00:00Z");
const study = "00000000-0000-4000-9000-0000000000a1" as AreaId;

function setup(items: ReturnType<typeof makeItem>[]) {
  const { repo } = fakeRepo(items, [{ id: study, name: "Study", position: 0, color: "indigo" }]);
  const ready = { value: true };
  return { repo, ready, store: memoryCountdownStore(repo, ready) };
}

describe("pinCountdown", () => {
  it("pins a dated task, and the load words it with its area", async () => {
    const exam = makeItem({ title: "Exam", dueOn: d("2026-12-19"), areaId: study });
    const { repo, store } = setup([exam]);
    expect(await pinCountdown(store, repo, exam.id, now, "UTC")).toEqual({ ok: true });
    const data = await loadCountdowns(store, repo, now, "UTC");
    expect(data.upcoming.map((r) => [r.title, r.words, r.area, r.areaColor])).toEqual([["Exam", "12 days left", "Study", "indigo"]]);
  });

  it("pins an event by the day it starts, in the person's zone", async () => {
    const trip = makeItem({ type: "event", title: "Flight", schedule: { kind: "timed", start: new Date("2026-12-24T20:00:00Z"), end: new Date("2026-12-24T22:00:00Z") } });
    const { repo, store } = setup([trip]);
    await pinCountdown(store, repo, trip.id, now, "Asia/Manila");
    expect((await loadCountdowns(store, repo, now, "Asia/Manila")).upcoming[0].target).toBe("2026-12-25");
  });

  it("refuses what has no date, a note, a series, a done or passed one, and a made-up key, in plain words", async () => {
    const plain = makeItem({ title: "No date" });
    const note = makeItem({ type: "note", dueOn: d("2026-12-20") });
    const series = makeItem({ dueOn: d("2026-12-20"), recurrence: { kind: "series", rule: { freq: "daily", interval: 1, end: { kind: "never" } } } });
    const done = makeItem({ dueOn: d("2026-12-20"), status: "done" });
    const gone = makeItem({ dueOn: d("2026-12-01") });
    const { repo, store } = setup([plain, note, series, done, gone]);
    const say = async (key: unknown) => {
      const r = await pinCountdown(store, repo, key, now, "UTC");
      return r.ok ? "ok" : r.error;
    };
    expect(await say(plain.id)).toBe("Give it a date first, then pin it as a countdown.");
    expect(await say(note.id)).toMatch(/no date/);
    expect(await say(series.id)).toMatch(/repeating/);
    expect(await say(occurrenceKey(series.id, d("2026-12-20")))).toMatch(/repeating/);
    expect(await say(done.id)).toMatch(/done/);
    expect(await say(gone.id)).toBe("That date has already passed.");
    expect(await say("nonsense")).toBe("That item could not be found.");
    expect(store.pins.size).toBe(0);
    for (const text of [await say(plain.id), await say(gone.id)]) expect(text).not.toMatch(/overdue|late|missed|!/i);
  });

  it("pinning twice changes nothing, and a new pin quietly takes off the ones that have passed", async () => {
    const old = makeItem({ title: "Old", dueOn: d("2026-12-05") });
    const next = makeItem({ title: "Next", dueOn: d("2026-12-20") });
    const { repo, store } = setup([old, next]);
    // Pinned while it was still ahead, a few days ago.
    await store.setPinned(old.id, true, new Date("2026-12-01T09:00:00Z"));
    await pinCountdown(store, repo, next.id, now, "UTC");
    await pinCountdown(store, repo, next.id, now, "UTC");
    expect([...store.pins.keys()]).toEqual([next.id]);
  });

  it("stops at the limit but lets an already pinned item through", async () => {
    const items = Array.from({ length: PIN_LIMIT + 1 }, () => makeItem({ dueOn: d("2026-12-20") }));
    const { repo, store } = setup(items);
    for (const item of items.slice(0, PIN_LIMIT)) await store.setPinned(item.id, true, now);
    const over = await pinCountdown(store, repo, items[PIN_LIMIT].id, now, "UTC");
    expect(over.ok).toBe(false);
    expect((await pinCountdown(store, repo, items[0].id, now, "UTC")).ok).toBe(true);
  });

  it("says plainly that countdowns are not ready while the database lacks the column", async () => {
    const exam = makeItem({ dueOn: d("2026-12-19") });
    const { repo, store, ready } = setup([exam]);
    ready.value = false;
    const r = await pinCountdown(store, repo, exam.id, now, "UTC");
    expect(r.ok).toBe(false);
    expect(await loadCountdowns(store, repo, now, "UTC")).toMatchObject({ ready: false, upcoming: [], ended: [] });
    expect(await pinState(store, repo, exam.id, "UTC")).toBeNull();
  });
});

describe("unpinCountdown", () => {
  it("takes the pin off, and Undo is a pin again", async () => {
    const exam = makeItem({ dueOn: d("2026-12-19") });
    const { repo, store } = setup([exam]);
    await pinCountdown(store, repo, exam.id, now, "UTC");
    expect(await unpinCountdown(store, exam.id)).toEqual({ ok: true });
    expect((await loadCountdowns(store, repo, now, "UTC")).upcoming).toEqual([]);
    await pinCountdown(store, repo, exam.id, now, "UTC");
    expect((await loadCountdowns(store, repo, now, "UTC")).upcoming).toHaveLength(1);
  });

  it("is fine on something never pinned, and refuses a key that names nothing", async () => {
    const exam = makeItem({ dueOn: d("2026-12-19") });
    const { store } = setup([exam]);
    expect(await unpinCountdown(store, exam.id)).toEqual({ ok: true });
    expect((await unpinCountdown(store, "nope")).ok).toBe(false);
  });
});

describe("loadCountdowns", () => {
  it("lists a passed countdown under ended, not upcoming, and follows a moved date", async () => {
    const trip = makeItem({ title: "Trip", dueOn: d("2026-12-20") });
    const { repo, store } = setup([trip]);
    await store.setPinned(trip.id, true, now);
    expect((await loadCountdowns(store, repo, now, "UTC")).upcoming[0].days).toBe(13);
    await repo.update(trip.id, { dueOn: d("2026-12-09") });
    expect((await loadCountdowns(store, repo, now, "UTC")).upcoming[0].days).toBe(2);
    const later = new Date("2026-12-12T10:00:00Z");
    const data = await loadCountdowns(store, repo, later, "UTC");
    expect(data.upcoming).toEqual([]);
    expect(data.ended.map((r) => r.title)).toEqual(["Trip"]);
  });
});

describe("pinState", () => {
  it("offers the row for a dated item, hides it for a note, and keeps it for a pinned item whose date was cleared", async () => {
    const dated = makeItem({ dueOn: d("2026-12-19") });
    const undated = makeItem();
    const note = makeItem({ type: "note" });
    const { repo, store } = setup([dated, undated, note]);
    expect(await pinState(store, repo, dated.id, "UTC")).toEqual({ pinned: false, canPin: true });
    expect(await pinState(store, repo, undated.id, "UTC")).toEqual({ pinned: false, canPin: false });
    expect(await pinState(store, repo, note.id, "UTC")).toBeNull();
    await store.setPinned(undated.id, true);
    expect(await pinState(store, repo, undated.id, "UTC")).toEqual({ pinned: true, canPin: false });
  });
});
