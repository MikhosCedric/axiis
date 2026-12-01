import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { AreaId, ItemId, ItemType } from "@/domain/item";
import { sameTag } from "@/domain/tag";
import { ITEM_COLUMNS, itemFromRow } from "@/lib/items/mappers";
import { LINK_COLUMNS, NOTE_COLUMNS, NOTE_SUMMARY_COLUMNS, linkFromRow, noteFromRow, noteSummaryFromRow, searchHitFromRow } from "./mappers";
import {
  BACKLINK_COUNT_SCAN,
  BACKLINKS_LIMIT,
  BACKLINKS_SCAN,
  NOTES_LIMIT,
  SEARCH_LIMIT,
  type LinkId, type LinkedItem, type Note, type NoteContent, type NoteSummary, type NotesRepo, type SearchHit } from "./repo";

type QueryResult = { data: unknown; error: { message: string; code?: string } | null };

export class NotesRepoError extends Error {
  override name = "NotesRepoError";
}

function unwrap<T>(operation: string, { data, error }: QueryResult, parse: (raw: unknown) => T): T {
  if (error) throw new NotesRepoError(`notes.${operation} failed: ${error.message}`, { cause: error });
  return parse(data);
}

const rows = (raw: unknown) => z.array(z.unknown()).parse(raw);

/** PostgREST's code for an RPC it cannot find, and Postgres's for a missing function. */
const MISSING_FUNCTION = new Set(["PGRST202", "42883"]);

/** Postgres's default name for `links`' `foreign key (user_id, from_id)` in migration 0001. */
export const LINK_SOURCE_FK = "links_user_id_from_id_fkey";

/** Row Level Security scopes every query to the client's signed-in user, and `user_id` defaults to `auth.uid()` on insert. */
export class SupabaseNotesRepo implements NotesRepo {
  constructor(private readonly db: SupabaseClient) {}

  private notes(columns: string) {
    return this.db.from("items").select(columns).eq("type", "note").is("deleted_at", null);
  }

  async listNotes(limit: number = NOTES_LIMIT): Promise<NoteSummary[]> {
    const result = await this.notes(NOTE_SUMMARY_COLUMNS)
      .order("updated_at", { ascending: false })
      .order("id")
      .limit(Math.max(1, Math.min(limit, NOTES_LIMIT + 1)));
    return unwrap("listNotes", result, (raw) => rows(raw).map(noteSummaryFromRow));
  }

  async getNote(id: ItemId): Promise<Note | null> {
    const result = await this.notes(NOTE_COLUMNS).eq("id", id).maybeSingle();
    return unwrap("getNote", result, (raw) => (raw === null ? null : noteFromRow(raw)));
  }

  async createNote(input: { title: string; areaId: AreaId | null }): Promise<Note> {
    const result = await this.db
      .from("items")
      .insert({ type: "note", title: input.title, area_id: input.areaId })
      .select(NOTE_COLUMNS)
      .single();
    return unwrap("createNote", result, noteFromRow);
  }

  async saveNote(id: ItemId, content: NoteContent): Promise<Note> {
    const result = await this.db
      .from("items")
      .update({ title: content.title, body: content.body, body_text: content.bodyText })
      .eq("id", id)
      .eq("type", "note")
      .is("deleted_at", null)
      .select(NOTE_COLUMNS)
      .single();
    return unwrap("saveNote", result, noteFromRow);
  }

  /**
   * One call to `search_items` (migration 0016), which ranks by relevance and applies the tag filter in the
   * database. Until that migration is applied the function is missing, and search falls back to the newest
   * 30 matching edits, with the tags then checked on those hits only.
   */
  async search(query: string, options: { type?: ItemType; tags?: readonly string[] } = {}): Promise<SearchHit[]> {
    const tags = options.tags?.length ? [...options.tags] : null;
    const result = await this.db
      .rpc("search_items", { p_query: query, p_type: options.type ?? null, p_tags: tags })
      .select(`${ITEM_COLUMNS},body_text`);
    if (result.error && MISSING_FUNCTION.has(result.error.code ?? "")) return this.searchByEdit(query, options.type, tags);
    return unwrap("search", result, (raw) => rows(raw).map((r) => searchHitFromRow(r, query)));
  }

  private async searchByEdit(query: string, type: ItemType | undefined, tags: string[] | null): Promise<SearchHit[]> {
    let request = this.db
      .from("items")
      .select(`${ITEM_COLUMNS},body_text`)
      .is("deleted_at", null)
      .textSearch("search", query, { type: "websearch", config: "simple" });
    if (type) request = request.eq("type", type);
    const result = await request.order("updated_at", { ascending: false }).limit(SEARCH_LIMIT);
    const hits = unwrap("search", result, (raw) => rows(raw).map((r) => searchHitFromRow(r, query)));
    return tags ? this.carryingAll(hits, tags) : hits;
  }

  /** The hits carrying every named tag, themselves or through their series. */
  private async carryingAll(hits: SearchHit[], names: string[]): Promise<SearchHit[]> {
    if (hits.length === 0) return hits;
    const known = unwrap("search", await this.db.from("tags").select("id,name"), (raw) =>
      z.array(z.object({ id: z.string(), name: z.string() })).parse(raw),
    );
    const tagIds = names.map((n) => known.find((t) => sameTag(t.name, n))?.id);
    if (tagIds.some((id) => !id)) return [];
    const seriesOf = (hit: SearchHit) => (hit.item.recurrence.kind === "override" ? hit.item.recurrence.seriesId : null);
    const owners = [...new Set(hits.flatMap((h): string[] => [h.item.id, seriesOf(h) ?? h.item.id]))];
    const links = unwrap(
      "search",
      await this.db.from("item_tags").select("item_id,tag_id").in("item_id", owners).in("tag_id", tagIds as string[]),
      (raw) => z.array(z.object({ item_id: z.string(), tag_id: z.string() })).parse(raw),
    );
    const has = new Set(links.map((l) => `${l.item_id}:${l.tag_id}`));
    const carries = (owner: string | null, tagId: string) => owner !== null && has.has(`${owner}:${tagId}`);
    return hits.filter((h) => (tagIds as string[]).every((t) => carries(h.item.id, t) || carries(seriesOf(h), t)));
  }

  async linksFor(itemId: ItemId): Promise<LinkedItem[]> {
    const links = unwrap(
      "linksFor",
      await this.db.from("links").select(LINK_COLUMNS).or(`from_id.eq.${itemId},to_id.eq.${itemId}`).order("created_at"),
      (raw) => rows(raw).map(linkFromRow),
    );
    const otherIds = links.map((l) => (l.fromId === itemId ? l.toId : l.fromId));
    if (otherIds.length === 0) return [];
    const items = unwrap(
      "linksFor",
      await this.db.from("items").select(ITEM_COLUMNS).in("id", otherIds).is("deleted_at", null),
      (raw) => new Map(rows(raw).map(itemFromRow).map((i) => [i.id, i])),
    );
    return links.flatMap((l) => {
      const outgoing = l.fromId === itemId;
      const item = items.get(outgoing ? l.toId : l.fromId);
      return item ? [{ linkId: l.id, direction: outgoing ? "outgoing" : "incoming", item } as const] : [];
    });
  }

  async backlinksFor(itemId: ItemId, limit: number = BACKLINKS_LIMIT): Promise<LinkedItem[]> {
    const shown = Math.max(1, Math.min(limit, BACKLINKS_LIMIT));
    const links = unwrap(
      "backlinksFor",
      await this.db
        .from("links")
        .select(LINK_COLUMNS)
        .eq("to_id", itemId)
        .order("created_at", { ascending: false })
        .order("id")
        .limit(BACKLINKS_SCAN),
      (raw) => rows(raw).map(linkFromRow),
    );
    if (links.length === 0) return [];
    const items = unwrap(
      "backlinksFor",
      await this.db.from("items").select(ITEM_COLUMNS).in("id", [...new Set(links.map((l) => l.fromId))]).is("deleted_at", null),
      (raw) => new Map(rows(raw).map(itemFromRow).map((i) => [i.id, i])),
    );
    return links
      .flatMap((l) => {
        const item = items.get(l.fromId);
        return item ? [{ linkId: l.id, direction: "incoming", item } as const] : [];
      })
      .slice(0, shown);
  }

  /**
   * One read: links to these items whose source is live, through the `(user_id, from_id)` foreign key
   * (its name is pinned by `tests/db/indexes.test.ts`). Any error, or more links than the scan, gives null.
   */
  async backlinkCounts(itemIds: readonly ItemId[]): Promise<Map<ItemId, number> | null> {
    if (itemIds.length === 0) return new Map();
    const result = await this.db
      .from("links")
      .select(`to_id,source:items!${LINK_SOURCE_FK}!inner(id)`)
      .in("to_id", [...itemIds])
      .is("source.deleted_at", null)
      .limit(BACKLINK_COUNT_SCAN + 1);
    if (result.error) return null;
    const parsed = z.array(z.object({ to_id: z.string() })).safeParse(result.data);
    if (!parsed.success || parsed.data.length > BACKLINK_COUNT_SCAN) return null;
    const counts = new Map<ItemId, number>(itemIds.map((id) => [id, 0]));
    for (const { to_id } of parsed.data) {
      const id = to_id as ItemId;
      if (counts.has(id)) counts.set(id, counts.get(id)! + 1);
    }
    return counts;
  }

  async link(fromId: ItemId, toId: ItemId): Promise<void> {
    const result = await this.db
      .from("links")
      .upsert({ from_id: fromId, to_id: toId }, { onConflict: "from_id,to_id,kind", ignoreDuplicates: true });
    unwrap("link", result, () => undefined);
  }

  async unlink(linkId: LinkId): Promise<void> {
    unwrap("unlink", await this.db.from("links").delete().eq("id", linkId), () => undefined);
  }
}
