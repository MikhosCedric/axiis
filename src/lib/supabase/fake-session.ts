import { timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import type { NextRequest } from "next/server";
import type { FakeAccount } from "./fake-account";

// Every body below sits inside a literal `process.env.AXIIS_E2E_BUILD === "1"` test. next.config.ts inlines
// AXIIS_E2E_BUILD at build time, as "1" only in the browser-test build and "" everywhere else, so a normal
// build drops the branch, the cookie name and the fake account. `npm run check:no-fake-session` proves it
// on the built output. See docs/e2e-session.md.

/**
 * The only decision of whether a request carries the browser-test session. True only in the browser-test
 * build, with `E2E_FAKE_SESSION=1`, outside Vercel, and with a cookie equal to `E2E_FAKE_SESSION_SECRET`.
 */
export function isFakeSession(cookieValue: string | undefined): boolean {
  if (process.env.AXIIS_E2E_BUILD === "1") {
    const secret = process.env.E2E_FAKE_SESSION_SECRET ?? "";
    if (
      process.env.E2E_FAKE_SESSION !== "1" ||
      process.env.VERCEL !== undefined
    )
      return false;
    if (secret.length < 32 || cookieValue === undefined) return false;
    const given = Buffer.from(cookieValue);
    const expected = Buffer.from(secret);
    return given.length === expected.length && timingSafeEqual(given, expected);
  }
  return false;
}

/** For the proxy, which reads cookies off the request. */
export function requestHasFakeSession(request: NextRequest): boolean {
  if (process.env.AXIIS_E2E_BUILD === "1")
    return isFakeSession(request.cookies.get("axiis-e2e-session")?.value);
  return false;
}

/**
 * Server only. The in-memory account when this request carries the browser-test session, else null.
 * An `axiis-e2e-account` cookie picks another account: `empty` starts with no items, for first-day tests;
 * `areas` holds a few items in areas, for the area colour tests; `filters` the same with `#errands` on two of them, for the filter tests; `busy` a full week around today, for the
 * orientation tests; `deletion` and `settings` are the fixtures again, kept apart for the account deletion and settings tests;
 * `flows` a fixed week in 2030 for e2e/signed-in-flows.spec.ts; `review` another, for e2e/weekly-review.spec.ts; `feed` one item near today for e2e/calendar-feed.spec.ts; `templates` the fixtures again, for e2e/templates.spec.ts; `habits` a daily habit for e2e/habits.spec.ts; `goals` the fixtures again, for e2e/goals.spec.ts.
 * `flows` a fixed week in 2030 for e2e/signed-in-flows.spec.ts; `actions` and `palette` the busy week again, one each for
 * e2e/quick-actions.spec.ts and e2e/palette-actions.spec.ts, so their resets never meet across workers.
 * `archive` the area fixtures and a checklist for e2e/archive.spec.ts. `reminders` the fixtures again, for e2e/reminders.spec.ts.
 * `flows` a fixed week in 2030 for e2e/signed-in-flows.spec.ts; `review` another, for e2e/weekly-review.spec.ts.
 * `welcome` starts with no items too, for e2e/welcome.spec.ts to fill. `sessions` is the estimates day again, for
 * e2e/sessions.spec.ts to plan around. `restore` starts with no items, for e2e/restore.spec.ts to fill from a file.
 * `showcase` is a made-up student in a fixed week of 2027 (./showcase.ts), for the pictures scripts/showcase.mjs takes.
 */
export async function getFakeAccount(): Promise<FakeAccount | null> {
  if (process.env.AXIIS_E2E_BUILD === "1") {
    const jar = await cookies();
    if (!isFakeSession(jar.get("axiis-e2e-session")?.value)) return null;
    const kind = jar.get("axiis-e2e-account")?.value;
    const picked =
      kind === "empty" ||
      kind === "areas" ||
      kind === "filters" ||
      kind === "busy" ||
      kind === "navigation" ||
      kind === "gestures" ||
      kind === "polish" ||
      kind === "actions" ||
      kind === "deletion" ||
      kind === "settings" ||
      kind === "flows" ||
      kind === "estimates" ||
      kind === "review" ||
      kind === "palette" ||
      kind === "feed" ||
      kind === "templates" ||
      kind === "goals" ||
      kind === "archive" ||
      kind === "habits" ||
      kind === "countdowns" ||
      kind === "pickers" ||
      kind === "timetable" ||
      kind === "coursework" ||
      kind === "year" ||
      kind === "reminders" ||
      kind === "welcome" ||
      kind === "sessions" ||
      kind === "restore" ||
      kind === "showcase"
        ? kind
        : "fixtures";
    return (await import("./fake-account")).fakeAccount(picked);
  }
  return null;
}

/**
 * Server only. The minute of the day a browser test pinned "now" to, from an `axiis-e2e-at` cookie of `HH:MM`
 * (today in the reader's zone) or `YYYY-MM-DDTHH:MM` (that date too: `getFakePinnedDate`), or null. Only a request
 * that carries the fake session can pin: the same guard.
 */
export async function getFakePinnedMinutes(): Promise<number | null> {
  if (process.env.AXIIS_E2E_BUILD === "1") {
    const jar = await cookies();
    if (!isFakeSession(jar.get("axiis-e2e-session")?.value)) return null;
    const m = /^(?:\d{4}-\d{2}-\d{2}T)?([01]\d|2[0-3]):([0-5]\d)$/.exec(
      jar.get("axiis-e2e-at")?.value ?? "",
    );
    return m ? Number(m[1]) * 60 + Number(m[2]) : null;
  }
  return null;
}

/**
 * Server only. The date a browser test pinned "today" to, from an `axiis-e2e-at` cookie of `YYYY-MM-DDTHH:MM`, or
 * null (a plain `HH:MM` keeps the real date). The same guard as `getFakePinnedMinutes`.
 */
export async function getFakePinnedDate(): Promise<string | null> {
  if (process.env.AXIIS_E2E_BUILD === "1") {
    const jar = await cookies();
    if (!isFakeSession(jar.get("axiis-e2e-session")?.value)) return null;
    const m = /^(\d{4}-\d{2}-\d{2})T(?:[01]\d|2[0-3]):[0-5]\d$/.exec(
      jar.get("axiis-e2e-at")?.value ?? "",
    );
    return m ? m[1] : null;
  }
  return null;
}

/** Server only. Clears the browser-test session cookie, as signing out clears Supabase's. */
export async function endFakeSession(): Promise<void> {
  if (process.env.AXIIS_E2E_BUILD === "1")
    (await cookies()).delete("axiis-e2e-session");
}
