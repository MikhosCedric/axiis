"use client";

import { startTransition, useId, useOptimistic, useRef, useState, type FormEvent } from "react";
import type { ActionResult } from "@/features/today/commands";
import { TITLE_MAX } from "@/features/today/model";
import { ConfirmDelete } from "./confirm-delete";
import { GlyphCheckbox } from "./glyph-checkbox";
import { LiftIcon, MoveDownIcon, MoveUpIcon } from "./icons";
import { InlineTitle } from "./inline-title";
import { progressLine, type DetailActions, type DetailSubtask } from "./model";
import { reach } from "@/lib/reach";
import { ReorderHandle, ReorderHint, useReorder } from "@/components/reorder";

/** A pending row has a client id until the server render brings the real one. */
type Row = { id: string; title: string; done: boolean; when?: string | null; pending?: true };
type Change =
  | { kind: "add"; row: Row }
  | { kind: "toggle"; id: string; done: boolean }
  | { kind: "remove"; id: string }
  | { kind: "order"; ids: string[] };

function apply(rows: Row[], change: Change): Row[] {
  switch (change.kind) {
    case "add":
      return [...rows, change.row];
    case "toggle":
      return rows.map((r) => (r.id === change.id ? { ...r, done: change.done } : r));
    case "remove":
      return rows.filter((r) => r.id !== change.id);
    case "order": {
      // Rows still on their way (no stored id yet) stay at the end, where a new subtask goes.
      const at = new Map(change.ids.map((id, i) => [id, i]));
      const stored = rows.filter((r) => at.has(r.id)).sort((a, b) => at.get(a.id)! - at.get(b.id)!);
      return [...stored, ...rows.filter((r) => !at.has(r.id))];
    }
  }
}

export function Subtasks({
  parentId,
  parentDone,
  subtasks,
  actions,
  onMarkParentDone,
  focusAdd = false,
}: {
  parentId: string;
  parentDone: boolean;
  subtasks: DetailSubtask[];
  actions: DetailActions;
  onMarkParentDone: () => void;
  /** Set when the item has just become able to hold subtasks, so the field is where focus belongs. */
  focusAdd?: boolean;
}) {
  const [rows, change] = useOptimistic<Row[], Change>(subtasks, apply);
  const [status, setStatus] = useState<string | null>(null);
  const [offer, setOffer] = useState(false);
  const [justDone, setJustDone] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const addField = useRef<HTMLInputElement>(null);
  const headingId = useId();
  const fieldId = useId();

  const reorder = useReorder({
    // A row still saving has no stored id yet, so it cannot be moved or moved past.
    rows: rows.filter((r) => !r.pending),
    onMove: (ids) => write({ kind: "order", ids }, () => actions.reorder(parentId, ids)),
  });

  const progress = progressLine(rows);
  const showOffer = offer && !parentDone && rows.length > 0 && rows.every((r) => r.done);

  function write(optimistic: Change, save: () => Promise<ActionResult>, done?: string) {
    setStatus(null);
    startTransition(async () => {
      change(optimistic);
      const result = await reach(save());
      setStatus(result.ok ? (done ?? null) : result.error);
      if (!result.ok) setOffer(false);
    });
  }

  function toggle(id: string, next: boolean) {
    setJustDone(next ? id : null);
    setOffer(next && !parentDone && rows.every((r) => r.id === id || r.done));
    write({ kind: "toggle", id, done: next }, () => actions.setDone(id, next));
  }

  function lift(id: string) {
    addField.current?.focus();
    write({ kind: "remove", id }, () => actions.promote(id), "Now a task of its own, in the Inbox.");
  }

  function remove(id: string) {
    addField.current?.focus();
    write({ kind: "remove", id }, () => actions.remove(id), "Deleted.");
  }

  function add(e: FormEvent) {
    e.preventDefault();
    const title = draft.trim();
    if (!title) return;
    // Clear at once so the next subtask can be typed while this one saves.
    setDraft("");
    setStatus(null);
    startTransition(async () => {
      change({ kind: "add", row: { id: `pending:${crypto.randomUUID()}`, title, done: false, pending: true } });
      const result = await reach(actions.addSubtask(parentId, title));
      if (!result.ok) {
        setDraft((current) => current || title);
        setStatus(result.error);
      }
    });
  }

  return (
    <section aria-labelledby={headingId}>
      <div className="flex items-baseline justify-between gap-3 pb-1">
        <h3 id={headingId} className="text-[13px] font-medium text-ink-2">
          Subtasks
        </h3>
        {progress && <p className="text-[13px] text-ink-2 tabular">{progress}</p>}
      </div>

      {rows.length > 0 && (
        <ul>
          {rows.map((row) => {
            const edge = reorder.edge(row.id);
            return (
            <li
              key={row.id}
              {...(row.pending ? {} : reorder.row(row.id))}
              onKeyDown={(e) => {
                if (!row.pending) reorder.rowKeyDown(e, row.id);
              }}
              className="grid grid-cols-[24px_var(--tick)_minmax(0,1fr)_auto] items-center gap-x-2 border-b border-rule-soft py-1.5 pointer-coarse:grid-cols-[44px_var(--tick)_minmax(0,1fr)]"
            >
              {row.pending ? <span aria-hidden="true" /> : <ReorderHandle {...reorder.handle({ id: row.id, title: row.title })} />}
              <GlyphCheckbox
                type="task"
                done={row.done}
                justDone={justDone === row.id}
                label={row.title}
                disabled={row.pending}
                onChange={(next) => toggle(row.id, next)}
              />
              {row.pending ? (
                <span className="px-1.5 py-1 break-words text-ink-3">{row.title}</span>
              ) : (
                <div className="min-w-0">
                  <InlineTitle
                    value={row.title}
                    label={`Subtask: ${row.title}`}
                    onSave={(title) => actions.rename(row.id, title)}
                    onError={setStatus}
                    className={row.done ? "text-ink-3" : "text-ink"}
                  />
                  {row.when && <p className="px-1.5 text-[12.5px] text-ink-2 tabular">{row.when}</p>}
                </div>
              )}
              {!row.pending && (
                <span className="group/actions flex items-center pointer-coarse:col-span-3 pointer-coarse:justify-end">
                  <button
                    type="button"
                    aria-label={`Move ${row.title} up`}
                    title="Move up"
                    disabled={edge.first}
                    onClick={() => reorder.move(row.id, -1)}
                    className="hidden size-11 place-items-center rounded-md text-ink-3 pointer-coarse:grid group-has-[[role=group]]/actions:hidden hover:bg-hover active:bg-press hover:text-ink disabled:opacity-40"
                  >
                    <MoveUpIcon />
                  </button>
                  <button
                    type="button"
                    aria-label={`Move ${row.title} down`}
                    title="Move down"
                    disabled={edge.last}
                    onClick={() => reorder.move(row.id, 1)}
                    className="hidden size-11 place-items-center rounded-md text-ink-3 pointer-coarse:grid group-has-[[role=group]]/actions:hidden hover:bg-hover active:bg-press hover:text-ink disabled:opacity-40"
                  >
                    <MoveDownIcon />
                  </button>
                  <button
                    type="button"
                    aria-label={`Make ${row.title} a task`}
                    title="Make it a task"
                    onClick={() => lift(row.id)}
                    className="grid size-8 pointer-coarse:size-11 place-items-center rounded-md text-ink-3 group-has-[[role=group]]/actions:hidden hover:bg-hover active:bg-press hover:text-ink"
                  >
                    <LiftIcon />
                  </button>
                  <ConfirmDelete compact label={`Delete ${row.title}`} prompt="Delete?" onConfirm={() => remove(row.id)} />
                </span>
              )}
            </li>
            );
          })}
        </ul>
      )}
      {rows.length > 1 && <ReorderHint id={reorder.hintId} said={reorder.said} />}

      <div aria-live="polite">
        {showOffer && (
          <p className="flex flex-wrap items-center gap-x-1 gap-y-1 border-b border-rule-soft py-2.5 text-ink-2">
            <span className="mr-1">Every subtask is done.</span>
            <button
              type="button"
              onClick={() => {
                setOffer(false);
                addField.current?.focus();
                onMarkParentDone();
              }}
              className="rounded-md px-2 py-1 font-medium text-ink underline decoration-rule underline-offset-3 hover:bg-hover active:bg-press"
            >
              Mark this done too
            </button>
            <button
              type="button"
              onClick={() => {
                setOffer(false);
                addField.current?.focus();
              }}
              className="rounded-md px-2 py-1 font-medium hover:bg-hover active:bg-press"
            >
              Not yet
            </button>
          </p>
        )}
      </div>

      <form onSubmit={add} autoComplete="off" className="mt-2">
        <label htmlFor={fieldId} className="sr-only">
          Add a subtask
        </label>
        <input
          ref={addField}
          id={fieldId}
          autoFocus={focusAdd}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          maxLength={TITLE_MAX}
          placeholder="Add a subtask"
          className="h-9 w-full rounded-[10px] border border-rule-soft bg-transparent px-2.5 text-ink hover:border-rule focus:border-field focus:bg-sheet pointer-coarse:h-11"
        />
      </form>
      <p role="status" className="mt-1.5 text-[13px] text-ink-2 empty:hidden">
        {status}
      </p>
    </section>
  );
}
