"use server";

import { refresh } from "@/lib/refresh";
import { getNow, getTimeZone } from "@/features/day/server";
import type { ActionResult } from "@/features/today/commands";
import { getItemsRepo } from "@/lib/items";
import { duplicateItem, itemsText, placeFree, restoreItems, setDues, tagChoices, type DuesResult, type DuplicateResult, type FreeTimeResult, type TextResult } from "./commands";

// The repo is bound to the signed-in user's session and RLS scopes every
// write, so ids from the client can only reach the caller's own rows. Inputs
// arrive untyped and are parsed by the commands.

export async function restoreItemsAction(ids: string[]): Promise<ActionResult> {
  const result = await restoreItems(await getItemsRepo(), ids);
  if (result.ok) refresh();
  return result;
}

export async function placeFreeAction(key: string): Promise<FreeTimeResult> {
  const result = await placeFree(await getItemsRepo(), key, await getNow(), await getTimeZone());
  if (result.ok) refresh();
  return result;
}

export async function duplicateItemAction(key: string): Promise<DuplicateResult> {
  const result = await duplicateItem(await getItemsRepo(), key, await getTimeZone());
  if (result.ok) refresh();
  return result;
}

export async function tagChoicesAction(key: string) {
  return tagChoices(await getItemsRepo(), key, await getTimeZone());
}

export async function itemsTextAction(keys: string[]): Promise<TextResult> {
  return itemsText(await getItemsRepo(), keys, await getTimeZone());
}

export async function setDuesAction(changes: { id: string; on: string | null }[]): Promise<DuesResult> {
  const result = await setDues(await getItemsRepo(), changes);
  if (result.ok && result.before.length) refresh();
  return result;
}
