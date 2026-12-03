import type { AreaId, Item, ItemId, ItemType } from "@/domain/item";

export type LinkId = string & { readonly __brand: "LinkId" };

/** A note as the editor needs it. `body` is Tiptap JSON; `bodyText` its plain text, which search reads. */
export type Note = {
  id: ItemId;
  title: string;
  body: unknown | null;
  bodyText: string;
  areaId: AreaId | null;
  createdAt: Date;
  updatedAt: Date;
};

/** A note in a list: no body, only the start of its text. */
export type NoteSummary = Omit<Note, "body" | "bodyText"> & { excerpt: string };

/**
 * One end of a link, seen from the item asked about. `outgoing` is a link this
 * item made; `incoming` is a backlink, made from the other item.
 */
export type LinkedItem = { linkId: LinkId; direction: "outgoing" | "incoming"; item: Item };

export type SearchHit = { item: Item; snippet: string };

export type NoteContent = { title: string; body: unknown; bodyText: string };

/**
 * Persistence for notes and links. Every read leaves out soft-deleted items,
 * including items at the far end of a link.
 */
export interface NotesRepo {
  /** Live notes, most recently edited first, at most `limit` (never more than one past `NOTES_LIMIT`, so a caller can tell whether more exist). */
  listNotes(limit?: number): Promise<NoteSummary[]>;
  getNote(id: ItemId): Promise<Note | null>;
  createNote(input: { title: string; areaId: AreaId | null }): Promise<Note>;
  /** Writes title and body of a live note. Throws if there is no such note. */
  saveNote(id: ItemId, content: NoteContent): Promise<Note>;
  /**
   * Full-text search over items of every type (or one type), best match first, at most 30. With `tags`, only
   * items carrying every one of them, by name in any case; an override carries its series' tags.
   */
  search(query: string, options?: { type?: ItemType; tags?: readonly string[] }): Promise<SearchHit[]>;
  /**
   * The matches after the first page `search` gave (`shown`), at most `count`, and whether more are left: best
   * match first where the database pages `search_items` (migration 0021); where it still has the 0016 function,
   * which stops at 30, every other match, most recently edited first.
   */
  searchRest(
    query: string,
    options: { type?: ItemType; tags?: readonly string[] },
    shown: readonly ItemId[],
    count: number,
  ): Promise<{ hits: SearchHit[]; more: boolean }>;
  linksFor(itemId: ItemId): Promise<LinkedItem[]>;
  /**
   * Live items linking to this one ("Linked from"), newest link first, at most `limit` (never more than
   * `BACKLINKS_LIMIT`). One read of the links by target (index `links_user_to`), then one of their items.
   */
  backlinksFor(itemId: ItemId, limit?: number): Promise<LinkedItem[]>;
  /**
   * How many live items link to each of these, for search results. Null when the answer would take more
   * than one bounded read (`BACKLINK_COUNT_SCAN` links), so the caller shows no counts rather than wrong ones.
   */
  backlinkCounts(itemIds: readonly ItemId[]): Promise<Map<ItemId, number> | null>;
  /** Creates a reference link from one item to another. Linking twice leaves one link. */
  link(fromId: ItemId, toId: ItemId): Promise<void>;
  unlink(linkId: LinkId): Promise<void>;
}

export const SEARCH_LIMIT = 30;

/** The most items one "Linked from" list shows. */
export const BACKLINKS_LIMIT = 50;
/** Links read past the shown ones, so deleted sources do not leave the list short. */
export const BACKLINKS_SCAN = 100;
/** The most links one search-result count read looks at. */
export const BACKLINK_COUNT_SCAN = 600;

/**
 * How many pages of search results "Show more" reaches: 330 results, as far as `search_items` pages (an offset of
 * at most 300, 60 rows a call). One address never asks for an unbounded read.
 */
export const SEARCH_MAX_PAGES = 11;

/** The most notes one list read returns; the notes page asks for more a page at a time. */
export const NOTES_LIMIT = 200;
