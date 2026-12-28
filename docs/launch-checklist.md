# Launch checklist

What the owner must do before Axiis is public. Each item is done when its check passes. Start with the two lists below; the sections after them hold the detail each step points to.

## Non-negotiables in order
Do not let a real user in until all ten pass. `<domain>` is the production domain, `<ref>` the Supabase project ref.

1. **Deploy variables.** Vercel, Project, Settings, Environment Variables, Production: `NEXT_PUBLIC_SUPABASE_URL` (`https://<ref>.supabase.co`), `NEXT_PUBLIC_SUPABASE_ANON_KEY` (Supabase, Project Settings, API Keys, the publishable key; never the service-role or secret key), `NEXT_PUBLIC_SITE_URL` (`https://<domain>`, no trailing slash). Leave `NEXT_PUBLIC_TURNSTILE_SITE_KEY` unset until "Turnstile CAPTCHA". Never set `AXIIS_E2E_BUILD`, `E2E_FAKE_SESSION` or `E2E_FAKE_SESSION_SECRET` in Vercel. Check: the build log shows no "Invalid public environment", and `/` renders.
2. **Domain.** Vercel, Project, Settings, Domains, Add `<domain>`; set the A or CNAME record it shows at the registrar; add `www.<domain>` and set it to redirect (308) to `<domain>`. Check: `curl -sI https://www.<domain>/ | grep -i '^location'` shows `https://<domain>/`, and `curl -s https://<domain>/sitemap.xml` lists `https://<domain>/` URLs only.
3. **Supabase URLs.** Authentication, URL Configuration: Site URL `https://<domain>`; Redirect URLs exactly `https://<domain>/auth/callback` (plus `http://localhost:3000/auth/callback` only if this project is also used for development). No wildcards. Check: a magic link from `https://<domain>/login` lands on `/today`.
4. **SMTP.** Authentication, Emails, SMTP Settings: enable custom SMTP with a provider (Resend, Postmark) on `<domain>`, sender `Axiis <no-reply@<domain>>`. At the DNS host publish the provider's SPF and DKIM records and `_dmarc.<domain> TXT "v=DMARC1; p=quarantine; rua=mailto:<support address>"`. Check: a magic link reaches a Gmail inbox, and Show original says SPF, DKIM and DMARC `PASS`.
5. **Backups.** Supabase, Organization, Billing: move the project to Pro. Database, Backups: a daily backup is listed. Optional: Point in Time Recovery add-on. Check: the newest backup is less than 24 hours old. Until then the free plan keeps no backup: each account can export its own data and restore it in Settings, which covers one person's rows, not the whole project.
6. **Legal blanks and support email.** Create a mailbox someone reads, such as `support@<domain>`. Fill every `<Blank>` in `src/app/privacy/page.tsx` and `src/app/terms/page.tsx` (operator, jurisdiction, that mailbox, effective date, region `ap-northeast-1 (Tokyo)`, hosting Vercel and Supabase, response time, minimum age, notice period, governing law), then remove the Draft note in `src/components/public/legal.tsx`. Check: `grep -n "<Blank>" src/app/privacy/page.tsx src/app/terms/page.tsx` prints nothing.
7. **Firewall rules.** Vercel, Project, Firewall, the four rate-limit rules in "Rate limits" below. Check: the `curl` loop there ends in `429`s.
8. **Leaked-password protection.** Axiis signs in by email link or Google, but Supabase's email provider still accepts a password sign-up sent straight to its API with the public key, so a password account can exist. Authentication, Providers, Email: keep "Confirm email" on, or anyone could register a stranger's address with a password before its owner first signs in, and keep that password after (`docs/security-review-2026-10.md`, finding 4); minimum password length 12 with "Lowercase, uppercase letters, digits and symbols"; Authentication, Attack Protection: turn on "Prevent use of leaked passwords" (Pro plan). Check: the security advisor no longer lists `auth_leaked_password_protection`.
9. **JWT keys.** Project Settings, JWT Keys: "Migrate JWT secret", create a standby ES256 key, "Rotate keys" so ES256 signs, wait one access-token lifetime (one hour by default), then revoke the legacy HS256 secret. The app reads claims with `getClaims()`, which verifies asymmetric keys through the project's JWKS. Check: sign out and in again on the site, then reload a signed-in page.
10. **Headers.** Check: `curl -sI https://<domain>/login` shows exactly one `content-security-policy` (with `'nonce-` and `'strict-dynamic'`, a new nonce on each request), plus `strict-transport-security`, `x-frame-options: DENY`, `x-content-type-options: nosniff` and `referrer-policy`. `curl -sI https://<domain>/login | grep -ci '^content-security-policy:'` prints `1`.

## Deploy runbook
Follow top to bottom for each production deploy. Stop at the first check that fails.
1. **CI is green on `main`.** `gh run list --branch main --limit 1` shows `success` for the commit you will deploy.
2. **Migrations first.** Compare `supabase/migrations/` with the hosted list (Supabase MCP `list_migrations`, or Database, Migrations). For each file not yet applied, oldest first: read it, run its data checks (this file names them), apply it with `apply_migration`, then run `get_advisors` for security and performance and expect only the accepted items in `docs/PROGRESS.md`. Code that reads a new table or column always goes on after its migration: apply the migration before you merge the pull request that reads it, never after (on 2026-12-03 the reverse broke every signed-in page). A pull request that reads something new also adds a line to `src/lib/health/expected-schema.ts`, so `/api/health` checks for it. Today `0001` to `0009` are applied; `0010_account_deletion_grace` is not.
3. **Environment.** Vercel, Settings, Environment Variables match "Non-negotiables" step 1. A changed `NEXT_PUBLIC_*` value needs a new build.
4. **Deploy.** Merging to `main` makes Vercel build and promote it. To redeploy without a merge: Deployments, the latest, Redeploy.
5. **Smoke checks** on `https://<domain>`, signed out then signed in:
   - First, once the deploy is live: `curl -s https://<domain>/api/health` prints `"ok":true`. A `503` with `"schema":"missing"` lists what the database lacks: apply that migration now (step 2), or roll back (step 7).
   - `/` shows the landing page; `/today` signed out redirects to `/login?next=%2Ftoday`; `/no-such-page` shows "There is nothing at this address." with a 404.
   - The headers check in "Non-negotiables" step 10.
   - Send a magic link, sign in, capture "Smoke test tomorrow 9:00", see it on tomorrow's day, delete it.
   - Settings, Download export: a JSON file names your email.
   - Browser console on `/`, `/login`, `/today`: no Content Security Policy errors.
6. **Jobs.** After a deploy that ships a scheduled job, set it up the same day (today: "Account deletion purge" below).
7. **Rollback.** Vercel, Deployments, the previous production deployment, Instant Rollback. Migrations here only add tables, columns, functions and checks, so the older code runs on the newer schema; never roll a migration back by hand without a written plan.

## Monitoring
Free, no new secrets. Two signals: an uptime monitor on the health check, and one log line per server error.

- **Health check.** `GET /api/health` is public, uncached and skips the proxy. It answers `{ ok, db, schema, version }` (`version` is the deployed commit), with `200` when all is well and `503` when not:
  - `db` is `up` when the Supabase API and Postgres answer an anonymous probe, else `down`.
  - `schema` is `ok` when every column, table and function in `src/lib/health/expected-schema.ts` exists; `missing` (with a `missing` list naming them) when a migration has not been applied; `unknown` when a probe got an answer it could not read. The probes use the anon key with no session and read no rows: anon has no grant, and Postgres says "permission denied" for what exists and "does not exist" for what does not.
  - The browser-test build answers `skipped` for both, since it has no database.
- [x] **Hourly check, already on.** `.github/workflows/uptime.yml` asks the live site's health check every hour, and GitHub emails the owner when it fails four times in a row. Change its `URL` when the domain changes. It can run late, so add the monitor below for minute-by-minute alerts.
- [ ] **Uptime monitor (optional).** Create a free monitor at UptimeRobot (HTTP(s), 5-minute interval) or Better Stack Uptime (free plan, 3-minute interval): URL `https://<domain>/api/health`, method `GET`, alert when the status is not `200` (Better Stack: "URL returns HTTP status other than 2xx"; UptimeRobot: a keyword monitor for `"ok":true` catches the same). Alert by email to the support mailbox, or the free mobile app. Check: point it at `https://<domain>/api/healthx` for one run and an alert arrives, then set it back.
- [ ] **Server errors in the logs.** Every server error Next catches (a page, a route handler, a server action, the proxy) writes one line, from `src/instrumentation.ts`: `axiis-error {"route":"/(app)/today","type":"render","method":"GET","digest":"2817364","code":"42703","name":"Error","message":"..."}`. It carries the route file, never the requested path, and no headers, cookies, stack, emails or tokens. To find them: Vercel, Project, Logs, search `axiis-error`, level Error. The error page shows the reader "Error reference <digest>"; search that digest to find the exact line. Vercel's free plan keeps runtime logs for about an hour, so look soon after an alert, or add a free log drain later if that proves too short. Check: `npx playwright test e2e/fault.spec.ts` prints an `axiis-error` line for `/dev/fault` from its server, with the digest the page shows.

## GitHub (public repository)
- [ ] Settings, Code security: turn on Secret Protection (secret scanning) and Push protection. Check: the page shows both enabled; a test push of a string such as a fake AWS key pattern is blocked (then delete the branch).
- [ ] Settings, Code security: turn on Private vulnerability reporting, so `SECURITY.md`'s route works. Check: the Security tab shows "Report a vulnerability".
- [ ] github.com/settings/emails: tick "Keep my email addresses private" and "Block command line pushes that expose my email". Then on every machine set `git config --global user.email "<id>+<username>@users.noreply.github.com"` (the address that page shows). Older commits on `main` already carry a personal address; GitHub cannot hide those without rewriting history, which would break every clone and fork, so decide that separately.
- [ ] Settings, Branches: protect `main` (require the CI checks to pass, no force pushes, no deletion).
- [ ] Check: `git log -1 --format=%ae` on a new commit shows the noreply address.

## Hosting
- [ ] Create a Vercel project from the GitHub repo, framework preset Next.js, production branch `main`.
- [ ] Set production environment variables in Vercel: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` (the publishable key, never the service-role key) and `NEXT_PUBLIC_SITE_URL` (the final origin, such as `https://axiis.example`, no trailing path). A malformed `NEXT_PUBLIC_SITE_URL` fails the build on purpose.
- [ ] Check: the production deploy builds, and `/` shows the landing page when signed out.
- [ ] `vercel.json` pins functions to `hnd1` (Tokyo) to sit next to the Supabase project in `ap-northeast-1`. Change it if the project is in another region.

## Security headers
- [ ] Check: `curl -sI https://<domain>/` shows a `content-security-policy` with `script-src 'self' 'nonce-...' 'strict-dynamic'`, and a different nonce on each request.
- [ ] Check: the landing, login and a signed-in page load with no `Content Security Policy` errors in the browser console. Add any new third-party script or image host to `src/lib/csp.ts` first.

## Domain
- [ ] Buy or choose the domain, add it in Vercel (Project, Settings, Domains) and set the DNS records Vercel shows.
- [ ] Redirect the `www` variant (or the apex) to the one canonical origin, and make that origin match `NEXT_PUBLIC_SITE_URL`.
- [ ] Check: `https://<domain>/robots.txt` and `/sitemap.xml` list absolute URLs on that domain, not `localhost`.

## Supabase (production)
- [ ] Authentication, URL Configuration: set Site URL to the production origin.
- [ ] Add the redirect URL `https://<domain>/auth/callback`. See "Supabase Auth hardening" for what else the allowlist may hold.
- [ ] Authentication, Emails: set the sender name, and configure custom SMTP (see "Supabase Auth hardening").
- [x] Migrations `0001` to `0009` are applied to the hosted project (`0006_quotas` and `0007_rate_limits` on 2026-10-13 and 15, `0008_tag_counts_and_purge` on 2026-10-15, `0009_area_colors` after). A support script that must insert many rows for one account, or set `created_at`, runs with `set local session_replication_role = replica` in its transaction, since `0007` stamps `created_at` and limits inserts a minute.
- [ ] Apply `0010_account_deletion_grace` as "Account deletion purge" step 1 says, before the code that uses it.
- [ ] Run `get_advisors` (security and performance) on the production project and clear every warning.
- [ ] Check: a magic link sent from the production site signs in and lands on `/today`.

## Supabase Auth hardening
Signup is open, so anyone can make Supabase send email and write rows. The database caps rows per account (`docs/data-model.md`, Quotas); these settings cover the rest.
- [ ] CAPTCHA: Cloudflare Turnstile on email sign-in. See "Turnstile CAPTCHA" below for the order.
- [ ] Custom SMTP (Authentication, Emails, SMTP Settings) from a provider such as Resend or Postmark, on the production domain. Publish SPF, DKIM and a DMARC record (`p=quarantine` or stricter) for the sending domain. The built-in sender is rate-limited and not meant for production. Check: a magic link arrives in Gmail's inbox, and "Show original" shows SPF, DKIM and DMARC all `PASS`.
- [ ] Redirect allowlist (Authentication, URL Configuration) holds only `https://<domain>/auth/callback` and, if this project is also the dev one, `http://localhost:3000/auth/callback`. No wildcards: a pattern such as `https://*.vercel.app/**` lets anyone's Vercel deployment receive a sign-in token. Use a separate Supabase project for preview deployments if they need to sign in.
- [ ] JWT signing keys (Project Settings, JWT Keys): migrate to asymmetric keys (ES256 or RS256), then revoke the legacy shared secret once nothing uses it.
- [ ] PostgREST max rows (Project Settings, Data API): keep Max Rows at 1000 (the default) or lower, so one request cannot pull an unbounded reply. The export and the tag counts page until an empty page, so a lower cap does not cut them short.
- [ ] Backups: move to Supabase Pro (daily backups, point-in-time recovery as an add-on) before the first real user. Check on the Database, Backups page that a backup is listed and restorable, since the free plan does not offer one.
- [ ] Rate limits. See "Rate limits" below.
- [ ] Check: `curl -sI https://<domain>/login | grep -ci '^content-security-policy:'` prints `1`. Two headers would mean a second source (a Vercel header rule or `next.config.ts`) is back; `src/proxy.ts` must be the only one.

## Turnstile CAPTCHA
The code is in place and off. With `NEXT_PUBLIC_TURNSTILE_SITE_KEY` unset the login page loads nothing from Cloudflare and sends no token. With it set, `/login` loads Turnstile's script (with the request's nonce), its policy opens `https://challenges.cloudflare.com` to `script-src`, `frame-src` and `connect-src` (`src/lib/csp.ts`, `/login` only), and the email form sends the token as `options.captchaToken`. "Continue with Google" is not affected: Supabase does not check a CAPTCHA on OAuth.

Do these in this order. Turning Supabase's check on before the site sends tokens makes every email sign-in fail with "The check that you are a person did not pass".
1. [ ] Cloudflare dashboard, Turnstile, Add widget. Name `Axiis`, hostnames: the production domain (add `localhost` only if you want to try it in `next dev`). Widget mode: Managed. Copy the site key and the secret key. The secret key goes only into Supabase, never into Vercel or the repo.
2. [ ] Vercel, Project, Settings, Environment Variables: add `NEXT_PUBLIC_TURNSTILE_SITE_KEY` = the site key, for Production only. It is read at build time, so redeploy (Deployments, the latest, Redeploy, without the build cache).
3. [ ] Check: on `https://<domain>/login`, the browser console shows no CSP errors, and `curl -sI https://<domain>/login | grep -i content-security-policy` contains `frame-src 'self' https://challenges.cloudflare.com`. A magic link still arrives (Supabase ignores the token while its check is off).
4. [ ] Supabase, Authentication, Attack Protection: turn on "Enable Captcha protection", provider Cloudflare Turnstile, paste the secret key, Save.
5. [ ] Check: a magic link from the production site still arrives and signs in. Then in a private window, block `challenges.cloudflare.com` (devtools, Network, Block request domain) and send a link: the form says the check has not finished, and no email is sent.

To turn it off, reverse the order: Supabase's check off first, then remove the Vercel variable and redeploy.

## Rate limits
What the code already bounds: migration `0007_rate_limits` caps how fast an account adds rows (120 items, 120 links, 60 tags, 30 areas a minute), `0006_quotas` caps how many it holds, and the login form waits 30 seconds between sign-in emails from one browser (a cookie, so a script can skip it). Nothing in the code limits requests per IP. An in-process counter would not work: Vercel runs many short-lived function instances that share no memory. Per-IP limits belong in the Vercel firewall and in Supabase Auth.

- [ ] Vercel Firewall (Project, Firewall, Configure, New Rule, action "Rate Limit", key "IP Address", over the limit "Deny" with 429). Check that the plan includes rate-limit rules and the window lengths it allows; if it allows fewer rules than this, keep 1 and 2.
  1. Sign-in. If Request Path equals `/login` and Method equals `POST`: 10 requests per 60 seconds. The email and Google buttons are server actions that POST to `/login`.
  2. Auth routes. If Request Path starts with `/auth/`: 30 requests per 60 seconds. Covers the magic-link and Google callback and sign-out.
  3. Export. If Request Path equals `/settings/export`: 5 requests per 10 minutes. One export reads every row the account has in pages of 1,000: a few for a typical account, a few hundred at the quotas (item_tags alone can reach 400,000 rows).
  4. Every server action. If Header `next-action` exists: 300 requests per 60 seconds. Edits that only update rows (rename, move, tick done, note saves) have no database rate limit, so this is their bound.
  5. Calendar feed. If Request Path starts with `/feed/`: 60 requests per 60 seconds. Each request with a well-formed token is one `calendar_feed_items` call reading at most 3,200 rows; calendar apps read a feed every few hours, and the answer says `max-age=900`.
- [ ] Check: `for i in $(seq 1 12); do curl -s -o /dev/null -w '%{http_code}\n' -X POST https://<domain>/login; done` ends in `429`s.
- [ ] Supabase Auth limits (Authentication, Rate Limits). The values to set:
  - Emails sent per hour, for the whole project: 30 at launch with custom SMTP, raised as signups grow. This is the bound on what the email sender can be made to send.
  - Sign-ups and sign-ins per 5 minutes per IP: 150. Token verifications per 5 minutes per IP: 150. Token refreshes per 5 minutes per IP: 600.
  - Why higher than the defaults: Axiis calls Supabase Auth from Vercel functions (`signInWithOtp`, `exchangeCodeForSession`, and session refresh in `src/proxy.ts`), not from the browser. Supabase then probably counts every user against the few Vercel addresses in `hnd1`, so a per-IP limit is shared by everyone. This is inferred, not measured. After launch, look in Authentication, Logs for `429` or `over_request_rate_limit` and raise these if real users hit them. The per-IP limits that matter are the Vercel rules above.
  - Authentication, Emails (or Providers, Email): keep the minimum interval between emails to one address at 60 seconds. The login form already turns Supabase's `429` into "Too many sign-in emails in a short time".
- [ ] Turnstile CAPTCHA (see "Turnstile CAPTCHA") is the bound on signups from many IPs. Turn it on if the email count climbs with no matching sign-ins.

## Google sign-in
- [ ] In Google Cloud Console create an OAuth client (Web application). Authorised redirect URI: `https://<project-ref>.supabase.co/auth/v1/callback`. Authorised JavaScript origin: the production origin.
- [ ] Fill the OAuth consent screen: app name Axiis, support email, links to `https://<domain>/privacy` and `https://<domain>/terms`, scopes `email`, `profile`, `openid` only. Publish it (move out of Testing).
- [ ] Paste the client ID and secret into Supabase, Authentication, Providers, Google, and enable it.
- [ ] Check: "Continue with Google" on `/login` signs in from the production site.

## Legal pages
- [ ] Fill the last two blanks on `/privacy` and `/terms`: the contact email (`CONTACT_EMAIL` in `src/lib/operator.ts`) and the effective date (`src/components/public/legal.tsx`), then remove the Draft note there. Done on 2026-12-28: operator name, country, governing law, minimum age 13, data region, hosting provider, and 30 days for both the response time and the notice period. `grep -rn "<Blank>" src/app src/components/public` must return nothing when done.
- [ ] Read the National Privacy Commission's Advisory 2024-03 on children's data (under 18 in the Philippines) and decide whether the privacy page needs a version for younger readers. Its site refuses automated reading.
- [ ] Have the owner, and ideally a lawyer for the operator's jurisdiction, read both drafts in full and correct anything that does not match how Axiis is actually run.
- [ ] Remove the "Draft" note in `src/components/public/legal.tsx` once both are reviewed.
- [x] Data export and account deletion ship in Settings, and the landing, privacy and terms pages say so with no "coming" sentence (`e2e/public.spec.ts` checks the landing).

## Support and recovery
- [ ] A support email address that someone reads, on the production domain (for example `support@<domain>`). The quota message tells users to "write to support", and the privacy policy and terms need a contact.
- [ ] A written recovery policy for someone who lost access to their email. Axiis signs in only by email link or Google, so whoever controls the address controls the account. Decide what proof, if any, moves an account to a new address, or say plainly that it cannot be done; put the answer in the terms.
- [ ] Account deletion waits 14 days (migration `0010_account_deletion_grace`). Schedule its purge as "Account deletion purge" below says, the same day the code ships: until the job runs, nobody who asked is deleted, and the privacy policy promises 14 days.
- [ ] Decide what support does when an account reaches a quota (`docs/data-model.md`, Quotas): purge its old soft-deleted rows, or raise the cap for it.

## Account deletion purge
"Delete my account in 14 days" in Settings adds a row to `account_deletions`; the account keeps working and every signed-in page shows "Your account is scheduled for deletion on <day>. Undo". Undo deletes the row. "Delete now" (typed phrase) still calls `delete_my_account` at once. Nothing deletes a scheduled account until the owner schedules `purge_due_accounts()`, which removes up to 50 accounts whose request is 14 or more days old, through the same cascade. Only `postgres` (its owner) and `service_role` may execute it.

Use pg_cron, inside the database. A Vercel cron would need the service-role key in Vercel and a public route that can delete accounts; pg_cron needs neither.
1. [ ] Apply `supabase/migrations/0010_account_deletion_grace.sql` with `apply_migration`, after review, and before deploying the code that uses it. Without the table, "Delete my account in 14 days" says it did not save and the banner never shows; "Delete now" still works. Run `get_advisors` after; expect no new item.
2. [ ] Check the grants in the SQL editor: `select grantee from information_schema.routine_privileges where routine_schema = 'public' and routine_name = 'purge_due_accounts';` lists only `postgres` and `service_role`.
3. [ ] Database, Extensions: enable `pg_cron`.
4. [ ] In the SQL editor (it runs as `postgres`, which the job then runs as): `select cron.schedule('purge-due-accounts', '17 * * * *', $$select public.purge_due_accounts()$$);` That is hourly at 17 past. At 50 a run, that is 1,200 accounts a day.
5. [ ] Check: `select jobname, schedule, active from cron.job;` shows the job active. After the next 17 past, `select status, return_message, start_time from cron.job_run_details where jobid = (select jobid from cron.job where jobname = 'purge-due-accounts') order by start_time desc limit 3;` shows `succeeded`.
6. [ ] End to end with a throwaway account (never a real one): sign in, Settings, "Delete my account in 14 days", copy its id from Authentication, Users, then in the SQL editor `update public.account_deletions set requested_at = now() - interval '15 days' where user_id = '<that id>';` and `select public.purge_due_accounts();` returns `1`, and the user is gone from Authentication, Users.
- To stop it: `select cron.unschedule('purge-due-accounts');` Requests stay in the table and are purged once a job runs again.

## Phone reminders
Optional; the app works without it. Follow "Set it up" in `docs/phone-reminders.md`: migration 0026, three Vercel variables, one piece of SQL, a test on a real phone.

## Final pass
- [ ] Open the landing, privacy and terms pages on a phone and a desktop, in light and dark.
- [ ] Install the app from the browser (PWA) and confirm it opens to `/today`.
- [ ] Confirm no page shows a `[placeholder]` and no link points at `localhost`.
