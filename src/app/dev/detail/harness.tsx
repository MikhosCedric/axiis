"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { Area, AreaId, Item, ItemId, LocalDate } from "@/domain/item";
import { occurrenceKey, parseItemKey } from "@/domain/item-key";
import { fakeRepo, makeItem } from "@/features/today/test-support";
import { useClock } from "@/components/shell/clock-context";
import { loadDetail } from "@/features/detail/commands";
import { DetailSheet, MissingItem } from "@/features/detail/detail-sheet";
import type { DetailActions, DetailView } from "@/features/detail/model";
import { createLinkedNote } from "@/features/notes/commands";
import { connectedRow } from "@/features/notes/model";
import { fakeNotesRepo, type NotesStore } from "@/lib/notes/fake";
import type { LinkId } from "@/lib/notes/repo";
import { harnessDetailActions } from "../detail-actions";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}` as ItemId;
const areaId = (n: number) => `00000000-0000-4000-9000-${String(n).padStart(12, "0")}` as AreaId;
const day = (s: string) => s as LocalDate;

const AREAS: Area[] = [
  { id: areaId(1), name: "Work", position: 0, color: null },
  { id: areaId(2), name: "Home", position: 1, color: null },
  { id: areaId(3), name: "Health", position: 2, color: null },
];

function fixtures(): Item[] {
  const trip = makeItem({
    id: id(1),
    title: "Plan the Lisbon trip",
    areaId: areaId(2),
    schedule: { kind: "day", on: day("2026-10-09") },
    dueOn: day("2026-10-12"),
  });
  const packing = makeItem({ id: id(10), type: "checklist", title: "Packing" });
  return [
    trip,
    makeItem({ id: id(2), title: "Book flights", parentId: trip.id, areaId: areaId(2), status: "done" }),
    makeItem({ id: id(3), title: "Find a place near Alfama", parentId: trip.id, areaId: areaId(2), status: "done" }),
    makeItem({ id: id(4), title: "Renew travel insurance", parentId: trip.id, areaId: areaId(2) }),
    makeItem({ id: id(5), title: "Check ferry times to Cacilhas", parentId: trip.id, areaId: areaId(2) }),
    packing,
    makeItem({ id: id(11), title: "Passport", parentId: packing.id, status: "done" }),
    makeItem({ id: id(12), title: "Phone charger", parentId: packing.id }),
    makeItem({ id: id(20), type: "note", title: "Ideas for the garden", areaId: areaId(2) }),
    makeItem({
      id: id(30),
      type: "event",
      title: "Dentist",
      areaId: areaId(3),
      schedule: { kind: "timed", start: new Date("2026-10-06T08:30:00Z"), end: new Date("2026-10-06T09:15:00Z") },
    }),
    makeItem({
      id: id(40),
      title:
        "Write the quarterly review and send the draft round before the Thursday planning session so there is time for comments",
      areaId: areaId(1),
      schedule: { kind: "timed", start: new Date("2026-10-06T14:00:00Z"), end: new Date("2026-10-06T17:30:00Z") },
    }),
    makeItem({ id: id(50), title: "An empty task with room for subtasks" }),
    makeItem({
      id: id(60),
      title: "Morning run",
      areaId: areaId(3),
      schedule: { kind: "timed", start: new Date("2026-10-05T06:30:00Z"), end: new Date("2026-10-05T07:15:00Z") },
      recurrence: { kind: "series", rule: { freq: "weekly", interval: 1, byDay: ["MO", "WE", "FR"], end: { kind: "never" } } },
    }),
    makeItem({
      id: id(61),
      title: "Morning run, slow",
      areaId: areaId(3),
      status: "done",
      completedAt: new Date("2026-10-07T07:20:00Z"),
      schedule: { kind: "timed", start: new Date("2026-10-07T06:30:00Z"), end: new Date("2026-10-07T07:15:00Z") },
      recurrence: { kind: "override", seriesId: id(60), originalOn: day("2026-10-07") },
    }),
    ...["2026-10-16", "2027-01-04"].map((on, n) =>
      makeItem({
        id: id(62 + n),
        title: "Morning run",
        areaId: areaId(3),
        status: "dropped",
        schedule: { kind: "timed", start: new Date(`${on}T06:30:00Z`), end: new Date(`${on}T07:15:00Z`) },
        recurrence: { kind: "override", seriesId: id(60), originalOn: day(on) },
      }),
    ),
    makeItem({
      id: id(70),
      title: "Water the plants",
      areaId: areaId(2),
      schedule: { kind: "day", on: day("2026-10-04") },
      recurrence: { kind: "series", rule: { freq: "weekly", interval: 1, byDay: [], end: { kind: "count", count: 10 } } },
    }),
    // 13 October 2026 is the second Tuesday, so the editor offers "On day 13" or "On the second Tuesday".
    makeItem({
      id: id(80),
      title: "Book club",
      areaId: areaId(2),
      schedule: { kind: "day", on: day("2026-10-13") },
      recurrence: { kind: "series", rule: { freq: "monthly", interval: 1, end: { kind: "never" } } },
    }),
    // A rule only capture could make before the editor: "bins every 3 weeks on mon, wed and fri".
    makeItem({
      id: id(81),
      title: "Bins out",
      areaId: areaId(2),
      schedule: { kind: "day", on: day("2026-10-05") },
      recurrence: { kind: "series", rule: { freq: "weekly", interval: 3, byDay: ["MO", "WE", "FR"], end: { kind: "never" } } },
    }),
    makeItem({
      id: id(82),
      title: "Team retro",
      areaId: areaId(1),
      schedule: { kind: "day", on: day("2026-10-30") },
      recurrence: { kind: "series", rule: { freq: "monthly", interval: 1, onThe: { nth: -1, day: "FR" }, end: { kind: "never" } } },
    }),
  ];
}

const FIXTURES: { id: string; label: string }[] = [
  { id: id(1), label: "Task with subtasks, some done" },
  { id: id(10), label: "Checklist, one subtask left" },
  { id: id(4), label: "A subtask" },
  { id: id(50), label: "Task with no subtasks" },
  { id: id(20), label: "Note" },
  { id: id(30), label: "Event" },
  { id: id(40), label: "Long title, runs past midnight in Manila" },
  { id: occurrenceKey(id(60), day("2026-10-09")), label: "Repeating: Friday's run, not touched yet" },
  { id: id(61), label: "Repeating: Wednesday's run, renamed and done" },
  { id: id(60), label: "Repeating: the run series itself, two days skipped" },
  { id: occurrenceKey(id(60), day("2027-01-04")), label: "Repeating: a skipped run in January" },
  { id: occurrenceKey(id(70), day("2026-10-11")), label: "Repeating: plants, weekly for ten weeks" },
  { id: id(80), label: "Repeating: book club, every month" },
  { id: id(81), label: "Repeating: bins, every 3 weeks on three days" },
  { id: id(82), label: "Repeating: retro, the last Friday of the month" },
  { id: occurrenceKey(id(60), day("2026-10-10")), label: "A Saturday the run does not happen" },
  { id: id(99), label: "An item that is gone" },
];

function createStore() {
  const items = fixtures();
  const fake = fakeRepo(items, AREAS);
  fake.tag(id(1), "travel", "Lisbon");
  fake.tag(id(60), "health");
  fake.tag(id(40), "Deep work");
  fake.tag(id(50), "errands");
  const notesStore: NotesStore = {
    items,
    bodyText: new Map(),
    links: [{ id: "10000000-0000-4000-8000-000000000001" as LinkId, fromId: id(20), toId: id(1) }],
  };
  return { items, repo: fake.repo, notesStore, notes: fakeNotesRepo(notesStore) };
}

/** Notes the item links to, as the app's Notes field shows them. */
function linkedNotesOf(store: NotesStore, itemId: ItemId) {
  return store.links.flatMap((l) => {
    if (l.fromId !== itemId) return [];
    const other = store.items.find((i) => i.id === l.toId);
    return other?.type === "note" ? [connectedRow({ linkId: l.id, direction: "outgoing", item: other })] : [];
  });
}

/** Items linking to this one, newest first: "Linked from". */
function backlinksOf(store: NotesStore, itemId: ItemId) {
  return [...store.links].reverse().flatMap((l) => {
    const other = l.toId === itemId ? store.items.find((i) => i.id === l.fromId) : undefined;
    return other ? [connectedRow({ linkId: l.id, direction: "incoming", item: other })] : [];
  });
}

const pause = () => new Promise((resolve) => setTimeout(resolve, 450));

export function DetailHarness({ itemId, timeZone }: { itemId: string | null; timeZone: string }) {
  const [store] = useState(createStore);
  const [version, setVersion] = useState(0);
  const [failing, setFailing] = useState(false);
  const clock = useClock();
  const [loaded, setLoaded] = useState<{ key: string; view: DetailView | null } | null>(null);

  const actions: DetailActions = {
    ...harnessDetailActions(store.repo, timeZone, async (command) => {
      await pause();
      if (failing) return { ok: false, error: "That change did not save. Try again." };
      const result = await command();
      if (result.ok) setVersion((v) => v + 1);
      return result;
    }),
    newLinkedNote: async (itemId) => {
      await pause();
      if (failing) return { ok: false, error: "A new note could not be made. Try again." };
      return createLinkedNote(store.notes, store.repo, itemId);
    },
  };

  useEffect(() => {
    const key = parseItemKey(itemId);
    if (!key || !itemId) return;
    let live = true;
    loadDetail(store.repo, key, new Date(), timeZone, clock).then((view) => {
      if (live) setLoaded({ key: itemId, view });
    });
    return () => {
      live = false;
    };
  }, [itemId, version, store, timeZone, clock]);

  const current = loaded && loaded.key === itemId ? loaded : null;

  return (
    <div className="min-h-dvh rail:grid rail:grid-cols-[minmax(0,1fr)_minmax(340px,420px)]">
      <main className="px-4 pt-6 pb-10 rail:px-9 rail:pt-8">
        <h1 className="headline">
          Detail panel
        </h1>
        <p className="mt-2.5 max-w-[60ch] text-[15px] text-ink-2">
          Fixture items in memory, saved through the real commands with a short delay. Times show in {timeZone}.
        </p>
        <ul className="mt-6 grid max-w-[440px] border-t border-rule">
          {FIXTURES.map((f) => (
            <li key={f.id} className="border-b border-rule-soft">
              <Link
                href={`?item=${f.id}`}
                aria-current={f.id === itemId ? "true" : undefined}
                className="block rounded-md px-2 py-2.5 hover:bg-hover active:bg-press aria-[current]:font-semibold"
              >
                {f.label}
              </Link>
            </li>
          ))}
        </ul>
        <label className="mt-5 flex items-center gap-2 text-ink-2">
          <input type="checkbox" checked={failing} onChange={(e) => setFailing(e.target.checked)} />
          Make every save fail
        </label>
      </main>
      {current && (
        <aside aria-label="Details" className="border-t border-rule px-4 pt-5 pb-10 rail:border-t-0 rail:border-l rail:px-6 rail:pt-8">
          {current.view ? (
            <DetailSheet
              key={current.key}
              view={current.view}
              actions={actions}
              linkedNotes={linkedNotesOf(store.notesStore, current.view.notesFor)}
              backlinks={backlinksOf(store.notesStore, current.view.notesFor)}
            />
          ) : (
            <MissingItem />
          )}
        </aside>
      )}
    </div>
  );
}
