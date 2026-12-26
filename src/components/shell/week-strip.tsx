"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLayoutEffect, useRef, useState } from "react";
import type { LocalDate } from "@/domain/item";
import { formatDayIn } from "@/features/today/format";
import { weekdayName, weekOf } from "@/features/week/model";
import { WEEK_LENGTH } from "@/features/week/week-of";
import { addDays, FIRST_DATE, LAST_DATE } from "@/lib/dates";
import { useWeekStart } from "./week-start-context";

/** How long the strip must hold still after a swipe before the page goes to that week. */
const REST_MS = 90;

const inSpan = (date: LocalDate) => date >= FIRST_DATE && date <= LAST_DATE;

/**
 * The phone Day's week: seven days a thumb can reach, the one on screen under an Ink disc. A tap goes to a day; a swipe
 * along the strip goes a week at a time, to the same weekday. It is one row of a scroller three weeks wide that always
 * rests on the middle one, so once the page has moved a week the strip is back in the middle with nothing to see.
 *
 * The disc goes to a day as it is tapped, not once its page is here.
 */
export function WeekStrip({ date, today, hrefFor }: { date: LocalDate; today: LocalDate; hrefFor: (date: LocalDate) => string }) {
  const router = useRouter();
  const startsOn = useWeekStart();
  const scroller = useRef<HTMLDivElement>(null);
  // The weeks either side are drawn once the page wakes: before that the strip could not rest on its middle.
  const [awake, setAwake] = useState(false);
  const [aim, setAim] = useState<LocalDate | null>(null);
  const [was, setWas] = useState(date);
  if (date !== was) {
    setWas(date);
    setAim(null);
  }
  const shown = aim ?? date;
  const days = weekOf(date, startsOn);
  const weeks = awake ? [-1, 0, 1].map((n) => days.map((d) => addDays(d, n * WEEK_LENGTH))) : [days];
  const start = days[0];

  // eslint-disable-next-line react-hooks/set-state-in-effect -- the server cannot scroll the strip to its middle
  useLayoutEffect(() => setAwake(true), []);

  useLayoutEffect(() => {
    const el = scroller.current;
    if (el && awake) el.scrollLeft = el.clientWidth;
  }, [awake, start]);

  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el || !awake) return;
    let timer = 0;
    const rest = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        const page = el.scrollLeft / (el.clientWidth || 1);
        const by = Math.round(page) - 1;
        // Between two weeks a finger still holds it.
        if (by === 0 || Math.abs(page - Math.round(page)) > 0.02) return;
        const to = addDays(date, by * WEEK_LENGTH);
        if (!inSpan(to)) {
          el.scrollTo({ left: el.clientWidth, behavior: "smooth" });
          return;
        }
        setAim(to);
        router.push(hrefFor(to), { scroll: false });
      }, REST_MS);
    };
    const centre = () => {
      el.scrollLeft = el.clientWidth;
    };
    el.addEventListener("scroll", rest, { passive: true });
    window.addEventListener("resize", centre);
    return () => {
      window.clearTimeout(timer);
      el.removeEventListener("scroll", rest);
      window.removeEventListener("resize", centre);
    };
  }, [awake, date, hrefFor, router]);

  return (
    <div ref={scroller} role="group" aria-label="Days of the week" data-week-strip="" className="week-strip flex rail:hidden">
      {weeks.map((week) => {
        const at = week.indexOf(shown);
        return (
          <div key={week[0]} inert={week[0] !== start && at < 0} className="relative grid w-full flex-none snap-center grid-cols-7">
            <span aria-hidden="true" className="week-strip-disc" data-off={at < 0 || undefined} style={{ translate: `${Math.max(at, 0) * 100}% 0` }}>
              <span />
            </span>
            {week.map((d) => (
              <Link
                key={d}
                href={hrefFor(d)}
                scroll={false}
                prefetch={false}
                aria-label={formatDayIn(d, today)}
                aria-current={d === date ? "date" : undefined}
                data-letter={weekdayName(d, "short").slice(0, 1)}
                data-on={d === shown || undefined}
                data-today={d === today || undefined}
                onClick={(e) => {
                  if (!e.metaKey && !e.ctrlKey && !e.shiftKey) setAim(d);
                }}
                className="week-strip-day"
              >
                <span className="tabular">{Number(d.slice(8))}</span>
              </Link>
            ))}
          </div>
        );
      })}
    </div>
  );
}
