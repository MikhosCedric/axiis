import type { ActionResult } from "@/features/today/commands";
import type { Clock } from "@/lib/clock";
import { resolveTimeZone } from "@/lib/dates";
import type { Send } from "./job";
import { endpointSchema, subscriptionSchema, type Subscription } from "./subscription";

/** The signed-in user's devices (`push_subscriptions`, migration 0026). */
export type DevicesPort = {
  /** The addresses of every device with reminders on. */
  endpoints(): Promise<string[]>;
  find(endpoint: string): Promise<Subscription | null>;
  save(device: Subscription & { timeZone: string; clock: Clock }): Promise<void>;
  /** Removes one device, or all of them. Removing none is not an error. */
  remove(endpoint: string | "all"): Promise<void>;
};

const NOT_ON = "Reminders could not be turned on. Try again.";
const NOT_OFF = "Reminders are still on. Try again.";
const NOT_SENT = "The test did not go through. Try again in a moment.";
const NOT_HERE = "Reminders are not on for this device any more. Turn them on again.";

export async function saveDevice(port: DevicesPort, raw: unknown, { timeZone, clock }: { timeZone: string; clock: Clock }): Promise<ActionResult> {
  const device = subscriptionSchema.safeParse(raw);
  if (!device.success) return { ok: false, error: "This browser's notifications are not supported yet." };
  try {
    await port.save({ ...device.data, timeZone: resolveTimeZone(timeZone), clock });
  } catch {
    return { ok: false, error: NOT_ON };
  }
  return { ok: true };
}

/**
 * Saves a device again when Axiis opens on it, if the account still has it under its last address. `known` is false
 * when it was turned off from another device, so opening the page never turns it back on.
 */
export async function refreshDevice(
  port: DevicesPort,
  raw: unknown,
  last: unknown,
  at: { timeZone: string; clock: Clock },
): Promise<{ ok: true; known: boolean } | { ok: false; error: string }> {
  const endpoint = endpointSchema.safeParse(last);
  try {
    if (!endpoint.success || !(await port.find(endpoint.data))) return { ok: true, known: false };
    const saved = await saveDevice(port, raw, at);
    if (!saved.ok) return saved;
    const now = subscriptionSchema.parse(raw).endpoint;
    if (now !== endpoint.data) await port.remove(endpoint.data);
    return { ok: true, known: true };
  } catch {
    return { ok: false, error: NOT_ON };
  }
}

export async function removeDevice(port: DevicesPort, raw: unknown): Promise<ActionResult> {
  const endpoint = raw === "all" ? { success: true as const, data: "all" } : endpointSchema.safeParse(raw);
  if (!endpoint.success) return { ok: false, error: NOT_OFF };
  try {
    await port.remove(endpoint.data);
  } catch {
    return { ok: false, error: NOT_OFF };
  }
  return { ok: true };
}

/** Sends one message to a device of the user's own, so they can see a reminder arrive. */
export async function sendTest(port: DevicesPort, send: Send | null, raw: unknown): Promise<ActionResult> {
  const endpoint = endpointSchema.safeParse(raw);
  if (!endpoint.success || !send) return { ok: false, error: NOT_SENT };
  try {
    const device = await port.find(endpoint.data);
    if (!device) return { ok: false, error: NOT_HERE };
    const message = { key: "test", title: "Reminders work", body: "This is how Axiis tells you an item is about to start.", url: "/today" };
    const result = await send(device, message, 60);
    if (result === "sent") return { ok: true };
    if (result === "failed") return { ok: false, error: NOT_SENT };
    await port.remove(endpoint.data);
    return { ok: false, error: NOT_HERE };
  } catch {
    return { ok: false, error: NOT_SENT };
  }
}
