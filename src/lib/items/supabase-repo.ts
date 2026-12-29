import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { AREA_COLORS, type AreaColor } from "@/domain/area-color";
import {
  ITEM_STATUSES,
  type Area,
  type DayRange,
  type Item,
  type ItemId,
  type ItemPatch,
  type LocalDate,
  type NewItem,
  type SpanRange,
} from "@/domain/item";
import { missingColumn, silentError } from "@/lib/supabase/missing-column";
import { sameTag, type Tag, type TagId, type TagName, type TagSummary } from "@/domain/tag";
import { AREA_COLUMNS, ESTIMATE_COLUMN, ITEM_COLUMNS, LIST_COLUMNS, areaFromRow, itemFromRow, newItemToInsert, patchToUpdate } from "./mappers";
import {
  BEHIND_LIMIT,
  DONE_LIMIT,
  DUE_LIMIT,
  INBOX_LIMIT,
  LINES_LIMIT,
  LISTS_LIMIT,
  MAX_SERIES,
  RANGE_LIMIT,
  TAGGED_LIMIT,
  WAITING_LIMIT,
  ARCHIVED_LIMIT,
  type AreaSets,
  type ChildCount,
  type DeletedItem,
  type ItemsRepo,
} from "./repo";

type QueryResult = { data: unknown; error: { message: string; code?: string } | null };
type CountedResult = QueryResult & { count: number | null };

export class ItemsRepoError extends Error {
  override name = "ItemsRepoError";
}

function unwrap<T>(operation: string, { data, error }: QueryResult, parse: (raw: unknown) => T): T {
  if (error) throw new ItemsRepoError(`items.${operation} failed: ${error.message}`, { cause: error });
  return parse(data);
}

function unwrapCount(operation: string, { count, error }: { count: number | null; error: { message: string } | null }): number {
  if (error) throw new ItemsRepoError(`items.${operation} failed: ${error.message}`, { cause: error });
  return count ?? 0;
}

/**
 * Every row a read matches. PostgREST answers at most its `max-rows` (1000 on
 * Supabase) and says nothing when it stops early, so the first page asks for
 * the total, and the rest are read in parallel in pages the size the server
 * actually returned. `read` must order by a unique key, so pages do not overlap.
 */
async function readAll<T>(
  operation: string,
  read: (from: number, to: number) => PromiseLike<CountedResult>,
  parse: (raw: unknown) => T[],
): Promise<T[]> {
  const first = await read(0, COUNT_PAGE - 1);
  const rows = unwrap(operation, first, parse);
  const total = first.count ?? rows.length;
  const step = rows.length;
  if (step === 0 || total <= step) return rows;
  const starts = Array.from({ length: Math.ceil((total - step) / step) }, (_, i) => step * (i + 1));
  const pages = await Promise.all(starts.map(async (from) => unwrap(operation, await read(from, from + step - 1), parse)));
  return rows.concat(...pages);
}

const rowList = z.array(z.unknown());
const itemList = (raw: unknown) => rowList.parse(raw).map(itemFromRow);
const archivedRow = z.object({ archived_at: z.string().nullable() });
const childRow = z.object({ parent_id: z.uuid(), status: z.enum(ITEM_STATUSES) });
const lineRow = z.object({ parent_id: z.uuid(), title: z.string() });

/** `color` needs migration 0011; deploy after it is applied, or every tag read fails. */
const TAG_COLUMNS = "id,name,color";
const tagRow = z
  .object({ id: z.uuid(), name: z.string(), color: z.enum(AREA_COLORS).nullable() })
  .transform((r): Tag => ({ id: r.id as TagId, name: r.name as TagName, color: r.color }));
const tagList = (raw: unknown) => z.array(tagRow).parse(raw);
const itemTagRow = z.object({ item_id: z.uuid(), tags: tagRow });
const COUNT_PAGE = 1000;
const UNIQUE_VIOLATION = "23505";
/** PostgREST's "no such function in the schema cache", and Postgres's "function does not exist". */
const MISSING_FUNCTION = new Set(["PGRST202", "42883"]);
/** How long a missing estimate column is taken as missing before a read asks for it again. */
const ESTIMATE_RECHECK_MS = 5 * 60_000;

/**
 * Whether the database has migration 0018's `estimate_minutes`, shared by every repo in the process, as the schema
 * is. Until 0018 is applied a read that names the column fails; the repo then reads without it, and items read as
 * having no estimate. Once found missing it is asked for again after `ESTIMATE_RECHECK_MS`, so applying the
 * migration needs no restart.
 */
export const estimateColumn = {
  seen: false,
  missingAt: null as number | null,
  /** For tests: forget what was found. */
  reset() {
    this.seen = false;
    this.missingAt = null;
  },
};

const estimatesOff = () => estimateColumn.missingAt !== null && Date.now() - estimateColumn.missingAt < ESTIMATE_RECHECK_MS;

/** True for the error a read or write naming `estimate_minutes` gets while migration 0018 is not applied. */
const missingEstimate = (error: unknown) => missingColumn(error, ESTIMATE_COLUMN);

/** Whether an error says the database has no `archived_at` yet (migration 0020). */
const noArchive = (error: unknown) => missingColumn(error, "archived_at");

/** Row Level Security scopes every query to the client's signed-in user, and `user_id` defaults to `auth.uid()` on insert. */
export class SupabaseItemsRepo implements ItemsRepo {
  constructor(private readonly db: SupabaseClient) {}

  /**
   * Whether the database has `archived_at` (migration 0020). Assumed until a read is refused for
   * the missing column; that read then runs again without it, and so does every later one.
   * Independent of the estimate column: each read tolerates either missing.
   */
  private archive = true;

  /**
   * Runs a read that leaves archived rows out, again without the archive when the column is not there yet.
   * A parallel read may find the column missing first; this one still runs again, since it asked with it.
   */
  private async tolerant<T>(read: () => Promise<T>): Promise<T> {
    const withArchive = this.archive;
    try {
      return await read();
    } catch (error) {
      if (!withArchive || !(await this.archiveMissing(error))) throw error;
      this.archive = false;
      return read();
    }
  }

  /**
   * Whether a read failed for want of `archived_at`. A refused count (`head: true`) carries no error body, so for
   * an error that says nothing a one-row read of the column asks PostgREST why.
   */
  private async archiveMissing(error: unknown): Promise<boolean> {
    if (noArchive(error)) return true;
    if (!silentError(error)) return false;
    const probe = await this.db.from("items").select("archived_at").limit(1);
    return noArchive(probe.error);
  }

  /** Live items that are not archived. */
  private items(columns: string = LIST_COLUMNS) {
    const query = this.db.from("items").select(columns).is("deleted_at", null);
    return this.archive ? query.is("archived_at", null) : query;
  }

  /**
   * Runs a read or write with the estimate column (`est` is ",estimate_minutes", to add to a column list), and
   * again without it (`est` is "") when the database does not have it yet.
   */
  private withEstimate<T>(run: (est: string) => Promise<T>): Promise<T> {
    return this.tolerant(() => this.withEstimateOnce(run));
  }

  private async withEstimateOnce<T>(run: (est: string) => Promise<T>): Promise<T> {
    if (estimatesOff()) return run("");
    try {
      const value = await run(`,${ESTIMATE_COLUMN}`);
      estimateColumn.seen = true;
      estimateColumn.missingAt = null;
      return value;
    } catch (error) {
      if (!missingEstimate(error)) throw error;
      estimateColumn.seen = false;
      estimateColumn.missingAt = Date.now();
      return run("");
    }
  }

  async estimatesReady(): Promise<boolean> {
    if (estimatesOff()) return false;
    if (estimateColumn.seen) return true;
    return this.withEstimate(async (est) => {
      if (!est) return false;
      unwrap("estimatesReady", await this.db.from("items").select(ESTIMATE_COLUMN).limit(1), () => undefined);
      return true;
    });
  }

  async listAreas(): Promise<Area[]> {
    return (await this.listAreaSets()).active;
  }

  async listAreaSets(): Promise<AreaSets> {
    const read = (columns: string) => this.db.from("areas").select(columns).is("deleted_at", null).order("position");
    const result = this.archive ? await read(`${AREA_COLUMNS},archived_at`) : null;
    if (result && !noArchive(result.error)) {
      const rows = unwrap("listAreas", result, (raw) =>
        rowList.parse(raw).map((row) => ({ area: areaFromRow(row), archived: archivedRow.parse(row).archived_at !== null })),
      );
      return { active: rows.filter((r) => !r.archived).map((r) => r.area), archived: rows.filter((r) => r.archived).map((r) => r.area) };
    }
    this.archive = false;
    const active = unwrap("listAreas", await read(AREA_COLUMNS), (raw) => rowList.parse(raw).map(areaFromRow));
    return { active, archived: null };
  }

  async listArchivedChecklists(): Promise<Item[] | null> {
    if (!this.archive) return null;
    try {
      return await this.withEstimateOnce(async (est) => {
        const result = await this.db
          .from("items")
          .select(LIST_COLUMNS + est)
          .is("deleted_at", null)
          .not("archived_at", "is", null)
          .eq("type", "checklist")
          .is("parent_id", null)
          .order("archived_at", { ascending: false })
          .limit(ARCHIVED_LIMIT);
        return unwrap("listArchivedChecklists", result, itemList);
      });
    } catch (error) {
      if (!noArchive(error)) throw error;
      this.archive = false;
      return null;
    }
  }

  listInAreas(areaIds: readonly string[]): Promise<Item[]> {
    if (areaIds.length === 0) return Promise.resolve([]);
    return this.withEstimateOnce(async (est) => {
      const result = await this.db
        .from("items")
        .select(LIST_COLUMNS + est)
        .is("deleted_at", null)
        .in("area_id", [...areaIds])
        .is("parent_id", null)
        .is("series_id", null)
        .neq("status", "dropped")
        // The status enum is declared open, done, dropped, so this puts open first.
        .order("status")
        .order("created_at", { ascending: false })
        .limit(ARCHIVED_LIMIT);
      return unwrap("listInAreas", result, itemList);
    });
  }

  async setArchived(id: ItemId, archived: boolean): Promise<void> {
    const result = await this.db
      .from("items")
      .update({ archived_at: archived ? new Date().toISOString() : null })
      .eq("id", id)
      .is("deleted_at", null)
      .is("parent_id", null);
    unwrap("setArchived", result, () => undefined);
  }

  async hasAnyItem(): Promise<boolean> {
    const result = await this.db.from("items").select("id").limit(1);
    return unwrap("hasAnyItem", result, (raw) => rowList.parse(raw).length > 0);
  }

  /** Live non-series items, read as a count only: no rows come back. */
  private countOf(exceptAreas: readonly string[] = []) {
    const query = this.db.from("items").select("id", { count: "exact", head: true }).is("deleted_at", null).is("rrule", null);
    const live = this.archive ? query.is("archived_at", null) : query;
    return exceptAreas.length > 0 ? live.or(`area_id.is.null,area_id.not.in.(${exceptAreas.join(",")})`) : live;
  }

  /** Items that are not series. A series is drawn through its expanded occurrences instead. */
  private single(est: string) {
    return this.items(LIST_COLUMNS + est).is("rrule", null);
  }

  listForDay(range: DayRange): Promise<{ scheduled: Item[]; unscheduled: Item[] }> {
    return this.withEstimate((est) => this.readDay(range, est));
  }

  private async readDay(range: DayRange, est: string): Promise<{ scheduled: Item[]; unscheduled: Item[] }> {
    const [from, to] = [range.from.toISOString(), range.to.toISOString()];
    const [timed, dayOnly, unscheduled] = await Promise.all([
      this.single(est).gte("start_at", from).lt("start_at", to).order("start_at"),
      this.single(est).eq("scheduled_on", range.date).order("position"),
      this.items(LIST_COLUMNS + est)
        .is("start_at", null)
        .is("scheduled_on", null)
        .is("parent_id", null)
        .neq("type", "note")
        .or(`status.eq.open,and(status.eq.done,completed_at.gte.${from},completed_at.lt.${to})`)
        .order("created_at", { ascending: false })
        .limit(WAITING_LIMIT),
    ]);
    return {
      scheduled: [...unwrap("listForDay", timed, itemList), ...unwrap("listForDay", dayOnly, itemList)],
      unscheduled: unwrap("listForDay", unscheduled, itemList),
    };
  }

  /**
   * One call to `open_counts_by_area` (migration 0015), which counts in the database and answers one row per
   * area. Until that migration is applied the function is missing, and the counts come from reading the
   * matching area ids instead.
   */
  async openCountByArea(range: DayRange): Promise<Record<string, number>> {
    const result = await this.db.rpc("open_counts_by_area", {
      p_from: range.from.toISOString(),
      p_to: range.to.toISOString(),
      p_date: range.date,
    });
    if (result.error && MISSING_FUNCTION.has(result.error.code ?? "")) return this.openCountByAreaFromRows(range);
    const rows = unwrap("openCountByArea", result, (raw) => z.array(z.object({ area_id: z.uuid(), open: z.number().int() })).parse(raw));
    return Object.fromEntries(rows.map((r) => [r.area_id, r.open]));
  }

  private async openCountByAreaFromRows(range: DayRange): Promise<Record<string, number>> {
    const timed = `and(start_at.gte.${range.from.toISOString()},start_at.lt.${range.to.toISOString()})`;
    const waiting = "and(start_at.is.null,scheduled_on.is.null,parent_id.is.null)";
    const rows = await readAll(
      "openCountByArea",
      (from, to) =>
        this.db
          .from("items")
          .select("area_id", { count: "exact" })
          .is("deleted_at", null)
          .is("rrule", null)
          .eq("status", "open")
          .in("type", ["task", "checklist"])
          .not("area_id", "is", null)
          .or(`${timed},scheduled_on.eq.${range.date},${waiting}`)
          .order("id")
          .range(from, to),
      (raw) => z.array(z.object({ area_id: z.uuid() })).parse(raw),
    );
    const counts: Record<string, number> = {};
    for (const { area_id } of rows) counts[area_id] = (counts[area_id] ?? 0) + 1;
    return counts;
  }

  listRange(range: SpanRange): Promise<Item[]> {
    const timed = `and(start_at.gte.${range.from.toISOString()},start_at.lt.${range.to.toISOString()})`;
    const dayOnly = `and(scheduled_on.gte.${range.fromDate},scheduled_on.lt.${range.toDate})`;
    return this.withEstimate(async (est) => {
      const result = await this.single(est)
        .or(`${timed},${dayOnly}`)
        .order("start_at", { nullsFirst: false })
        .order("scheduled_on")
        .order("position")
        .limit(RANGE_LIMIT);
      return unwrap("listRange", result, itemList);
    });
  }

  listSeries(): Promise<Item[]> {
    return this.withEstimate(async (est) => {
      const result = await this.items(LIST_COLUMNS + est).not("rrule", "is", null).order("created_at").limit(MAX_SERIES);
      return unwrap("listSeries", result, itemList);
    });
  }

  listInbox(): Promise<Item[]> {
    return this.withEstimate((est) => this.readInbox(est));
  }

  private async readInbox(est: string): Promise<Item[]> {
    const result = await this.single(est)
      .is("start_at", null)
      .is("scheduled_on", null)
      .is("parent_id", null)
      .is("series_id", null)
      .eq("status", "open")
      .neq("type", "note")
      .order("created_at", { ascending: false })
      .limit(INBOX_LIMIT);
    return unwrap("listInbox", result, itemList);
  }

  async countInbox(exceptAreas?: readonly string[]): Promise<number> {
    return this.tolerant(() => this.countInboxOnce(exceptAreas));
  }

  private async countInboxOnce(exceptAreas?: readonly string[]): Promise<number> {
    const result = await this.countOf(exceptAreas)
      .is("start_at", null)
      .is("scheduled_on", null)
      .is("parent_id", null)
      .is("series_id", null)
      .eq("status", "open")
      .neq("type", "note");
    return unwrapCount("countInbox", result);
  }

  async countDueByToday(today: LocalDate, exceptAreas?: readonly string[]): Promise<number> {
    return this.tolerant(() => this.countDueOnce(today, exceptAreas));
  }

  private async countDueOnce(today: LocalDate, exceptAreas?: readonly string[]): Promise<number> {
    const result = await this.countOf(exceptAreas)
      .is("series_id", null)
      .is("parent_id", null)
      .lte("due_on", today)
      .eq("status", "open")
      .neq("type", "note");
    return unwrapCount("countDueByToday", result);
  }

  listChecklists(): Promise<Item[]> {
    return this.withEstimate((est) => this.readChecklists(est));
  }

  private async readChecklists(est: string): Promise<Item[]> {
    const result = await this.items(LIST_COLUMNS + est)
      .eq("type", "checklist")
      .is("parent_id", null)
      .is("series_id", null)
      .neq("status", "dropped")
      // The status enum is declared open, done, dropped, so this puts open first.
      .order("status")
      // Manual order first: a checklist nobody has moved sits at 0 and falls back to newest first.
      .order("position")
      .order("created_at", { ascending: false })
      .limit(LISTS_LIMIT);
    return unwrap("listChecklists", result, itemList);
  }

  listDue(doneSince: Date): Promise<Item[]> {
    return this.withEstimate((est) => this.readDue(doneSince, est));
  }

  private async readDue(doneSince: Date, est: string): Promise<Item[]> {
    const result = await this.single(est)
      .is("series_id", null)
      .is("parent_id", null)
      .not("due_on", "is", null)
      .neq("type", "note")
      .or(`status.eq.open,and(status.eq.done,completed_at.gte.${doneSince.toISOString()})`)
      .order("due_on")
      .order("created_at")
      .limit(DUE_LIMIT);
    return unwrap("listDue", result, itemList);
  }

  listDone(limit: number, before?: Date): Promise<Item[]> {
    return this.withEstimate((est) => this.readDone(limit, before, est));
  }

  private async readDone(limit: number, before: Date | undefined, est: string): Promise<Item[]> {
    let q = this.single(est)
      .is("series_id", null)
      .is("parent_id", null)
      .eq("status", "done")
      .not("completed_at", "is", null)
      .neq("type", "note");
    if (before) q = q.lt("completed_at", before.toISOString());
    const result = await q.order("completed_at", { ascending: false }).order("created_at", { ascending: false }).limit(Math.max(1, Math.min(limit, DONE_LIMIT)));
    return unwrap("listDone", result, itemList);
  }

  listDueIn(fromDate: LocalDate, toDate: LocalDate): Promise<Item[]> {
    return this.withEstimate(async (est) => {
      const result = await this.single(est)
        .gte("due_on", fromDate)
        .lt("due_on", toDate)
        .neq("type", "note")
        .neq("status", "dropped")
        .order("due_on")
        .order("created_at")
        .limit(RANGE_LIMIT);
      return unwrap("listDueIn", result, itemList);
    });
  }

  listBehind(range: DayRange): Promise<Item[]> {
    return this.withEstimate((est) => this.readBehind(range, est));
  }

  private async readBehind(range: DayRange, est: string): Promise<Item[]> {
    const open = () =>
      this.single(est).is("series_id", null).is("parent_id", null).eq("status", "open").in("type", ["task", "checklist"]);
    const [timed, dayOnly] = await Promise.all([
      open().lt("start_at", range.from.toISOString()).order("start_at").limit(BEHIND_LIMIT),
      open().lt("scheduled_on", range.date).order("scheduled_on").limit(BEHIND_LIMIT),
    ]);
    const plannedAt = (i: Item) => (i.schedule.kind === "timed" ? i.schedule.start.getTime() : Date.parse(`${i.schedule.kind === "day" ? i.schedule.on : range.date}T00:00:00Z`));
    return [...unwrap("listBehind", timed, itemList), ...unwrap("listBehind", dayOnly, itemList)]
      .sort((a, b) => plannedAt(a) - plannedAt(b))
      .slice(0, BEHIND_LIMIT);
  }

  listOverrides(fromDate: LocalDate, toDate: LocalDate, seriesId?: ItemId): Promise<Item[]> {
    return this.withEstimate((est) =>
      readAll(
        "listOverrides",
        (from, to) => {
          let query = this.db
            .from("items")
            .select(LIST_COLUMNS + est, { count: "exact" })
            .is("deleted_at", null)
            .not("series_id", "is", null)
            .gte("original_on", fromDate)
            .lt("original_on", toDate);
          if (seriesId) query = query.eq("series_id", seriesId);
          return query.order("original_on").order("id").range(from, to);
        },
        itemList,
      ),
    );
  }

  listChildren(parentId: ItemId): Promise<Item[]> {
    return this.withEstimate(async (est) => {
      const result = await this.items(LIST_COLUMNS + est).eq("parent_id", parentId).order("position").order("created_at");
      return unwrap("listChildren", result, itemList);
    });
  }

  async childCounts(parentIds: ItemId[]): Promise<Record<string, ChildCount>> {
    if (parentIds.length === 0) return {};
    const rows = await readAll(
      "childCounts",
      (from, to) =>
        this.db
          .from("items")
          .select("parent_id,status", { count: "exact" })
          .in("parent_id", parentIds)
          .is("deleted_at", null)
          .order("id")
          .range(from, to),
      (raw) => z.array(childRow).parse(raw),
    );
    const counts: Record<string, ChildCount> = {};
    for (const row of rows) {
      const c = (counts[row.parent_id] ??= { total: 0, done: 0 });
      c.total += 1;
      if (row.status === "done") c.done += 1;
    }
    return counts;
  }

  async listOpenLines(parentIds: ItemId[]): Promise<{ parentId: ItemId; title: string }[]> {
    if (parentIds.length === 0) return [];
    const result = await this.db
      .from("items")
      .select("parent_id,title")
      .in("parent_id", parentIds)
      .is("deleted_at", null)
      .eq("status", "open")
      .order("position")
      .order("created_at")
      .limit(LINES_LIMIT);
    return unwrap("listOpenLines", result, (raw) => z.array(lineRow).parse(raw)).map((r) => ({ parentId: r.parent_id as ItemId, title: r.title }));
  }

  get(id: ItemId): Promise<Item | null> {
    return this.withEstimate(async (est) => {
      // Archived items too: the detail panel opens them from Search and the Archived lists.
      const result = await this.db.from("items").select(ITEM_COLUMNS + est).is("deleted_at", null).eq("id", id).maybeSingle();
      return unwrap("get", result, (raw) => (raw === null ? null : itemFromRow(raw)));
    });
  }

  /** Before migration 0018 an estimate is not stored: the item is made without it. */
  create(input: NewItem): Promise<Item> {
    return this.withEstimate(async (est) => {
      const result = await this.db.from("items").insert(newItemToInsert(input, est !== "")).select(ITEM_COLUMNS + est).single();
      if (input.id && result.error?.code === UNIQUE_VIOLATION) {
        // A resend of a create the server already stored: answer with that item. Row Level Security hides other
        // users' rows, so an id that is not this user's is still an error.
        const existing = await this.get(input.id);
        if (existing) return existing;
      }
      return unwrap("create", result, itemFromRow);
    });
  }

  update(id: ItemId, patch: ItemPatch): Promise<Item> {
    return this.withEstimate(async (est) => {
      const result = await this.db
        .from("items")
        .update(patchToUpdate(patch, new Date(), est !== ""))
        .eq("id", id)
        .is("deleted_at", null)
        .select(ITEM_COLUMNS + est)
        .single();
      return unwrap("update", result, itemFromRow);
    });
  }

  async softDelete(id: ItemId): Promise<void> {
    const result = await this.db
      .from("items")
      .update({ deleted_at: new Date().toISOString() })
      .eq("id", id)
      .is("deleted_at", null);
    unwrap("softDelete", result, () => undefined);
  }

  async restore(id: ItemId): Promise<void> {
    const result = await this.db.from("items").update({ deleted_at: null }).eq("id", id).not("deleted_at", "is", null);
    unwrap("restore", result, () => undefined);
  }

  listDeleted(): Promise<DeletedItem[]> {
    return this.withEstimate((est) => this.readDeleted(est));
  }

  private async readDeleted(est: string): Promise<DeletedItem[]> {
    const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
    const result = await this.db
      .from("items")
      .select(`${LIST_COLUMNS}${est},deleted_at`)
      .not("deleted_at", "is", null)
      .gte("deleted_at", since)
      .is("parent_id", null)
      .order("deleted_at", { ascending: false })
      .limit(100);
    return unwrap("listDeleted", result, (raw) =>
      rowList.parse(raw).map((row) => ({ item: itemFromRow(row), deletedAt: new Date(z.object({ deleted_at: z.string() }).parse(row).deleted_at) })),
    );
  }

  async purgeDeleted(): Promise<void> {
    unwrap("purgeDeleted", await this.db.rpc("purge_deleted_items"), () => undefined);
  }

  private async allTags(): Promise<Tag[]> {
    return unwrap("listTags", await this.db.from("tags").select(TAG_COLUMNS), tagList);
  }

  /** Open counts per tag id, one row per tag with any (`tag_open_counts`, migration 0008), so one request is complete. */
  private async openCounts(): Promise<Map<string, number>> {
    const rows = unwrap("listTags", await this.db.rpc("tag_open_counts"), (raw) =>
      z.array(z.object({ tag_id: z.uuid(), open: z.number().int() })).parse(raw),
    );
    return new Map(rows.map((r) => [r.tag_id, r.open]));
  }

  async listTags(): Promise<TagSummary[]> {
    const [tags, counts] = await Promise.all([this.allTags(), this.openCounts()]);
    return tags.map((t) => ({ ...t, open: counts.get(t.id) ?? 0 }));
  }

  async tagsForItems(ids: ItemId[]): Promise<Record<string, Tag[]>> {
    if (ids.length === 0) return {};
    const rows = await readAll(
      "tagsForItems",
      (from, to) =>
        this.db
          .from("item_tags")
          .select(`item_id,tags!inner(${TAG_COLUMNS})`, { count: "exact" })
          .in("item_id", ids)
          .order("item_id")
          .order("tag_id")
          .range(from, to),
      (raw) => z.array(itemTagRow).parse(raw),
    );
    const byItem: Record<string, Tag[]> = {};
    for (const row of rows) (byItem[row.item_id] ??= []).push(row.tags);
    return byItem;
  }

  listTagged(tagId: TagId): Promise<Item[]> {
    return this.withEstimate((est) => this.readTagged(tagId, est));
  }

  private async readTagged(tagId: TagId, est: string): Promise<Item[]> {
    const result = await this.db
      .from("items")
      .select(`${LIST_COLUMNS}${est},item_tags!inner(tag_id)`)
      .eq("item_tags.tag_id", tagId)
      .is("deleted_at", null)
      .neq("status", "dropped")
      // The status enum is declared open, done, dropped, so this puts open first.
      .order("status")
      .order("created_at", { ascending: false })
      .limit(TAGGED_LIMIT);
    return unwrap("listTagged", result, itemList);
  }

  async listTagNames(): Promise<Tag[]> {
    return this.allTags();
  }

  async addTags(itemId: ItemId, names: readonly TagName[]): Promise<Tag[]> {
    const wanted = names.filter((n, i) => names.findIndex((m) => sameTag(m, n)) === i);
    if (wanted.length === 0) return [];
    const find = (known: Tag[]) => wanted.map((n) => known.find((t) => sameTag(t.name, n)) ?? null);
    let tags = find(await this.allTags());
    const missing = wanted.filter((_, i) => !tags[i]);
    if (missing.length > 0) {
      const made = await this.db.from("tags").insert(missing.map((name) => ({ name }))).select(TAG_COLUMNS);
      // Another request made one of them first: the unique index on lower(name) refused the whole insert, so read theirs and make the rest.
      if (made.error?.code === UNIQUE_VIOLATION) {
        tags = find(await this.allTags());
        const rest = wanted.filter((_, i) => !tags[i]);
        if (rest.length > 0) {
          const again = await this.db.from("tags").insert(rest.map((name) => ({ name }))).select(TAG_COLUMNS);
          tags = find([...tags.filter((t) => t !== null), ...unwrap("addTags", again, tagList)]);
        }
      } else {
        tags = find([...tags.filter((t) => t !== null), ...unwrap("addTags", made, tagList)]);
      }
    }
    const found = tags.filter((t) => t !== null);
    if (found.length !== wanted.length) throw new ItemsRepoError("items.addTags failed: a tag was not there after it was made");
    const linked = await this.db.from("item_tags").upsert(
      found.map((t) => ({ item_id: itemId, tag_id: t.id })),
      { onConflict: "item_id,tag_id", ignoreDuplicates: true },
    );
    unwrap("addTags", linked, () => undefined);
    return found;
  }

  async removeTag(itemId: ItemId, tagId: TagId): Promise<void> {
    unwrap("removeTag", await this.db.from("item_tags").delete().eq("item_id", itemId).eq("tag_id", tagId), () => undefined);
  }

  async renameTag(tagId: TagId, name: TagName): Promise<Tag> {
    const result = await this.db.from("tags").update({ name }).eq("id", tagId).select(TAG_COLUMNS).single();
    return unwrap("renameTag", result, tagRow.parse);
  }

  async setTagColor(tagId: TagId, color: AreaColor | null): Promise<Tag> {
    const result = await this.db.from("tags").update({ color }).eq("id", tagId).select(TAG_COLUMNS).single();
    return unwrap("setTagColor", result, tagRow.parse);
  }

  async deleteTag(tagId: TagId): Promise<void> {
    unwrap("deleteTag", await this.db.from("tags").delete().eq("id", tagId), () => undefined);
  }

  async countTagged(tagId: TagId): Promise<number> {
    const result = await this.db.from("item_tags").select("item_id", { count: "exact", head: true }).eq("tag_id", tagId);
    if (result.error) throw new ItemsRepoError(`items.countTagged failed: ${result.error.message}`, { cause: result.error });
    return result.count ?? 0;
  }

  async mergeTags(source: TagId, target: TagId): Promise<number> {
    return unwrap("mergeTags", await this.db.rpc("merge_tags", { source, target }), (raw) => z.number().int().parse(raw));
  }
}
