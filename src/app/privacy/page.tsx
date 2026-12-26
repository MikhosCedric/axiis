import type { Metadata } from "next";
import { Blank, LegalPage } from "@/components/public/legal";
import { ACCENT_COOKIE, PAPER_COOKIE } from "@/components/shell/appearance";
import {
  CLOCK_COOKIE,
  COLOR_HINT_COOKIE,
  DENSITY_COOKIE,
  DESKTOP_COOKIE,
  FOCUS_COOKIE,
  HIDDEN_AREAS_COOKIE,
  HIDDEN_PLACES_COOKIE,
  RAIL_COOKIE,
  REMINDERS_COOKIE,
  START_PAGE_COOKIE,
  THEME_COOKIE,
  TOUR_COOKIE,
  TZ_COOKIE,
  WEEK_START_COOKIE,
} from "@/components/shell/cookies";
import { EMAIL_WAIT_COOKIE } from "../(auth)/login/cooldown";

export const metadata: Metadata = {
  title: "Privacy",
  description: "What Axiis stores about you, who processes it, and how to get it back or delete it.",
  alternates: { canonical: "/privacy" },
};

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy">
      <p>
        This page says what Axiis keeps about you, why, and what you can do about it. It is meant to be read, so it
        is short.
      </p>

      <h2>Who runs Axiis</h2>
      <p>
        Axiis is run by <Blank>Operator name</Blank>, based in <Blank>Country or jurisdiction</Blank>. On this page,
        &ldquo;we&rdquo; means them. You can reach us at <Blank>Contact email</Blank>.
      </p>

      <h2>What we keep</h2>
      <ul>
        <li>
          <strong>Your account.</strong> Your email address. If you sign in with Google, Google also passes on the
          basic profile it shares at sign-in, such as your name and the address of your profile picture, and that is
          kept with your account.
        </li>
        <li>
          <strong>What you make.</strong> The items you create and everything you type into them: titles, times,
          subtasks, areas and the other details you add.
        </li>
        <li>
          <strong>Devices with reminders on.</strong> If you turn on reminders, the address your browser gives us to
          reach that device, the keys that keep its messages private, its time zone and its clock. Turning reminders
          off or signing out there ends them.
        </li>
        <li>
          <strong>Sign-in records.</strong> Our database provider keeps records of sign-ins and requests, such as
          times and IP addresses, to keep accounts secure. Our hosting provider, <Blank>Hosting provider</Blank>,
          keeps similar request logs.
        </li>
      </ul>
      <p>We use all of this only to run Axiis for you. We do not sell it or share it for advertising.</p>

      <h2>What we do not do</h2>
      <ul>
        <li>No ads.</li>
        <li>No analytics, no tracking pixels, no third-party trackers.</li>
        <li>
          No fonts or scripts loaded from other companies&rsquo; servers. The only outside service your browser talks
          to is our database and sign-in provider, plus Google if you sign in with it and your browser&rsquo;s own
          notification service if you turn on reminders.
        </li>
      </ul>

      <h2>Cookies</h2>
      <p>
        Axiis sets only the cookies listed here. Each one is there to make the app work as you expect, and none is
        used to track you.
      </p>
      <ul>
        <li>
          <strong>Session cookies</strong> from our sign-in provider, which keep you signed in.
        </li>
        <li>
          <code>{TZ_COOKIE}</code> remembers your time zone, so each day starts at your own midnight.
        </li>
        <li>
          <strong>How Axiis looks on this device:</strong> <code>{THEME_COOKIE}</code> (light or dark),{" "}
          <code>{ACCENT_COOKIE}</code>, <code>{PAPER_COOKIE}</code>, <code>{DENSITY_COOKIE}</code> (spacing) and{" "}
          <code>{RAIL_COOKIE}</code> (whether the side panel is folded).
        </li>
        <li>
          <strong>How it behaves on this device:</strong> <code>{CLOCK_COOKIE}</code> (12 or 24 hours),{" "}
          <code>{WEEK_START_COOKIE}</code>, <code>{START_PAGE_COOKIE}</code>, <code>{FOCUS_COOKIE}</code> (whether
          Focus is on), <code>{HIDDEN_AREAS_COOKIE}</code> and{" "}
          <code>{HIDDEN_PLACES_COOKIE}</code> (areas and pages you chose to hide) and{" "}
          <code>{REMINDERS_COOKIE}</code> (whether the desktop app reminds you).
        </li>
        <li>
          <strong>What you have already seen:</strong> <code>{TOUR_COOKIE}</code> and <code>{COLOR_HINT_COOKIE}</code>,
          so the welcome and a tip about area colours do not come back.
        </li>
        <li>
          <code>{EMAIL_WAIT_COOKIE}</code> spaces out sign-in emails. It lasts 30 seconds.
        </li>
        <li>
          <code>{DESKTOP_COOKIE}</code> is set only by the desktop app, so Axiis knows it is running there.
        </li>
      </ul>
      <p>The cookies that remember a choice or your time zone last a year.</p>

      <h2>Who processes your data</h2>
      <ul>
        <li>
          <strong>Supabase</strong> stores your account and your items, and sends sign-in emails. Data is held in{" "}
          <Blank>Data region, currently Tokyo, Japan</Blank>.
        </li>
        <li>
          <strong>Google</strong>, only if you choose to sign in with Google.
        </li>
        <li>
          <strong>Apple, Google, Mozilla or Microsoft</strong>, only if you turn on reminders: whichever of them made
          your browser delivers its notifications. Each reminder is encrypted for your device, so they carry it
          without being able to read it.
        </li>
        <li>
          <strong>
            <Blank>Hosting provider</Blank>
          </strong>
          , which serves the app.
        </li>
      </ul>

      <h2>Who can see your items</h2>
      <p>
        Every row in the database is tied to your account, and the database itself refuses to show it to any other
        account. The people who run Axiis can reach the database to maintain it. We do not look at your items unless
        you ask us to, or the law requires it.
      </p>

      <h2>Keeping, exporting and deleting</h2>
      <p>
        When you delete an item, it disappears everywhere in the app. It stays in the database, marked as deleted,
        for 30 days, and is then removed for good.
      </p>
      <p>
        You can export all your data as a file, and delete your account, at any time from the Settings page. When you
        delete your account, Axiis waits 14 days first. Until then you can sign in as usual and undo it. After that
        the account and everything in it is removed, and that cannot be undone. If you would rather not wait, Delete
        now in Settings removes it all at once. If you cannot sign in, write
        to <Blank>Contact email</Blank> and we will help within <Blank>Response time, such as 30 days</Blank>.
      </p>

      <h2>Your rights</h2>
      <p>
        Depending on where you live, you may have the right to see, correct, export or delete the data we hold about
        you, and to object to how it is used. Write to <Blank>Contact email</Blank> for any of these. You can also
        complain to your local data protection authority.
      </p>

      <h2>Children</h2>
      <p>
        Axiis is not meant for anyone under <Blank>Minimum age</Blank>.
      </p>

      <h2>Changes to this page</h2>
      <p>
        If we change how we handle your data, we will update this page and its date. For changes that matter, we will
        tell you in the app or by email before they take effect.
      </p>
    </LegalPage>
  );
}
