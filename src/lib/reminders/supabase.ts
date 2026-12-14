import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { DevicesPort } from "@/features/reminders/commands";
import { peopleFromPayload, type JobPort } from "@/features/reminders/job";
import { subscriptionSchema } from "@/features/reminders/subscription";
import { resolveTimeZone } from "@/lib/dates";
import { publicEnv } from "@/lib/env";

const fail = (operation: string, error: { message: string }) => new Error(`reminders.${operation} failed: ${error.message}`, { cause: error });

/** `push_subscriptions` as the signed-in user. Row Level Security keeps every query to their rows. */
export function supabaseDevicesPort(db: SupabaseClient, userId: string): DevicesPort {
  return {
    async endpoints() {
      const { data, error } = await db.from("push_subscriptions").select("endpoint").eq("user_id", userId);
      if (error) throw fail("endpoints", error);
      return z.array(z.object({ endpoint: z.string() })).parse(data).map((r) => r.endpoint);
    },
    async find(endpoint) {
      const { data, error } = await db
        .from("push_subscriptions")
        .select("endpoint, p256dh, auth")
        .eq("user_id", userId)
        .eq("endpoint", endpoint)
        .maybeSingle();
      if (error) throw fail("find", error);
      return data === null ? null : subscriptionSchema.parse(data);
    },
    async save({ endpoint, p256dh, auth, timeZone, clock }) {
      const { error } = await db.rpc("save_push_subscription", {
        p_endpoint: endpoint,
        p_p256dh: p256dh,
        p_auth: auth,
        p_time_zone: timeZone,
        p_clock: clock,
      });
      if (error) throw fail("save", error);
    },
    async remove(endpoint) {
      const rows = db.from("push_subscriptions").delete().eq("user_id", userId);
      const { error } = await (endpoint === "all" ? rows : rows.eq("endpoint", endpoint));
      if (error) throw fail("remove", error);
    },
  };
}

/**
 * The once-a-minute run's way into the database: the publishable key and the job's secret, never the service-role
 * key. The three functions (migration 0026) answer null to anyone without the secret.
 */
export function supabaseJobPort(secret: string): JobPort {
  const db = createClient(publicEnv.NEXT_PUBLIC_SUPABASE_URL, publicEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  return {
    async read() {
      const { data, error } = await db.rpc("due_reminders", { p_secret: secret });
      if (error) throw fail("read", error);
      return data === null ? null : peopleFromPayload(data, resolveTimeZone);
    },
    async claim(claims) {
      const { data, error } = await db.rpc("claim_reminders", { p_secret: secret, p_claims: claims });
      if (error) throw fail("claim", error);
      return z.array(z.object({ device: z.string(), key: z.string() })).parse(data ?? []);
    },
    async forget(devices) {
      const { error } = await db.rpc("forget_push_devices", { p_secret: secret, p_devices: devices });
      if (error) throw fail("forget", error);
    },
  };
}
