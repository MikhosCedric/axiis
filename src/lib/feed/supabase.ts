import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { FeedPort } from "@/features/feed/commands";
import { feedDataFromPayload, type FeedData } from "@/features/feed/rows";
import { resolveTimeZone } from "@/lib/dates";
import { publicEnv } from "@/lib/env";

const MISSING_FUNCTION = new Set(["PGRST202", "42883"]);
const statusRow = z.object({ created_at: z.string() }).nullable();

/** `calendar_feeds` (migration 0017), as the signed-in user. Row Level Security keeps every query to their one row. */
export function supabaseFeedPort(db: SupabaseClient, userId: string): FeedPort {
  const fail = (operation: string, error: { message: string }) =>
    new Error(`calendar_feeds.${operation} failed: ${error.message}`, { cause: error });
  const update = async (row: { token_hash: string; time_zone: string }) => {
    const { data, error } = await db.from("calendar_feeds").update(row).eq("user_id", userId).select("user_id");
    if (error) throw fail("update", error);
    return (data ?? []).length > 0;
  };
  return {
    async status() {
      const { data, error } = await db.from("calendar_feeds").select("created_at").eq("user_id", userId).maybeSingle();
      if (error) throw fail("select", error);
      const row = statusRow.parse(data);
      return row ? { kind: "on", since: new Date(row.created_at) } : { kind: "off" };
    },
    async save(tokenHash, timeZone) {
      const row = { token_hash: tokenHash, time_zone: timeZone };
      // The hash is not readable, so there is no upsert: replace the row if there is one, else add it.
      if (await update(row)) return;
      const { error } = await db.from("calendar_feeds").insert(row);
      // Another tab added it in between: replace that one.
      if (error?.code === "23505" && (await update(row))) return;
      if (error) throw fail("insert", error);
    },
    async remove() {
      const { error } = await db.from("calendar_feeds").delete().eq("user_id", userId);
      if (error) throw fail("delete", error);
    },
  };
}

/**
 * Reads one feed with the publishable key and no session: never the service-role key. `calendar_feed_items` is the
 * only way in, and it answers only for a live token. Null for a wrong or revoked token, or before 0017 is applied.
 */
export async function readFeedWithToken(token: string): Promise<FeedData | null> {
  const db = createClient(publicEnv.NEXT_PUBLIC_SUPABASE_URL, publicEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const { data, error } = await db.rpc("calendar_feed_items", { p_token: token });
  if (error && MISSING_FUNCTION.has(error.code ?? "")) return null;
  if (error) throw new Error(`calendar_feed_items failed: ${error.message}`, { cause: error });
  return feedDataFromPayload(data, resolveTimeZone);
}
