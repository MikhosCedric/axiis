"use server";

import { refresh } from "@/lib/refresh";
import { redirect } from "next/navigation";
import { getDeletionPort } from "@/lib/account";
import { getAreasRepo } from "@/lib/areas";
import { endFakeSession, getFakeAccount } from "@/lib/supabase/fake-session";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "@/features/today/commands";
import {
  addArea,
  type AddAreaResult,
  archiveArea,
  deleteAccount,
  moveArea,
  removeArea,
  renameArea,
  restoreArea,
  scheduleDeletion,
  setAreaColor,
  unarchiveArea,
  undoDeletion,
} from "./commands";

// The repo is bound to the signed-in user's session and RLS scopes every
// write, so a direct POST without a session cannot touch anyone's rows.

function refreshed(result: ActionResult): ActionResult {
  if (result.ok) refresh();
  return result;
}

/** Adds an area; with no colour given it takes the next unused one. Returns the new area's id. */
export async function addAreaAction(name: string, color?: string | null): Promise<AddAreaResult> {
  const result = await addArea(await getAreasRepo(), name, color);
  if (result.ok) refresh();
  return result;
}

export async function renameAreaAction(id: string, name: string): Promise<ActionResult> {
  return refreshed(await renameArea(await getAreasRepo(), id, name));
}

export async function setAreaColorAction(id: string, color: string | null): Promise<ActionResult> {
  return refreshed(await setAreaColor(await getAreasRepo(), id, color));
}

export async function removeAreaAction(id: string): Promise<ActionResult> {
  return refreshed(await removeArea(await getAreasRepo(), id));
}

export async function restoreAreaAction(id: string): Promise<ActionResult> {
  return refreshed(await restoreArea(await getAreasRepo(), id));
}

export async function archiveAreaAction(id: string): Promise<ActionResult> {
  return refreshed(await archiveArea(await getAreasRepo(), id));
}

export async function unarchiveAreaAction(id: string): Promise<ActionResult> {
  return refreshed(await unarchiveArea(await getAreasRepo(), id));
}

export async function moveAreaAction(id: string, direction: string): Promise<ActionResult> {
  return refreshed(await moveArea(await getAreasRepo(), id, direction));
}

/** Asks for the account to be deleted in 14 days. The account keeps working, and every page offers Undo. */
export async function scheduleDeletionAction(): Promise<ActionResult> {
  return refreshed(await scheduleDeletion(await getDeletionPort()));
}

export async function undoDeletionAction(): Promise<ActionResult> {
  return refreshed(await undoDeletion(await getDeletionPort()));
}

/** "Delete now": deletes the signed-in user's account and everything in it, then sends them to the sign-in page. */
export async function deleteAccountAction(phrase: string): Promise<ActionResult> {
  const fake = await getFakeAccount();
  if (fake) {
    const result = await deleteAccount({ deleteMyAccount: async () => fake.reset(), signOut: endFakeSession }, phrase);
    if (!result.ok) return result;
    redirect("/login?deleted=1");
  }

  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) return { ok: false, error: "Your session has ended. Sign in again to delete your account." };

  const result = await deleteAccount(
    {
      async deleteMyAccount() {
        const { error } = await supabase.rpc("delete_my_account");
        if (error) throw new Error(`delete_my_account failed: ${error.message}`, { cause: error });
      },
      async signOut() {
        // The user and all their sessions are gone, so only the cookies on this device are left to clear.
        await supabase.auth.signOut({ scope: "local" });
      },
    },
    phrase,
  );
  if (!result.ok) return result;
  redirect("/login?deleted=1");
}
