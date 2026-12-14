import { cache } from "react";
import type { DevicesPort } from "@/features/reminders/commands";
import type { Send } from "@/features/reminders/job";
import { NotAuthenticatedError } from "@/lib/items";
import { getFakeAccount } from "@/lib/supabase/fake-session";
import { getSignedIn } from "@/lib/supabase/server";
import { vapidPrivateKey, vapidPublicKey } from "./env";
import { pushSender } from "./push";
import { supabaseDevicesPort } from "./supabase";

/** Server only. The signed-in user's devices, or throws if there is no session. Once per request. */
export const getDevicesPort = cache(async (): Promise<DevicesPort> => {
  const fake = await getFakeAccount();
  if (fake) return fake.devices;
  const session = await getSignedIn();
  if (!session) throw new NotAuthenticatedError("getDevicesPort needs a signed-in user");
  return supabaseDevicesPort(session.client, session.userId);
});

/** Server only. Sends the test message. In the browser-test build nothing leaves the machine. */
export async function getTestSender(): Promise<Send | null> {
  if (await getFakeAccount()) return async () => "sent";
  return pushSender();
}

/**
 * Server only. What browsers subscribe with, or null while reminders are not set up here (docs/phone-reminders.md).
 * Null also leaves the Reminders section out of Settings. The browser-test account has a made-up key.
 */
export async function getPushKey(): Promise<string | null> {
  if (await getFakeAccount()) return `B${"A".repeat(86)}`;
  return vapidPrivateKey() ? vapidPublicKey : null;
}

/** Server only. The addresses with reminders on, or null when they cannot be read (before migration 0026 is applied). */
export async function getReminderEndpoints(): Promise<string[] | null> {
  try {
    return await (await getDevicesPort()).endpoints();
  } catch {
    return null;
  }
}
