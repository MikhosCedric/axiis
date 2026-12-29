import { quickItem } from "@/features/actions/quick-item";
import { formatClock, type Clock } from "@/lib/clock";
import { toLocalDate } from "@/lib/dates";
import { z } from "zod";
import type { AreaId, Item, ItemId } from "@/domain/item";
import { idSchema } from "@/domain/item-schema";
import { sameTag, type TagName } from "@/domain/tag";
import type { ItemsRepo } from "@/lib/items/repo";
import { NOTES_LIMIT, SEARCH_LIMIT, SEARCH_MAX_PAGES, type LinkId, type NotesRepo } from "@/lib/notes/repo";
import { saveFailure } from "@/lib/quota";
import { parseItemId } from "@/features/detail/commands";
import { whenOf } from "@/features/tags/commands";
import { splitTagTerms } from "@/features/tags/model";
import { formatDayHeading } from "@/features/today/format";
import type { ActionResult } from "@/features/today/commands";
import { SAVE_FAILED } from "./autosave";
import { NOTE_TITLE_MAX, parseBody } from "./doc";
import { referencedIds } from "./refs";
import {
  connectedRow,
  displayTitle,
  firstLine,
  formatEdited,
  hrefFor,
  type ConnectedRow,
  type Created,
  type NoteRow,
  type NoteView,
  type SearchRow,
  NOTES_PAGE,
} from "./model";

const titleSchema = z
  .string()
  .max(NOTE_TITLE_MAX)
  .transform((s) => s.replace(/\s*\n\s*/g, " ").trim());
export const QUERY_MAX = 200;
const querySchema = z.string().trim().min(1).max(QUERY_MAX);

const MISSING = "That note is not here any more.";
const NOT_SAVED = SAVE_FAILED;
const TOO_LARGE = "This note is too long to save. Try splitting it in two.";

/**
 * Parses a search box value, or null when there is nothing worth searching for.
 * Control characters become spaces: HTML cannot carry a NUL, so a query holding
 * one renders differently on the server and in the browser.
 */
export function parseQuery(raw: unknown): string | null {
  const q = querySchema.safeParse(typeof raw === "string" ? raw.replace(/[\u0000-\u001f\u007f]/g, " ") : raw);
  return q.success ? q.data : null;
}

export async function listNoteRows(
  notes: NotesRepo,
  items: ItemsRepo,
  query: string | null,
  now: Date,
  timeZone: string,
  clock: Clock,
  pages = 1,
): Promise<{ rows: NoteRow[]; more: boolean }> {
  const areas = new Map((await items.listAreas()).map((a) => [a.id as string, a]));
  const areaName = (id: AreaId | null) => areas.get(id ?? "")?.name ?? null;
  const areaColor = (id: AreaId | null) => areas.get(id ?? "")?.color ?? null;
  if (query) {
    const hits = await notes.search(query, { type: "note" });
    return { more: false, rows: hits.map(({ item, snippet }) => ({
      id: item.id,
      title: displayTitle(item),
      firstLine: snippet,
      areaId: item.areaId,
      areaName: areaName(item.areaId),
      areaColor: areaColor(item.areaId),
      edited: formatEdited(item.updatedAt, now, timeZone, clock),
    })) };
  }
  // One row past the page says whether "Show more" has anything to show.
  const size = Math.min(pages * NOTES_PAGE, NOTES_LIMIT);
  const found = await notes.listNotes(size + 1);
  return { more: found.length > size && size < NOTES_LIMIT, rows: found.slice(0, size).map((n) => ({
    id: n.id,
    title: displayTitle({ type: "note", title: n.title }),
    firstLine: firstLine(n.excerpt),
    areaId: n.areaId,
    areaName: areaName(n.areaId),
    areaColor: areaColor(n.areaId),
    edited: formatEdited(n.updatedAt, now, timeZone, clock),
  })) };
}

export async function loadNote(
  notes: NotesRepo,
  items: ItemsRepo,
  rawId: unknown,
  now: Date,
  timeZone: string,
  clock: Clock,
): Promise<NoteView | null> {
  const id = parseItemId(rawId);
  if (!id) return null;
  const note = await notes.getNote(id);
  if (!note) return null;
  const [areas, links, backlinks] = await Promise.all([items.listAreas(), notes.linksFor(id), notes.backlinksFor(id)]);
  return {
    note: { id: note.id, title: note.title, body: note.body, areaId: note.areaId },
    edited: formatEdited(note.updatedAt, now, timeZone, clock),
    areas: areas.map((a) => ({ id: a.id, name: a.name, color: a.color })),
    connected: links.filter((l) => l.direction === "outgoing").map(connectedRow),
    backlinks: backlinks.map(connectedRow),
  };
}

/** Notes this item links to, for the detail panel's Notes field. Notes linking here are under "Linked from" instead. */
export async function linkedNotes(notes: NotesRepo, id: ItemId): Promise<ConnectedRow[]> {
  return (await notes.linksFor(id)).filter((l) => l.direction === "outgoing" && l.item.type === "note").map(connectedRow);
}

/** Live items linking to this one, newest link first, bounded: the "Linked from" list. */
export async function loadBacklinks(notes: NotesRepo, id: ItemId): Promise<ConnectedRow[]> {
  return (await notes.backlinksFor(id)).map(connectedRow);
}

export async function createNote(notes: NotesRepo, rawAreaId: unknown = null, rawTitle: unknown = ""): Promise<Created> {
  const areaId = z.nullable(idSchema).safeParse(rawAreaId);
  if (!areaId.success) return { ok: false, error: "That area could not be found." };
  const title = titleSchema.safeParse(rawTitle ?? "");
  if (!title.success) return { ok: false, error: `A title can be up to ${NOTE_TITLE_MAX} characters.` };
  try {
    const note = await notes.createNote({ title: title.data, areaId: areaId.data as AreaId | null });
    return { ok: true, id: note.id };
  } catch (error) {
    return { ok: false, error: saveFailure(error, "A new note could not be made. Try again.") };
  }
}

/** Saves title and body. The plain text for search is worked out here from the parsed body, never taken from the client. */
export async function saveNote(notes: NotesRepo, rawId: unknown, rawTitle: unknown, rawBody: unknown): Promise<ActionResult> {
  const id = parseItemId(rawId);
  if (!id) return { ok: false, error: MISSING };
  const title = titleSchema.safeParse(rawTitle);
  if (!title.success) return { ok: false, error: `A title can be up to ${NOTE_TITLE_MAX} characters.` };
  const body = parseBody(rawBody);
  if (!body.ok) return { ok: false, error: body.reason === "too-large" ? TOO_LARGE : NOT_SAVED };
  try {
    await notes.saveNote(id, { title: title.data, body: body.doc, bodyText: body.text });
  } catch {
    return { ok: false, error: NOT_SAVED };
  }
  await linkReferences(notes, id, referencedIds(body.doc));
  return { ok: true };
}

/**
 * Links a note to each item it references (`[[` in the editor), so the item lists it under "Linked from".
 * Only adds: taking a reference out of the text keeps the link, which the Connected list can remove. A
 * reference to an item that is gone, or a link that fails, is skipped; the note itself is already saved.
 */
export async function linkReferences(notes: NotesRepo, noteId: ItemId, refs: readonly ItemId[]): Promise<void> {
  const wanted = refs.filter((id) => id !== noteId);
  if (wanted.length === 0) return;
  let linked: Set<string>;
  try {
    linked = new Set((await notes.linksFor(noteId)).filter((l) => l.direction === "outgoing").map((l) => l.item.id as string));
  } catch {
    return;
  }
  for (const id of wanted) {
    if (!linked.has(id)) await notes.link(noteId, id).catch(() => undefined);
  }
}

/** The live items carrying every one of the tags, or none when a tag does not exist. */
async function carryingAll(items: ItemsRepo, names: readonly TagName[]): Promise<Item[]> {
  const all = await items.listTagNames();
  const tags = names.map((n) => all.find((t) => sameTag(t.name, n)));
  if (tags.some((t) => !t)) return [];
  const lists = await Promise.all(tags.map((t) => items.listTagged(t!.id)));
  const rest = lists.slice(1).map((l) => new Set(l.map((i) => i.id as string)));
  return lists[0].filter((i) => rest.every((ids) => ids.has(i.id)));
}

/**
 * Search across every item type, for the search page and the link picker.
 * `#name` words keep to items carrying that tag; an override of a tagged
 * series counts, since it wears the series' tags. Word searches put the best
 * match first. With only tags, every item carrying them is listed, most
 * recently edited first.
 */
export async function searchItems(notes: NotesRepo, items: ItemsRepo, rawQuery: unknown, timeZone = "UTC"): Promise<SearchRow[]> {
  return (await searchRows(notes, items, rawQuery, timeZone, null)).rows;
}

/** One page of search results or more, and whether "Show more" has anything left to show. */
export type SearchPage = { rows: SearchRow[]; more: boolean };

/**
 * The search page with `pages` pages of results: the best `SEARCH_LIMIT` matches first, then the other matches,
 * most recently edited first, `SEARCH_LIMIT` more for each page past the first. Only a full first page can have
 * more behind it, so only then is the rest asked for. With only tags, every item carrying them is listed at once.
 */
export async function searchPage(notes: NotesRepo, items: ItemsRepo, rawQuery: unknown, pages: number, timeZone = "UTC", clock: Clock = "24"): Promise<SearchPage> {
  return searchRows(notes, items, rawQuery, timeZone, pages, clock);
}

/** When it starts, or for something with no day, when it is due. Null when neither is set. */
function whenPlannedOrDue(item: Item, timeZone: string, clock: Clock): string | null {
  const { schedule } = item;
  if (schedule.kind === "timed" && item.recurrence.kind !== "series") return `${formatDayHeading(toLocalDate(schedule.start, timeZone))}, ${formatClock(schedule.start, timeZone, clock)}`;
  if (schedule.kind !== "unscheduled") return whenOf(item, timeZone, clock);
  return item.dueOn ? `Due ${formatDayHeading(item.dueOn)}` : null;
}

/** With `pages` null (the palette and the link picker), only the best matches, and no read to ask whether more are left. */
async function searchRows(notes: NotesRepo, items: ItemsRepo, rawQuery: unknown, timeZone: string, pages: number | null, clock: Clock = "24"): Promise<SearchPage> {
  const query = parseQuery(rawQuery);
  if (!query) return { rows: [], more: false };
  const { text, tags } = splitTagTerms(query);
  // Search is where archived things still show, marked as such: read what is archived beside the search.
  const shelf = Promise.all([items.listAreaSets(), items.listArchivedChecklists()]).then(([sets, lists]) => ({
    areas: new Set<string>((sets.archived ?? []).map((a) => a.id)),
    named: new Map([...sets.active, ...(sets.archived ?? [])].map((a) => [a.id as string, { name: a.name, color: a.color }])),
    lists: new Set<string>((lists ?? []).map((i) => i.id)),
  }));
  const rowMaker = (archived: Awaited<typeof shelf>) => (item: Item, snippet: string): SearchRow => {
    const row: SearchRow = {
      id: item.id,
      type: item.type,
      title: displayTitle(item),
      snippet,
      done: item.status === "done",
      href: hrefFor(item),
      quick: { ...quickItem(item, timeZone), title: displayTitle(item) },
      ...(pages !== null && { when: whenPlannedOrDue(item, timeZone, clock), area: archived.named.get(item.areaId ?? "") ?? null }),
    };
    const away =
      (item.areaId !== null && archived.areas.has(item.areaId)) || archived.lists.has(item.id) || (item.parentId !== null && archived.lists.has(item.parentId));
    return away ? { ...row, archived: true } : row;
  };
  if (tags.length > 0 && !text) {
    const [tagged, archived] = await Promise.all([carryingAll(items, tags), shelf]);
    const toRow = rowMaker(archived);
    const sorted = [...tagged].sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime()).map((i) => toRow(i, ""));
    return { rows: await withBacklinkCounts(notes, sorted), more: false };
  }
  // Words and tags: the tag filter is part of the search, so an older tagged match is not crowded out by newer untagged ones.
  const [words, options] = tags.length === 0 ? [query, {}] : [text, { tags }];
  const [best, archived] = await Promise.all([notes.search(words, options), shelf]);
  const toRow = rowMaker(archived);
  const rows = best.map(({ item, snippet }) => toRow(item, snippet));
  if (pages === null || best.length < SEARCH_LIMIT) return { rows: await withBacklinkCounts(notes, rows), more: false };
  const shownPages = Math.min(Math.max(1, Math.floor(pages) || 1), SEARCH_MAX_PAGES);
  const rest = await notes.searchRest(words, options, best.map((h) => h.item.id), (shownPages - 1) * SEARCH_LIMIT);
  const all = [...rows, ...rest.hits.map(({ item, snippet }) => toRow(item, snippet))];
  return { rows: await withBacklinkCounts(notes, all), more: rest.more && shownPages < SEARCH_MAX_PAGES };
}

/** Adds "Linked from N" to the rows where a bounded read can say; a failed or oversized read leaves its rows bare. */
async function withBacklinkCounts(notes: NotesRepo, rows: SearchRow[]): Promise<SearchRow[]> {
  if (rows.length === 0) return rows;
  // One bounded read per page of results, at most `SEARCH_MAX_PAGES`; a page whose read gives up keeps no counts.
  const pages: SearchRow[][] = [];
  for (let i = 0; i < rows.length && pages.length < SEARCH_MAX_PAGES; i += SEARCH_LIMIT) pages.push(rows.slice(i, i + SEARCH_LIMIT));
  const found = await Promise.all(pages.map((page) => notes.backlinkCounts(page.map((r) => r.id)).catch(() => null)));
  const counts = new Map<string, number>();
  for (const page of found) for (const [id, n] of page ?? []) counts.set(id, n);
  return rows.map((r) => (counts.has(r.id) ? { ...r, linkedFrom: counts.get(r.id) } : r));
}

/** Links one item to another. Already linked that way counts as done; a link the other way is a separate one ("Linked from"). */
export async function linkItems(notes: NotesRepo, rawFrom: unknown, rawTo: unknown): Promise<ActionResult> {
  const from = parseItemId(rawFrom);
  const to = parseItemId(rawTo);
  if (!from || !to) return { ok: false, error: "That item could not be found." };
  if (from === to) return { ok: false, error: "A note cannot link to itself." };
  try {
    const existing = await notes.linksFor(from);
    if (!existing.some((l) => l.direction === "outgoing" && l.item.id === to)) await notes.link(from, to);
    return { ok: true };
  } catch (error) {
    return { ok: false, error: saveFailure(error, "That link did not save. Try again.") };
  }
}

export async function unlinkItems(notes: NotesRepo, rawLinkId: unknown): Promise<ActionResult> {
  const linkId = idSchema.safeParse(rawLinkId);
  if (!linkId.success) return { ok: false, error: "That link is not here any more." };
  try {
    await notes.unlink(linkId.data as LinkId);
    return { ok: true };
  } catch {
    return { ok: false, error: "That link could not be removed. Try again." };
  }
}

/** Makes an empty note in the item's area, linked from the note to the item. */
export async function createLinkedNote(notes: NotesRepo, items: ItemsRepo, rawItemId: unknown): Promise<Created> {
  const itemId = parseItemId(rawItemId);
  if (!itemId) return { ok: false, error: "That item is not here any more." };
  try {
    const item = await items.get(itemId);
    if (!item) return { ok: false, error: "That item is not here any more." };
    const note = await notes.createNote({ title: "", areaId: item.areaId });
    await notes.link(note.id, item.id);
    return { ok: true, id: note.id };
  } catch (error) {
    return { ok: false, error: saveFailure(error, "A new note could not be made. Try again.") };
  }
}
