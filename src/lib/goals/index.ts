import { cache } from "react";
import { getFakeAccount } from "@/lib/supabase/fake-session";
import { getSignedIn } from "@/lib/supabase/server";
import { NotAuthenticatedError } from "@/lib/items";
import type { GoalsRepo } from "./repo";
import { SupabaseGoalsRepo } from "./supabase-repo";

/** Server only. Returns the goals repository for the signed-in user, or throws if there is no session. Once per request. */
export const getGoalsRepo = cache(async (): Promise<GoalsRepo> => {
  const fake = await getFakeAccount();
  if (fake) return fake.goals;
  const session = await getSignedIn();
  if (!session) throw new NotAuthenticatedError("getGoalsRepo needs a signed-in user");
  return new SupabaseGoalsRepo(session.client);
});
