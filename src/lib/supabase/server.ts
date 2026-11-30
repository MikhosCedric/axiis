import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { cache } from "react";
import { publicEnv } from "@/lib/env";

/** Supabase client for Server Components, Server Functions and Route Handlers, acting as the signed-in user. */
export async function createClient() {
  const cookieStore = await cookies();
  return createServerClient(publicEnv.NEXT_PUBLIC_SUPABASE_URL, publicEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) cookieStore.set(name, value, options);
        } catch {
          // Server Components cannot write cookies. The proxy refreshes the session on every request, so dropping the write here is safe.
        }
      },
    },
  });
}

/**
 * Server only. One client and one session check per request: the signed-in user's id with the client acting
 * as them, or null when there is no session. The items, areas and notes repos, the deletion request and the
 * outbox owner all start here, so a page and its layout check the session once (it can be a round trip to
 * Supabase Auth), not once each.
 */
export const getSignedIn = cache(async (): Promise<{ client: SupabaseClient; userId: string } | null> => {
  const client = await createClient();
  const { data } = await client.auth.getClaims();
  const sub = data?.claims?.sub;
  return typeof sub === "string" ? { client, userId: sub } : null;
});
