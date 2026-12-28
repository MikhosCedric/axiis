import type { Metadata } from "next";
import type { CSSProperties, ReactNode } from "react";
import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { DownArrow, PageTurn, drawnLink, primaryAction, quietAction, siteWrap } from "@/components/public/site-chrome";
import { SiteFooter, SiteHeader } from "@/components/public/site-frame";
import { DELETION_GRACE_DAYS } from "@/features/account/commands";
import { DESKTOP_COOKIE, readStartPage, START_PAGE_COOKIE, startPath } from "@/components/shell/cookies";
import { getRequestClock } from "@/components/shell/request-clock";
import { CaptureDemo } from "@/features/landing/capture-demo";
import { DayRun } from "@/features/landing/day-run";
import { DoneDemo } from "@/features/landing/done-demo";
import { DragDemo } from "@/features/landing/drag-demo";
import { FocusDemo } from "@/features/landing/focus-demo";
import { LiveScore } from "@/features/landing/live-score";
import { MonthDemo } from "@/features/landing/month-demo";
import { PhoneDemo } from "@/features/landing/phone-demo";
import { SECTIONS, type Section } from "@/features/landing/sections";
import { TermDemo } from "@/features/landing/term-demo";
import { formatMonthHeading, monthGrid, monthOf } from "@/features/month/model";
import { weekOf } from "@/features/week/week-of";
import { toLocalDate } from "@/lib/dates";
import { getFakeAccount } from "@/lib/supabase/fake-session";
import { createClient } from "@/lib/supabase/server";
import { SITE_DESCRIPTION } from "@/lib/site";
import styles from "./landing.module.css";

export const metadata: Metadata = {
  title: { absolute: "Axiis · Tasks and time, on one page" },
  description: SITE_DESCRIPTION,
  alternates: { canonical: "/" },
};

/** Said under every call to start, so nobody has to sign in to learn what signing in costs. */
const TERMS = "Free. Email link or Google. No password.";

/** Everything here ships today, each in a few words. Nothing is promised that is not built. */
const SHIPPED: { name: string; lines: string[] }[] = [
  {
    name: "Write it down",
    lines: [
      "An Inbox for what has no day yet",
      "Repeating tasks, down to every second Tuesday",
      "Templates for what you plan often",
      "Capture that keeps working offline",
    ],
  },
  {
    name: "See your time",
    lines: [
      "Due dates, kept apart from plans",
      "How full each day is, from estimates like ~30m",
      "Open items from earlier days, ready to move",
      "Countdowns to what is ahead",
    ],
  },
  {
    name: "Keep it together",
    lines: [
      "Goals, with every task and note that serves them",
      "Checklists, and subtasks in the order you set",
      "Notes linked to tasks, and one search for it all",
      "A weekly review in six short steps",
    ],
  },
  {
    name: "Make it yours",
    lines: [
      "Light and dark, 12-hour or 24-hour, compact density",
      "Twelve muted colours for areas and tags",
      "A command palette on Ctrl or Cmd K",
      "Hide the pages you do not use",
    ],
  },
];

/** What people ask before they sign in, answered with what is true today, limits included. */
const QUESTIONS: { ask: string; answer: ReactNode }[] = [
  { ask: "Is it free?", answer: "Yes. There is no paid plan, no trial that ends and no card to enter." },
  {
    ask: "Does it work on an iPhone?",
    answer:
      "Yes. Open Axiis in Safari, choose Share, then Add to Home Screen. It opens full screen like an app and can send reminders once you turn them on. It is not in the App Store.",
  },
  {
    ask: "What if I have no connection?",
    answer:
      "You can still write things down, and they are sent when you are back. Pages you opened lately stay readable for up to seven days. Other changes need a connection, and Axiis says so.",
  },
  {
    ask: "Who can read what I write?",
    answer: (
      <>
        Other people using Axiis cannot. The people who run it can reach the database to maintain it, so it is not end-to-end encrypted. The{" "}
        <Link href="/privacy" className={`text-ink underline decoration-(--rule) underline-offset-4 ${drawnLink}`}>
          privacy page
        </Link>{" "}
        says exactly what is kept and where.
      </>
    ),
  },
  {
    ask: "Does it work with Google Calendar?",
    answer: "One way. Google, Apple or Outlook can show your Axiis items through a private link you make in Settings. Axiis does not read events from them.",
  },
  {
    ask: "Can I take my data and leave?",
    answer: `Yes. Settings saves everything as one file, and can put that file back. Deleting your account waits ${DELETION_GRACE_DAYS} days, so you can change your mind.`,
  },
];

const vars = (v: Record<string, number | string>) => v as CSSProperties;

export default async function Home({ searchParams }: { searchParams: Promise<{ app?: string }> }) {
  // A signed-in visit, and the end of sign-in, which lands here, opens the start page chosen in Settings.
  const saved = await cookies();
  const start = startPath(readStartPage(saved.get(START_PAGE_COOKIE)?.value));
  if (await getFakeAccount()) redirect(start);
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (data?.claims) redirect(start);
  // An installed app (the desktop shell, or the browser's install) has no use for the brochure: signed out,
  // it opens on sign-in. The start address says so, and the shell's cookie covers an older install.
  if ((await searchParams).app === "1" || saved.get(DESKTOP_COOKIE)?.value === "1") redirect("/login");

  const today = toLocalDate(new Date(), "UTC");
  const month = monthOf(today);
  const week = weekOf(today, 1);
  const { clock } = await getRequestClock();
  const [capture, drag, done, focus, wide, term, phone] = SECTIONS;

  return (
    <PageTurn>
      <SiteHeader contents={SECTIONS} />
      <main id="main">
        <section className={styles.hero} aria-labelledby="hero-title">
          <div className={`${siteWrap} ${styles.heroText}`}>
            <h1 id="hero-title" className={styles.display}>
              <span className={styles.firstLine}>Your tasks and your time,</span>{" "}
              on one page.
            </h1>
            <div className={styles.heroFoot}>
              <p className={styles.lead}>
                Hours down the page, every task in its place and a line for now. The whole day, at a glance.
              </p>
              <div>
                <div className="flex flex-wrap items-center gap-3">
                  <Link href="/login" className={primaryAction}>
                    Start with today
                  </Link>
                  <a href="#how" className={quietAction}>
                    See it work
                    <DownArrow />
                  </a>
                </div>
                <p className={styles.terms}>{TERMS}</p>
              </div>
            </div>
          </div>
          <div className={siteWrap}>
            <div className={styles.sheet}>
              <LiveScore />
            </div>
          </div>
        </section>

        <section id="how" className={styles.how} aria-labelledby="how-title" data-anchor="">
          <div className={siteWrap}>
            <div className={styles.storyHead}>
              <Rise as="h2" id="how-title" className={styles.heading} text="How it works" />
              <p className={`${styles.storyLead} ${styles.reveal}`} data-reveal="">
                Five moves, each working on this page. Nothing here is saved.
              </p>
            </div>
            <DayRun clock={clock} titleClassName={styles.runTitle} />
          </div>

          <div className={styles.band}>
            <div className={`${siteWrap} ${styles.movements}`}>
                <Movement section={capture} title="Write it the way you would say it." demo={<CaptureDemo />}>
                  A day, a time, a length, a repeat and <span className="font-medium text-ink">#tags</span> are read from
                  your words. Leave the day out and it waits in the Inbox.
                </Movement>

                <Movement section={drag} title="Drag it onto the day." demo={<DragDemo />}>
                  Where you let go is when it starts. Pull the bottom edge for how long.
                </Movement>

                <Movement section={done} title="Tick it, and it stays put." demo={<DoneDemo />}>
                  A done block fades where it stands, so the evening still shows what the day held. Nothing turns red when
                  a day runs late.
                </Movement>

                <Movement section={focus} title="Dim the day to what is next." demo={<FocusDemo />}>
                  Focus keeps what is happening in colour, dims the rest, and lists the next three beside it.
                </Movement>

                <Movement
                  section={wide}
                  title="Step back to the month."
                  demo={<MonthDemo days={monthGrid(month)} month={month} title={formatMonthHeading(month)} />}
                >
                  The Week, the Month and the Year show the same items further out. Choose any day to open it.
                </Movement>
            </div>
          </div>
        </section>

        <section id={term.id} className={`${siteWrap} ${styles.term}`} aria-labelledby="term-title" data-section="" data-anchor="">
          <div className={styles.storyHead}>
            <Rise as="h2" id="term-title" className={styles.heading} text="Room to study, found for you" />
            <p className={`${styles.storyLead} ${styles.reveal}`} data-reveal="">
              Enter your classes once and they fill every week of the term, breaks left out. Then say how long an exam
              needs, and Axiis puts the hours where you are free.
            </p>
          </div>
          <div className={`${styles.sheet} ${styles.reveal}`} data-reveal="" style={vars({ "--i": 1 })}>
            <TermDemo />
          </div>
        </section>

        <section id={phone.id} className={`${siteWrap} ${styles.devices}`} aria-labelledby="phone-title" data-section="" data-anchor="">
          <div className={styles.devicesText}>
            <Rise as="h2" id="phone-title" className={styles.heading} text="The same day, in your pocket" />
            <p className={`${styles.closeBody} ${styles.reveal}`} data-reveal="">
              Add Axiis to your phone&rsquo;s Home Screen and it opens like an app, with the week along the top and Create
              under your thumb.
            </p>
            <dl className={`${styles.facts} ${styles.reveal}`} data-reveal="" style={vars({ "--i": 1 })}>
              <div>
                <dt>Made for a thumb</dt>
                <dd>Swipe between days and months. In a list, swipe a row to tick it or plan it.</dd>
              </div>
              <div>
                <dt>Reminders, if you want them</dt>
                <dd>Ten minutes before each class or timed item. You turn them on, on each phone or browser.</dd>
              </div>
              <div>
                <dt>On your computer too</dt>
                <dd>
                  On Windows, an app of its own, with today in the tray.{" "}
                  <a
                    href="https://github.com/MikhosCedric/axiis/releases/latest"
                    className={`text-ink underline decoration-(--rule) underline-offset-4 ${drawnLink}`}
                  >
                    Get Axiis for Windows
                  </a>
                  . On a Mac, open Axiis in Safari and choose File, then Add to Dock.
                </dd>
              </div>
            </dl>
          </div>
          <div className={`${styles.devicesDemo} ${styles.reveal}`} data-reveal="" style={vars({ "--i": 1 })}>
            <PhoneDemo week={week} start={week.indexOf(today)} />
          </div>
        </section>

        <section className={styles.band} aria-labelledby="ask-title">
          <div className={`${siteWrap} ${styles.ask}`}>
            <Rise as="h2" id="ask-title" className={styles.heading} text="Before you start" />
            <div className={`${styles.questions} ${styles.reveal}`} data-reveal="">
              {QUESTIONS.map((q) => (
                <details key={q.ask}>
                  <summary>
                    {q.ask}
                    <svg aria-hidden="true" viewBox="0 0 16 16" width={16} height={16} fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round">
                      <path d="M3 8h10" />
                      <path d="M8 3v10" />
                    </svg>
                  </summary>
                  <p>{q.answer}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className={styles.night} aria-labelledby="state-title" data-scheme="night">
          <div className={siteWrap}>
            <div className={styles.nightHead}>
              <Rise as="h2" id="state-title" className={styles.heading} text="What it does today" />
              <p className={`${styles.storyLead} ${styles.reveal}`} data-reveal="">
                Only what ships. No ads, no analytics, no trackers.
              </p>
            </div>
            <div className={styles.groups}>
              {SHIPPED.map((g, i) => (
                <div key={g.name} className={styles.reveal} data-reveal="" style={vars({ "--i": i })}>
                  <h3>{g.name}</h3>
                  <ul>
                    {g.lines.map((line) => (
                      <li key={line}>{line}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className={siteWrap} aria-labelledby="data-title">
          <div className={`${styles.sheet} ${styles.close}`}>
            <div className="max-w-[36rem]">
              <Rise as="h2" id="data-title" className={styles.heading} text="Yours, and only yours" />
              <p className={`${styles.closeBody} ${styles.reveal}`} data-reveal="">
                Stored with Supabase, readable only by your account. The{" "}
                <Link href="/privacy" className={`text-ink underline decoration-(--rule) underline-offset-4 ${drawnLink}`}>
                  privacy page
                </Link>{" "}
                says the rest.
              </p>
            </div>
            <div className={`flex flex-col items-start gap-3 ${styles.reveal}`} data-reveal="" style={vars({ "--i": 1 })}>
              <Link href="/login" className={primaryAction}>
                Start with today
              </Link>
              <p className={styles.terms}>{TERMS}</p>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </PageTurn>
  );
}

/**
 * A heading whose words rise one after another out of their own line, as it scrolls into view or as an
 * in-page link arrives at it. The words are the heading's
 * text, so it reads as one line. It takes focus when a link brings the reader to it.
 */
function Rise({ as: Tag, id, className, text }: { as: "h2" | "h3"; id: string; className: string; text: string }) {
  const words = text.split(" ");
  return (
    <Tag id={id} className={`${className} ${styles.rise}`} data-reveal="" tabIndex={-1}>
      {words.map((word, w) => (
        <span key={w}>
          <span className={styles.word}>
            <span style={vars({ "--w": w })}>{word}</span>
          </span>
          {w < words.length - 1 && " "}
        </span>
      ))}
    </Tag>
  );
}

/** One part of the story: a title and a sentence or two beside the thing itself, working. */
function Movement({ section, title, demo, children }: { section: Section; title: string; demo: ReactNode; children: ReactNode }) {
  const headId = `movement-${section.id}`;
  return (
    <article id={section.id} className={`${styles.movement} ${styles[section.id] ?? ""}`} aria-labelledby={headId} data-section="" data-anchor="">
      <div className={`${styles.movementText} ${styles.reveal}`} data-reveal="">
        <Rise as="h3" id={headId} className={styles.movementTitle} text={title} />
        <p className={styles.movementBody}>{children}</p>
      </div>
      <div className={`${styles.sheet} ${styles.movementDemo} ${styles.reveal}`} data-reveal="" style={vars({ "--i": 1 })}>
        {demo}
      </div>
    </article>
  );
}
