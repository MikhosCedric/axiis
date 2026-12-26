# Browser tests on the signed-in routes

The e2e suite visits the real signed-in routes (`/today`, `/day/...`, `/week`, `/inbox`, `/lists`, `/tags`, `/notes`, `/search`, `/settings`) with the real proxy, layouts, nav rail and server actions. It does this without the magic link and without any Supabase account, through a fake session that exists only in the browser-test build.

## The browser-test build

The suite runs against a production build served by `next start`, not `next dev`. Every route is compiled before the first test, so no test waits on a compile and no Fast Refresh reload drops a page's state.

That build is a normal `next build` with `AXIIS_E2E_BUILD=1` set. `next.config.ts` reads the variable once and:

- inlines `process.env.AXIIS_E2E_BUILD` into the bundle as `"1"`, or as `""` in every other build;
- builds into `.next-e2e` instead of `.next`, so `next start` without the flag never serves it;
- throws when the flag is set on Vercel.

`next start` reads `next.config.ts` again, so the server needs `AXIIS_E2E_BUILD=1` too, only to find `.next-e2e`. Setting it at runtime changes nothing inside a bundle, since the value is already inlined.

## The guard

`src/lib/supabase/fake-session.ts` is the only place that decides whether a request has the fake session. `isFakeSession` returns true only when every one of these holds:

1. `process.env.AXIIS_E2E_BUILD === "1"`, written as that literal so the bundler inlines it.
2. `E2E_FAKE_SESSION` is exactly `"1"`.
3. `VERCEL` is unset.
4. `E2E_FAKE_SESSION_SECRET` is at least 32 characters.
5. The request's `axiis-e2e-session` cookie equals that secret, compared in constant time.

Conditions 2 to 5 are read at runtime. There is no default secret, and no query string or header route in. When the guard says yes:

- The proxy treats the request as signed in.
- `getItemsRepo`, `getNotesRepo` and `getAreasRepo` return in-memory repos from `src/lib/supabase/fake-account.ts`, seeded with fixtures for the user `e2e@axiis.invalid`. The account lives on `globalThis`, so every route bundle in the one server process shares it, and each run starts a fresh server with fresh fixtures.
- The settings page shows that email, the export route reads the in-memory rows, and deleting the account resets the fixtures.
- The landing page sends the user to `/today`, and sign-out clears the cookie.

Everything else takes the unchanged production path. The proxy still runs `updateSession` first, which builds a Supabase client and asks for claims. With no Supabase cookie in the browser it finds no session, and the build points at the unused placeholder `http://localhost:54321`, so no real Supabase project is ever contacted.

The guard's tests are mutation-checked: removing or weakening any condition above fails them. One mutation no black-box test can catch is a non-empty default secret, since a test cannot guess it. Review keeps that out: the secret reads `process.env.E2E_FAKE_SESSION_SECRET ?? ""`, and the 32-character floor rejects the empty fallback.

## The /dev harness pages

The pages under `src/app/dev/` render fixtures without a session. `devHarnessEnabled()` in `src/lib/dev-harness.ts` turns them on in `next dev` and in the browser-test build. In a normal production build every one calls `notFound()`, and the proxy sends a signed-out visitor on `/dev/...` to sign in like any other app path.

A second cookie, `axiis-e2e-account=empty`, picks a second in-memory account that has the three seeded areas and no items, so a test can see the first-day state without emptying the account every other spec shares. A new account's Today opens the welcome, so those tests also set `tour=done`; `axiis-e2e-account=welcome` is another empty one, for `e2e/welcome.spec.ts`, and `axiis-e2e-account=restore` one more, which `e2e/restore.spec.ts` fills from an exported file. `axiis-e2e-account=areas` holds a few items in coloured areas, `axiis-e2e-account=filters` the same items with `#errands` on two of them for `e2e/colors-filters.spec.ts`, and `axiis-e2e-account=busy` a full week seeded around the real today in the server's zone (events, tasks, checklists, one happening now, done, left over, past due, a repeating standup and an Inbox), for `e2e/orientation.spec.ts` and for looking at a busy day by hand. `axiis-e2e-account=gestures` is a third busy week, for `e2e/gestures.spec.ts`, so its resets never meet the specs on `busy`. `axiis-e2e-account=polish` is another, for `e2e/polish.spec.ts`. `axiis-e2e-account=actions` is another busy week, for `e2e/quick-actions.spec.ts`, which moves and deletes the beams other specs read. `axiis-e2e-account=deletion` is a copy of the fixtures whose deletion request the account deletion tests set and clear, so no other spec sees the banner. `axiis-e2e-account=flows` is a fixed week (11 to 17 March 2030, in UTC) with blocks to drag, a waiting task, a note and one tag, for `e2e/signed-in-flows.spec.ts`, which also deletes it. Its tests share one account, so prove them with `--repeat-each=3 --workers=1`: parallel repeats would reset it under each other. `axiis-e2e-account=estimates` is a fixed day (12 June 2030, in UTC) with two timed blocks and an untimed task, for `e2e/estimates.spec.ts`, which sets estimates on it. `axiis-e2e-account=sessions` is the same day, for `e2e/sessions.spec.ts`, which plans sessions around it. The reset route resets whichever account the cookie picks. The cookie does nothing without the session cookie, and `check:no-fake-session` searches the build for its name too. `axiis-e2e-account=pickers` holds the area fixtures with Work in Slate, Home in Ochre and Health with no colour, for `e2e/panel-pickers.spec.ts`, which adds areas and recolours them. `axiis-e2e-account=feed` holds one timed item two days from the real today and a note, for `e2e/calendar-feed.spec.ts`; there the feed route reads the in-memory account's link instead of calling `calendar_feed_items`. `axiis-e2e-account=habits` holds one daily task, "Stretch", seeded around the real today in UTC with done and skipped times, for `e2e/habits.spec.ts`; Lately counts back from today, so its dates cannot be fixed, and its spec runs in UTC with the clock pinned at noon.

## Why production cannot reach it

Every function body in `fake-session.ts` sits inside `if (process.env.AXIIS_E2E_BUILD === "1")`. A normal build inlines `""` there, so the bundler drops the branch, the cookie name, the env names and the dynamic import of `fake-account.ts`.

`npm run check:no-fake-session` proves this on the real output. It builds `.next` with the CI placeholder env and the flag forced empty, then:

- searches every file under `.next/server` and `.next/static` for the guard's own strings (`E2E_FAKE_SESSION`, which covers the secret's env name, and `axiis-e2e-session`), in every built file except source maps;
- searches the same files, source maps included, for the fake account (`e2e@axiis.invalid`, the fixture id prefix, `axiisE2EAccount`);
- checks that a known production string is present, so an empty build cannot pass;
- serves the build with `next start`, `E2E_FAKE_SESSION=1` and a secret, sends that secret as the cookie, and expects `/today`, `/settings/export` and `/dev/score` to redirect to sign in.

Server source maps contain `fake-session.ts` as original source text, which never runs. That is why the guard's strings are not searched in `.map` files.

`npm run check:no-fake-session -- --control .next-e2e` runs the same search on the browser-test build and fails unless it finds every marker, so a search that has stopped matching cannot pass quietly. CI runs the normal check after `npm run build` in the `check` job, with `--skip-build`, and the control after the browser tests in the `e2e` job.

Unit tests in `src/lib/supabase/fake-session.test.ts` cover each missing condition, including a build without the flag. `src/lib/e2e-build.test.ts` covers what `next.config.ts` inlines, where it builds, the Vercel refusal and `devHarnessEnabled`. `src/proxy.test.ts` shows that a request with the right cookie is sent to `/login` without the flag or without `E2E_FAKE_SESSION`.

## Waiting for the page

A server-drawn page is visible before React has hydrated it, and a key pressed then is lost. `hydrated(page)` in `e2e/session.ts` waits for `<html data-hydrated>`, which `HydratedMark` (`src/components/shell/hydrated-mark.tsx`, the last thing in the root layout's body) sets in an effect. Effects run in tree order, so by then the palette's global key listener (G, A, C, Ctrl K, ?) is attached. It works on public pages too. Use it before any key or click that needs the app, instead of `networkidle`, React's internal `__react` keys (set before effects run) or a loop that presses until something answers.

The marker is set when the layout commits. A page under a `loading.tsx` boundary commits a little later, so a listener the page attaches in its own effect (the detail panel's Escape, the day and week `[` and `]`) can still be missing at that moment. Clicks and keys React handles on the element itself make React try to hydrate that boundary on the spot, which usually works but not when the boundary is still waiting on its streamed data; then the key is lost. A page whose keys matter marks its own hydration (the Month grid's `data-hydrated`, which `month.spec.ts` waits for).

`signedIn` also sets the `tz` cookie to the context's `timezoneId` (or the machine's zone), so `TimeZoneSync` finds nothing to send and never refreshes a page under a test.

## Running it

```bash
npm run e2e                     # Chrome
E2E_CHANNEL=msedge npm run e2e  # Edge, on Windows
npx playwright install firefox webkit && E2E_ENGINES=1 npx playwright test --project=firefox --project=webkit   # the @smoke flows in the other engines
```

`E2E_ENGINES` also serves the build with `E2E_PLAIN_HTTP=1`, which drops `upgrade-insecure-requests` from the CSP: WebKit upgrades `http://localhost` too and would load none of the page's scripts. Only the browser-test build honours it.

`playwright.config.ts` makes a fresh random secret per run, then runs `next build` and `next start` on port 3600 with `AXIIS_E2E_BUILD=1`, `E2E_FAKE_SESSION=1` and that secret. The workers inherit the secret. `e2e/session.ts` exports `signedIn`, a test whose browser context carries the cookie. The config never reuses a running server, because that server would not hold this run's secret or this build. Stop anything on port 3600 first.

To look at the signed-in screens by hand without Supabase, run `next dev` with the same variables: `AXIIS_E2E_BUILD=1 NEXT_PUBLIC_SUPABASE_URL=http://localhost:54321 NEXT_PUBLIC_SUPABASE_ANON_KEY=dummy E2E_FAKE_SESSION=1 E2E_FAKE_SESSION_SECRET=<32+ chars> npx next dev --webpack -p 3800`, then set the cookie `axiis-e2e-session` to that secret.

## What it does not cover

The fake session replaces Supabase, so these stay untested by the browser suite:

- Supabase Auth itself: the magic link, Google sign-in, the callback, session refresh.
- Row level security and the real PostgREST queries. `SupabaseItemsRepo` and the other Supabase repos never run in these tests.
- The real `delete_my_account` RPC and the real export reads.

The unit tests, the PGlite database tests and the owner's signed-in pass still cover those.
