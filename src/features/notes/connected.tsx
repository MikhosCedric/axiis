"use client";

import Link from "next/link";
import { startTransition, useId, useOptimistic, useRef, useState } from "react";
import type { ActionResult } from "@/features/today/commands";
import { LinkIcon, UnlinkIcon } from "./icons";
import { ItemOption, optionMeta, useActive, useItemSearch } from "./item-search";
import type { ConnectedRow, NotesActions, SearchRow } from "./model";
import { reach } from "@/lib/reach";

/** Search-as-you-type list of items to link. Arrow keys move, Enter links, Escape closes. */
export function LinkPicker({
  excludeIds,
  search,
  onPick,
  onClose,
}: {
  excludeIds: Set<string>;
  search: NotesActions["search"];
  onPick: (row: SearchRow) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  const found = useItemSearch(query, search);
  const id = useId();

  const results = query.trim() && found ? found.rows.filter((r) => !excludeIds.has(r.id)) : [];
  const [active, setActive] = useActive(found, results.length);
  const open = results.length > 0;
  const optionId = (i: number) => `${id}-option-${i}`;
  const empty = query.trim() !== "" && found?.query === query.trim() && results.length === 0;

  return (
    <div className="grid gap-1.5">
      <label htmlFor={`${id}-input`} className="text-[13px] text-ink-3">
        Find a task or note to link
      </label>
      <input
        id={`${id}-input`}
        autoFocus
        role="combobox"
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-autocomplete="list"
        aria-activedescendant={open ? optionId(active) : undefined}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onBlur={(e) => {
          if (!e.currentTarget.parentElement?.contains(e.relatedTarget)) onClose();
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" && open) {
            e.preventDefault();
            setActive(active + 1);
          } else if (e.key === "ArrowUp" && open) {
            e.preventDefault();
            setActive(active - 1);
          } else if (e.key === "Enter" && open) {
            e.preventDefault();
            onPick(results[active]);
          } else if (e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation();
            onClose();
          }
        }}
        autoComplete="off"
        placeholder="Search by title or words inside"
        className="w-full rounded-md border border-field bg-sheet px-2.5 py-1.5 text-ink"
      />
      <ul id={`${id}-list`} role="listbox" aria-label="Matching items" className={open ? "grid grid-cols-[minmax(0,1fr)] border-t border-rule-soft" : "hidden"}>
        {results.map((r, i) => (
          <ItemOption
            key={r.id}
            id={optionId(i)}
            selected={i === active}
            title={r.title}
            meta={optionMeta(r)}
            onPick={() => onPick(r)}
            onHover={() => setActive(i)}
          />
        ))}
      </ul>
      {empty && <p className="text-[13px] text-ink-2">Nothing matches that yet.</p>}
    </div>
  );
}

type Change = { kind: "add"; row: ConnectedRow } | { kind: "remove"; linkId: string };

/** Items linked to this note, both ways, with a picker to add more. */
export function Connected({ noteId, rows, actions }: { noteId: string; rows: ConnectedRow[]; actions: NotesActions }) {
  const [shown, change] = useOptimistic(rows, (current: ConnectedRow[], c: Change) =>
    c.kind === "add" ? [...current, c.row] : current.filter((r) => r.linkId !== c.linkId),
  );
  const [picking, setPicking] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const headingId = useId();

  function write(optimistic: Change, save: () => Promise<ActionResult>, done: string) {
    setStatus(null);
    startTransition(async () => {
      change(optimistic);
      const result = await reach(save());
      setStatus(result.ok ? done : result.error);
    });
  }

  function close() {
    setPicking(false);
    requestAnimationFrame(() => trigger.current?.focus());
  }

  return (
    <section aria-labelledby={headingId} className="grid gap-3">
      <h2 id={headingId} className="font-display text-lg font-medium">
        Connected
      </h2>
      {shown.length === 0 ? (
        <p className="text-ink-2">Nothing linked yet. Link the tasks and notes this one is about.</p>
      ) : (
        <ul className="grid grid-cols-[minmax(0,1fr)] border-t border-rule-soft">
          {shown.map((r) => (
            <li key={r.linkId} className="flex items-center gap-2 border-b border-rule-soft py-1.5">
              <Link href={r.href} className="min-w-0 flex-1 rounded-md px-1 py-0.5 hover:bg-hover active:bg-press">
                <span className={`block truncate ${r.done ? "text-ink-3" : ""}`}>{r.title}</span>
                <span className="block text-[13px] text-ink-3">{optionMeta(r)}</span>
              </Link>
              <button
                type="button"
                aria-label={`Unlink ${r.title}`}
                title="Unlink"
                onClick={() => write({ kind: "remove", linkId: r.linkId }, () => actions.unlink(r.linkId), "Unlinked.")}
                className="grid size-8 pointer-coarse:size-11 flex-none place-items-center rounded-md text-ink-3 hover:bg-hover active:bg-press hover:text-ink"
              >
                <UnlinkIcon />
              </button>
            </li>
          ))}
        </ul>
      )}
      {picking ? (
        <LinkPicker
          excludeIds={new Set([noteId, ...shown.map((r) => r.id)])}
          search={actions.search}
          onClose={close}
          onPick={(row) => {
            close();
            write(
              { kind: "add", row: { ...row, linkId: `pending-${row.id}`, backlink: false } },
              () => actions.link(noteId, row.id),
              `Linked ${row.title}.`,
            );
          }}
        />
      ) : (
        <button
          ref={trigger}
          type="button"
          onClick={() => setPicking(true)}
          className="-ml-2 inline-flex items-center gap-2 justify-self-start rounded-md px-2 py-1 font-medium text-ink-2 hover:bg-hover active:bg-press hover:text-ink"
        >
          <LinkIcon />
          Link a task or note
        </button>
      )}
      <p role="status" className="min-h-5 text-[13px] text-ink-2">
        {status}
      </p>
    </section>
  );
}
