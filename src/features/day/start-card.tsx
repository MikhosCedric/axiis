import Link from "next/link";
import type { ReactNode } from "react";
import { partHref } from "@/features/account/settings-part";
import { START_LINES } from "./first-day";

function SetUp({ href, name, children }: { href: string; name: string; children: ReactNode }) {
  return (
    <li>
      <Link href={href} className="press group/start -mx-2 flex min-h-11 items-center gap-3 rounded-xl px-2 py-2 hover:bg-hover">
        <span className="min-w-0 flex-1">
          <span className="block font-medium text-ink">{name}</span>
          <span className="block text-[13px] leading-snug text-ink-2">{children}</span>
        </span>
        <svg viewBox="0 0 16 16" width={14} height={14} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" className="flex-none text-ink-3 group-hover/start:text-ink">
          <path d="m6 3.5 4.5 4.5L6 12.5" />
        </svg>
      </Link>
    </li>
  );
}

/**
 * What an account that has never stored anything sees where Next up and the Inbox will be: a first task to write, and
 * the two things worth setting up. It goes with the first item. `onWrite` opens Create with those words in it.
 */
export function StartCard({ onWrite }: { onWrite: (words: string) => void }) {
  return (
    <section aria-labelledby="start-h" className="surface side-part mb-4 px-4 py-4 @min-[57.5rem]/page:px-5 @min-[57.5rem]/page:py-5">
      <h2 id="start-h" className="font-display text-xl leading-tight font-medium">
        Start with one thing
      </h2>
      <p className="mt-1.5 text-ink-2">Write it the way you would say it. Add a day or a time and it lands there.</p>
      <button type="button" onClick={() => onWrite("")} className="press mt-4 h-11 w-full rounded-xl bg-ink px-4 font-medium text-paper hover:opacity-90">
        Write your first task
      </button>
      <p id="start-try" className="mt-4 text-[13px] text-ink-3">
        Or start from one of these
      </p>
      <ul aria-labelledby="start-try" className="mt-2 flex flex-wrap gap-2">
        {START_LINES.map((line) => (
          <li key={line}>
            <button type="button" onClick={() => onWrite(line)} className="pill px-3 py-1.5">
              {line}
            </button>
          </li>
        ))}
      </ul>
      <ul aria-label="Set up" className="mt-5 border-t border-rule-soft pt-3">
        <SetUp href="/timetable" name="Add your class times">
          They repeat each week until the term ends.
        </SetUp>
        <SetUp href={partHref("areas")} name="Name your areas">
          Groups for your tasks, each with a colour.
        </SetUp>
      </ul>
    </section>
  );
}
