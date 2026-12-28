import Link from "next/link";
import type { CSSProperties } from "react";
import { getFakeAccount } from "@/lib/supabase/fake-session";
import { getSignedIn } from "@/lib/supabase/server";
import { DayNight } from "./day-night";
import { BrandHome, siteWrap } from "./site-chrome";
import styles from "./site-chrome.module.css";

/** Sign in, or the way back into the app for someone already signed in: Help and the changelog open from inside it. */
async function AppLink({ className, inner }: { className: string; inner: string }) {
  const inside = (await getFakeAccount()) !== null || (await getSignedIn()) !== null;
  return (
    <Link href={inside ? "/" : "/login"} className={className}>
      <span className={inner}>{inside ? "Open Axiis" : "Sign in"}</span>
    </Link>
  );
}

/** A part of the page the header can jump to: its address and its name. */
export type Contents = readonly { id: string; name: string }[];

/**
 * The page's parts as links. Script marks the one being read (`aria-current`) and sets `--at`, which slides the
 * tab under it; with none on screen the tab is put away (`data-none`).
 */
function SectionLinks({ contents }: { contents: Contents }) {
  return (
    <nav
      aria-label="On this page"
      className={styles.sections}
      style={{ "--count": contents.length } as CSSProperties}
      data-sections=""
      data-none=""
    >
      <span className={styles.indicator} aria-hidden="true" />
      {contents.map((c) => (
        <a key={c.id} href={`#${c.id}`} className={styles.section}>
          {c.name}
        </a>
      ))}
    </nav>
  );
}

export function SiteHeader({ contents }: { contents?: Contents }) {
  return (
    <header className={styles.bar}>
      <div className={`${siteWrap} ${styles.barRow}`}>
        <span className={styles.pill} aria-hidden="true" />
        <BrandHome />
        {contents && <SectionLinks contents={contents} />}
        <div className={styles.ends}>
          <DayNight />
          <AppLink className="inline-flex min-h-11 items-center rounded-full px-3 font-medium text-ink" inner={styles.drawn} />
        </div>
        <span className={styles.progress} aria-hidden="true" />
      </div>
    </header>
  );
}

const FOOTER_LINKS = [
  {
    head: "Axiis",
    links: [
      { href: "/", label: "Home" },
      { href: "/help", label: "Help" },
      { href: "/changelog", label: "Changelog" },
      { href: "/login", label: "Sign in" },
    ],
  },
  {
    head: "The fine print",
    links: [
      { href: "/privacy", label: "Privacy" },
      { href: "/terms", label: "Terms" },
    ],
  },
];

/** The last bar of the page: a closing double barline over the name, what it is, and where else to go. */
export function SiteFooter() {
  return (
    <footer className={`${styles.footer} mt-auto`} data-loop="">
      <span className={styles.sweep} aria-hidden="true" />
      <div className={styles.finalBar} aria-hidden="true" />
      <div className={siteWrap}>
        <div className="grid gap-x-16 gap-y-8 py-10 sm:grid-cols-[minmax(0,1fr)_auto]">
          <div className="max-w-[30rem]">
            <span className="font-display text-[22px] font-semibold tracking-[-0.01em] text-ink">Axiis</span>
            <p className="mt-2 text-[15px] leading-relaxed text-ink-2">
              Tasks and time, on one page. Free, with no ads, no analytics and no trackers. Export everything, or
              delete your account, from Settings.
            </p>
          </div>
          <nav aria-label="Site" className="flex gap-12">
            {FOOTER_LINKS.map((group) => (
              <div key={group.head}>
                <p id={`footer-${group.links[0].label}`} className="text-[12px] font-semibold tracking-[0.06em] text-ink-3 uppercase">
                  {group.head}
                </p>
                <ul className="mt-2" aria-labelledby={`footer-${group.links[0].label}`}>
                  {group.links.map((l) => (
                    <li key={l.href}>
                      {l.href === "/login" ? (
                        <AppLink className={styles.footerLink} inner={styles.drawn} />
                      ) : (
                        <Link href={l.href} className={styles.footerLink}>
                          <span className={styles.drawn}>{l.label}</span>
                        </Link>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        </div>
      </div>
    </footer>
  );
}
