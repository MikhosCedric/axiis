import { cache } from "react";
import { getNow, getTimeZone } from "@/features/day/server";
import { getItemsRepo, getReadRepo } from "@/lib/items";
import { getFakeAccount } from "@/lib/supabase/fake-session";
import { getSignedIn } from "@/lib/supabase/server";
import { loadCountdowns, pinState, type CountdownsData, type PinState } from "./commands";
import { memoryStoreFor, SupabaseCountdownStore, type CountdownStore } from "./store";

/** Server only. The pin store for the signed-in person (or the browser-test account), once per request. */
export const getCountdownStore = cache(async (): Promise<CountdownStore> => {
  const fake = await getFakeAccount();
  if (fake) return memoryStoreFor(fake.items, fake.pinned);
  const session = await getSignedIn();
  if (!session) throw new Error("getCountdownStore needs a signed-in user");
  return new SupabaseCountdownStore(session.client);
});

/** The detail panel's countdown row for the item in the address, or null (a note, a series, a missing column, a failed read): the row is simply not drawn. */
export async function pinStateFor(itemId: string | null, timeZone: string): Promise<PinState | null> {
  try {
    return await pinState(await getCountdownStore(), await getReadRepo(), itemId, timeZone);
  } catch {
    return null;
  }
}

/**
 * Everything pinned for this request. Never throws: a page that shows countdowns beside other things must not
 * fail for them, so a failed read is the same as nothing pinned.
 */
export const getCountdowns = cache(async (): Promise<CountdownsData | null> => {
  try {
    await getItemsRepo();
    const [store, repo, now, timeZone] = await Promise.all([getCountdownStore(), getReadRepo(), getNow(), getTimeZone()]);
    return await loadCountdowns(store, repo, now, timeZone);
  } catch {
    return null;
  }
});
