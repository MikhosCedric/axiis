import { type QuickItem } from "@/features/actions/model";
import type { AreaColor } from "@/domain/area-color";
import type { AreaId, Item, ItemId, ItemType } from "@/domain/item";
import { toLocalDate } from "@/lib/dates";
import type { ActionResult } from "@/features/today/commands";
import { formatClock, type Clock } from "@/lib/clock";
import { NOTES_LIMIT, SEARCH_MAX_PAGES } from "@/lib/notes/repo";
import { refHref } from "./refs";

/** Notes shown at first, and added by each "Show more". */
export const NOTES_PAGE = 50;
export const NOTES_PAGE_PARAM = "pages";
const MAX_PAGES = Math.floor(NOTES_LIMIT / NOTES_PAGE);

/** How many pages the address asks for: one unless it names a whole number from 1 to the most the read allows. */
export function readNotePages(raw: string | string[] | undefined): number {
  const n = Number(Array.isArray(raw) ? raw[0] : raw);
  return Number.isInteger(n) && n >= 1 ? Math.min(n, MAX_PAGES) : 1;
}

export const SEARCH_PAGE_PARAM = "pages";

/** How many pages of search results the address asks for: one unless it names a whole number from 1, at most `SEARCH_MAX_PAGES`. */
export function readSearchPages(raw: string | string[] | undefined): number {
  const n = Number(Array.isArray(raw) ? raw[0] : raw);
  return Number.isInteger(n) && n >= 1 ? Math.min(n, SEARCH_MAX_PAGES) : 1;
}

/** The line over search results: how many, and in what order. With words the best matches lead; with only tags, the newest edits. */
export function searchCountLine(count: number, more: boolean, words: boolean): string {
  const n = count === 1 ? "One result" : `${count} results`;
  return `${n}${more ? " so far" : ""}, ${words ? "best matches first" : "most recently edited first"}`;
}

export type Created = { ok: true; id: string } | { ok: false; error: string };

/** A note in the list, formatted for the user's zone. */
export type NoteRow = {
  id: ItemId;
  title: string;
  firstLine: string;
  areaId: AreaId | null;
  areaName: string | null;
  areaColor: AreaColor | null;
  edited: string;
};

/** An item on the other end of a link. `backlink` means the link was made from that item. */
export type ConnectedRow = {
  linkId: string;
  id: ItemId;
  type: ItemType;
  title: string;
  done: boolean;
  backlink: boolean;
  href: string;
};

/** A search hit. `linkedFrom` counts the live items linking to it, when that was cheap to read. */
export type SearchRow = {
  id: ItemId;
  type: ItemType;
  title: string;
  snippet: string;
  done: boolean;
  href: string;
  quick: QuickItem;
  linkedFrom?: number;
  /** When it is planned, else due; and its area. On the search page only, where results share titles. */
  when?: string | null;
  area?: { name: string; color: AreaColor | null } | null;
  /** It, its checklist or its area is archived: in no view, but found here. */
  archived?: true;
};

/** Everything the note screen draws, serializable to the client. */
export type NoteView = {
  note: { id: ItemId; title: string; body: unknown | null; areaId: AreaId | null };
  edited: string;
  areas: { id: AreaId; name: string; color: AreaColor | null }[];
  /** Items this note links to. */
  connected: ConnectedRow[];
  /** Live items that link to this note, newest link first, at most `BACKLINKS_LIMIT`. */
  backlinks: ConnectedRow[];
};

/** The writes the notes screens make. Server actions in the app, in-memory fakes in the dev harness. */
export type NotesActions = {
  /** Makes a note, empty or with a title (the `[[` autocomplete's "Create note"). */
  create: (title?: string) => Promise<Created>;
  save: (id: string, content: { title: string; body: unknown }) => Promise<ActionResult>;
  setArea: (id: string, areaId: string | null) => Promise<ActionResult>;
  remove: (id: string) => Promise<ActionResult>;
  /** After leaving a note that was changed or deleted, so pages fetched before then show it as it is. */
  left?: () => Promise<void>;
  search: (query: string) => Promise<SearchRow[]>;
  link: (fromId: string, toId: string) => Promise<ActionResult>;
  unlink: (linkId: string) => Promise<ActionResult>;
  /** Brings deleted notes back. The list offers it right after a delete. */
  restore?: (ids: string[]) => Promise<ActionResult>;
};

export const UNTITLED = "Untitled note";

export const TYPE_WORD: Record<ItemType, string> = { task: "Task", event: "Event", note: "Note", checklist: "Checklist" };

export function displayTitle(item: { type: ItemType; title: string }): string {
  return item.title.trim() || (item.type === "note" ? UNTITLED : "Untitled");
}

/** Where an item opens: a note in its editor, anything else in the Today detail panel. */
export function hrefFor(item: { id: ItemId; type: ItemType }): string {
  return refHref(item);
}

export function firstLine(text: string): string {
  return text.split("\n").find((l) => l.trim())?.trim() ?? "";
}

const dayMonth = new Map<string, Intl.DateTimeFormat>();
function dateFormat(timeZone: string, withYear: boolean) {
  const key = `${timeZone}|${withYear}`;
  let f = dayMonth.get(key);
  if (!f) {
    f = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", ...(withYear && { year: "numeric" }), timeZone });
    dayMonth.set(key, f);
  }
  return f;
}

/** "Edited today, 14:05" (or "2:05 PM"), "Edited 3 Oct", or "Edited 3 Oct 2025" for another year, in the user's zone. */
export function formatEdited(at: Date, now: Date, timeZone: string, clock: Clock): string {
  const day = toLocalDate(at, timeZone);
  const today = toLocalDate(now, timeZone);
  if (day === today) return `Edited today, ${formatClock(at, timeZone, clock)}`;
  return `Edited ${dateFormat(timeZone, day.slice(0, 4) !== today.slice(0, 4)).format(at)}`;
}

export function connectedRow(link: { linkId: string; direction: "outgoing" | "incoming"; item: Item }): ConnectedRow {
  const { item } = link;
  return {
    linkId: link.linkId,
    id: item.id,
    type: item.type,
    title: displayTitle(item),
    done: item.status === "done",
    backlink: link.direction === "incoming",
    href: hrefFor(item),
  };
}
