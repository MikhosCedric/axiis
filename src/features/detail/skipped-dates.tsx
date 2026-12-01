"use client";

import { useId } from "react";
import type { SkippedDate } from "./model";

/**
 * The dates a series was skipped on. A skipped one is not drawn on its day, so this is the way back to it.
 * Shown on the series and on each time it happens; there, `other` leaves out the time that is open.
 */
export function SkippedDates({
  skipped,
  restore,
  other = false,
}: {
  skipped: SkippedDate[];
  restore: (date: SkippedDate) => void;
  other?: boolean;
}) {
  const headingId = useId();
  if (skipped.length === 0) return null;
  return (
    <section aria-labelledby={headingId} className="grid gap-1">
      <h3 id={headingId} className="text-[13px] font-medium text-ink-2">
        {other ? "Other skipped dates" : "Skipped dates"}
      </h3>
      <ul className="grid">
        {skipped.map((date) => (
          <li key={date.key} className="flex items-center justify-between gap-3 border-b border-rule-soft py-1.5">
            <span className="text-ink-2">{date.on}</span>
            <button
              type="button"
              aria-label={`Restore ${date.on}`}
              onClick={() => restore(date)}
              className="rounded-md px-2 py-1 text-[13px] font-medium text-ink-2 hover:bg-hover active:bg-press hover:text-ink"
            >
              Restore
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
