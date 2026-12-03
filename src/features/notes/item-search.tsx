"use client";

import { useEffect, useState, type ReactNode } from "react";
import { TYPE_WORD, type NotesActions, type SearchRow } from "./model";

const SEARCH_DELAY_MS = 200;

export type Found = { query: string; rows: SearchRow[] };

/** "Task", "Note, done": the second line of an option. */
export function optionMeta(row: { type: SearchRow["type"]; done: boolean }) {
  return [TYPE_WORD[row.type], row.done ? "done" : null].filter(Boolean).join(", ");
}

/**
 * Searches as the query changes, a moment after typing stops. `found` is the latest answer, for the query it
 * answered; it is null until one arrives. Shared by the link picker and the editor's `[[` autocomplete.
 */
export function useItemSearch(query: string, search: NotesActions["search"]): Found | null {
  const [found, setFound] = useState<Found | null>(null);
  useEffect(() => {
    const q = query.trim();
    if (!q) return;
    let live = true;
    const timer = setTimeout(async () => {
      const rows = await search(q).catch(() => []);
      if (live) setFound({ query: q, rows });
    }, SEARCH_DELAY_MS);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [query, search]);
  return found;
}

/** The active option, reset to the first whenever a new answer arrives, without an effect. */
export function useActive(found: Found | null, count: number): [number, (next: number) => void] {
  const [active, setActive] = useState<{ of: Found | null; i: number }>({ of: null, i: 0 });
  const i = active.of === found && active.i < count ? active.i : 0;
  return [i, (next: number) => setActive({ of: found, i: count > 0 ? (next + count) % count : 0 })];
}

/** One option row: title, then type and state. The press is held so focus stays in the field or the editor. */
export function ItemOption({
  id,
  selected,
  title,
  meta,
  onPick,
  onHover,
}: {
  id: string;
  selected: boolean;
  title: ReactNode;
  meta: string;
  onPick: () => void;
  onHover: () => void;
}) {
  return (
    <li
      id={id}
      role="option"
      aria-selected={selected}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onPick}
      onMouseEnter={onHover}
      className="cursor-pointer border-b border-rule-soft px-2 py-1.5 aria-selected:bg-accent-wash"
    >
      <span className="block truncate">{title}</span>
      <span className="block text-[13px] text-ink-3">{meta}</span>
    </li>
  );
}
