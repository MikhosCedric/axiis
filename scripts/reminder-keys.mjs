// Makes the keys phone reminders need and prints where each goes (docs/phone-reminders.md). Nothing is saved or sent.
//   node scripts/reminder-keys.mjs https://your-site
import { randomBytes } from "node:crypto";
import { generateVAPIDKeys } from "web-push";

const site = URL.parse(process.argv[2] ?? "");
if (site?.protocol !== "https:") {
  console.error("Give the site's https address: node scripts/reminder-keys.mjs https://your-site");
  process.exit(1);
}

const { publicKey, privateKey } = generateVAPIDKeys();
const secret = randomBytes(32).toString("base64url");

console.log(`1. Vercel, Settings, Environment Variables, Production. Add these three, then redeploy.

NEXT_PUBLIC_VAPID_PUBLIC_KEY=${publicKey}
VAPID_PRIVATE_KEY=${privateKey}
REMINDER_JOB_SECRET=${secret}

2. Supabase, SQL Editor. Run this once the redeploy is live.

create extension if not exists pg_cron;
create extension if not exists pg_net;

insert into public.reminder_job (secret_hash)
values (encode(sha256(convert_to('${secret}', 'UTF8')), 'hex'))
on conflict (only_row) do update set secret_hash = excluded.secret_hash;

delete from vault.secrets where name = 'reminder_job_secret';
select vault.create_secret('${secret}', 'reminder_job_secret');

select cron.schedule('phone-reminders', '* * * * *', $job$
  select net.http_post(
    url := '${site.origin}/api/reminders',
    headers := jsonb_build_object(
      'content-type', 'application/json',
      'authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'reminder_job_secret')
    ),
    timeout_milliseconds := 55000
  )
  where exists (select 1 from public.push_subscriptions)
$job$);

-- The job runs 1,440 times a day; keep a week of its history.
select cron.schedule('cron-history', '41 3 * * *', $job$
  delete from cron.job_run_details where end_time < now() - interval '7 days'
$job$);

Keep the two secrets out of chats, screenshots and the repository.`);
