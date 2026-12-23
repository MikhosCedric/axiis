"use server";

import { refresh } from "@/lib/refresh";
import { getNow, getTimeZone } from "@/features/day/server";
import type { ActionResult } from "@/features/today/commands";
import { getItemsRepo } from "@/lib/items";
import { pinCountdown, unpinCountdown } from "./commands";
import { getCountdownStore } from "./server";

// The store and repo are bound to the signed-in person's session and row-level security scopes every write, so a key
// from the client can only reach their own rows. Keys arrive untyped and are parsed by the commands.

export async function pinCountdownAction(key: string): Promise<ActionResult> {
  const result = await pinCountdown(await getCountdownStore(), await getItemsRepo(), key, await getNow(), await getTimeZone());
  if (result.ok) refresh();
  return result;
}

export async function unpinCountdownAction(key: string): Promise<ActionResult> {
  const result = await unpinCountdown(await getCountdownStore(), key);
  if (result.ok) refresh();
  return result;
}

/** One action for the menus and the panel, which say what they want as a flag. */
export async function setCountdownAction(key: string, pinned: boolean): Promise<ActionResult> {
  return pinned ? pinCountdownAction(key) : unpinCountdownAction(key);
}
