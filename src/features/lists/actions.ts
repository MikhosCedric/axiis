"use server";

import { refresh } from "@/lib/refresh";
import { captureChecklist, type CaptureResult } from "@/features/today/commands";
import { getItemsRepo } from "@/lib/items";
import type { ActionResult } from "@/features/today/commands";
import { setChecklistArchived } from "./commands";

// The title is untrusted; captureChecklist validates it, and RLS scopes the write to the session's user.
export async function captureChecklistAction(title: string): Promise<CaptureResult> {
  const result = await captureChecklist(await getItemsRepo(), title);
  if (result.ok) refresh();
  return result;
}

// The id is untrusted; the command checks it is a top-level checklist, and RLS scopes the write.
export async function archiveChecklistAction(id: string): Promise<ActionResult> {
  const result = await setChecklistArchived(await getItemsRepo(), id, true);
  if (result.ok) refresh();
  return result;
}

export async function unarchiveChecklistAction(id: string): Promise<ActionResult> {
  const result = await setChecklistArchived(await getItemsRepo(), id, false);
  if (result.ok) refresh();
  return result;
}
