"use server";

import { getRestoreRepo } from "@/lib/restore";
import { refresh } from "@/lib/refresh";
import { readPresent, restoreBatch } from "./commands";

// The repo is bound to the signed-in user's session and RLS scopes every read and write to their rows.

export async function readPresentAction() {
  return readPresent(await getRestoreRepo());
}

export async function restoreBatchAction(table: string, rows: unknown[]) {
  return restoreBatch(await getRestoreRepo(), table, rows);
}

/** The pages show what came back. Once, at the end: a refresh for every batch would redraw them over and over. */
export async function restoredAction(): Promise<{ ok: true }> {
  refresh();
  return { ok: true };
}
