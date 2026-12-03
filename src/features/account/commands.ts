// zod/mini: the settings sections import this module's constants, and classic zod ships every locale with it.
import * as z from "zod/mini";
import { AREA_COLORS, nextAreaColor } from "@/domain/area-color";
import type { AreaId } from "@/domain/item";
import { idSchema } from "@/domain/item-schema";
import type { AreasRepo } from "@/lib/areas/repo";
import { saveFailure } from "@/lib/quota";
import type { ActionResult } from "@/features/today/commands";

export const AREA_NAME_MAX = 40;
export const AREA_LIMIT = 12;
export const DELETE_PHRASE = "delete my account";

export type MoveDirection = "up" | "down";

/** What deleting an account needs from the outside world. */
export type AccountPort = {
  /** Removes the signed-in user and every row they own. Throws if nothing was deleted. */
  deleteMyAccount(): Promise<void>;
  signOut(): Promise<void>;
};

const nameSchema = z.string().check(z.trim(), z.minLength(1), z.maxLength(AREA_NAME_MAX));
const directionSchema = z.enum(["up", "down"]);
const colorSchema = z.nullable(z.enum(AREA_COLORS));
const phraseSchema = z.string().check(z.trim(), z.refine((s) => s === DELETE_PHRASE));

const NAME_ERROR = `An area name needs 1 to ${AREA_NAME_MAX} characters.`;
const MISSING = "That area is not here any more.";
const NOT_SAVED = "That change did not save. Try again.";
const taken = (name: string) => `You already have an area called ${name}.`;
const takenArchived = (name: string) => `${name} is archived. Unarchive it in Settings to use it again.`;

function parseAreaId(raw: unknown): AreaId | null {
  const id = idSchema.safeParse(raw);
  return id.success ? (id.data as AreaId) : null;
}

const sameName = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** Postgres's unique violation: the live-name index `areas_user_name_live` (migration 0005) refused a name. */
const UNIQUE_VIOLATION = "23505";

function isUniqueViolation(error: unknown): boolean {
  for (let e = error, depth = 0; e && typeof e === "object" && depth < 5; e = (e as { cause?: unknown }).cause, depth++) {
    if ((e as { code?: unknown }).code === UNIQUE_VIOLATION) return true;
  }
  return false;
}

/**
 * Runs a save. When another request took the name between the check and the write, the database refuses it,
 * and `nameTaken` says so in the same words as the check.
 */
async function attempt(work: () => Promise<ActionResult | void>, nameTaken?: () => Promise<ActionResult>): Promise<ActionResult> {
  try {
    return (await work()) ?? { ok: true };
  } catch (error) {
    if (nameTaken && isUniqueViolation(error)) return nameTaken().catch(() => ({ ok: false, error: NOT_SAVED }));
    return { ok: false, error: saveFailure(error, NOT_SAVED) };
  }
}

/** The live area called `name` in any case, for the message after the database refused it. */
const holder = async (repo: AreasRepo, name: string, except?: AreaId) =>
  (await repo.list()).find((a) => a.id !== except && sameName(a.name, name)) ?? null;

/** An archived area keeps its name (the live-name index still holds it), so a new or renamed area cannot take it. */
const archivedClash = async (repo: AreasRepo, name: string, except?: AreaId): Promise<ActionResult | null> => {
  const clash = ((await repo.listArchived()) ?? []).find((a) => a.id !== except && sameName(a.name, name));
  return clash ? { ok: false, error: takenArchived(clash.name) } : null;
};

/** The message after the database refused a name: a live area holds it, or an archived one. */
const nameHeld = async (repo: AreasRepo, name: string, except?: AreaId): Promise<ActionResult> =>
  (await archivedClash(repo, name, except)) ?? { ok: false, error: taken((await holder(repo, name, except))?.name ?? name) };

/** An area added: its id, so the screen that asked can file something in it at once. */
export type AddAreaResult = { ok: true; id: AreaId } | { ok: false; error: string };

/**
 * Adds an area after the last one. With no colour given it takes the next one no live area wears
 * (`nextAreaColor`), so a new area is told apart from the start; null asks for None.
 */
export async function addArea(repo: AreasRepo, rawName: unknown, rawColor?: unknown): Promise<AddAreaResult> {
  const name = nameSchema.safeParse(rawName);
  if (!name.success) return { ok: false, error: NAME_ERROR };
  const color = rawColor === undefined ? undefined : colorSchema.safeParse(rawColor);
  if (color && !color.success) return { ok: false, error: "That colour is not one Axiis offers." };
  let id: AreaId | null = null;
  const result = await attempt(async () => {
    const areas = await repo.list();
    const clash = areas.find((a) => sameName(a.name, name.data));
    if (clash) return { ok: false, error: taken(clash.name) };
    const archived = await archivedClash(repo, name.data);
    if (archived) return archived;
    if (areas.length >= AREA_LIMIT) {
      return { ok: false, error: `Axiis keeps up to ${AREA_LIMIT} areas. Remove or archive one to make room.` };
    }
    const chosen = color ? color.data : nextAreaColor(areas.map((a) => a.color));
    id = (await repo.create(name.data, chosen)).id;
  }, () => nameHeld(repo, name.data));
  return result.ok && id !== null ? { ok: true, id } : result.ok ? { ok: false, error: NOT_SAVED } : result;
}

export async function renameArea(repo: AreasRepo, rawId: unknown, rawName: unknown): Promise<ActionResult> {
  const id = parseAreaId(rawId);
  if (!id) return { ok: false, error: MISSING };
  const name = nameSchema.safeParse(rawName);
  if (!name.success) return { ok: false, error: NAME_ERROR };
  return attempt(async () => {
    const areas = await repo.list();
    const self = areas.find((a) => a.id === id);
    if (!self) return { ok: false, error: MISSING };
    if (self.name === name.data) return;
    const clash = areas.find((a) => a.id !== id && sameName(a.name, name.data));
    if (clash) return { ok: false, error: taken(clash.name) };
    const archived = await archivedClash(repo, name.data, id);
    if (archived) return archived;
    await repo.rename(id, name.data);
  }, () => nameHeld(repo, name.data, id));
}

/** Sets an area's colour to a palette name, or clears it with null. */
export async function setAreaColor(repo: AreasRepo, rawId: unknown, rawColor: unknown): Promise<ActionResult> {
  const id = parseAreaId(rawId);
  if (!id) return { ok: false, error: MISSING };
  const color = colorSchema.safeParse(rawColor);
  if (!color.success) return { ok: false, error: "That colour is not one Axiis offers." };
  return attempt(async () => {
    const self = (await repo.list()).find((a) => a.id === id);
    if (!self) return { ok: false, error: MISSING };
    if (self.color !== color.data) await repo.setColor(id, color.data);
  });
}

export async function removeArea(repo: AreasRepo, rawId: unknown): Promise<ActionResult> {
  const id = parseAreaId(rawId);
  if (!id) return { ok: false, error: MISSING };
  return attempt(() => repo.softDelete(id));
}

/**
 * Puts back an area removed by mistake, the Undo after Remove. Its items never lost their area, so they are in it
 * again at once. Refused when a live area has taken its name or the areas are full.
 */
export async function restoreArea(repo: AreasRepo, rawId: unknown): Promise<ActionResult> {
  const id = parseAreaId(rawId);
  if (!id) return { ok: false, error: MISSING };
  let removed = "That area";
  const blocked = (name: string, clash: string): ActionResult => ({ ok: false, error: `${name} cannot come back while another area is called ${clash}.` });
  return attempt(
    async () => {
      const [name, areas] = await Promise.all([repo.removedName(id), repo.list()]);
      if (name === null) return areas.some((a) => a.id === id) ? undefined : { ok: false, error: MISSING };
      removed = name;
      const clash = areas.find((a) => sameName(a.name, name));
      if (clash) return blocked(name, clash.name);
      if (areas.length >= AREA_LIMIT) return { ok: false, error: `Axiis keeps up to ${AREA_LIMIT} areas. Remove one to bring ${name} back.` };
      if (!(await repo.restore(id))) return { ok: false, error: MISSING };
    },
    // Another request gave a live area this name after the check above.
    async () => blocked(removed, (await holder(repo, removed, id))?.name ?? removed),
  );
}

/**
 * Puts an area away: it leaves the side panel, the pickers and the filters on every device, and its items
 * leave the views, but nothing is deleted. Unlike hiding (a tick in the side panel, on one device), it
 * is the same everywhere. An area already archived counts as archived.
 */
export async function archiveArea(repo: AreasRepo, rawId: unknown): Promise<ActionResult> {
  const id = parseAreaId(rawId);
  if (!id) return { ok: false, error: MISSING };
  return attempt(async () => {
    const [areas, archived] = await Promise.all([repo.list(), repo.listArchived()]);
    if (archived === null) return { ok: false, error: "Archiving is not ready yet. Try again later." };
    if (archived.some((a) => a.id === id)) return;
    if (!areas.some((a) => a.id === id)) return { ok: false, error: MISSING };
    await repo.archive(id);
  });
}

/** Brings an archived area back with all its items. Refused when the areas are full. An area that is not archived counts as back. */
export async function unarchiveArea(repo: AreasRepo, rawId: unknown): Promise<ActionResult> {
  const id = parseAreaId(rawId);
  if (!id) return { ok: false, error: MISSING };
  return attempt(async () => {
    const [areas, archived] = await Promise.all([repo.list(), repo.listArchived()]);
    if (areas.some((a) => a.id === id)) return;
    const area = (archived ?? []).find((a) => a.id === id);
    if (!area) return { ok: false, error: MISSING };
    if (areas.length >= AREA_LIMIT) return { ok: false, error: `Axiis keeps up to ${AREA_LIMIT} areas. Remove or archive one to bring ${area.name} back.` };
    if (!(await repo.unarchive(id))) return { ok: false, error: MISSING };
  });
}

/** The ids with `id` swapped one place up or down, or `null` when it is missing or already at that end. */
export function moved(ids: AreaId[], id: AreaId, direction: MoveDirection): AreaId[] | null {
  const from = ids.indexOf(id);
  const to = direction === "up" ? from - 1 : from + 1;
  if (from < 0 || to < 0 || to >= ids.length) return null;
  const next = [...ids];
  [next[from], next[to]] = [next[to], next[from]];
  return next;
}

/** Moves one area a place up or down. The order is read on the server, so a client cannot submit someone else's ids. */
export async function moveArea(repo: AreasRepo, rawId: unknown, rawDirection: unknown): Promise<ActionResult> {
  const id = parseAreaId(rawId);
  const direction = directionSchema.safeParse(rawDirection);
  if (!id || !direction.success) return { ok: false, error: MISSING };
  return attempt(async () => {
    const ids = (await repo.list()).map((a) => a.id);
    if (!ids.includes(id)) return { ok: false, error: MISSING };
    const next = moved(ids, id, direction.data);
    if (next) await repo.reorder(next);
  });
}

export function isDeletePhrase(raw: unknown): boolean {
  return phraseSchema.safeParse(raw).success;
}

/**
 * Deletes the account when the typed phrase matches. Signing out is best effort:
 * once the account is gone the session can no longer read or write anything.
 */
export async function deleteAccount(port: AccountPort, rawPhrase: unknown): Promise<ActionResult> {
  if (!isDeletePhrase(rawPhrase)) return { ok: false, error: `Type ${DELETE_PHRASE} to confirm.` };
  try {
    await port.deleteMyAccount();
  } catch {
    return { ok: false, error: "Your account was not deleted, and nothing has changed. Try again in a moment." };
  }
  await port.signOut().catch(() => undefined);
  return { ok: true };
}

/** Days between asking for deletion and the purge (migration 0010, `purge_due_accounts`). */
export const DELETION_GRACE_DAYS = 14;

/** A deletion request in `account_deletions`: one row per account, made or withdrawn, never moved. */
export type DeletionPort = {
  /** When the signed-in user asked for deletion, or null if they have not. */
  requestedAt(): Promise<Date | null>;
  /** Asks for deletion. Asking again keeps the first request's time. */
  request(): Promise<void>;
  withdraw(): Promise<void>;
};

/** The earliest moment the purge deletes an account asked for at `requestedAt`. */
export function deletionDue(requestedAt: Date): Date {
  return new Date(requestedAt.getTime() + DELETION_GRACE_DAYS * 24 * 60 * 60 * 1000);
}

export async function scheduleDeletion(port: DeletionPort): Promise<ActionResult> {
  try {
    await port.request();
    return { ok: true };
  } catch {
    return { ok: false, error: "Your account was not scheduled for deletion, and nothing has changed. Try again in a moment." };
  }
}

export async function undoDeletion(port: DeletionPort): Promise<ActionResult> {
  try {
    await port.withdraw();
    return { ok: true };
  } catch {
    return { ok: false, error: "The deletion was not undone yet. Try again in a moment." };
  }
}
