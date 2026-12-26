import { NotAuthenticatedError } from "@/lib/items";
import { getFakeAccount } from "@/lib/supabase/fake-session";
import { getSignedIn } from "@/lib/supabase/server";
import type { RestoreRepo } from "./repo";
import { SupabaseRestoreRepo } from "./supabase-repo";

/** Server only. Puts exported rows back for the signed-in user, or throws if there is no session. */
export async function getRestoreRepo(): Promise<RestoreRepo> {
  const fake = await getFakeAccount();
  if (fake) return fake.restore;
  const session = await getSignedIn();
  if (!session) throw new NotAuthenticatedError("getRestoreRepo needs a signed-in user");
  return new SupabaseRestoreRepo(session.client, session.userId);
}
