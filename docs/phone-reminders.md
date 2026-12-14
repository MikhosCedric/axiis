# Phone reminders

Reminders reach a phone or browser through web push, with Axiis closed and no app store. Ten minutes before a timed item starts, its title and time; at 8:00 on the device's own clock, one message with what is due today and tomorrow. Each device turns them on in Settings, Reminders. An iPhone or iPad needs iOS 16.4 or later and Axiis on its Home Screen. The desktop app has its own reminders (ADR-0003), so the section is hidden there.

## Set it up (owner, once)

Until steps 1 to 4 are done the app works as before, and Settings has no Reminders section.

1. Apply `supabase/migrations/0026_phone_reminders.sql`, before merging the code that reads it. Run `get_advisors` after; expect only the items listed for 0026 in `docs/PROGRESS.md`.
2. In the repository, with `npm ci` done: `node scripts/reminder-keys.mjs https://<domain>`. It prints three values and one piece of SQL.
3. Vercel, Project, Settings, Environment Variables, Production: add the three values, marking `VAPID_PRIVATE_KEY` and `REMINDER_JOB_SECRET` as sensitive. Redeploy: the public key is built into the app.
4. Supabase, SQL Editor: run the SQL. It stores the job secret's hash, keeps the secret itself in Vault, and starts the once-a-minute job.
5. Supabase, Authentication, Emails: in both "Magic Link" and "Confirm signup", add a line with the code, such as `<p>Or type this code in the app: {{ .Token }}</p>`. An iPhone's Home Screen app keeps its own sign-in, and the link in the email opens in Safari, so the app asks for the code instead. Without this line nobody can sign in there by email.
6. On a phone: open Axiis (on an iPhone, from its Home Screen icon), Settings, Reminders, Turn on for this device, Send a test.
7. Add an item that starts in 12 minutes and lock the phone. The reminder arrives about 10 minutes before it starts.

Check the job in the SQL Editor, with at least one device turned on:

```sql
select status_code, content, error_msg, created from net._http_response order by created desc limit 3;
```

| Answer | Meaning |
|---|---|
| `200` with `"ok":true` and counts | Working. `failed` above 0: look for `push failed` in the Vercel logs. |
| `401` | The secret in Vercel is not the one in Vault. Run the script again and replace both. |
| `503` "not set up here" | A variable is missing, or the site was not redeployed. |
| `503` "does not know this secret" | `reminder_job` holds another secret's hash. Run the SQL again. |

Stop reminders for everyone: `select cron.unschedule('phone-reminders');`

New keys: run the script again and repeat steps 3 and 4. A new public key ends every device's subscription, so each turns reminders on again. A new domain does the same, and the job's address changes with it.

## How it works

- `push_subscriptions` holds one row for each device. Its address must be at Google's, Apple's, Mozilla's or Microsoft's push service: the server posts to it, so the table and `src/features/reminders/subscription.ts` refuse any other host.
- pg_cron posts to `/api/reminders` each minute while any device is turned on. The route compares the secret, then calls `due_reminders` with the publishable key and the same secret. There is no service-role key. The three job functions answer null to anyone else.
- `src/features/reminders/due.ts` works out what to say to each device, in its zone. `claim_reminders` takes each message before it is sent, so a message goes at most once; a run that dies part-way leaves a message out. A run that is late still sends until the item starts, and the morning message until 9:00.
- A message is encrypted to the one browser (RFC 8291). The push service carries it and sees its size and time, not its words.
- A device is removed when its push service answers 404 or 410, when it is turned off, and with the account. An account has at most ten.
- Signing out ends the subscription on that device (`public/sw.js`). If another account opens Axiis there, `RemindersSync` ends what the last one left. A session that only expired keeps its reminders.
- Not part of the export: a device's address is of no use anywhere else.

## Limits

- A phone in a battery-saving or focus mode may hold a message back. One that could not be delivered before the item starts is dropped.
- Reminders are only as prompt as the job: up to a minute late.
