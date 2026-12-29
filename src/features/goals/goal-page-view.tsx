"use client";

import { useRouter } from "next/navigation";
import { startTransition, useId, useRef, useState, type ReactNode } from "react";
import { AreaLabel } from "@/components/area-mark";
import { BackLink } from "@/components/back-link";
import { tellNews } from "@/components/news-bus";
import { Swatch } from "@/components/color-picker";
import { Picker } from "@/components/picker";
import { ProgressLine } from "@/components/progress-line";
import { CrossIcon, TakeOutButton } from "@/components/take-out-button";
import { GOAL_TITLE_MAX, type GoalItem } from "@/domain/goal";
import { ConfirmDelete } from "@/features/detail/confirm-delete";
import { DetailAside } from "@/features/detail/detail-aside";
import { InlineTitle } from "@/features/detail/inline-title";
import { useItemSelection } from "@/features/detail/use-item-selection";
import { setDoneAction } from "@/features/today/actions";
import type { ActionResult } from "@/features/today/commands";
import { DoneToggle, useDoneToggles, type SetDone } from "@/features/today/done-toggle";
import { reach } from "@/lib/reach";
import { addStepAction, archiveGoalAction, completeGoalAction, deleteGoalAction, restoreGoalAction, unlinkFromGoalAction, updateGoalAction } from "./actions";
import type { DeletedGoal, DeleteGoalResult, GoalPage, GoalResult, StepResult } from "./commands";
import { GoalMark } from "./goal-mark";
import { GOALS_PATH, progressShare, progressWords } from "./model";

export type GoalPageActions = {
  update: (id: string, patch: { title?: string; targetOn?: string | null; areaId?: string | null }) => Promise<ActionResult>;
  complete: (id: string, completed: boolean) => Promise<ActionResult>;
  archive: (id: string, archived: boolean) => Promise<ActionResult>;
  unlink: (keys: string[]) => Promise<ActionResult>;
  addStep: (goalId: string, text: string) => Promise<StepResult>;
  setDone: SetDone;
  remove: (id: string) => Promise<DeleteGoalResult>;
  restore: (deleted: DeletedGoal) => Promise<GoalResult>;
};

const serverActions: GoalPageActions = {
  update: updateGoalAction,
  complete: completeGoalAction,
  archive: archiveGoalAction,
  unlink: unlinkFromGoalAction,
  addStep: addStepAction,
  setDone: setDoneAction,
  remove: deleteGoalAction,
  restore: restoreGoalAction,
};

const field =
  "h-9 w-full rounded-[10px] border border-rule-soft bg-transparent px-2.5 text-ink hover:border-rule focus:border-field focus:bg-sheet pointer-coarse:h-11";
const textButton = "inline-flex items-center rounded-md px-2.5 py-1 text-[13px] font-medium text-ink-2 hover:bg-hover active:bg-press hover:text-ink pointer-coarse:min-h-11";

/** One goal: its progress, its target and area, the next step to add, and its items open then done. */
export function GoalPageView({
  page,
  detail,
  actions = serverActions,
  backHref = GOALS_PATH,
}: {
  page: GoalPage;
  detail?: ReactNode;
  actions?: GoalPageActions;
  backHref?: string;
}) {
  const { goal, groups, areas } = page;
  const { selectedParam, selectedId, select } = useItemSelection();
  const ticks = useDoneToggles(actions.setDone);
  const [status, setStatus] = useState<string | null>(null);
  const [pendingUnlink, setPendingUnlink] = useState<string[]>([]);
  const areaOf = new Map(areas.map((a) => [a.id as string, a]));
  const completed = goal.state === "completed";
  const archived = goal.state === "archived";
  const dateId = useId();
  const router = useRouter();

  function run(op: () => Promise<ActionResult>, said: string) {
    setStatus(null);
    startTransition(async () => {
      const result = await reach(op());
      setStatus(result.ok ? said : result.error);
    });
  }

  // The goal goes and its items stay; the note that says so, with Undo, is the rows' own, so it lasts on the way back to Goals.
  function remove() {
    setStatus(null);
    startTransition(async () => {
      const result = await reach(actions.remove(goal.id));
      if (!result.ok) return setStatus(result.error);
      const { deleted } = result;
      const undo = () =>
        void reach(actions.restore(deleted)).then((back) => {
          const said = back.ok ? `${deleted.title} is back.` : back.error;
          if (!tellNews(said)) setStatus(said);
        });
      const said = `${deleted.title} is deleted. Its items stay in your lists.`;
      if (!tellNews(said, undo)) setStatus(said);
      // The action does not refresh (this page would redraw as "not here" first); Goals, and the shell's list of
      // goals for Add to goal, are drawn fresh once there.
      router.push(backHref);
      router.refresh();
    });
  }

  function takeOut(item: GoalItem) {
    setStatus(null);
    startTransition(async () => {
      const result = await reach(actions.unlink([item.id]));
      if (result.ok) setPendingUnlink((p) => [...p, item.id]);
      setStatus(result.ok ? `${item.title} is out of this goal. It is still in your lists.` : result.error);
    });
  }

  // A tick moves an item between the groups at once; the page's own data catches up on refresh.
  const linked = [...groups.open, ...groups.done].filter((i) => !pendingUnlink.includes(i.id));
  const isDone = (i: GoalItem) => !i.repeats && ticks.isDone(i.id, i.status === "done");
  const open = linked.filter((i) => !isDone(i));
  const done = linked.filter(isDone);

  return (
    <div className={selectedParam ? "min-[1180px]:grid min-[1180px]:grid-cols-[minmax(0,1fr)_328px]" : ""}>
      <div className="mx-auto w-full max-w-[880px] min-w-0 px-4 pt-0.5 pb-14 rail:px-9 rail:pt-8">
        <BackLink fallback={backHref} label="Goals" />
        <header className="mt-3 grid gap-3">
          <div className="flex items-start gap-3">
            <span className="mt-2 text-ink-2">
              <GoalMark progress={goal.progress} size={24} />
            </span>
            <div className="min-w-0 flex-1">
              <InlineTitle
                value={goal.title}
                label="Goal name"
                onSave={(title) => (title.length > GOAL_TITLE_MAX ? Promise.resolve({ ok: false as const, error: `A goal name can be up to ${GOAL_TITLE_MAX} characters.` }) : actions.update(goal.id, { title }))}
                onError={setStatus}
                className="headline"
              />
              <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 px-1.5 text-[13px] text-ink-2">
                <span className="tabular">{progressWords(goal.progress)}</span>
                {completed && <span>Completed</span>}
                {archived && <span>Archived</span>}
                {goal.area && <AreaLabel name={goal.area} color={goal.areaColor} />}
              </p>
              <div className="mt-2 px-1.5 text-ink-2">
                <ProgressLine share={progressShare(goal.progress)} className="w-40" />
              </div>
            </div>
          </div>

          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-2">
            <div className="flex items-center gap-2">
              <label htmlFor={dateId} className="flex-none text-[13px] text-ink-2">
                Aiming for
              </label>
              <span className="relative flex items-center">
                <input
                  id={dateId}
                  type="date"
                  value={goal.targetOn ?? ""}
                  onChange={(e) => run(() => actions.update(goal.id, { targetOn: e.target.value || null }), e.target.value ? "Date saved." : "Date cleared.")}
                  className={`${field} tabular w-auto`}
                />
                {goal.targetOn && (
                  <button
                    type="button"
                    aria-label="Clear the date"
                    title="Clear the date"
                    className="grid size-8 place-items-center rounded-full text-ink-3 hover:bg-hover hover:text-ink active:bg-press pointer-coarse:size-11"
                    onClick={() => run(() => actions.update(goal.id, { targetOn: null }), "Date cleared.")}
                  >
                    <CrossIcon />
                  </button>
                )}
              </span>
            </div>
            <Picker
              label="Area"
              value={goal.areaId ?? ""}
              options={[{ value: "", label: "No area", icon: <Swatch color={null} size={10} /> }, ...areas.map((a) => ({ value: a.id, label: a.name, icon: <Swatch color={a.color} size={10} /> }))]}
              onChange={(v) => run(() => actions.update(goal.id, { areaId: v || null }), "Area saved.")}
              look="field"
              className="h-9"
            />
            {!archived && (
              <button
                type="button"
                className="pill h-9 px-3.5"
                onClick={() => run(() => actions.complete(goal.id, !completed), completed ? "Open again." : "Marked completed. Its items stay as they are.")}
              >
                {completed ? "Open again" : "Mark completed"}
              </button>
            )}
          </div>
        </header>

        <p role="status" className="mt-3 text-[13px] text-ink-2 empty:hidden">
          {status ?? ticks.status?.text}
        </p>

        {!archived && <AddStep goalId={goal.id} addStep={actions.addStep} onSaid={setStatus} />}

        {open.length === 0 && done.length === 0 ? (
          <p className="mt-6 max-w-[56ch] text-ink-2">
            Nothing is linked yet. Add the next step above, or open any task, checklist or note and choose this goal in its details.
          </p>
        ) : (
          <>
            {renderGroup("Open", open)}
            {renderGroup("Done", done)}
          </>
        )}

        {/* Kept apart at the foot, away from the everyday controls, so it is found when wanted and not hit by chance. */}
        <div className="mt-12 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-rule-soft pt-4">
          <button
            type="button"
            className={textButton}
            onClick={() => run(() => actions.archive(goal.id, !archived), archived ? "Restored to Goals." : "Archived. You can restore it from the foot of Goals.")}
          >
            {archived ? "Restore" : "Archive"}
          </button>
          <ConfirmDelete label="Delete goal" prompt="Delete this goal? Its items stay in your lists; only the goal goes." onConfirm={remove} />
        </div>
      </div>
      {selectedParam && <DetailAside pending={selectedId !== selectedParam}>{detail}</DetailAside>}
    </div>
  );

  function renderGroup(title: "Open" | "Done", items: GoalItem[]) {
    if (items.length === 0) return null;
    return (
      <section aria-label={`${title} items`} className="mt-6">
        <h2 className="font-display text-lg leading-[1.25] font-medium text-ink">
          {title} <span className="tabular text-base text-ink-3">{items.length}</span>
        </h2>
        <ul className="surface mt-2 overflow-hidden px-3 py-1.5 [&_li:last-child]:border-b-0">
          {items.map((item) => {
            const isDone = title === "Done";
            const area = areaOf.get(item.areaId ?? "");
            const selected = selectedId === item.id;
            return (
              <li key={item.id} className={`grid grid-cols-[var(--tick)_minmax(0,1fr)_auto] items-start gap-x-3 border-b border-rule-soft py-(--row-y) ${selected ? "row-selected" : ""}`}>
                {item.repeats ? (
                  <span className="grid h-8 place-items-center text-ink-3" title="Repeats">
                    <span className="sr-only">Repeats</span>
                    <svg aria-hidden="true" viewBox="0 0 16 16" width={14} height={14} fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
                      <path d="M3 7a5 5 0 0 1 9-2M13 9a5 5 0 0 1-9 2M12 2v3h-3M4 14v-3h3" />
                    </svg>
                  </span>
                ) : (
                  <span className="-my-1 grid place-items-center">
                    <DoneToggle type={item.type} title={item.title} done={isDone} justDone={ticks.justDone === item.id} onToggle={() => ticks.toggle(item.id, item.title, !isDone)} />
                  </span>
                )}
                <div className="min-w-0">
                  <button
                    type="button"
                    aria-pressed={selected}
                    onClick={() => select(item.id)}
                    className={`tap-y cursor-pointer rounded text-left break-words hover:underline ${isDone ? "font-normal text-ink-3" : "font-medium text-ink"}`}
                  >
                    {item.title}
                    {isDone && <span className="sr-only">, done</span>}
                  </button>
                  {area && (
                    <p className="mt-1 text-xs text-ink-3">
                      <AreaLabel name={area.name} color={area.color} />
                    </p>
                  )}
                </div>
                <TakeOutButton title={item.title} from="goal" onClick={() => takeOut(item)} />
              </li>
            );
          })}
        </ul>
      </section>
    );
  }
}

function AddStep({ goalId, addStep, onSaid }: { goalId: string; addStep: GoalPageActions["addStep"]; onSaid: (text: string | null) => void }) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;
    if (!draft.trim()) {
      onSaid("Write the step first.");
      input.current?.focus();
      return;
    }
    setSaving(true);
    onSaid(null);
    startTransition(async () => {
      const result = await reach(addStep(goalId, draft));
      setSaving(false);
      if (result.ok) {
        setDraft("");
        onSaid(`${result.title} is added to this goal.`);
        input.current?.focus();
      } else onSaid(result.error);
    });
  }

  return (
    <form onSubmit={submit} className="mt-5 grid gap-1" aria-label="Add a step">
      <label htmlFor={id} className="sr-only">
        Next step
      </label>
      <span className="flex items-center gap-2">
        <input
          ref={input}
          id={id}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Next step, such as Draft chapter 2"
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
