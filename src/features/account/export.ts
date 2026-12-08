import { z } from "zod";
import type { LocalDate } from "@/domain/item";

const EXPORT_PAGE_SIZE = 1000;

// Enums are read as plain strings: an export must stay faithful even if a value
// is newer than this code, rather than fail and leave the user with nothing.
const timestamp = z.iso.datetime({ offset: true }).transform((s) => new Date(s).toISOString());
const optionalTimestamp = timestamp.nullable();

const areaRow = z
  .object({
    id: z.string(),
    name: z.string(),
    position: z.number(),
    color: z.string().nullable(),
    created_at: timestamp,
    updated_at: timestamp,
    deleted_at: optionalTimestamp,
    // Missing until migration 0020 is applied (`withoutArchive`).
    archived_at: optionalTimestamp.optional(),
  })
  .transform((r) => ({
    id: r.id,
    name: r.name,
    position: r.position,
    color: r.color,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    deletedAt: r.deleted_at,
    archivedAt: r.archived_at ?? null,
  }));

const itemRow = z
  .object({
    id: z.string(),
    type: z.string(),
    title: z.string(),
    body: z.unknown().transform((v) => v ?? null),
    status: z.string(),
    area_id: z.string().nullable(),
    parent_id: z.string().nullable(),
    position: z.number(),
    start_at: optionalTimestamp,
    end_at: optionalTimestamp,
    scheduled_on: z.string().nullable(),
    due_on: z.string().nullable(),
    rrule: z.string().nullable(),
    series_id: z.string().nullable(),
    original_on: z.string().nullable(),
    // Missing when migration 0018 is not applied: the export then reads without it.
    estimate_minutes: z.number().nullable().optional(),
    // Missing when migration 0024 is not applied (`withoutCountdownPin`). When the item was pinned as a countdown.
    countdown_pinned_at: optionalTimestamp.optional(),
    completed_at: optionalTimestamp,
    created_at: timestamp,
    updated_at: timestamp,
    deleted_at: optionalTimestamp,
    archived_at: optionalTimestamp.optional(),
  })
  .transform((r) => ({
    id: r.id,
    type: r.type,
    title: r.title,
    body: r.body,
    status: r.status,
    areaId: r.area_id,
    parentId: r.parent_id,
    position: r.position,
    startAt: r.start_at,
    endAt: r.end_at,
    scheduledOn: r.scheduled_on,
    dueOn: r.due_on,
    rrule: r.rrule,
    seriesId: r.series_id,
    originalOn: r.original_on,
    estimateMinutes: r.estimate_minutes ?? null,
    countdownPinnedAt: r.countdown_pinned_at ?? null,
    completedAt: r.completed_at,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    deletedAt: r.deleted_at,
    archivedAt: r.archived_at ?? null,
  }));

const linkRow = z
  .object({ id: z.string(), from_id: z.string(), to_id: z.string(), kind: z.string(), created_at: timestamp, updated_at: timestamp })
  .transform((r) => ({ id: r.id, fromId: r.from_id, toId: r.to_id, kind: r.kind, createdAt: r.created_at, updatedAt: r.updated_at }));

const tagRow = z
  .object({ id: z.string(), name: z.string(), color: z.string().nullable(), created_at: timestamp, updated_at: timestamp })
  .transform((r) => ({ id: r.id, name: r.name, color: r.color, createdAt: r.created_at, updatedAt: r.updated_at }));

const itemTagRow = z
  .object({ item_id: z.string(), tag_id: z.string(), created_at: timestamp, updated_at: timestamp })
  .transform((r) => ({ itemId: r.item_id, tagId: r.tag_id, createdAt: r.created_at, updatedAt: r.updated_at }));

const goalRow = z
  .object({
    id: z.string(),
    title: z.string(),
    target_on: z.string().nullable(),
    area_id: z.string().nullable(),
    completed_at: timestamp.nullable(),
    archived_at: timestamp.nullable(),
    created_at: timestamp,
    updated_at: timestamp,
  })
  .transform((r) => ({
    id: r.id,
    title: r.title,
    targetOn: r.target_on,
    areaId: r.area_id,
    completedAt: r.completed_at,
    archivedAt: r.archived_at,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  }));

const goalItemRow = z
  .object({ goal_id: z.string(), item_id: z.string(), created_at: timestamp, updated_at: timestamp })
  .transform((r) => ({ goalId: r.goal_id, itemId: r.item_id, createdAt: r.created_at, updatedAt: r.updated_at }));

/** The timetable: term, breaks, and the class list with each class's coursework links (src/features/coursework). */
const timetableRow = z
  .object({ term_start: z.string(), term_end: z.string(), breaks: z.unknown(), classes: z.unknown(), created_at: timestamp, updated_at: timestamp })
  .transform((r) => ({ termStart: r.term_start, termEnd: r.term_end, breaks: r.breaks, classes: r.classes, createdAt: r.created_at, updatedAt: r.updated_at }));

const templateRow = z
  .object({ id: z.string(), name: z.string(), kind: z.string(), payload: z.unknown(), created_at: timestamp, updated_at: timestamp })
  .transform((r) => ({ id: r.id, name: r.name, kind: r.kind, payload: r.payload, createdAt: r.created_at, updatedAt: r.updated_at }));

/**
 * Every table the user owns, the columns to read, and a total order so paging
 * neither skips nor repeats a row. Soft-deleted rows are included: they are still the user's data.
 */
export const EXPORT_TABLES = {
  areas: { columns: "id,name,position,color,created_at,updated_at,deleted_at,archived_at", orderBy: ["id"] },
  items: {
    columns:
      "id,type,title,body,status,area_id,parent_id,position,start_at,end_at,scheduled_on,due_on,rrule,series_id,original_on,estimate_minutes,countdown_pinned_at,completed_at,created_at,updated_at,deleted_at,archived_at",
    orderBy: ["id"],
  },
  links: { columns: "id,from_id,to_id,kind,created_at,updated_at", orderBy: ["id"] },
  tags: { columns: "id,name,color,created_at,updated_at", orderBy: ["id"] },
  item_tags: { columns: "item_id,tag_id,created_at,updated_at", orderBy: ["item_id", "tag_id"] },
  templates: { columns: "id,name,kind,payload,created_at,updated_at", orderBy: ["id"] },
  goals: { columns: "id,title,target_on,area_id,completed_at,archived_at,created_at,updated_at", orderBy: ["id"] },
  goal_items: { columns: "goal_id,item_id,created_at,updated_at", orderBy: ["item_id"] },
  timetables: { columns: "term_start,term_end,breaks,classes,created_at,updated_at", orderBy: ["created_at"] },
} as const;

export type ExportTable = keyof typeof EXPORT_TABLES;

/** A table's columns without `archived_at`, for a database that has no archive yet (migration 0020). */
export const withoutArchive = (columns: string) => columns.replace(",archived_at", "");

/** Whether a read was refused because `archived_at` is not there yet. */
export const missingArchive = (error: { code?: string; message: string } | null) => error?.code === "42703" && error.message.includes("archived_at");

/** A table's columns without migration 0018's `estimate_minutes`, for a database that does not have it yet. */
export function withoutEstimate(columns: string): string {
  return columns.replace(",estimate_minutes", "");
}

/** True for the error a read naming `estimate_minutes` gets before migration 0018 is applied. */
export function missingEstimateColumn(error: { code?: string; message?: string } | null): boolean {
  return !!error && (error.code === "42703" || error.code === "PGRST204") && (error.message ?? "").includes("estimate_minutes");
}
/** A table's columns without migration 0024's `countdown_pinned_at`, for a database that does not have it yet. */
export const withoutCountdownPin = (columns: string) => columns.replace(",countdown_pinned_at", "");

/** True for the error a read naming `countdown_pinned_at` gets before migration 0024 is applied. */
export const missingCountdownPin = (error: { code?: string; message?: string } | null) =>
  !!error && (error.code === "42703" || error.code === "PGRST204") && (error.message ?? "").includes("countdown_pinned_at");

const EXPORT_TABLE_NAMES = Object.keys(EXPORT_TABLES) as ExportTable[];

/** Reads rows `[from, to]` inclusive, in the table's `orderBy` order. */
export type PageReader = (table: ExportTable, from: number, to: number) => Promise<unknown[]>;

/** Who the export belongs to. Email and sign-up time are null when the session does not carry them. */
export type ExportUser = { id: string; email: string | null; createdAt: string | null };

export type AxiisExport = {
  version: 1;
  exportedAt: string;
  user: ExportUser;
  areas: z.output<typeof areaRow>[];
  items: z.output<typeof itemRow>[];
  links: z.output<typeof linkRow>[];
  tags: z.output<typeof tagRow>[];
  itemTags: z.output<typeof itemTagRow>[];
  /** Empty when the account has no templates table yet (migration 0019). */
  templates: z.output<typeof templateRow>[];
  /** Empty when the account has no goals tables yet (migration 0025). */
  goals: z.output<typeof goalRow>[];
  goalItems: z.output<typeof goalItemRow>[];
  /** At most one: the timetable, its classes and their coursework. Empty when there is none, or no table yet (migration 0023). */
  timetables: z.output<typeof timetableRow>[];
};

/** Each table's key in the document and its row parser, in document order. */
const SECTIONS: Record<ExportTable, { key: keyof AxiisExport; row: z.ZodType }> = {
  areas: { key: "areas", row: areaRow },
  items: { key: "items", row: itemRow },
  links: { key: "links", row: linkRow },
  tags: { key: "tags", row: tagRow },
  item_tags: { key: "itemTags", row: itemTagRow },
  templates: { key: "templates", row: templateRow },
  goals: { key: "goals", row: goalRow },
  goal_items: { key: "goalItems", row: goalItemRow },
  timetables: { key: "timetables", row: timetableRow },
};

/**
 * Reads a table to the end, a page at a time. Advances by the rows actually
 * returned and stops only on an empty page, so a server that caps pages below
 * the requested size still yields every row.
 */
export async function* pages(read: PageReader, table: ExportTable, pageSize = EXPORT_PAGE_SIZE): AsyncGenerator<unknown[]> {
  for (let from = 0; ; ) {
    const page = await read(table, from, from + pageSize - 1);
    if (page.length === 0) return;
    from += page.length;
    yield page;
  }
}

/**
 * The export document as JSON text, one chunk per page read, so memory holds a
 * page rather than the account. Every row is parsed before it is written, and a
 * row that does not match its table throws, which leaves the text unfinished
 * and unparseable rather than partly exported. The first chunk carries the
 * first page, so a failure to read at all surfaces before anything is sent.
 */
export async function* exportChunks(
  read: PageReader,
  { user, exportedAt }: { user: ExportUser; exportedAt: Date },
  pageSize = EXPORT_PAGE_SIZE,
): AsyncGenerator<string> {
  let pending = `{"version":1,"exportedAt":${JSON.stringify(exportedAt.toISOString())},"user":${JSON.stringify(user)}`;
  for (const table of EXPORT_TABLE_NAMES) {
    const { key, row } = SECTIONS[table];
    pending += `,\n${JSON.stringify(key)}:[`;
    let separator = "\n";
    for await (const page of pages(read, table, pageSize)) {
      yield pending + separator + page.map((r) => JSON.stringify(row.parse(r))).join(",\n");
      pending = "";
      separator = ",\n";
    }
    pending += "]";
  }
  yield `${pending}}\n`;
}

export function exportFilename(date: LocalDate): string {
  return `axiis-export-${date}.json`;
}
