"use client";

import Link from "next/link";
import { startTransition, useId, useRef, useState, type ReactNode } from "react";
import { AreaLabel } from "@/components/area-mark";
import { BackLink } from "@/components/back-link";
import { useClock } from "@/components/shell/clock-context";
import { DetailAside } from "@/features/detail/detail-aside";
import { useItemSelection } from "@/features/detail/use-item-selection";
import { describe } from "@/features/timetable/timetable-view";
import { TIMETABLE_PATH } from "@/features/timetable/model";
import { setDoneAction } from "@/features/today/actions";
import type { ActionResult } from "@/features/today/commands";
import { DoneToggle, useDoneToggles, type SetDone } from "@/features/today/done-toggle";
import { DueMark } from "@/features/today/due-mark";
import { formatDayIn } from "@/features/today/format";
import { formatMinutes } from "@/lib/clock";
import { reach } from "@/lib/reach";
import { addClassStepAction, unlinkFromClassAction } from "./actions";
import type { ClassPage, StepResult } from "./commands";
import { courseworkSummary, type CourseworkRow } from "./model";

export type ClassPageActions = {
  unlink: (key: string) => Promise<ActionResult>;
  addStep: (classId: string, text: string) => Promise<StepResult>;
  setDone: SetDone;
};

const serverActions: ClassPageActions = { unlink: unlinkFromClassAction, addStep: addClassStepAction, setDone: setDoneAction };

const field =
  "h-9 w-full rounded-[10px] border border-rule-soft bg-transparent px-2.5 text-ink hover:border-rule focus:border-field focus:bg-sheet pointer-coarse:h-11";

/** One class: when it meets and where, when it meets next, the next piece of work to add, and its coursework. */
export function ClassPageView({ page, detail, actions = serverActions }: { page: ClassPage; detail?: ReactNode; actions?: ClassPageActions }) {
  const { cls, area, next, groups, areas, today } = page;
  const clock = useClock();
  const { selectedParam, selectedId, select } = useItemSelection();
  const ticks = useDoneToggles(actions.setDone);
  const [status, setStatus] = useState<string | null>(null);
  const [takenOut, setTakenOut] = useState<string[]>([]);
  const areaOf = new Map(areas.map((a) => [a.id, a]));

  function takeOut(row: CourseworkRow) {
    setStatus(null);
    startTransition(async () => {
      const result = await reach(actions.unlink(row.id));
      if (result.ok) setTakenOut((p) => [...p, row.id]);
      setStatus(result.ok ? `${row.title} is out of this class. It is still in your lists.` : result.error);
    });
  }

  // A tick moves a row between the groups at once; the page's own data catches up on refresh.
  const work = [...groups.open, ...groups.done].filter((r) => !takenOut.includes(r.id));
  const isDone = (r: CourseworkRow) => !r.repeats && ticks.isDone(r.id, r.status === "done");
  const open = work.filter((r) => !isDone(r));
  const done = work.filter(isDone);
  const notes = groups.notes.filter((r) => !takenOut.includes(r.id));
  const empty = open.length + done.length + notes.length === 0;

  return (
    <div className={selectedParam ? "min-[1180px]:grid min-[1180px]:grid-cols-[minmax(0,1fr)_328px]" : ""}>
      <div className="mx-auto w-full max-w-[880px] min-w-0 px-4 pt-0.5 pb-14 rail:px-9 rail:pt-8">
        <BackLink fallback={TIMETABLE_PATH} label="Timetable" />
        <header className="mt-3">
          <h1 className="headline break-words">{cls.name}</h1>
          <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-ink-2">
            <span className="tabular">{describe(cls, clock)}</span>
            {cls.room && <span>{cls.room}</span>}
            {area && <AreaLabel name={area.name} color={area.color} />}
          </p>
          <p className="mt-3 text-ink">
            {next ? (
              <>
                Next: <span className="tabular">{formatDayIn(next.on, today)}, {formatMinutes(next.minutes, clock)}</span>
              </>
            ) : (
              <span className="text-ink-2">No more sessions this term.</span>
            )}
          </p>
          <p className="mt-1 text-[13px] text-ink-2 tabular">{courseworkSummary({ open, done, notes })}</p>
        </header>

        <p role="status" className="mt-3 text-[13px] text-ink-2 empty:hidden">
          {status ?? ticks.status?.text}
        </p>

        <AddStep classId={cls.id} addStep={actions.addStep} onSaid={setStatus} />

        {empty ? (
          <p className="mt-6 max-w-[56ch] text-ink-2">
            Nothing is linked to {cls.name} yet. Add the next piece of work above, or open any task, checklist or note and choose this class in its details.
          </p>
        ) : (
          <>
            {renderGroup("Open", open)}
            {renderGroup("Done", done)}
            {renderGroup("Notes", notes)}
          </>
        )}
        <p className="mt-8 text-[13px] text-ink-2">
          <Link href={TIMETABLE_PATH} className="underline decoration-rule underline-offset-3 hover:text-ink">
            Change this class on the Timetable
          </Link>
        </p>
      </div>
      {selectedParam && <DetailAside pending={selectedId !== selectedParam}>{detail}</DetailAside>}
    </div>
  );

  function renderGroup(title: "Open" | "Done" | "Notes", rows: CourseworkRow[]) {
    if (rows.length === 0) return null;
    return (
      <section aria-label={title === "Notes" ? "Notes" : `${title} coursework`} className="mt-6">
        <h2 className="text-[13px] font-medium text-ink-2">
          {title} <span className="tabular text-ink-3">{rows.length}</span>
        </h2>
        <ul className="surface mt-2 overflow-hidden px-3 py-1.5 [&_li:last-child]:border-b-0">
          {rows.map((row) => {
            const finished = title === "Done";
            const note = title === "Notes";
            // The class's own area is named at the top of the page; a row says only when it differs.
            const rowArea = row.areaId === cls.areaId ? undefined : areaOf.get(row.areaId ?? "");
            const selected = selectedId === row.id;
            return (
              <li key={row.id} className={`grid grid-cols-[var(--tick)_minmax(0,1fr)_auto] items-start gap-x-3 border-b border-rule-soft py-(--row-y) ${selected ? "row-selected" : ""}`}>
                {note || row.repeats ? (
                  <span className="grid h-8 place-items-center text-ink-3" title={note ? "Note" : "Repeats"}>
                    <span className="sr-only">{note ? "Note" : "Repeats"}</span>
                    <svg aria-hidden="true" viewBox="0 0 16 16" width={14} height={14} fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
                      {note ? <path d="M4 2.5h5.5L12 5v8.5H4zM9.5 2.5V5H12M6 8h4M6 10.5h4" /> : <path d="M3 7a5 5 0 0 1 9-2M13 9a5 5 0 0 1-9 2M12 2v3h-3M4 14v-3h3" />}
                    </svg>
                  </span>
                ) : (
                  <span className="-my-1 grid place-items-center">
                    <DoneToggle type={row.type} title={row.title} done={finished} justDone={ticks.justDone === row.id} onToggle={() => ticks.toggle(row.id, row.title, !finished)} />
                  </span>
                )}
                <div className="min-w-0">
                  <button
                    type="button"
                    aria-pressed={selected}
                    onClick={() => select(row.id)}
                    className={`tap-y cursor-pointer rounded text-left break-words hover:underline ${finished ? "font-normal text-ink-3" : "font-medium text-ink"}`}
                  >
                    {row.title}
                    {finished && <span className="sr-only">, done</span>}
                  </button>
                  {(row.exam || (row.dueOn && !finished) || rowArea) && (
                    <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-ink-3">
                      {row.exam && <span className="rounded-full border border-rule px-1.5 font-medium text-ink-2">Exam</span>}
                      {row.dueOn && !finished && <DueMark dueOn={row.dueOn} today={today} />}
                      {rowArea && <AreaLabel name={rowArea.name} color={rowArea.color} />}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => takeOut(row)}
                  aria-label={`Take out ${row.title}`}
                  title="Take out of this class"
                  className="-my-1 grid size-8 place-items-center rounded-full text-ink-3 hover:bg-hover hover:text-ink active:bg-press pointer-coarse:-my-2.5 pointer-coarse:size-11"
                >
                  <svg aria-hidden="true" viewBox="0 0 16 16" width={14} height={14} fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round">
                    <path d="M4 4l8 8M12 4l-8 8" />
                  </svg>
                </button>
              </li>
            );
          })}
        </ul>
      </section>
    );
  }
}

function AddStep({ classId, addStep, onSaid }: { classId: string; addStep: ClassPageActions["addStep"]; onSaid: (text: string | null) => void }) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;
    if (!draft.trim()) {
      onSaid("Write the work first.");
      input.current?.focus();
      return;
    }
    setSaving(true);
    onSaid(null);
    startTransition(async () => {
      const result = await reach(addStep(classId, draft));
      setSaving(false);
      if (result.ok) {
        setDraft("");
        onSaid(`${result.title} is added to this class.`);
        input.current?.focus();
      } else onSaid(result.error);
    });
  }

  return (
    <form onSubmit={submit} className="mt-5 grid gap-1" aria-label="Add coursework">
      <label htmlFor={id} className="text-[13px] font-medium text-ink-2">
        Next step
      </label>
      <span className="flex items-center gap-2">
        <input
          ref={input}
          id={id}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Such as Problem set 3 friday"
          autoComplete="off"
          className={field}
        />
        <button type="submit" disabled={saving} className="h-9 flex-none rounded-full bg-hover px-3 font-medium text-ink hover:bg-press active:bg-press disabled:opacity-60 pointer-coarse:h-11">
          Add
        </button>
      </span>
    </form>
  );
}
