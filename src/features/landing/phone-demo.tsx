"use client";

import { useState } from "react";
import { useClock } from "@/components/shell/clock-context";
import { DueIcon, InboxIcon, MonthIcon, MoreIcon, NotesIcon, SearchIcon } from "@/components/shell/icons";
import type { LocalDate } from "@/domain/item";
import { formatDayHeading } from "@/features/today/format";
import { Glyph } from "@/features/today/glyph";
import { formatMinutes } from "@/lib/clock";
import demos from "./demos.module.css";
import styles from "./phone-demo.module.css";

type Row = { title: string; at: number | null };

const at = (h: number, m = 0) => h * 60 + m;

/** A made-up week, Monday first. */
const WEEK: Row[][] = [
  [{ title: "Return the library books", at: null }, { title: "Chemistry lecture", at: at(9) }, { title: "Lunch with Ana", at: at(12, 30) }, { title: "Problem set 4", at: at(16) }],
  [{ title: "Stand-up", at: at(9, 30) }, { title: "Statistics seminar", at: at(11) }, { title: "Physio exercises", at: at(18) }],
  [{ title: "Order the cake", at: null }, { title: "Chemistry lecture", at: at(9) }, { title: "Write the lab report", at: at(13) }, { title: "Easy run", at: at(17, 30) }],
  [{ title: "Statistics seminar", at: at(11) }, { title: "Call the landlord", at: at(12, 30) }, { title: "Study group", at: at(15) }],
  [{ title: "Hand in the lab report", at: null }, { title: "Dentist", at: at(10) }, { title: "Plan next week", at: at(16) }],
  [{ title: "Groceries", at: null }, { title: "Birthday dinner", at: at(19) }],
  [{ title: "Water the plants", at: null }, { title: "Read chapter six", at: at(14) }],
];
const LETTERS = ["M", "T", "W", "T", "F", "S", "S"];
const SPANS = ["Day", "Week", "Month", "Year"];

const dayAndMonth = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", timeZone: "UTC" });

/** The phone's Day, small: the week along the top goes to a day and each row ticks. The bars above and below are drawn only. */
export function PhoneDemo({ week, start }: { week: LocalDate[]; start: number }) {
  const clock = useClock();
  const [day, setDay] = useState(start);
  const [done, setDone] = useState<ReadonlySet<string>>(new Set());
  const rows = WEEK[day];

  function toggle(key: string) {
    const next = new Set(done);
    if (!next.delete(key)) next.add(key);
    setDone(next);
  }

  return (
    <div className={styles.phone} role="group" aria-label="A sample week on a phone">
      <div className={styles.screen}>
        <div className={styles.top} aria-hidden="true">
          <span className={styles.spans}>
            {SPANS.map((s, i) => (
              <span key={s} data-on={i === 0 ? "" : undefined}>
                {s}
              </span>
            ))}
          </span>
          <SearchIcon />
        </div>
        <p className={styles.date} aria-live="polite">
          {dayAndMonth.format(new Date(`${week[day]}T00:00:00Z`))}
        </p>
        <div className={styles.week}>
          <span aria-hidden="true" className="week-strip-disc" style={{ translate: `${day * 100}% 0` }}>
            <span />
          </span>
          {week.map((d, i) => (
            <button
              key={d}
              type="button"
              className="week-strip-day"
              data-letter={LETTERS[i]}
              data-on={i === day ? "" : undefined}
              aria-label={formatDayHeading(d)}
              aria-pressed={i === day}
              onClick={() => setDay(i)}
            >
              <span className="tabular">{Number(d.slice(8))}</span>
            </button>
          ))}
        </div>
        <ul key={day} className={styles.card}>
          {rows.map((r) => {
            const key = `${day}-${r.title}`;
            const ticked = done.has(key);
            return (
              <li key={key} className={styles.row} data-done={ticked ? "" : undefined}>
                <label className={demos.tick}>
                  <input type="checkbox" className="sr-only" checked={ticked} onChange={() => toggle(key)} aria-label={`Done: ${r.title}`} />
                  <Glyph type="task" state={ticked ? "done" : "planned"} justDone={ticked} />
                </label>
                <span className={styles.title}>{r.title}</span>
                <span className={`${styles.time} tabular`}>{r.at === null ? "Any time" : formatMinutes(r.at, clock)}</span>
              </li>
            );
          })}
        </ul>
        <div className={styles.foot} aria-hidden="true">
          <span className={styles.dock}>
            {[MonthIcon, InboxIcon, DueIcon, NotesIcon, MoreIcon].map((Icon, i) => (
              <span key={i} data-on={i === 0 ? "" : undefined}>
                <Icon />
              </span>
            ))}
          </span>
          <span className={styles.create}>
            <i />
          </span>
        </div>
      </div>
    </div>
  );
}
