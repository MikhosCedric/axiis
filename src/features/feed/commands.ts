import type { ActionResult } from "@/features/today/commands";
import { resolveTimeZone } from "@/lib/dates";
import { hashFeedToken, newFeedToken } from "./token";

/** Whether the signed-in user has a feed link, and since when. The link itself is never stored, so never shown again. */
export type FeedStatus = { kind: "off" } | { kind: "on"; since: Date };

/** The `calendar_feeds` row of the signed-in user (migration 0017). */
export type FeedPort = {
  status(): Promise<FeedStatus>;
  /** Stores a link's hash, replacing any earlier one, so the earlier link stops working. */
  save(tokenHash: string, timeZone: string): Promise<void>;
  /** Removes the link. Removing none is not an error. */
  remove(): Promise<void>;
};

export type CreateLinkResult = { ok: true; token: string } | { ok: false; error: string };

const NOT_SAVED = "The link was not made. Try again.";
const NOT_REMOVED = "The link is still on. Try again.";

/**
 * Makes a new secret link, or a replacement for the old one. The token goes back to the browser once, to be shown
 * and copied; only its hash is kept. `timeZone` is the one Settings runs in, used to repeat series on the wall clock.
 */
export async function createFeedLink(port: FeedPort, timeZone: string): Promise<CreateLinkResult> {
  const token = newFeedToken();
  try {
    await port.save(await hashFeedToken(token), resolveTimeZone(timeZone));
  } catch {
    return { ok: false, error: NOT_SAVED };
  }
  return { ok: true, token };
}

export async function turnOffFeed(port: FeedPort): Promise<ActionResult> {
  try {
    await port.remove();
  } catch {
    return { ok: false, error: NOT_REMOVED };
  }
  return { ok: true };
}
