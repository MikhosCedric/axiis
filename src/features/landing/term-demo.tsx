"use client";

import { useId, useState, type CSSProperties } from "react";
import { useClock } from "@/components/shell/clock-context";
import { scaleOf, yAt } from "@/features/calendar/grid-layout";
import { PARTS, type Part } from "@/features/sessions/plan";
import { formatMinutes } from "@/lib/clock";
import { TimeGrid } from "./mini-grid";
import { EXAM, HOURS_OFFERED, studySessions, TERM_AXIS, TERM_CLASSES, TERM_DAYS } from "./term-model";
import demos from "./demos.module.css";
import styles from "./term-demo.module.css";

const SCALE = scaleOf(TERM_AXIS.start, TERM_AXIS.end, 34);
const PART_NAME: Record<Part, string> = { morning: "Mornings", afternoon: "Afternoons", evening: "Evenings" };

const place = (start: number, end: number, tint: string) =>
  ({ top: yAt(start, SCALE), height: (end - start) * SCALE.ppm - 2, "--tint": `var(--area-${tint})` }) as CSSProperties;

/**
 * A school week with an exam on Friday. Choosing how long to study, and when, spreads the hours over the free time
 * between classes, by the same sums the app's Plan sessions uses.
 */
export function TermDemo() {
  const clock = useClock();
  const id = useId();
  const [hours, setHours] = useState<number>(4);
  const [part, setPart] = useState<Part>("afternoon");
  const sessions = studySessions(hours, part);
  const range = (start: number, end: number) => `${formatMinutes(start, clock)} to ${formatMinutes(end, clock)}`;
  const said = `${sessions.length} sessions of an hour before Friday: ${sessions.map((s) => `${TERM_DAYS[s.day]} ${formatMinutes(s.start, clock)}`).join(", ")}.`;

  const choice = <T extends string | number>(name: string, options: readonly T[], value: T, label: (o: T) => string, pick: (o: T) => void) => (
    <fieldset className={styles.choice}>
      <legend>{name}</legend>
      <div>
        {options.map((o) => (
          <label key={o}>
            <input type="radio" name={`${id}-${name}`} checked={o === value} onChange={() => pick(o)} />
            <span>{label(o)}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );

  return (
    <div className={demos.demo}>
      <div className={styles.controls}>
        {choice("Study for", HOURS_OFFERED, hours as (typeof HOURS_OFFERED)[number], (h) => `${h} hours`, setHours)}
        {choice("Best time", PARTS, part, (p) => PART_NAME[p], setPart)}
      </div>
      <TimeGrid
        scale={SCALE}
        clock={clock}
        className={styles.week}
        columns={TERM_DAYS.map((name, day) => ({
          key: name,
          head: name,
          children: (
            <>
              {TERM_CLASSES.filter((c) => c.days.includes(day)).map((c) => (
                <span key={c.title} className={styles.lesson} style={place(c.start, c.end, c.area)}>
                  <b>{c.title}</b>
                  <span className={styles.time}>{range(c.start, c.end)}</span>
                </span>
              ))}
              {day === EXAM.day && (
                <span className={`${styles.lesson} ${styles.exam}`} style={place(EXAM.start, EXAM.end, "moss")}>
                  <b>{EXAM.title}</b>
                </span>
              )}
              {sessions.map(
                (s, i) =>
                  s.day === day && (
                    <span key={`${hours}-${part}-${s.start}`} className={styles.session} style={{ ...place(s.start, s.start + s.length, "moss"), "--i": i } as CSSProperties}>
                      <b>Study</b> <span className={styles.time}>{formatMinutes(s.start, clock)}</span>
                    </span>
                  ),
              )}
            </>
          ),
        }))}
      />
      <p role="status" className={demos.status}>
        {said}
      </p>
    </div>
  );
}
