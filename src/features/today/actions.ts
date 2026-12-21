"use server";

import { refresh } from "@/lib/refresh";
import type { LocalDate } from "@/domain/item";
import { planDateSchema } from "@/domain/item-schema";
import { areasNamedIn, getNow, getTimeZone, getWeekStart } from "@/features/day/server";
import { getOutboxOwner } from "@/lib/account";
import { getItemsRepo } from "@/lib/items";
import { captureLines, captureList, captureTask, NOT_OWNER, ownedBySession, queuedId, setDone, typedAt, type ActionResult, type CaptureResult, type QueuedEntry } from "./commands";

// The repo is bound to the signed-in user's session and RLS scopes every
// write, so a direct POST without a session cannot touch anyone's rows.

/** The day a Day page shows, which a bare time lands on. One that does not parse is ignored, so the line lands as it would anywhere. */
function viewedDay(on: unknown): LocalDate | null {
  const day = planDateSchema.safeParse(on);
  return day.success ? day.data : null;
}

/** `viewed`: the day the page shows, sent from a Day page; a queued capture carries it in its entry. */
export async function captureAction(title: string, entry?: QueuedEntry, viewed?: string): Promise<CaptureResult> {
  // A queued capture names the account whose outbox held it; a stale tab must not send it into whoever is signed in now.
  if (!ownedBySession(entry, entry === undefined ? null : await getOutboxOwner())) return NOT_OWNER;
  const now = await getNow();
  const areas = await areasNamedIn(title);
  const on = viewedDay(viewed ?? entry?.on);
  const result = await captureTask(await getItemsRepo(), title, typedAt(entry, now), await getTimeZone(), null, queuedId(entry), await getWeekStart(), areas, on);
  if (result.ok) refresh();
  return result;
}

/** A pasted block as one task per line. The lines are untrusted; the command validates them. */
export async function captureLinesAction(lines: string[], viewed?: string): Promise<CaptureResult> {
  const result = await captureLines(await getItemsRepo(), lines, await getNow(), await getTimeZone(), null, await getWeekStart(), await areasNamedIn(lines), viewedDay(viewed));
  // Some lines may have saved before one failed, so the screen is redrawn either way.
  refresh();
  return result;
}

/** A pasted block as a checklist named by its first line. */
export async function captureListAction(lines: string[]): Promise<CaptureResult> {
  const result = await captureList(await getItemsRepo(), lines);
  refresh();
  return result;
}

export async function setDoneAction(id: string, done: boolean): Promise<ActionResult> {
  const result = await setDone(await getItemsRepo(), id, done, await getTimeZone());
  if (result.ok) refresh();
  return result;
}
