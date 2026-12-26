"use client";

import { useEffect, useId, useRef, useState } from "react";
import { ProgressLine } from "@/components/progress-line";
import { AREA_LIMIT } from "@/features/account/commands";
import { reach, UNREACHABLE } from "@/lib/reach";
import { addsNothing, planRestore, readBackup, type Present, type RestorePlan } from "./plan";
import { minutesFor, runRestore, type BatchResult } from "./run";
import { doneWords, planWords, waitWords } from "./words";

export type RestoreActions = {
  present: () => Promise<{ ok: true; present: Present } | { ok: false; error: string }>;
  batch: (table: string, rows: unknown[]) => Promise<BatchResult>;
  /** The pages show what came back. */
  done: () => Promise<{ ok: true }>;
};

type State =
  | { kind: "idle"; message: string | null; failed?: boolean }
  | { kind: "reading" }
  | { kind: "ready"; plan: RestorePlan }
  | { kind: "running"; plan: RestorePlan; sent: number };

/** A file larger than any account's whole export; reading it would only hang the page. */
const FILE_MAX = 200 * 1024 * 1024;
const button = "rounded-lg border px-3.5 py-2 font-medium pointer-coarse:min-h-11";
const quietButton = `${button} border-rule text-ink hover:bg-hover active:bg-press aria-disabled:cursor-default aria-disabled:text-ink-3`;
const mainButton = `${button} border-ink bg-ink text-paper hover:opacity-90 active:opacity-80`;

const rowsIn = (plan: RestorePlan) => plan.batches.reduce((n, b) => n + b.rows.length, 0);

/** Settings, Your data: puts an exported file back. It says what the file would add before anything is added. */
export function RestoreRow({ actions, className }: { actions: RestoreActions; className: string }) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const go = useRef<HTMLButtonElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const [state, setState] = useState<State>({ kind: "idle", message: null });
  const running = state.kind === "running";
  const busy = running || state.kind === "reading";

  useEffect(() => {
    if (!running) return;
    const ask = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", ask);
    return () => window.removeEventListener("beforeunload", ask);
  }, [running]);

  // The buttons take the place of the file picker's, so focus goes to them rather than to the page.
  const ready = state.kind === "ready";
  useEffect(() => {
    if (ready) go.current?.focus();
  }, [ready]);

  const stop = (message: string, failed = false) => {
    setState({ kind: "idle", message, failed });
    opener.current?.focus();
  };

  async function read(file: File) {
    setState({ kind: "reading" });
    if (file.size > FILE_MAX) return stop("This file is too large to be an Axiis export.", true);
    const text = await file.text().catch(() => null);
    if (text === null) return stop("The file could not be opened. Choose it again.", true);
    const held = await reach(actions.present());
    if (!held.ok) return stop(held.error, true);
    const file_ = readBackup(text, held.present.userId);
    if (!file_.ok) return stop(file_.error, true);
    let plan: RestorePlan;
    try {
      plan = planRestore(file_.backup, held.present, AREA_LIMIT);
    } catch {
      return stop("This file is damaged, so nothing was changed. Try another copy of it.", true);
    }
    if (addsNothing(plan)) return stop(planWords(plan));
    setState({ kind: "ready", plan });
  }

  async function restore(plan: RestorePlan) {
    setState({ kind: "running", plan, sent: 0 });
    const result = await runRestore(
      plan.batches,
      async (b) => {
        const answer = await reach(actions.batch(b.table, b.rows));
        // No answer is not a refusal: the same rows can go again once the connection is back.
        return !answer.ok && answer.error === UNREACHABLE ? { ...answer, wait: true } : answer;
      },
      { onRows: (sent) => setState({ kind: "running", plan, sent }) },
    );
    await reach(actions.done());
    if (result.ok) stop(doneWords(plan, result.refused));
    else stop(result.error, true);
  }

  return (
    <li id="restore" className={`${className} flex-wrap`}>
      <span className="grid min-w-0 flex-1 gap-0.5">
        <button
          ref={opener}
          type="button"
          aria-disabled={busy || undefined}
          aria-describedby={`${id}-hint`}
          onClick={() => !busy && input.current?.click()}
          className="justify-self-start text-left font-medium text-ink after:absolute after:inset-0 hover:underline hover:underline-offset-2 active:opacity-60 aria-disabled:cursor-default aria-disabled:no-underline"
        >
          Restore from a file
        </button>
        <span id={`${id}-hint`} className="text-[13px] text-ink-2">
          Puts back what is missing from an exported file. Nothing here is changed or removed.
        </span>
      </span>
      <input
        ref={input}
        type="file"
        accept="application/json,.json"
        aria-label="Exported file"
        tabIndex={-1}
        className="sr-only"
        onChange={(e) => {
          const file = e.target.files?.[0];
          // Cleared, so choosing the same file again is a change too.
          e.target.value = "";
          if (file) void read(file);
        }}
      />
      <div role={state.kind === "idle" && state.failed ? "alert" : "status"} className="relative basis-full text-[13px] text-ink empty:hidden">
        {state.kind === "idle" && state.message}
        {state.kind === "reading" && "Reading the file."}
        {state.kind === "ready" && planWords(state.plan)}
        {state.kind === "running" && waitWords(minutesFor(state.plan.batches))}
      </div>
      {state.kind === "ready" && (
        <div className="relative flex basis-full flex-wrap gap-2 pb-1.5">
          <button ref={go} type="button" onClick={() => void restore(state.plan)} className={mainButton}>
            Restore
          </button>
          <button type="button" onClick={() => stop("Nothing was changed.")} className={quietButton}>
            Cancel
          </button>
        </div>
      )}
      {state.kind === "running" && <ProgressLine share={state.sent / rowsIn(state.plan)} className="mb-2 basis-full" />}
    </li>
  );
}
