import { cache } from "react";
import { getFakeAccount } from "@/lib/supabase/fake-session";
import { getSignedIn } from "@/lib/supabase/server";
import { NotAuthenticatedError } from "@/lib/items";
import type { TemplatesRepo } from "./repo";
import { SupabaseTemplatesRepo } from "./supabase-repo";

/** Server only. Returns the templates repository for the signed-in user, or throws if there is no session. Once per request. */
export const getTemplatesRepo = cache(async (): Promise<TemplatesRepo> => {
  const fake = await getFakeAccount();
  if (fake) return fake.templates;
  const session = await getSignedIn();
  if (!session) throw new NotAuthenticatedError("getTemplatesRepo needs a signed-in user");
  return new SupabaseTemplatesRepo(session.client);
});
