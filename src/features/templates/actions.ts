"use server";

import { refresh } from "@/lib/refresh";
import { planDateSchema } from "@/domain/item-schema";
import { getTimeZone } from "@/features/day/server";
import type { ActionResult } from "@/features/today/commands";
import { getItemsRepo } from "@/lib/items";
import { getTemplatesRepo } from "@/lib/templates";
import { deleteTemplate, insertTemplate, renameTemplate, saveTemplate, type InsertTemplateResult, type SaveTemplateResult } from "./commands";

// The repos are bound to the signed-in user's session and RLS scopes every write, so ids from the client can
// only reach the caller's own rows. Inputs arrive untyped and are parsed by the commands.

export async function saveTemplateAction(key: string): Promise<SaveTemplateResult> {
  const result = await saveTemplate(await getItemsRepo(), await getTemplatesRepo(), key, await getTimeZone());
  if (result.ok) refresh();
  return result;
}

/** `day`: the day a Day page shows, which the copy is planned for; without one it has no day. */
export async function insertTemplateAction(id: string, day?: string): Promise<InsertTemplateResult> {
  const on = planDateSchema.safeParse(day);
  const result = await insertTemplate(await getItemsRepo(), await getTemplatesRepo(), id, on.success ? on.data : null);
  // A copy partly made and then put away still changed the page.
  refresh();
  return result;
}

export async function renameTemplateAction(id: string, name: string): Promise<ActionResult> {
  const result = await renameTemplate(await getTemplatesRepo(), id, name);
  if (result.ok) refresh();
  return result;
}

export async function deleteTemplateAction(id: string): Promise<ActionResult> {
  const result = await deleteTemplate(await getTemplatesRepo(), id);
  if (result.ok) refresh();
  return result;
}
