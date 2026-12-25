"use server";

import { getNow, getTimeZone } from "@/features/day/server";
import type { ActionResult } from "@/features/today/commands";
import { getItemsRepo } from "@/lib/items";
import { refresh } from "@/lib/refresh";
import { addSessions, dropSessions, proposeSessions, type SessionsResult } from "./commands";

// The repo is bound to the signed-in user's session and RLS scopes every read and write. The commands parse their input.

export async function proposeSessionsAction(id: string, choice: unknown): Promise<SessionsResult> {
  return proposeSessions(await getItemsRepo(), id, choice, await getNow(), await getTimeZone());
}

export async function addSessionsAction(id: string, sessions: unknown): Promise<ActionResult> {
  const result = await addSessions(await getItemsRepo(), id, sessions, await getNow(), await getTimeZone());
  // A plan that failed part way has stored some of itself, so the page is drawn again either way.
  refresh();
  return result;
}

export async function dropSessionsAction(ids: string[]): Promise<ActionResult> {
  const result = await dropSessions(await getItemsRepo(), ids, await getTimeZone());
  refresh();
  return result;
}
