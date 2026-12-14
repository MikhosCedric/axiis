import { sendNotification, WebPushError } from "web-push";
import type { Send } from "@/features/reminders/job";
import { endpointSchema } from "@/features/reminders/subscription";
import { siteUrl } from "@/lib/site";
import { vapidPrivateKey, vapidPublicKey } from "./env";

const TIMEOUT_MS = 8000;

/**
 * Server only. Sends through the device's push service, encrypted so that only that browser can read it (RFC 8291).
 * Null when the keys are not set.
 */
export function pushSender(): Send | null {
  const [publicKey, privateKey] = [vapidPublicKey, vapidPrivateKey()];
  if (!publicKey || !privateKey) return null;
  return async (to, message, seconds) => {
    if (!endpointSchema.safeParse(to.endpoint).success) return "failed";
    try {
      await sendNotification({ endpoint: to.endpoint, keys: { p256dh: to.p256dh, auth: to.auth } }, JSON.stringify(message), {
        vapidDetails: { subject: siteUrl.origin, publicKey, privateKey },
        TTL: seconds,
        urgency: "high",
        timeout: TIMEOUT_MS,
      });
      return "sent";
    } catch (error) {
      const status = error instanceof WebPushError ? error.statusCode : null;
      if (status === 404 || status === 410) return "gone";
      // Never the error itself: it holds the device's address.
      console.error(`push failed: ${status ?? "no answer"} from ${new URL(to.endpoint).hostname}`);
      return "failed";
    }
  };
}
