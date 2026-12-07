"use client";

import { Row, rowButton } from "@/features/detail/rows";
import type { PinState } from "./commands";
import { usePin, type SetCountdown } from "./use-pin";

/** A stopwatch: a ring with one hand and a crown, drawn like the panel's other row icons. */
export const CountdownIcon = () => (
  <svg viewBox="0 0 18 18" width={16} height={16} aria-hidden="true" className="flex-none" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
    <circle cx="9" cy="9.5" r="6" />
    <path d="M9 9.5V6.5M7 2.5h4" />
  </svg>
);

/**
 * The detail panel's countdown line: one button that pins the item and, once pinned, takes the pin off. It is not
 * drawn for a note, a series or a database without migration 0024 (the server passes no state then).
 */
export function PinRow({ id, title, state, set }: { id: string; title: string; state: PinState; set?: SetCountdown }) {
  const { change, status, clear } = usePin(set);
  const pinned = state.pinned;
  if (!pinned && !state.canPin) return null;
  return (
    <Row icon={<CountdownIcon />}>
      <button
        type="button"
        aria-pressed={pinned}
        onClick={() => {
          clear();
          void change(id, title, !pinned);
        }}
        className={`${rowButton} ${pinned ? "" : "text-ink-3"}`}
      >
        {pinned ? "Counting down. Unpin" : "Pin as a countdown"}
      </button>
      {status && (
        <span role="status" className="flex items-center gap-2 text-[13px] text-ink-2">
          {status.text}
          {status.undo && (
            <button type="button" onClick={status.undo} className="font-medium underline underline-offset-2">
              Undo
            </button>
          )}
        </span>
      )}
    </Row>
  );
}
