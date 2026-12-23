"use client";

import { EmptyState } from "@/components/empty-state";
import { GoalsIcon } from "@/components/shell/icons";
import Link from "next/link";
import { startTransition, useId, useRef, useState } from "react";
import { AreaLabel } from "@/components/area-mark";
import { Picker } from "@/components/picker";
import { Swatch } from "@/components/color-picker";
import { PageHeader } from "@/components/shell/page-header";
import { GuideButton, NO_TOPICS } from "@/features/palette/guide";
import type { ActionResult } from "@/features/today/commands";
import { reach } from "@/lib/reach";
import type { Area } from "@/domain/item";
import { GOAL_TITLE_MAX } from "@/domain/goal";
import { archiveGoalAction, createGoalAction } from "./actions";
import type { GoalResult } from "./commands";
import { GoalMark } from "./goal-mark";
import { goalHref, goalsSummary, progressWords, type GoalRow, type GoalsData } from "./model";

export type GoalsActions = {
  create: (input: { title: string; targetOn: string | null; areaId: string | null }) => Promise<GoalResult>;
  archive: (id: string, archived: boolean) => Promise<ActionResult>;
};

const serverActions: GoalsActions = { create: createGoalAction, archive: archiveGoalAction };

const field =
  "h-9 w-full rounded-[10px] border border-rule bg-sheet px-2.5 text-ink focus:border-field pointer-coarse:h-11";

/** Every goal, open first, each with a calm progress line. A goal opens to its own page. */
export function GoalsView({
  data,
  areas,
  actions = serverActions,
  openHref = goalHref,
}: {
  data: GoalsData;
  areas: Pick<Area, "id" | "name" | "color">[];
  /** Defaults to the server actions; the dev harness passes in-memory ones. */
  actions?: GoalsActions;
  openHref?: (id: string) => string;
}) {
  return (
    <div className="mx-auto w-full max-w-[880px] min-w-0 px-4 pt-0.5 pb-14 rail:px-9 rail:pt-8">
      <PageHeader heading={<h1 className="headline">Goals</h1>} controls={<GuideButton topics={NO_TOPICS} />}>
        {data.rows.length > 0 && <p className="page-summary">{goalsSummary(data)}</p>}
      </PageHeader>

      <NewGoal areas={areas} create={actions.create} />

      {data.rows.length > 0 ? (
        <ul className="surface mt-5 overflow-hidden px-3 py-1.5 [&_li:last-child]:border-b-0">
          {data.rows.map((row) => (
            <GoalRowView key={row.id} row={row} href={openHref(row.id)} />
          ))}
        </ul>
      ) : (
        <EmptyState icon={<GoalsIcon />}>
          A goal is something bigger than a task, like finishing a thesis. Name one above, then link tasks, checklists and notes to it from
          their details.
        </EmptyState>
      )}

      {data.archived.length > 0 && <ArchivedGoals rows={data.archived} archive={actions.archive} openHref={openHref} />}
    </div>
  );
}

function NewGoal({ areas, create }: { areas: Pick<Area, "id" | "name" | "color">[]; create: GoalsActions["create"] }) {
  const titleId = useId();
  const dateId = useId();
  const title = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState("");
  const [on, setOn] = useState("");
  const [areaId, setAreaId] = useState("");
  const [status, setStatus] = useState<{ text: string; error: boolean } | null>(null);
  const [saving, setSaving] = useState(false);
  // One quiet line until it is wanted; then the date, the area and Add. It stays open, so nothing closes under a tap.
  const [open, setOpen] = useState(false);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;
    if (!draft.trim()) {
      setStatus({ text: "Name the goal first.", error: true });
      title.current?.focus();
      return;
    }
    setSaving(true);
    setStatus(null);
    startTransition(async () => {
      const result = await reach(create({ title: draft, targetOn: on || null, areaId: areaId || null }));
      setSaving(false);
      if (result.ok) {
        const made = draft.trim();
        setDraft("");
        setOn("");
        setAreaId("");
        setStatus({ text: `${made} is added.`, error: false });
        title.current?.focus();
      } else setStatus({ text: result.error, error: true });
    });
  }

  return (
    <form onSubmit={submit} className="mt-4 grid max-w-[560px] gap-3" aria-label="Add a goal" onFocus={() => setOpen(true)}>
      <div className="grid gap-1">
        <label htmlFor={titleId} className="sr-only">
          New goal
        </label>
        <input
          ref={title}
          id={titleId}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          maxLength={GOAL_TITLE_MAX}
          placeholder="New goal, like finish the thesis"
          autoComplete="off"
          className="w-full rounded-xl border border-rule bg-sheet px-3.5 py-2.5 text-ink shadow-raise"
        />
      </div>
      <div hidden={!open} className="flex flex-wrap items-end gap-x-4 gap-y-3 max-rail:gap-x-2 motion-safe:animate-pop-in [&[hidden]]:hidden">
        <div className="grid gap-1 max-rail:min-w-32 max-rail:flex-1">
          <label htmlFor={dateId} className="text-[13px] font-medium text-ink-2">
            Aiming for <span className="font-normal text-ink-3">(optional)</span>
          </label>
          <input id={dateId} type="date" value={on} onChange={(e) => setOn(e.target.value)} className={`${field} tabular w-auto max-rail:w-full max-rail:min-w-0`} />
        </div>
        <Picker
          label="Area"
          value={areaId}
          options={[{ value: "", label: "No area", icon: <Swatch color={null} size={10} /> }, ...areas.map((a) => ({ value: a.id, label: a.name, icon: <Swatch color={a.color} size={10} /> }))]}
          onChange={setAreaId}
          look="field"
          className="h-9"
        />
        <button
          type="submit"
          disabled={saving}
          className="h-9 flex-none rounded-full bg-hover px-3 font-medium text-ink hover:bg-press active:bg-press disabled:opacity-60 pointer-coarse:h-11"
        >
          Add goal
        </button>
      </div>
      <p role="status" className={`min-h-5 text-[13px] ${status?.error ? "font-medium text-ink" : "text-ink-2"}`}>
        {status?.text}
      </p>
    </form>
  );
}

function GoalRowView({ row, href }: { row: GoalRow; href: string }) {
  const done = row.state === "completed";
  const quiet = "text-ink-3";
  return (
    <li className="grid grid-cols-[28px_minmax(0,1fr)] items-start gap-x-3 border-b border-rule-soft py-(--row-y)">
      <span className={`mt-1 grid place-items-center ${done ? quiet : "text-ink-2"}`}>
        <GoalMark progress={row.progress} />
      </span>
      <div className="min-w-0">
        <Link href={href} className={`tap-y inline-block rounded break-words hover:underline ${done ? `font-normal ${quiet}` : "font-medium text-ink"}`}>
          {row.title}
          {done && <span className="sr-only">, completed</span>}
        </Link>
        <p className={`mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs ${quiet}`}>
          <span className="tabular">{done ? `Completed · ${progressWords(row.progress)}` : progressWords(row.progress)}</span>
          {row.target && <span className="tabular">{row.target}</span>}
          {row.area && <AreaLabel name={row.area} color={row.areaColor} />}
        </p>
      </div>
    </li>
  );
}

/** Goals put away: folded shut at the foot of the page. Each can come back, links and all. */
function ArchivedGoals({ rows, archive, openHref }: { rows: GoalRow[]; archive: GoalsActions["archive"]; openHref: (id: string) => string }) {
  const headingId = useId();
  const [status, setStatus] = useState<string | null>(null);
  const [gone, setGone] = useState<string[]>([]);

  function bringBack(row: GoalRow) {
    setStatus(null);
    startTransition(async () => {
      const result = await reach(archive(row.id, false));
      if (result.ok) setGone((g) => [...g, row.id]);
      setStatus(result.ok ? `${row.title} is back in Goals.` : result.error);
    });
  }

  const shown = rows.filter((r) => !gone.includes(r.id));
  return (
    <section aria-labelledby={headingId} className="mt-8">
      <details className="group/archived">
        <summary className="flex w-fit cursor-pointer list-none items-center gap-2 rounded-md py-1 pr-2 text-[13px] font-medium text-ink-2 hover:text-ink pointer-coarse:min-h-11 [&::-webkit-details-marker]:hidden">
          <svg aria-hidden="true" viewBox="0 0 16 16" width={14} height={14} fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" className="transition-transform motion-reduce:transition-none group-open/archived:rotate-90">
            <path d="M6 4l4 4-4 4" />
          </svg>
          <span id={headingId}>
            Archived <span className="tabular text-ink-3">{shown.length}</span>
          </span>
        </summary>
        <p className="mt-1 max-w-[60ch] text-[13px] text-ink-2">Put away, not deleted. What was linked stays linked.</p>
        {shown.length > 0 && (
          <ul className="surface mt-2 overflow-hidden px-3 py-1 [&_li:last-child]:border-b-0">
            {shown.map((row) => (
              <li key={row.id} className="flex items-center gap-3 border-b border-rule-soft py-2">
                <div className="min-w-0 flex-1">
                  <Link href={openHref(row.id)} className="tap-y rounded break-words text-ink-2 hover:underline">
                    {row.title}
                  </Link>
                  <p className="mt-0.5 text-xs text-ink-3">{progressWords(row.progress)}</p>
                </div>
                <button
                  type="button"
                  onClick={() => bringBack(row)}
                  aria-label={`Restore ${row.title}`}
                  className="pill h-8 flex-none px-3 text-xs"
                >
                  Restore
                </button>
              </li>
            ))}
          </ul>
        )}
      </details>
      <p role="status" className="mt-2 min-h-5 text-[13px] text-ink-2">
        {status}
      </p>
    </section>
  );
}
