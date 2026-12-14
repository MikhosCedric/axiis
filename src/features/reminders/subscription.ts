import { z } from "zod";

/**
 * A device that receives reminders: the address its browser's push service gave it, and the keys messages to it are
 * encrypted with. The same limits as `push_subscriptions` (migration 0026).
 */

/**
 * The push services browsers use: Chrome and Android, Apple, Firefox, Edge on Windows. The server posts to the
 * address, so one that names any other host is refused here and by the table.
 */
const SERVICES = /^https:\/\/(fcm\.googleapis\.com|web\.push\.apple\.com|updates\.push\.services\.mozilla\.com|[a-z0-9-]+\.notify\.windows\.com)\//;

export const endpointSchema = z.string().max(1024).regex(SERVICES);

export const subscriptionSchema = z.object({
  endpoint: endpointSchema,
  p256dh: z.string().regex(/^[A-Za-z0-9_-]{87}$/),
  auth: z.string().regex(/^[A-Za-z0-9_-]{22}$/),
});

export type Subscription = z.infer<typeof subscriptionSchema>;
