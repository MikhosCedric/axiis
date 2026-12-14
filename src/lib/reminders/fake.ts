import type { DevicesPort } from "@/features/reminders/commands";
import type { Subscription } from "@/features/reminders/subscription";

/** In-memory devices, for the browser-test account and the Settings harness. */
export function memoryDevices(): DevicesPort {
  const rows = new Map<string, Subscription>();
  return {
    async endpoints() {
      return [...rows.keys()];
    },
    async find(endpoint) {
      return rows.get(endpoint) ?? null;
    },
    async save({ endpoint, p256dh, auth }) {
      rows.set(endpoint, { endpoint, p256dh, auth });
    },
    async remove(endpoint) {
      if (endpoint === "all") rows.clear();
      else rows.delete(endpoint);
    },
  };
}
