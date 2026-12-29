"use client";

import Link from "next/link";
import type { CSSProperties } from "react";
import { useClock } from "@/components/shell/clock-context";
import { blockBox } from "@/features/calendar/grid-layout";
import { DAY_NAME, weekdayOf } from "@/features/detail/repeat";
import type { LocalDate } from "@/domain/item";
import { formatHour, formatMinutes } from "@/lib/clock";
import { TIMETABLE_PATH, type TimetableView } from "./model";
import type { TimetableArea } from "./timetable-view";
import { weekPicture } from "./week";
import styles from "./timetable-week.module.css";

const HOUR_PX = 46;

/** The timetable as a timetable: one week of the term, each class in its area's colour and a link to its page. */
export function TimetableWeek({ view, areas, today }: { view: TimetableView; areas: readonly TimetableArea[]; today: LocalDate }) {
  const clock = useClock();
  const week = weekPicture(view.classes, HOUR_PX);
  if (!week) return null;
  const inTerm = view.term.start <= today && today <= view.term.end;
  const height = (week.hours.length - 1) * HOUR_PX;
  const colorOf = (areaId: string | null) => areas.find((a) => a.id === areaId)?.color ?? null;
  return (
    <section aria-label="Your week" className={`surface ${styles.week}`} style={{ "--days": week.days.length, "--hour": `${HOUR_PX}px` } as CSSProperties}>
      <div className={styles.hours} aria-hidden="true" style={{ height }}>
        {week.hours.slice(0, -1).map((h, i) => (
          <span key={h} style={{ top: i * HOUR_PX }}>
            {formatHour(h, clock)}
          </span>
        ))}
      </div>
      {week.days.map(({ day, blocks }) => {
        const isToday = inTerm && weekdayOf(today) === day;
        return (
          <div key={day} className={styles.day}>
            <h3 className={`${styles.name} ${isToday ? styles.today : ""}`}>
              <span aria-hidden="true">{DAY_NAME[day].slice(0, 3)}</span>
              <span className="sr-only">{isToday ? `${DAY_NAME[day]}, today` : DAY_NAME[day]}</span>
            </h3>
            <ul className={styles.column} style={{ height }}>
              {blocks.map((b) => {
                const { cls } = b.item;
                const color = colorOf(cls.areaId);
                const box = blockBox(b);
                return (
                  <li key={cls.id} style={{ top: b.top, height: b.height, left: `${box.left * 100}%`, width: `${box.width * 100}%` }}>
                    <Link
                      href={`${TIMETABLE_PATH}/${cls.id}`}
                      className={`${styles.block} ${color ? "" : styles.plain}`}
                      style={color ? ({ "--tint": `var(--area-${color})` } as CSSProperties) : undefined}
                    >
                      <span className={styles.title}>{cls.name}</span>
                      {cls.room && b.height >= 40 && <span className={styles.meta}> {cls.room}</span>}
                      <span className="sr-only">
                        , {formatMinutes(cls.start, clock)} to {formatMinutes((cls.start + cls.length) % 1440, clock)}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </section>
  );
}
