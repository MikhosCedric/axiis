"use client";

import { partHref } from "@/features/account/settings-part";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { startTransition, useEffect, useOptimistic, useRef, useState, type ReactNode } from "react";
import type { AreaId, ItemType } from "@/domain/item";
import type { ActionResult } from "@/features/today/commands";
import { Picker, type PickerAction } from "@/components/picker";
import { Swatch } from "@/components/color-picker";
import { nextAreaColor, type AreaColor } from "@/domain/area-color";
import { Glyph } from "@/features/today/glyph";
import { ConfirmDelete } from "./confirm-delete";
import { usePanelSwitch } from "./detail-aside";
import { GlyphCheckbox } from "./glyph-checkbox";
import { BackIcon, CloseIcon, DueIcon, EstimateIcon, InkIcon, LiftIcon, ManageIcon, PlusIcon, RepeatIcon, RestoreIcon, SkipIcon, StopIcon, TemplateIcon } from "./icons";
import { useTemplates } from "@/features/templates/context";
import { LinkedFrom } from "@/features/notes/linked-from";
import type { ConnectedRow } from "@/features/notes/model";
import { RepeatMark } from "@/features/today/repeat-mark";
import { InlineTitle } from "./inline-title";
import { LinkedNotes } from "./linked-notes";
import { AreaColorForm, NewAreaForm } from "./new-area";
import { useItemHref } from "./item-href";
import { useItemSelection } from "./use-item-selection";
import { planOptions, TYPE_CHOICES, type TypeChoice, type DetailActions, type DetailSubtask, type DetailView, type Scope, type SkippedDate } from "./model";
import { PlanRow } from "./plan-row";
import { startsRepeating } from "./repeat";
import { dayWords, planDate } from "@/features/inbox/model";
import { RepeatRows } from "./repeat-control";
import { addDays } from "@/lib/dates";
import { Row, rowButton } from "./rows";
import { durationWords } from "@/domain/estimate";
import { SkippedDates } from "./skipped-dates";
import { SessionsRow } from "@/features/sessions/sessions-row";
import { LatelySection } from "@/features/habits/lately-section";
import { Subtasks } from "./subtasks";
import { DateRow, TimeRow } from "./time-row";
import { formatDayIn, formatDayShort } from "@/features/today/format";
import { useClock } from "@/components/shell/clock-context";
import { formatMinutes } from "@/lib/clock";
import { TagField } from "@/features/tags/tag-field";
import { reach } from "@/lib/reach";
import { tellNews } from "@/components/news-bus";
import { backNews, deletedNews } from "@/features/actions/delete-news";
import { focusTarget } from "@/features/actions/context";

const TYPE_WORD: Record<ItemType, string> = { task: "Task", event: "Event", note: "Note", checklist: "Checklist" };
const EVENT_NEEDS_TIME = "An event needs a time. Add one under Time.";
const EVENT_NEEDS_DAY = "An event needs a day and a time. Plan it under When.";
/** A type's glyph, small, as the Month draws it: the shape says the type, never a colour. */
const typeMark = (t: ItemType) => (
  <span aria-hidden="true" className="flex-none">
    <Glyph type={t} state="planned" />
  </span>
);

/** The lengths the Estimate menu offers, in minutes; a length set otherwise (at capture) is offered as well. */
const ESTIMATES = [15, 30, 45, 60, 90, 120, 180, 240, 360, 480];

const iconButton = "grid size-8 pointer-coarse:size-11 place-items-center rounded-md text-ink-2 hover:bg-hover active:bg-press hover:text-ink";
const textButton = "-ml-2 inline-flex items-center gap-2 rounded-md px-2 py-1 font-medium text-ink-2 hover:bg-hover active:bg-press hover:text-ink";
/** A group of lines, set off from the one above by a hairline. */
const group = "border-t border-rule-soft pt-2";

/** A link to this page with no item, so it opens in a new tab too; a plain click closes the panel through history. */
function CloseDetails() {
  const itemHref = useItemHref();
  const { select } = useItemSelection();
  return (
    <Link
      href={itemHref(null)}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
        e.preventDefault();
        select(null);
      }}
      aria-label="Close details"
      title="Close (Esc)"
      aria-keyshortcuts="Escape"
      className={`ml-auto ${iconButton}`}
    >
      <CloseIcon />
    </Link>
  );
}

/** The item on its own page, which a link with target="_blank" opens in a new tab, and the desktop app in a second window. */
function OpenInWindow({ id }: { id: string }) {
  return (
    <a href={`/item/${id}`} target="_blank" rel="noopener" aria-label="Open in a new window" title="Open in a new window" className={`${iconButton} max-rail:hidden`}>
      <svg viewBox="0 0 16 16" width={14} height={14} fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M9 2.5h4.5V7M13.5 2.5 7.5 8.5M12 9.5v3a1 1 0 0 1-1 1h-7a1 1 0 0 1-1-1v-7a1 1 0 0 1 1-1h3" />
      </svg>
    </a>
  );
}

/** Shown when the URL names an item that was deleted or never existed. */
export function MissingItem() {
  const alone = usePathname().startsWith("/item/");
  return (
    <div className="flex items-center gap-3 text-ink-2">
      <p>
        That item is not here any more.
        {alone && (
          <>
            {" "}
            <Link href="/today" className="font-medium text-ink underline decoration-rule underline-offset-2 hover:decoration-ink">
              Back to Today
            </Link>
          </>
        )}
      </p>
      {!alone && <CloseDetails />}
    </div>
  );
}

/** The panel body: everything is drawn from `view`, and every write goes through `actions`. */
export function DetailSheet({
  view,
  actions,
  linkedNotes = [],
  backlinks = [],
  countdownRow,
  goalSlot = null,
}: {
  /** The countdown line (pin as a countdown), drawn by the server when this item can have one. */
  countdownRow?: ReactNode;
  view: DetailView;
  actions: DetailActions;
  /** Notes this item links to. Not shown for a note, which opens in its own editor. */
  linkedNotes?: ConnectedRow[];
  /** Live notes and items linking to this one: "Linked from". */
  backlinks?: ConnectedRow[];
  /** The Goal chip, drawn by the server where the account has goals; null leaves it out. */
  goalSlot?: ReactNode;
}) {
  const clock = useClock();
  const router = useRouter();
  const { item, nesting, repeat } = view;
  const itemHref = useItemHref();
  const { select, selectedParam } = useItemSelection();
  const switchTo = usePanelSwitch();
  // On its own page there is nothing to close and nowhere else to open it.
  const alone = usePathname().startsWith("/item/");
  const [done, setDone] = useOptimistic(item.done);
  const [areaId, setAreaId] = useOptimistic(item.areaId);
  const [type, setType] = useOptimistic(item.type);
  const [justDone, setJustDone] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  // Set once a change to Event lands, and cleared by the next write. What it
  // asks for is read from the view as it is now, since a plan saved alongside
  // may have given it a day since, and it outranks that plan's own message.
  const [needsTime, setNeedsTime] = useState(false);
  const [promoted, setPromoted] = useState(false);
  // Only an occurrence offers a choice; anything else is always its own target.
  const [scope, setScope] = useState<Scope>("one");
  const planTrigger = useRef<HTMLButtonElement>(null);
  const timeStart = useRef<HTMLInputElement>(null);
  // A due date row stays folded into "Add due date" until asked for; this is the item it was asked for on.
  const [dueFor, setDueFor] = useState<string | null>(null);
  const dueOpen = dueFor === item.id;
  // An area just made in the Area menu, named here until the page's own list has it.
  const [madeArea, setMadeArea] = useState<{ id: string; name: string; color: AreaColor | null } | null>(null);
  // Null until the account has the templates table (and in a harness), which hides Save as template.
  const templates = useTemplates();

  function write(save: () => Promise<ActionResult>, after?: () => void) {
    setStatus(null);
    setNeedsTime(false);
    startTransition(async () => {
      const result = await reach(save());
      if (result.ok) after?.();
      else setStatus(result.error);
    });
  }

  function markDone(next: boolean) {
    setJustDone(next);
    write(() => {
      setDone(next);
      return actions.setDone(item.id, next);
    });
  }

  function changeArea(value: string) {
    const next = value === "" ? null : (value as AreaId);
    write(() => {
      setAreaId(next);
      return actions.setArea(item.id, next, scope);
    });
  }

  function changeType(next: TypeChoice) {
    write(
      () => {
        setType(next);
        return actions.setType(item.id, next);
      },
      () => setNeedsTime(next === "event"),
    );
  }

  function restore(date: SkippedDate) {
    write(
      () => actions.restore(date.key),
      () => setStatus(`${date.on} is back.`),
    );
  }

  const close = () => select(null);

  /** Deletes it, or skips this one, closes the panel and says so in the undo note, with Undo, as a row's delete does. */
  function remove(scope: Scope | undefined, everyTime: boolean) {
    const { title } = item;
    // Deleting or skipping takes the item's row off the page with the panel, so focus would fall to the page itself.
    // The row's neighbour is found while the row is still drawn, and takes focus once the item has gone.
    const to = neighbourOf(item.id);
    write(async () => {
      const result = await actions.remove(item.id, scope);
      if (!result.ok) return result;
      const skipped = "skipped" in result ? result.skipped : null;
      const deleted = "deleted" in result ? result.deleted : [];
      const bring = skipped
        ? () => actions.restore(skipped)
        : deleted.length > 0 && actions.restoreItems
          ? () => actions.restoreItems!(deleted)
          : null;
      const undo =
        bring &&
        (() =>
          void reach(bring()).then((back) => tellNews(back.ok ? backNews(title, skipped !== null) : back.error)));
      tellNews(deletedNews(title, skipped !== null, everyTime), undo ?? undefined);
      return result;
    }, () => {
      if (to?.isConnected) to.focus();
      close();
    });
  }
  const subtaskCount = nesting.kind === "holds-subtasks" ? nesting.subtasks.length : 0;
  const word = TYPE_WORD[item.type].toLowerCase();
  const isSeries = repeat.kind === "series";
  const isOccurrence = repeat.kind === "occurrence";
  const skipped = isOccurrence ? repeat.skipped : null;
  // The series itself has no "This one": every change to it is to all of them.
  const seriesScope: Scope = isSeries ? "all" : scope;
  const plan = planOptions(view, scope);
  // An event is drawn by its time, so point at where one goes.
  const eventHint = !needsTime || view.time !== null ? null : plan.time ? EVENT_NEEDS_TIME : EVENT_NEEDS_DAY;
  const area = view.areas.find((a) => a.id === areaId) ?? null;
  const { addArea, setAreaColor } = actions;
  // After the areas: make one here (name and colour), recolour this one, or go to where they are managed.
  const areaActions: PickerAction[] = [
    ...(addArea
      ? [
          {
            id: "new",
            label: "New area…",
            icon: <PlusIcon />,
            panel: (done: () => void) => (
              <NewAreaForm
                suggested={nextAreaColor(view.areas.map((a) => a.color))}
                add={addArea}
                onCancel={done}
                onAdded={(id, name, color) => {
                  done();
                  setMadeArea({ id, name, color });
                  write(
                    () => {
                      setAreaId(id as AreaId);
                      return actions.setArea(item.id, id, scope);
                    },
                    () => setStatus(`${name} added, and this is in it.`),
                  );
                }}
              />
            ),
          },
        ]
      : []),
    ...(area && setAreaColor
      ? [
          {
            id: "colour",
            label: "Change colour",
            icon: <InkIcon />,
            panel: (done: () => void) => (
              <AreaColorForm name={area.name} color={area.color} save={(c) => setAreaColor(area.id, c)} onMessage={setStatus} onDone={done} />
            ),
          },
        ]
      : []),
    { id: "manage", label: "Manage areas", icon: <ManageIcon />, run: () => router.push(partHref("areas")) },
  ];
  const showDue = view.due.editable ? view.due.on !== null || dueOpen : view.due.on !== null;
  // A series or an occurrence for all of them is moved by its First day, so the day is not shown twice.
  const showDay = view.when !== null && !plan.firstDay;
  const estimate = view.estimate && actions.setEstimate ? view.estimate : null;
  const [estimateShown, setEstimateShown] = useOptimistic(view.estimate?.minutes ?? null);
  const hasSchedule =
    showDay || plan.time || plan.firstDay || showDue || (view.due.editable && !showDue) || repeat.kind !== "hidden" || estimate !== null || !!countdownRow;

  useEffect(() => {
    if (eventHint === null) return;
    (eventHint === EVENT_NEEDS_TIME ? timeStart : planTrigger).current?.focus();
  }, [eventHint]);

  const subtasks = (kind: "line" | "subtask", rows: DetailSubtask[]) => (
    <Subtasks
      kind={kind}
      parentId={item.id}
      parentDone={done}
      subtasks={rows}
      actions={actions}
      onMarkParentDone={() => markDone(true)}
      focusAdd={promoted}
    />
  );

  return (
    <div className="relative grid gap-3">
      <h2 className="sr-only">Details</h2>

      {(nesting.kind === "is-subtask" || !alone) && (
        <div className={`-mt-1 flex min-h-8 items-center gap-2 ${nesting.kind === "is-subtask" ? "" : "max-rail:absolute max-rail:top-3 max-rail:-right-2 max-rail:z-10 max-rail:mt-0"}`}>
          {nesting.kind === "is-subtask" &&
            (nesting.parent ? (
              <Link
                href={itemHref(nesting.parent.id)}
                onClick={(e) => {
                  // A plain click is an item switch like any other, so the panel shows it is busy until the parent arrives.
                  if (!switchTo || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0 || !nesting.parent) return;
                  e.preventDefault();
                  switchTo(nesting.parent.id);
                }}
                className="-ml-1.5 inline-flex min-w-0 items-center gap-1 rounded-md py-1 pr-2 pl-1 text-[13px] text-ink-2 hover:bg-hover active:bg-press hover:text-ink"
              >
                <BackIcon />
                <span className="truncate">Part of {nesting.parent.title}</span>
              </Link>
            ) : (
              <span className="text-[13px] text-ink-3">Part of an item that is gone</span>
            ))}
          {!alone && (
            <div className="ml-auto flex items-center">
              {selectedParam && <OpenInWindow id={selectedParam} />}
              <CloseDetails />
            </div>
          )}
        </div>
      )}

      {/* On a phone Close sits on the title's own line, so the sheet opens on its words. */}
      <div className={`flex items-start gap-1 ${alone || nesting.kind === "is-subtask" ? "" : "max-rail:pt-3 max-rail:pr-10"}`}>
        {item.type !== "note" && !isSeries && (
          <span className="-ml-2 pt-1 max-rail:-ml-0.5">
            <GlyphCheckbox type={type} done={done} justDone={justDone} label={`Done: ${item.title}`} onChange={markDone} />
          </span>
        )}
        <InlineTitle
          value={item.title}
          label="Title"
          onSave={(title) => actions.rename(item.id, title, scope)}
          onError={setStatus}
          className={`font-display text-[clamp(22px,2.4vw,26px)] leading-[1.2] font-medium tracking-[-0.01em] ${done ? "text-ink-3" : "text-ink"}`}
        />
      </div>

      {/* A checklist is opened to tick its lines, so they come first and its settings after. */}
      {nesting.kind === "holds-subtasks" && type === "checklist" && <div className="mb-1">{subtasks("line", nesting.subtasks)}</div>}

      {/* min-w-0: a long class or goal name truncates in its chip instead of widening the panel past its edge. */}
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        {view.retype ? (
          <Picker
            label="Type"
            value={type}
            title={isSeries || isOccurrence ? "The type belongs to every time it repeats." : undefined}
            options={TYPE_CHOICES.map((t) => ({ value: t, label: TYPE_WORD[t], icon: typeMark(t) }))}
            onChange={(v) => changeType(v as TypeChoice)}
          />
        ) : (
          <span className="inline-flex h-8 items-center rounded-full border border-rule-soft px-3 text-[13px] font-medium text-ink-2">
            <span className="sr-only">Type: </span>
            {TYPE_WORD[item.type]}
          </span>
        )}
        <Picker
          label="Area"
          value={areaId ?? ""}
          options={[
            { value: "", label: "No area", icon: <Swatch color={null} size={10} /> },
            ...view.areas.map((a) => ({ value: a.id, label: a.name, icon: <Swatch color={a.color} size={10} /> })),
          ]}
          fallback={
            madeArea && madeArea.id === areaId ? { value: madeArea.id, label: madeArea.name, icon: <Swatch color={madeArea.color} size={10} /> } : undefined
          }
          onChange={changeArea}
          actions={areaActions}
        />
        {goalSlot}
      </div>

      {isSeries && (
        <p className="flex items-center gap-2 text-[13px] text-ink-2">
          <RepeatMark className="text-ink-3" />
          Repeats. Each time is ticked done on its own day.
        </p>
      )}

      {isOccurrence && (
        <div className="grid gap-2">
          <p className="flex items-center gap-2 text-[13px] text-ink-2">
            <RepeatMark className="text-ink-3" />
            Repeats. This is the one for {repeat.on}{skipped && ", skipped"}.
          </p>
          <fieldset className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <legend className="float-left mr-1 text-[13px] text-ink-3">Changes apply to</legend>
            <span className="inline-flex rounded-md border border-rule p-0.5">
              {(["one", "all"] as const).map((s) => (
                <label
                  key={s}
                  className="cursor-pointer rounded px-2.5 py-1 text-[13px] text-ink-2 has-checked:bg-ink has-checked:font-medium has-checked:text-paper has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent"
                >
                  <input type="radio" name="scope" value={s} checked={scope === s} onChange={() => setScope(s)} className="sr-only" />
                  {s === "one" ? "This one" : "All of them"}
                </label>
              ))}
            </span>
          </fieldset>
        </div>
      )}

      {hasSchedule && (
        <div role="group" aria-label="When" className={group}>
          {showDay && view.when !== null && (
            <PlanRow
              label="Planned for"
              short={view.day === null ? "No day" : formatDayShort(view.day, view.today)}
              day={view.day}
              today={view.today}
              days={plan.days}
              unplan={plan.unplan}
              trigger={planTrigger}
              onPlan={(when) =>
                write(
                  () => actions.plan(item.id, when),
                  () => {
                    const on = dayWords(planDate(when, view.today), view.today);
                    setStatus(isOccurrence ? `This one moved to ${on}.` : `Planned for ${on}.`);
                  },
                )
              }
              onUnplan={() => write(() => actions.unplan(item.id), () => setStatus("It has no day now."))}
            />
          )}
          {plan.time && (
            <TimeRow
              time={view.time}
              startRef={timeStart}
              needed={eventHint === EVENT_NEEDS_TIME}
              save={(time) =>
                write(
                  () => actions.setTime(item.id, time, seriesScope),
                  () =>
                    setStatus(
                      seriesScope === "all" ? `All of them are at ${formatMinutes(time.start, clock)} now.` : `At ${formatMinutes(time.start, clock)} now.`,
                    ),
                )
              }
              clear={() =>
                write(
                  () => actions.clearTime(item.id, seriesScope),
                  () => setStatus(seriesScope === "all" ? "All of them are at any time of day now." : "At any time of day now."),
                )
              }
            />
          )}

          {plan.firstDay && (repeat.kind === "series" || repeat.kind === "occurrence") && (
            <DateRow
              label="First day"
              kind="day"
              on={repeat.firstOn}
              save={(on) =>
                write(
                  () => actions.setFirstDay(item.id, on),
                  () => setStatus(`It starts on ${formatDayIn(on, view.today)} now.`),
                )
              }
            />
          )}

          {repeat.kind === "unavailable" && (
            <Row icon={<RepeatIcon />}>
              <span className="text-ink-2">{repeat.reason}</span>
            </Row>
          )}
          {(repeat.kind === "off" || isSeries || isOccurrence) && (
            <RepeatRows
              repeat={repeat}
              startOn={view.day ?? view.today}
              save={(choice, show) =>
                write(
                  () => {
                    show();
                    return actions.setRepeat(item.id, choice);
                  },
                  repeat.kind === "off" ? () => setStatus(startsRepeating(choice, view.day, view.today)) : undefined,
                )
              }
            />
          )}

          {view.due.editable ? (
            showDue ? (
              <DateRow
                label="Due by"
                kind="due"
                on={view.due.on}
                autoFocus={dueOpen && view.due.on === null}
                picks={[
                  { label: "Today", on: view.today },
                  { label: "Tomorrow", on: addDays(view.today, 1) },
                  { label: "Next week", on: addDays(view.today, 7) },
                ]}
                save={(on) => write(() => actions.setDue(item.id, on), () => setStatus(`Due ${formatDayIn(on, view.today)}.`))}
                clear={{
                  label: "No due date",
                  run: () => write(() => actions.setDue(item.id, null), () => setStatus("No due date now.")),
                }}
              />
            ) : (
              <Row icon={<DueIcon />}>
                <button type="button" onClick={() => setDueFor(item.id)} className={`${rowButton} text-ink-3`}>
                  Add due date
                </button>
              </Row>
            )
          ) : (
            view.due.on && (
              <Row icon={<DueIcon />}>
                <span className="text-[13px] text-ink-2">Due by </span>
                <span className="tabular">{formatDayIn(view.due.on, view.today)}</span>
              </Row>
            )
          )}

          {estimate && (
            <Row icon={<EstimateIcon />}>
              <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span aria-hidden="true" className="text-[13px] text-ink-2">
                  Estimate
                </span>
                <Picker
                  label="Estimate"
                  look="chip"
                  value={estimateShown === null ? "" : String(estimateShown)}
                  options={[
                    { value: "", label: "None" },
                    ...[...new Set([...ESTIMATES, ...(estimateShown === null ? [] : [estimateShown])])]
                      .sort((a, b) => a - b)
                      .map((m) => ({ value: String(m), label: durationWords(m) })),
                  ]}
                  onChange={(v) => {
                    const next = v === "" ? null : Number(v);
                    write(
                      () => {
                        setEstimateShown(next);
                        return actions.setEstimate!(item.id, next, seriesScope);
                      },
                      () => setStatus(next === null ? "No estimate now." : `About ${durationWords(next)}.`),
                    );
                  }}
                />
              </span>
            </Row>
          )}

          {view.sessions && actions.sessions && view.due.on && (
            <SessionsRow
              id={item.id}
              title={item.title}
              due={view.due.on}
              today={view.today}
              estimate={view.estimate?.minutes ?? null}
              actions={actions.sessions}
              onStatus={setStatus}
            />
          )}

          {countdownRow}
        </div>
      )}

      {!isSeries && view.day !== null && view.due.on !== null && view.day > view.due.on && (
        <p className="text-[13px] text-ink-2">Planned after it is due.</p>
      )}
      <p role="status" className="text-[13px] text-ink-2 empty:hidden">
        {eventHint ?? status}
      </p>

      {view.lately && <LatelySection lately={view.lately} />}
      {isSeries && <SkippedDates skipped={repeat.skipped} restore={restore} />}
      {isOccurrence && <SkippedDates skipped={repeat.otherSkipped} restore={restore} other />}

      {nesting.kind === "holds-subtasks" && type !== "checklist" && <div className={group}>{subtasks("subtask", nesting.subtasks)}</div>}

      {nesting.kind === "is-subtask" && (
        <section className={`grid justify-items-start gap-1.5 ${group}`}>
          <p className="text-ink-2">Subtasks go one level deep, so this one cannot hold its own.</p>
          <button
            type="button"
            className={textButton}
            onClick={() =>
              write(
                () => actions.promote(item.id),
                () => {
                  setPromoted(true);
                  setStatus("Now a task of its own, in the Inbox.");
                },
              )
            }
          >
            <LiftIcon />
            Make it a task
          </button>
        </section>
      )}

      <div className={group}>
        <TagField
          itemId={item.id}
          tags={view.tags.on}
          known={view.tags.known}
          colors={view.tags.colors}
          series={isSeries || isOccurrence}
          add={actions.addTag}
          remove={actions.removeTag}
        />

        {item.type === "note" ? (
          <Link href={`/notes/${item.id}`} className={`${textButton} mt-1`}>
            Open the note
          </Link>
        ) : (
          <LinkedNotes itemId={view.notesFor} notes={linkedNotes} actions={actions} />
        )}
        <LinkedFrom rows={backlinks} look="panel" />
      </div>

      <div className={`flex flex-wrap items-center gap-x-3 gap-y-1 ${group}`}>
        {templates !== null && actions.saveTemplate && nesting.kind === "holds-subtasks" && (type === "checklist" || (type === "task" && subtaskCount > 0)) && (
          <button
            type="button"
            className={textButton}
            onClick={() => {
              setStatus(null);
              startTransition(async () => {
                const made = await reach(actions.saveTemplate!(item.id));
                setStatus(made.ok ? `“${made.name}” is saved as a template.` : made.error);
              });
            }}
          >
            <TemplateIcon />
            Save as template
          </button>
        )}
        {isOccurrence ? (
          <>
            {scope === "one" && skipped ? (
              <button type="button" className={textButton} onClick={() => restore(skipped)}>
                <RestoreIcon />
                Restore this one
              </button>
            ) : scope === "one" ? (
              <ConfirmDelete
                key="skip"
                label="Skip this one"
                prompt="Skip this one?"
                icon={<SkipIcon />}
                onConfirm={() => remove("one", false)}
              />
            ) : (
              <ConfirmDelete
                key="all"
                label="Delete all of them"
                prompt="Delete every time it repeats?"
                onConfirm={() => remove("all", true)}
              />
            )}
            <ConfirmDelete
              label="Stop repeating from here"
              prompt="Stop from this one on?"
              icon={<StopIcon />}
              onConfirm={() => write(() => actions.stopRepeating(item.id), close)}
            />
          </>
        ) : (
          <ConfirmDelete
            label={`Delete this ${word}`}
            shown="Delete"
            prompt={
              isSeries
                ? "Delete it and every time it repeats?"
                : subtaskCount > 0
                  ? `Delete this and its ${subtaskCount === 1 ? "subtask" : `${subtaskCount} subtasks`}?`
                  : "Delete?"
            }
            onConfirm={() => remove(undefined, isSeries)}
          />
        )}
      </div>
    </div>
  );
}

/** The row drawn after the one for `key` on the page (else the one before), outside the panel, as the element that takes focus. */
function neighbourOf(key: string): HTMLElement | null {
  const rows = [...document.querySelectorAll<HTMLElement>("[data-quick]")].filter((r) => !r.closest("aside"));
  const at = rows.findIndex((r) => r.dataset.quick === key);
  if (at === -1) return null;
  const other = (r: HTMLElement) => r.dataset.quick !== key;
  const next = rows.slice(at + 1).find(other) ?? rows.slice(0, at).reverse().find(other);
  return next ? focusTarget(next) : null;
}
