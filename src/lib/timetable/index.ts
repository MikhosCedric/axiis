import { cache } from "react";
import { getFakeAccount } from "@/lib/supabase/fake-session";
import { getSignedIn } from "@/lib/supabase/server";
import { NotAuthenticatedError } from "@/lib/items";
import type { TimetableRepo } from "./repo";
import { SupabaseTimetableRepo } from "./supabase-repo";

/** Server only. The timetable repository for the signed-in user, or throws if there is no session. Once per request. */
export const getTimetableRepo = cache(async (): Promise<TimetableRepo> => {
  const fake = await getFakeAccount();
  if (fake) return fake.timetable;
  const session = await getSignedIn();
  if (!session) throw new NotAuthenticatedError("getTimetableRepo needs a signed-in user");
  return new SupabaseTimetableRepo(session.client);
});
