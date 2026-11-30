import { cache } from "react";
import { getFakeAccount } from "@/lib/supabase/fake-session";
import { getSignedIn } from "@/lib/supabase/server";
import type { ItemsRepo } from "./repo";
import { sharingReads } from "./sharing-reads";
import { SupabaseItemsRepo } from "./supabase-repo";

export class NotAuthenticatedError extends Error {
  override name = "NotAuthenticatedError";
}

/**
 * Server only. Returns the items repository for the signed-in user, or throws if there is no session.
 * Once per request: the session check can be a round trip to Supabase Auth, and a page asks for the repo several times.
 */
export const getItemsRepo = cache(async (): Promise<ItemsRepo> => {
  const fake = await getFakeAccount();
  if (fake) return fake.items;
  const session = await getSignedIn();
  if (!session) throw new NotAuthenticatedError("getItemsRepo needs a signed-in user");
  return new SupabaseItemsRepo(session.client);
});

/**
 * The items repo for one request's render: the side panel and the page share one read of the areas and one
 * of the series. Server Components only, never a server action, where a read, a change and a second read
 * would get the first answer back.
 */
export const getReadRepo = cache(async (): Promise<ItemsRepo> => sharingReads(await getItemsRepo()));
