import { cache } from "react";
import { getFakeAccount } from "@/lib/supabase/fake-session";
import { getSignedIn } from "@/lib/supabase/server";
import { NotAuthenticatedError } from "@/lib/items";
import type { AreasRepo } from "./repo";
import { SupabaseAreasRepo } from "./supabase-repo";

/** Server only. Returns the areas repository for the signed-in user, or throws if there is no session. Once per request. */
export const getAreasRepo = cache(async (): Promise<AreasRepo> => {
  const fake = await getFakeAccount();
  if (fake) return fake.areas;
  const session = await getSignedIn();
  if (!session) throw new NotAuthenticatedError("getAreasRepo needs a signed-in user");
  return new SupabaseAreasRepo(session.client);
});
