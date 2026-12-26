// Plain checks, no zod: the Settings page reads the file in the browser. The server parses every row again (`rows.ts`).
import type { AxiisExport } from "@/features/account/export";

export type RestoreTable = "areas" | "tags" | "items" | "links" | "itemTags" | "goals" | "goalItems" | "templates" | "timetables";

/** What the account already holds, enough to work out what a file would add. */
export type Present = {
  userId: string;
  /** Every area with its row still there. `live` is not removed; an archived one is live. */
  areas: { id: string; name: string; live: boolean; archived: boolean }[];
  tags: { id: string; name: string }[];
  /** Item ids, in Recently deleted or not. */
  items: string[];
  trashed: string[];
  /** Items that repeat, and items that are steps of another: neither can be given steps. */
  repeating: string[];
  nested: string[];
  /** Occurrences that already have a stand-in, as `overrideKey`. */
  overrides: string[];
  goals: string[];
  templates: string[];
  timetable: boolean;
};

/** Rows of one table, in the export's own shape, small enough for one request. */
export type RestoreBatch = { table: RestoreTable; rows: unknown[] };

export type RestorePlan = {
  batches: RestoreBatch[];
  adds: { items: number; areas: number; tags: number; goals: number; templates: number; timetable: boolean };
  /** Items in the file that the account has: `here` in use, `trashed` in Recently deleted. Neither is touched. */
  here: number;
  trashed: number;
};

export type Backup = Omit<AxiisExport, "version">;

const NOT_A_BACKUP = "This is not a file Axiis exported. Choose one named axiis-export, ending in .json.";
const NEWER = "This file is from a newer Axiis. Reload the page and try again.";
const SECTIONS = ["areas", "items", "links", "tags", "itemTags"] as const;
/** Sections that came later: a file from before them has none. */
const LATER = ["templates", "goals", "goalItems", "timetables"] as const;
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;

export const overrideKey = (seriesId: string, originalOn: string) => `${seriesId} ${originalOn}`;

/**
 * An id for a row brought over from another account, whose own id may still be in use there. The same row always
 * gets the same id in the same account, so restoring a file twice adds nothing twice. Every id Axiis makes is a
 * random (version 4) uuid, and mixing two keeps them apart.
 */
export function idFor(id: string, userId: string): string {
  const a = id.replaceAll("-", "").toLowerCase();
  const b = userId.replaceAll("-", "").toLowerCase();
  const mixed = [...a].map((c, i) => (parseInt(c, 16) ^ parseInt(b[i], 16)).toString(16));
  mixed[12] = "4";
  mixed[16] = ((parseInt(mixed[16], 16) & 3) | 8).toString(16);
  const hex = mixed.join("");
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join("-");
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

function parse(text: string): Record<string, unknown> | null {
  try {
    const raw: unknown = JSON.parse(text);
    return isRecord(raw) ? raw : null;
  } catch {
    return null;
  }
}

/** Reads an exported file for the account `userId`. A file from another account has its ids changed throughout, links inside notes included. */
export function readBackup(text: string, userId: string): { ok: true; backup: Backup } | { ok: false; error: string } {
  let raw = parse(text);
  if (!raw || typeof raw.version !== "number" || !isRecord(raw.user) || typeof raw.user.id !== "string") return { ok: false, error: NOT_A_BACKUP };
  if (raw.version > 1) return { ok: false, error: NEWER };
  if (SECTIONS.some((key) => !Array.isArray(raw?.[key]))) return { ok: false, error: NOT_A_BACKUP };
  for (const key of [...SECTIONS, ...LATER]) {
    if (raw[key] !== undefined && !(Array.isArray(raw[key]) && raw[key].every(isRecord))) return { ok: false, error: NOT_A_BACKUP };
  }

  if (raw.user.id !== userId) {
    const own = new Set<string>();
    for (const key of [...SECTIONS, ...LATER]) for (const row of (raw[key] ?? []) as { id?: unknown }[]) if (typeof row.id === "string") own.add(row.id);
    raw = parse(text.replace(UUID, (id) => (own.has(id) ? idFor(id, userId) : id)));
    if (!raw) return { ok: false, error: NOT_A_BACKUP };
  }
  for (const key of LATER) raw[key] ??= [];
  return { ok: true, backup: raw as unknown as Backup };
}

/** Rows in one request at most: under half a minute's allowance of each table (migration 0014), and well inside a server action's 1 MB. */
const ROWS: Record<RestoreTable, number> = { areas: 12, tags: 25, items: 50, links: 50, itemTags: 200, goals: 12, goalItems: 50, templates: 12, timetables: 1 };
const BYTES = 400_000;

function batched(table: RestoreTable, rows: readonly unknown[]): RestoreBatch[] {
  const out: RestoreBatch[] = [];
  let size = Infinity;
  for (const row of rows) {
    const bytes = JSON.stringify(row).length * 2;
    const last = out.at(-1);
    if (!last || last.rows.length >= ROWS[table] || size + bytes > BYTES) {
      out.push({ table, rows: [row] });
      size = bytes;
    } else {
      last.rows.push(row);
      size += bytes;
    }
  }
  return out;
}

const fold = (name: string) => name.toLowerCase();

/**
 * What restoring a file adds: the rows the account does not have, and nothing else. What is there stays as it is,
 * items in Recently deleted included, and what was already deleted when the file was made stays out.
 * An area or a tag of the same name counts as the same one.
 */
export function planRestore(backup: Backup, present: Present, areaLimit: number): RestorePlan {
  // Areas and tags: found by id, then by name, else added.
  const areaIds = new Map<string, string>();
  const areaByName = new Map(present.areas.filter((a) => a.live).map((a) => [fold(a.name), a.id]));
  const liveAreas = new Set(present.areas.filter((a) => a.live).map((a) => a.id));
  const takenAreas = new Set(present.areas.map((a) => a.id));
  let room = areaLimit - present.areas.filter((a) => a.live && !a.archived).length;
  const areas: Backup["areas"] = [];
  for (const area of backup.areas) {
    if (area.deletedAt) continue;
    const same = liveAreas.has(area.id) ? area.id : areaByName.get(fold(area.name));
    if (same) {
      areaIds.set(area.id, same);
    } else if (area.archivedAt || room > 0) {
      if (!area.archivedAt) room--;
      // A removed area keeps its row, so one of that id comes back as a new one. A second try finds it by name.
      const id = takenAreas.has(area.id) ? crypto.randomUUID() : area.id;
      areaIds.set(area.id, id);
      areaByName.set(fold(area.name), id);
      areas.push({ ...area, id });
    }
  }
  const inArea = (id: string | null) => (id === null ? null : (areaIds.get(id) ?? null));

  const tagIds = new Map<string, string>();
  const tagByName = new Map(present.tags.map((t) => [fold(t.name), t.id]));
  const heldTags = new Set(present.tags.map((t) => t.id));
  const tags: Backup["tags"] = [];
  for (const tag of backup.tags) {
    const same = heldTags.has(tag.id) ? tag.id : tagByName.get(fold(tag.name));
    tagIds.set(tag.id, same ?? tag.id);
    if (!same) tags.push(tag);
  }

  // Items: first those that stand alone, then steps and changed occurrences, which need the first ones stored.
  const held = new Set(present.items);
  const trash = new Set(present.trashed);
  const repeating = new Set(present.repeating);
  const nested = new Set(present.nested);
  const overrides = new Set(present.overrides);
  const added = new Set<string>();
  const first: Backup["items"] = [];
  const second: Backup["items"] = [];
  const wanted = backup.items.filter((i) => !i.deletedAt);
  const missing = wanted.filter((i) => !held.has(i.id)).map((i) => ({ ...i, areaId: inArea(i.areaId) }));
  for (const item of missing) {
    if (item.parentId !== null || item.seriesId !== null) continue;
    first.push(item);
    added.add(item.id);
  }
  const alone: Backup["items"] = [];
  for (const item of missing) {
    if (item.parentId !== null) {
      if (added.has(item.parentId) || (held.has(item.parentId) && !repeating.has(item.parentId) && !nested.has(item.parentId))) second.push(item);
      else if (held.has(item.parentId)) alone.push({ ...item, parentId: null });
    } else if (item.seriesId !== null && item.originalOn !== null) {
      if (overrides.has(overrideKey(item.seriesId, item.originalOn))) continue;
      if (added.has(item.seriesId) || repeating.has(item.seriesId)) second.push(item);
      else if (held.has(item.seriesId)) alone.push({ ...item, seriesId: null, originalOn: null });
    }
  }
  for (const item of [...second, ...alone]) added.add(item.id);
  const stored = (id: string) => held.has(id) || added.has(id);

  // What hangs on an item comes back with the item. One the account kept may have had its tags and links changed since.
  const links = backup.links.filter((l) => (added.has(l.fromId) || added.has(l.toId)) && stored(l.fromId) && stored(l.toId));
  const itemTags = backup.itemTags.filter((t) => added.has(t.itemId) && tagIds.has(t.tagId)).map((t) => ({ ...t, tagId: tagIds.get(t.tagId)! }));
  const heldGoals = new Set(present.goals);
  const goals = backup.goals.filter((g) => !heldGoals.has(g.id)).map((g) => ({ ...g, areaId: inArea(g.areaId) }));
  const newGoals = new Set(goals.map((g) => g.id));
  const goalItems = backup.goalItems.filter((g) => stored(g.itemId) && (newGoals.has(g.goalId) || (added.has(g.itemId) && heldGoals.has(g.goalId))));
  const heldTemplates = new Set(present.templates);
  const templates = backup.templates
    .filter((t) => !heldTemplates.has(t.id))
    .map((t) => (isRecord(t.payload) ? { ...t, payload: { ...t.payload, areaId: typeof t.payload.areaId === "string" ? inArea(t.payload.areaId) : null } } : t));
  const timetables = present.timetable ? [] : backup.timetables.slice(0, 1).map((t) => ({ ...t, classes: classesOf(t.classes, stored) }));

  return {
    batches: [
      ...batched("areas", areas),
      ...batched("tags", tags),
      ...batched("items", [...first, ...alone]),
      ...batched("items", second),
      ...batched("links", links),
      ...batched("itemTags", itemTags),
      ...batched("goals", goals),
      ...batched("goalItems", goalItems),
      ...batched("templates", templates),
      ...batched("timetables", timetables),
    ],
    adds: { items: added.size, areas: areas.length, tags: tags.length, goals: goals.length, templates: templates.length, timetable: timetables.length > 0 },
    here: wanted.filter((i) => held.has(i.id) && !trash.has(i.id)).length,
    trashed: wanted.filter((i) => trash.has(i.id)).length,
  };
}

/** The timetable's classes whose weekly event is there, each with the coursework that is. */
function classesOf(classes: unknown, stored: (id: string) => boolean): unknown[] {
  const known = (v: unknown): v is Record<string, unknown> => isRecord(v) && typeof v.id === "string" && stored(v.id);
  if (!Array.isArray(classes)) return [];
  return classes.filter(known).map((c) => (Array.isArray(c.work) ? { ...c, work: c.work.filter(known) } : c));
}

export const addsNothing = (plan: RestorePlan): boolean => plan.batches.length === 0;
