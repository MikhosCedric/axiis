"use server";

import { refresh } from "@/lib/refresh";
import { cookies } from "next/headers";
import { TZ_COOKIE } from "@/components/shell/cookies";
import type { ActionResult } from "@/features/today/commands";
import { getFeedPort } from "@/lib/feed";
import { createFeedLink, turnOffFeed, type CreateLinkResult } from "./commands";

// The port is bound to the signed-in user's session and Row Level Security scopes every write to their one row.

/** Makes a link, or replaces the old one. The token comes back once, for the page to show and copy. */
export async function createFeedLinkAction(): Promise<CreateLinkResult> {
  // The zone this device runs in; the command falls back to UTC for anything it cannot read.
  const result = await createFeedLink(await getFeedPort(), (await cookies()).get(TZ_COOKIE)?.value ?? "UTC");
  if (result.ok) refresh();
  return result;
}

export async function turnOffFeedAction(): Promise<ActionResult> {
  const result = await turnOffFeed(await getFeedPort());
  if (result.ok) refresh();
  return result;
}
