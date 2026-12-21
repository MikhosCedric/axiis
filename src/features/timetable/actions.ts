"use server";

import { refresh } from "@/lib/refresh";
import { getTimeZone } from "@/features/day/server";
import type { ActionResult } from "@/features/today/commands";
import { getItemsRepo } from "@/lib/items";
import { getTimetableRepo } from "@/lib/timetable";
import { addClass, removeClass, saveBreaks, saveTerm, updateClass } from "./commands";

// The repos are bound to the signed-in user's session and RLS scopes every write, so ids from the client can
// only reach the caller's own rows. Inputs arrive untyped and are parsed by the commands.

async function done(result: ActionResult): Promise<ActionResult> {
  // A save that stopped part way still changed some days, so the page reads again either way.
  refresh();
  return result;
}

export async function saveTermAction(term: unknown): Promise<ActionResult> {
  return done(await saveTerm(await getItemsRepo(), await getTimetableRepo(), term, await getTimeZone()));
}

export async function saveBreaksAction(breaks: unknown): Promise<ActionResult> {
  return done(await saveBreaks(await getItemsRepo(), await getTimetableRepo(), breaks, await getTimeZone()));
}

export async function addClassAction(input: unknown): Promise<ActionResult> {
  return done(await addClass(await getItemsRepo(), await getTimetableRepo(), input, await getTimeZone()));
}

export async function updateClassAction(id: unknown, input: unknown): Promise<ActionResult> {
  return done(await updateClass(await getItemsRepo(), await getTimetableRepo(), id, input, await getTimeZone()));
}

export async function removeClassAction(id: unknown): Promise<ActionResult> {
  return done(await removeClass(await getItemsRepo(), await getTimetableRepo(), id));
}
