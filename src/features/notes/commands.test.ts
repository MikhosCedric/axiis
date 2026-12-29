import { describe, expect, it } from "vitest";
import type { AreaId, Item, ItemId, LocalDate } from "@/domain/item";
import { fakeNotesRepo, type NotesStore } from "@/lib/notes/fake";
import { area, fakeRepo, makeItem } from "@/features/today/test-support";
import {
  createLinkedNote,
  createNote,
  linkedNotes,
  linkItems,
  linkReferences,
  loadBacklinks,
  listNoteRows,
  loadNote,
  parseQuery,
  saveNote,
  searchItems,
  searchPage,
  unlinkItems,
} from "./commands";
import { BODY_MAX_BYTES } from "./doc";
import { NOTES_PAGE, readNotePages, readSearchPages, searchCountLine } from "./model";
import { NOTES_LIMIT, SEARCH_MAX_PAGES } from "@/lib/notes/repo";

const NOW = new Date("2026-10-06T12:00:00Z");
const TZ = "Europe/Lisbon";
const home = area("Home");

function world(items: Item[] = []) {
  const fake = fakeRepo(items, [home]);
  const store: NotesStore = { items, bodyText: new Map(), links: [], tagged: fake };
  let tick = NOW.getTime();
  const notes = fakeNotesRepo(store, () => new Date((tick += 1000)));
  return { store, notes, items: fake.repo, tag: fake.tag };
}

const doc = (text: string) => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text }] }] });

describe("parseQuery", () => {
  it("drops control characters, which no title holds and HTML cannot carry", () => {
    expect(parseQuery("\0")).toBeNull();
    expect(parseQuery(" \u0000\u001f\u007f ")).toBeNull();
    expect(parseQuery("bike\0 shop\u0007")).toBe("bike  shop");
    expect(parseQuery("  garden  ")).toBe("garden");
  });
});

describe("saveNote", () => {
  it("stores the title, the body and plain text worked out from the body", async () => {
    const w = world();
    const created = await createNote(w.notes);
    if (!created.ok) throw new Error(created.error);
    expect(await saveNote(w.notes, created.id, "  Garden\nplan ", doc("Plant tulips"))).toEqual({ ok: true });
    const note = await w.notes.getNote(created.id as ItemId);
    expect(note).toMatchObject({ title: "Garden plan", body: doc("Plant tulips"), bodyText: "Plant tulips" });
  });

  it("refuses an oversized body without saving anything", async () => {
    const w = world();
    const created = await createNote(w.notes);
    if (!created.ok) throw new Error(created.error);
    const result = await saveNote(w.notes, created.id, "Big", doc("a".repeat(BODY_MAX_BYTES)));
    expect(result).toEqual({ ok: false, error: "This note is too long to save. Try splitting it in two." });
    expect((await w.notes.getNote(created.id as ItemId))?.title).toBe("");
  });

  it("refuses a title over 500 characters and a body that is not a document", async () => {
    const w = world();
    const created = await createNote(w.notes);
    if (!created.ok) throw new Error(created.error);
    expect((await saveNote(w.notes, created.id, "x".repeat(501), doc("a"))).ok).toBe(false);
    expect((await saveNote(w.notes, created.id, "ok", "<p>hi</p>")).ok).toBe(false);
    expect((await saveNote(w.notes, "not-an-id", "ok", doc("a"))).ok).toBe(false);
  });

  it("reports a failed write as something to try again", async () => {
    const w = world();
    expect(await saveNote(w.notes, "00000000-0000-4000-8000-0000000000ff", "x", doc("a"))).toEqual({
      ok: false,
      error: "That did not save. Try again.",
    });
  });
});

describe("listNoteRows", () => {
  it("lists notes newest edit first with first line, area and edit time", async () => {
    const older = makeItem({ type: "note", title: "Older", areaId: home.id, updatedAt: new Date("2026-09-30T09:00:00Z") });
    const newer = makeItem({ type: "note", title: "", updatedAt: new Date("2026-10-06T10:05:00Z") });
    const task = makeItem({ title: "A task" });
    const w = world([older, newer, task]);
    w.store.bodyText.set(older.id, "\nFirst line\nsecond line");
    const { rows } = await listNoteRows(w.notes, w.items, null, NOW, TZ, "24");
    expect(rows).toEqual([
      { id: newer.id, title: "Untitled note", firstLine: "", areaId: null, areaName: null, areaColor: null, edited: "Edited today, 11:05" },
      { id: older.id, title: "Older", firstLine: "First line", areaId: home.id, areaName: "Home", areaColor: null, edited: "Edited 30 Sept" },
    ]);
  });

  it("filters to notes that match a search", async () => {
    const garden = makeItem({ type: "note", title: "Garden" });
    const w = world([garden, makeItem({ type: "note", title: "Trip" }), makeItem({ title: "Garden task" })]);
    const { rows } = await listNoteRows(w.notes, w.items, "garden", NOW, TZ, "24");
    expect(rows.map((r) => r.id)).toEqual([garden.id]);
  });
});

describe("listNoteRows paging", () => {
  const many = (n: number) =>
    Array.from({ length: n }, (_, i) => makeItem({ type: "note", title: `N${i}`, updatedAt: new Date(NOW.getTime() - i * 60_000) }));

  it("shows the first 50 newest and says more wait", async () => {
    const w = world(many(120));
    const { rows, more } = await listNoteRows(w.notes, w.items, null, NOW, TZ, "24");
    expect(rows).toHaveLength(NOTES_PAGE);
    expect(rows[0].title).toBe("N0");
    expect(more).toBe(true);
  });

  it("adds a page at a time, and stops saying more at the end", async () => {
    const w = world(many(120));
    const two = await listNoteRows(w.notes, w.items, null, NOW, TZ, "24", 2);
    expect(two.rows).toHaveLength(100);
    expect(two.more).toBe(true);
    const three = await listNoteRows(w.notes, w.items, null, NOW, TZ, "24", 3);
    expect(three.rows).toHaveLength(120);
    expect(three.more).toBe(false);
  });

  it("caps the list at 200 notes and offers no more past it", async () => {
    const w = world(many(260));
    const { rows, more } = await listNoteRows(w.notes, w.items, null, NOW, TZ, "24", 99);
    expect(rows).toHaveLength(NOTES_LIMIT);
    expect(more).toBe(false);
  });

  it("reads the page count from the address, one by default", () => {
    expect([undefined, "x", "0", "2.5", "3", "99", ["2", "3"]].map(readNotePages)).toEqual([1, 1, 1, 1, 3, 4, 2]);
  });
});

describe("links", () => {
  it("links two items once each way: a link back is its own, and shows under Linked from", async () => {
    const note = makeItem({ type: "note", title: "N" });
    const task = makeItem({ title: "T" });
    const w = world([note, task]);
    expect(await linkItems(w.notes, note.id, task.id)).toEqual({ ok: true });
    expect(await linkItems(w.notes, note.id, task.id)).toEqual({ ok: true });
    expect(w.store.links).toHaveLength(1);
    expect(await linkItems(w.notes, task.id, note.id)).toEqual({ ok: true });
    expect(w.store.links).toHaveLength(2);
  });

  it("refuses to link an item to itself", async () => {
    const note = makeItem({ type: "note" });
    const w = world([note]);
    expect(await linkItems(w.notes, note.id, note.id)).toEqual({ ok: false, error: "A note cannot link to itself." });
    expect(w.store.links).toHaveLength(0);
  });

  it("lists its own links under Connected and links from other items under Linked from", async () => {
    const note = makeItem({ type: "note", title: "Garden" });
    const other = makeItem({ type: "note", title: "Bulbs" });
    const task = makeItem({ title: "Buy compost", status: "done" });
    const w = world([note, other, task]);
    await linkItems(w.notes, note.id, task.id);
    await linkItems(w.notes, other.id, note.id);
    const view = await loadNote(w.notes, w.items, note.id, NOW, TZ, "24");
    expect(view?.connected).toEqual([
      expect.objectContaining({ id: task.id, title: "Buy compost", done: true, backlink: false, href: `/today?item=${task.id}` }),
    ]);
    expect(view?.backlinks).toEqual([expect.objectContaining({ id: other.id, title: "Bulbs", backlink: true, href: `/notes/${other.id}` })]);
    await unlinkItems(w.notes, view?.backlinks[0].linkId);
    const after = await loadNote(w.notes, w.items, note.id, NOW, TZ, "24");
    expect(after?.connected.map((c) => c.id)).toEqual([task.id]);
    expect(after?.backlinks).toEqual([]);
  });

  it("hides links to deleted items", async () => {
    const note = makeItem({ type: "note" });
    const task = makeItem({ title: "T" });
    const w = world([note, task]);
    await linkItems(w.notes, note.id, task.id);
    w.store.items.splice(w.store.items.indexOf(task), 1);
    expect((await loadNote(w.notes, w.items, note.id, NOW, TZ, "24"))?.connected).toEqual([]);
  });
});

describe("createLinkedNote", () => {
  it("makes a note in the task's area, linked to the task, listed under the task's Linked from", async () => {
    const task = makeItem({ title: "Plan trip", areaId: home.id as AreaId });
    const w = world([task]);
    const created = await createLinkedNote(w.notes, w.items, task.id);
    if (!created.ok) throw new Error(created.error);
    expect(await w.notes.getNote(created.id as ItemId)).toMatchObject({ areaId: home.id, title: "" });
    expect(await linkedNotes(w.notes, task.id)).toEqual([]);
    expect((await loadBacklinks(w.notes, task.id)).map((n) => [n.id, n.backlink])).toEqual([[created.id, true]]);
  });

  it("only lists notes among a task's linked items", async () => {
    const task = makeItem({ title: "T" });
    const other = makeItem({ title: "Other task" });
    const w = world([task, other]);
    await linkItems(w.notes, task.id, other.id);
    expect(await linkedNotes(w.notes, task.id)).toEqual([]);
  });

  it("refuses an item that is gone", async () => {
    const w = world();
    expect((await createLinkedNote(w.notes, w.items, "00000000-0000-4000-8000-0000000000ff")).ok).toBe(false);
    expect(w.store.items).toHaveLength(0);
  });
});

describe("searchItems", () => {
  it("finds every type, with a link to where each opens", async () => {
    const note = makeItem({ type: "note", title: "Ferry times" });
    const task = makeItem({ title: "Book the ferry" });
    const w = world([note, task]);
    const rows = await searchItems(w.notes, w.items, " ferry ");
    expect(rows.map((r) => r.href).sort()).toEqual([`/notes/${note.id}`, `/today?item=${task.id}`].sort());
  });

  it("does not search for nothing", async () => {
    const w = world([makeItem({ title: "x" })]);
    expect(await searchItems(w.notes, w.items, "   ")).toEqual([]);
    expect(await searchItems(w.notes, w.items, "x".repeat(201))).toEqual([]);
  });

  describe("with #tags", () => {
    const at = (iso: string) => new Date(iso);
    const ferryTask = makeItem({ title: "Book the ferry", updatedAt: at("2026-10-01T00:00:00Z") });
    const ferryNote = makeItem({ type: "note", title: "Ferry times", updatedAt: at("2026-10-03T00:00:00Z") });
    const bulbs = makeItem({ title: "Buy bulbs", status: "done", updatedAt: at("2026-10-02T00:00:00Z") });
    const series = makeItem({
      title: "Water the ferns",
      schedule: { kind: "day", on: "2026-10-01" as LocalDate },
      recurrence: { kind: "series", rule: { freq: "daily", interval: 1, end: { kind: "never" } } },
    });
    const override = makeItem({
      title: "Water the ferns by the ferry",
      schedule: { kind: "day", on: "2026-10-02" as LocalDate },
      recurrence: { kind: "override", seriesId: series.id, originalOn: "2026-10-02" as LocalDate },
    });
    function tagged() {
      const w = world([ferryTask, ferryNote, bulbs, series, override].map((i) => ({ ...i })));
      w.tag(ferryTask.id, "Trip");
      w.tag(bulbs.id, "trip", "garden");
      w.tag(series.id, "garden");
      return w;
    }
    const titles = (rows: { title: string }[]) => rows.map((r) => r.title);

    it("keeps word matches to items carrying the tag, in any case", async () => {
      const w = tagged();
      expect(titles(await searchItems(w.notes, w.items, "ferry #TRIP"))).toEqual(["Book the ferry"]);
    });

    it("lists everything carrying the tags when there are no words, most recently edited first", async () => {
      const w = tagged();
      expect(titles(await searchItems(w.notes, w.items, "#trip"))).toEqual(["Buy bulbs", "Book the ferry"]);
      expect(titles(await searchItems(w.notes, w.items, "#trip #garden"))).toEqual(["Buy bulbs"]);
    });

    it("counts an override as wearing its series' tags", async () => {
      const w = tagged();
      expect(titles(await searchItems(w.notes, w.items, "ferry #garden"))).toEqual(["Water the ferns by the ferry"]);
    });

    it("finds an older tagged match even when more than 30 newer untagged items match the words", async () => {
      const w = tagged();
      const newer = Array.from({ length: 31 }, (_, n) => makeItem({ title: `Ferry note ${n}`, updatedAt: at("2026-10-20T00:00:00Z") }));
      w.store.items.push(...newer);
      expect(titles(await searchItems(w.notes, w.items, "ferry #trip"))).toEqual(["Book the ferry"]);
    });

    it("finds nothing for a tag that does not exist, words or not", async () => {
      const w = tagged();
      expect(await searchItems(w.notes, w.items, "#nope")).toEqual([]);
      expect(await searchItems(w.notes, w.items, "ferry #trip #nope")).toEqual([]);
    });
  });
});

const refDoc = (...refs: { id: string; type: "note" | "task" }[]) => ({
  type: "doc",
  content: [
    {
      type: "paragraph",
      content: refs.map((r) => ({
        type: "text",
        text: "ref",
        marks: [{ type: "link", attrs: { href: r.type === "note" ? `/notes/${r.id}` : `/today?item=${r.id}` } }],
      })),
    },
  ],
});

describe("Linked from", () => {
  it("lists every live item linking here, newest link first, and leaves out deleted ones until restored", async () => {
    const task = makeItem({ title: "Fix the gate" });
    const a = makeItem({ type: "note", title: "Garden" });
    const b = makeItem({ title: "Buy hinges" });
    const w = world([task, a, b]);
    await linkItems(w.notes, a.id, task.id);
    await linkItems(w.notes, b.id, task.id);
    await linkItems(w.notes, task.id, a.id);
    expect((await loadBacklinks(w.notes, task.id)).map((r) => [r.title, r.type])).toEqual([
      ["Buy hinges", "task"],
      ["Garden", "note"],
    ]);
    w.store.items.splice(w.store.items.indexOf(a), 1);
    expect((await loadBacklinks(w.notes, task.id)).map((r) => r.id)).toEqual([b.id]);
    w.store.items.push(a);
    expect((await loadBacklinks(w.notes, task.id)).map((r) => r.id)).toEqual([b.id, a.id]);
  });

  it("shows at most 50", async () => {
    const task = makeItem({ title: "Hub" });
    const many = Array.from({ length: 60 }, (_, i) => makeItem({ type: "note", title: `N${i}` }));
    const w = world([task, ...many]);
    for (const n of many) await linkItems(w.notes, n.id, task.id);
    expect(await loadBacklinks(w.notes, task.id)).toHaveLength(50);
  });
});

describe("references in a note", () => {
  it("links the note to each item it references when it saves, once", async () => {
    const task = makeItem({ title: "Fix the gate" });
    const other = makeItem({ type: "note", title: "Hinges" });
    const w = world([task, other]);
    const created = await createNote(w.notes);
    if (!created.ok) throw new Error(created.error);
    const body = refDoc({ id: task.id, type: "task" }, { id: other.id, type: "note" });
    expect(await saveNote(w.notes, created.id, "Garden", body)).toEqual({ ok: true });
    expect((await loadBacklinks(w.notes, task.id)).map((r) => r.id)).toEqual([created.id]);
    expect((await loadBacklinks(w.notes, other.id)).map((r) => r.id)).toEqual([created.id]);
    expect((await w.notes.getNote(created.id as ItemId))?.body).toEqual(body);
    await saveNote(w.notes, created.id, "Garden", refDoc({ id: task.id, type: "task" }));
    expect(w.store.links).toHaveLength(2);
  });

  it("skips a reference to itself or to an item that is gone, and still saves", async () => {
    const w = world();
    const created = await createNote(w.notes);
    if (!created.ok) throw new Error(created.error);
    const gone = "00000000-0000-4000-8000-0000000000ee";
    const result = await saveNote(w.notes, created.id, "Self", refDoc({ id: created.id, type: "note" }, { id: gone, type: "task" }));
    expect(result).toEqual({ ok: true });
    expect(w.store.links).toEqual([]);
  });

  it("does not duplicate a link the note already has", async () => {
    const note = makeItem({ type: "note" });
    const task = makeItem({ title: "T" });
    const w = world([note, task]);
    await linkItems(w.notes, note.id, task.id);
    await linkReferences(w.notes, note.id, [task.id]);
    expect(w.store.links).toHaveLength(1);
  });
});

describe("createNote with a title", () => {
  it("makes a note with that title, for the [[ autocomplete's Create note", async () => {
    const w = world();
    const created = await createNote(w.notes, null, "  Seed\nlist ");
    if (!created.ok) throw new Error(created.error);
    expect((await w.notes.getNote(created.id as ItemId))?.title).toBe("Seed list");
    expect((await createNote(w.notes, null, "x".repeat(501))).ok).toBe(false);
  });
});

describe("search counts", () => {
  it("says how many live items link to each hit", async () => {
    const task = makeItem({ title: "Ferry booking" });
    const a = makeItem({ type: "note", title: "Trip" });
    const b = makeItem({ type: "note", title: "Packing" });
    const w = world([task, a, b]);
    await linkItems(w.notes, a.id, task.id);
    await linkItems(w.notes, b.id, task.id);
    w.store.items.splice(w.store.items.indexOf(b), 1);
    const rows = await searchItems(w.notes, w.items, "ferry");
    expect(rows.map((r) => [r.id, r.linkedFrom])).toEqual([[task.id, 1]]);
  });

  it("leaves the counts out when they cannot be read cheaply", async () => {
    const task = makeItem({ title: "Ferry booking" });
    const w = world([task]);
    w.notes.backlinkCounts = async () => null;
    const rows = await searchItems(w.notes, w.items, "ferry");
    expect(rows[0].linkedFrom).toBeUndefined();
  });

  it("counts on every page Show more adds", async () => {
    const hub = makeItem({ type: "note", title: "Hub" });
    const many = Array.from({ length: 40 }, (_, i) => makeItem({ title: `Ferry ${i}`, updatedAt: new Date(Date.UTC(2026, 9, 1, 0, i)) }));
    const w = world([hub, ...many]);
    for (const m of many) await linkItems(w.notes, hub.id, m.id);
    const page = await searchPage(w.notes, w.items, "ferry", 2);
    expect(page.rows).toHaveLength(40);
    expect(page.rows.every((r) => r.linkedFrom === 1)).toBe(true);
  });
});

describe("searchPage", () => {
  const at = (n: number) => new Date(Date.UTC(2026, 9, 1, 0, n));
  /** `n` tasks matching "ferry", the later the number the newer the edit. */
  function ferries(n: number) {
    return world(Array.from({ length: n }, (_, i) => makeItem({ title: `Ferry ${i}`, updatedAt: at(i) })));
  }
  const ids = (rows: { id: string }[]) => rows.map((r) => r.id);

  it("says when each result is, or is due, and its area, so results sharing a title can be told apart", async () => {
    const w = world([
      makeItem({ title: "Ferry a", areaId: home.id, schedule: { kind: "timed", start: new Date("2026-10-08T08:30:00Z"), end: new Date("2026-10-08T09:30:00Z") } }),
      makeItem({ title: "Ferry b", dueOn: "2026-10-09" as LocalDate }),
      makeItem({ title: "Ferry c" }),
      makeItem({ title: "Ferry d", type: "note" }),
    ]);
    const { rows } = await searchPage(w.notes, w.items, "ferry", 1, TZ, "12");
    expect(rows.map((r) => [r.title, r.when, r.area?.name ?? null]).sort()).toEqual([
      ["Ferry a", "Thursday 8 October, 9:30\u00a0AM", "Home"],
      ["Ferry b", "Due Friday 9 October", null],
      ["Ferry c", null, null],
      ["Ferry d", null, null],
    ]);
    // The palette and the link picker stay one line each, and ask for none of it.
    expect((await searchItems(w.notes, w.items, "ferry", TZ))[0]).not.toHaveProperty("when");
  });

  it("shows the best 30 and offers more when more match", async () => {
    const w = ferries(75);
    const one = await searchPage(w.notes, w.items, "ferry", 1);
    expect(one.rows).toHaveLength(30);
    expect(one.more).toBe(true);
  });

  it("pages the next 30 after the first, with none shown twice, until the matches run out", async () => {
    const w = ferries(75);
    const two = await searchPage(w.notes, w.items, "ferry", 2);
    expect(two.rows).toHaveLength(60);
    expect(two.more).toBe(true);
    expect(new Set(ids(two.rows)).size).toBe(60);
    const one = await searchPage(w.notes, w.items, "ferry", 1);
    expect(ids(two.rows).slice(0, 30)).toEqual(ids(one.rows));
    const three = await searchPage(w.notes, w.items, "ferry", 3);
    expect(three.rows).toHaveLength(75);
    expect(three.more).toBe(false);
    expect(new Set(ids(three.rows)).size).toBe(75);
    expect((await searchPage(w.notes, w.items, "ferry", 9)).rows).toHaveLength(75);
  });

  it("offers no more when exactly 30 match, or fewer", async () => {
    const w = ferries(30);
    expect(await searchPage(w.notes, w.items, "ferry", 1)).toMatchObject({ more: false });
    const few = ferries(4);
    expect(await searchPage(few.notes, few.items, "ferry", 1)).toMatchObject({ more: false });
  });

  it("keeps the tags on every page", async () => {
    const w = ferries(70);
    w.store.items.forEach((item, i) => i % 2 === 0 && w.tag(item.id, "trip"));
    const two = await searchPage(w.notes, w.items, "ferry #trip", 2);
    expect(two.rows).toHaveLength(35);
    expect(two.more).toBe(false);
    expect(two.rows.every((r) => Number(r.title.split(" ")[1]) % 2 === 0)).toBe(true);
  });

  it("reads a bad page count as one page, and an empty query as nothing", async () => {
    const w = ferries(40);
    expect((await searchPage(w.notes, w.items, "ferry", 0)).rows).toHaveLength(30);
    expect((await searchPage(w.notes, w.items, "ferry", Number.NaN)).rows).toHaveLength(30);
    expect(await searchPage(w.notes, w.items, "  ", 2)).toEqual({ rows: [], more: false });
  });

  it("asks for no more in the palette's search, which shows the best 30 only", async () => {
    const w = ferries(40);
    expect(await searchItems(w.notes, w.items, "ferry")).toHaveLength(30);
  });

  it("reads the page count from the address", () => {
    expect(readSearchPages(undefined)).toBe(1);
    expect(readSearchPages("3")).toBe(3);
    expect(readSearchPages(["2", "5"])).toBe(2);
    expect(readSearchPages("1.5")).toBe(1);
    expect(readSearchPages("-2")).toBe(1);
    expect(readSearchPages("999")).toBe(SEARCH_MAX_PAGES);
  });

  it("says how many and in what order", () => {
    expect(searchCountLine(1, false, true)).toBe("One result, best matches first");
    expect(searchCountLine(30, true, true)).toBe("30 results so far, best matches first");
    expect(searchCountLine(4, false, false)).toBe("4 results, most recently edited first");
  });
});
