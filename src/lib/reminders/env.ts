/**
 * Phone reminders need three values, made by `scripts/reminder-keys.mjs` (docs/phone-reminders.md). Without them the
 * app works as before: Settings leaves Reminders out and the job route answers 503.
 */

/** Public: browsers subscribe with it. Read by its full literal name so Next can inline it. */
export const vapidPublicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim() || null;

/** Server only. The key messages are signed with. */
export const vapidPrivateKey = () => process.env.VAPID_PRIVATE_KEY?.trim() || null;

/** Server only. What the database's once-a-minute call proves itself with, and what the route then shows the database. */
export const reminderJobSecret = () => {
  const secret = process.env.REMINDER_JOB_SECRET?.trim();
  return secret && /^[A-Za-z0-9_-]{43}$/.test(secret) ? secret : null;
};
