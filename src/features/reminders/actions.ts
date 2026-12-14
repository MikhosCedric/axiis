"use server";

import { cookies } from "next/headers";
import { TZ_COOKIE } from "@/components/shell/cookies";
import { getRequestClock } from "@/components/shell/request-clock";
import type { ActionResult } from "@/features/today/commands";
import { getDevicesPort, getTestSender } from "@/lib/reminders";
import { refreshDevice, removeDevice, saveDevice, sendTest } from "./commands";

// The port is bound to the signed-in user's session; Row Level Security scopes every read and delete to their rows.

const tellsTimeIn = async () => ({ timeZone: (await cookies()).get(TZ_COOKIE)?.value ?? "UTC", clock: (await getRequestClock()).clock });

export async function saveDeviceAction(subscription: unknown): Promise<ActionResult> {
  return saveDevice(await getDevicesPort(), subscription, await tellsTimeIn());
}

export async function refreshDeviceAction(subscription: unknown, lastEndpoint: unknown) {
  return refreshDevice(await getDevicesPort(), subscription, lastEndpoint, await tellsTimeIn());
}

export async function removeDeviceAction(endpoint: unknown): Promise<ActionResult> {
  return removeDevice(await getDevicesPort(), endpoint);
}

export async function sendTestAction(endpoint: unknown): Promise<ActionResult> {
  return sendTest(await getDevicesPort(), await getTestSender(), endpoint);
}
