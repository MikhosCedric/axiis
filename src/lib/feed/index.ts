import { cache } from "react";
import type { FeedPort, FeedStatus } from "@/features/feed/commands";
import type { FeedData } from "@/features/feed/rows";
import { NotAuthenticatedError } from "@/lib/items";
import { getFakeAccount } from "@/lib/supabase/fake-session";
import { getSignedIn } from "@/lib/supabase/server";
import { readFeedWithToken, supabaseFeedPort } from "./supabase";

/** Server only. The signed-in user's feed link, or throws if there is no session. Once per request. */
export const getFeedPort = cache(async (): Promise<FeedPort> => {
  const fake = await getFakeAccount();
  if (fake) return fake.feed.port;
  const session = await getSignedIn();
  if (!session) throw new NotAuthenticatedError("getFeedPort needs a signed-in user");
  return supabaseFeedPort(session.client, session.userId);
});

/**
 * Server only. Whether the signed-in user has a link, or null when it cannot be read: before migration 0017 is
 * applied the table is missing, and Settings leaves the Calendar feed section out until it is there.
 */
export async function getFeedStatus(): Promise<FeedStatus | null> {
  try {
    return await (await getFeedPort()).status();
  } catch {
    return null;
  }
}

/**
 * Server only. One feed by its token, for the route a calendar app reads, with no session. In the browser-test
 * build a request carrying the fake session reads the in-memory account instead, so the e2e can follow a link.
 */
export async function readFeed(token: string): Promise<FeedData | null> {
  const fake = await getFakeAccount();
  if (fake) return fake.feed.read(token);
  return readFeedWithToken(token);
}
