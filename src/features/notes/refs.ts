import type { ItemId, ItemType } from "@/domain/item";
import { SELECTED_ITEM_PARAM } from "@/features/day/types";
import type { DocNode } from "./doc";

/**
 * Item references inside a note: a link mark whose href is the in-app address of
 * an item, `/notes/<id>` for a note and `/today?item=<id>` for anything else. The
 * `[[` autocomplete in the editor writes them; saving a note links it to each.
 */

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const NOTE_REF = new RegExp(`^/notes/(${UUID})$`, "i");
const ITEM_REF = new RegExp(`^/today\\?${SELECTED_ITEM_PARAM}=(${UUID})$`, "i");

/** The most references one save turns into links. A note holding more still saves; the rest stay plain links. */
export const REFS_MAX = 50;

/** The address a reference to this item points at. */
export function refHref(item: { id: string; type: ItemType }): string {
  return item.type === "note" ? `/notes/${item.id}` : `/today?${SELECTED_ITEM_PARAM}=${item.id}`;
}

/** The item a reference points at, or null when the href is not one. */
export function parseRef(href: string): ItemId | null {
  const m = NOTE_REF.exec(href) ?? ITEM_REF.exec(href);
  return m ? (m[1].toLowerCase() as ItemId) : null;
}

/** The distinct items a document references, in reading order, at most `REFS_MAX`. */
export function referencedIds(doc: DocNode | null): ItemId[] {
  const found = new Set<ItemId>();
  const walk = (n: DocNode) => {
    if (found.size >= REFS_MAX) return;
    for (const m of n.marks ?? []) {
      const href = m.type === "link" ? m.attrs?.href : null;
      const id = typeof href === "string" ? parseRef(href) : null;
      if (id && found.size < REFS_MAX) found.add(id);
    }
    n.content?.forEach(walk);
  };
  if (doc) walk(doc);
  return [...found];
}

/** The query typed after an open `[[` that ends the text, or null when the text does not end in one. */
export function openRef(textBefore: string): string | null {
  const m = /\[\[([^[\]\n]{0,80})$/.exec(textBefore);
  return m ? m[1] : null;
}
