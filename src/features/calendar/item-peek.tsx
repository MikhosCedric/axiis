"use client";

import { startTransition, useOptimistic, useState } from "react";
import { Swatch } from "@/components/color-picker";
import { Floating } from "@/components/floating";
import { Picker, type PickerAction } from "@/components/picker";
import { useClock } from "@/components/shell/clock-context";
import { nextAreaColor } from "@/domain/area-color";
import type { Quick } from "@/features/actions/context";
import { copyAsText } from "@/features/actions/copy";
import type { QuickItem } from "@/features/actions/model";
import { InlineTitle } from "@/features/detail/inline-title";
import { Row } from "@/features/detail/rows";
import { TYPE_CHOICES, type Scope, type TypeChoice } from "@/features/detail/model";
import { NewAreaForm } from "@/features/detail/new-area";
import { DateRow, TimeRow } from "@/features/detail/time-row";
import { dayWords, planDate, quickPlans, type PlanFor } from "@/features/inbox/model";
import type { ActionResult } from "@/features/today/commands";
import { DueMark } from "@/features/today/due-mark";
import { Glyph } from "@/features/today/glyph";
import { RepeatMark } from "@/features/today/repeat-mark";
import { formatMinutes } from "@/lib/clock";
import type { LocalDate } from "@/domain/item";
import type { Box } from "@/lib/placement";
import { reach } from "@/lib/reach";
import { peekOptions, peekWhen } from "./peek-model";

const TYPE_WORD: Record<QuickItem["type"], string> = { task: "Task", event: "Event", checklist: "Checklist", note: "Note" };
const quiet = "press h-8 rounded-md border border-rule px-2.5 text-[13px] font-medium text-ink hover:bg-hover active:bg-press pointer-coarse:h-11";
const chip =
  "press h-8 rounded-full border border-rule px-2.5 text-[13px] font-medium text-ink hover:bg-hover active:bg-press aria-pressed:border-ink pointer-coarse:h-11";
/** A part of the popup, set off by a rule; its lines are `Row`s, so every control starts at one left edge. */
const section = "grid gap-2 border-t border-rule-soft pt-2.5";

export type ItemPeekProps = {
  quick: Quick;
  item: QuickItem;
  dueOn: LocalDate | null;
  at: Box;
  onClosed: (refocus: boolean) => void;
  /** The detail panel, for everything the popup does not do. */
  onOpen: () => void;
  /** The view's own tick, which keeps its optimistic state and news. */
  onToggleDone?: () => void;
  /** Where the block is drawn, for focus to leave from when it is deleted. */
  row: () => HTMLElement | null;
  /** For an Inbox item: put it on the day the view is about. */
  plan?: { label: string; run: () => void };
};

/**
 * A block in brief, over the calendar, with what is done to it most: its title, day and time, area and
 * type, done, duplicate, copy and delete. Every write is a quick action, the same one a row's menu makes,
 * and a repeating item follows the panel's "this one or all of them".
 */
export default function ItemPeek({ quick, item, dueOn, at, onClosed, onOpen, onToggleDone, row, plan }: ItemPeekProps) {
  const clock = useClock();
  const { actions, today } = quick;
  const [scope, setScope] = useState<Scope>("one");
  const [areaId, setAreaId] = useOptimistic(item.areaId);
  const [type, setType] = useOptimistic(item.type);
  const [done, setDone] = useOptimistic(item.done);
  const [madeArea, setMadeArea] = useState<{ id: string; name: string } | null>(null);
  const title = quick.patched(item.key)?.title ?? item.title;
  const options = peekOptions({ ...item, type }, scope);
  const repeating = item.series !== "none";
  // Undefined for something that does not repeat, which is its own target.
  const which = options.scoped ? scope : undefined;
  const area = quick.areas.find((a) => a.id === areaId) ?? null;
  const next = quickPlans(today)[2].when;

  /** Saves, draws `optimistic` at once, and says how it went. */
  function write(save: () => Promise<ActionResult>, news?: string, optimistic?: () => void, undo?: () => void) {
    startTransition(async () => {
      optimistic?.();
      const result = await reach(save());
      if (!result.ok) quick.tell(result.error);
      else if (news) quick.tell(news, undo);
    });
  }

  function toggleDone() {
    const to = !done;
    if (onToggleDone) {
      startTransition(async () => setDone(to));
      onToggleDone();
    } else write(() => actions.setDone(item.key, to), to ? `${title} is done.` : `${title} is open again.`, () => setDone(to));
  }

  function move(when: PlanFor) {
    const on = planDate(when, today);
    if (on === item.day) return;
    const back = item.day;
    const undo = repeating ? undefined : () => write(() => (back ? actions.plan(item.key, back) : actions.unplan(item.key)), `${title} is back where it was.`);
    write(() => actions.plan(item.key, when), `${title} is planned for ${dayWords(on, today)}.`, undefined, undo);
  }

  function toInbox() {
    const back = item.day;
    write(
      () => actions.unplan(item.key),
      `${title} is in the Inbox.`,
      undefined,
      back ? () => write(() => actions.plan(item.key, back), `${title} is back on its day.`) : undefined,
    );
  }

  function remove() {
    const from = row();
    from?.focus();
    onClosed(false);
    quick.remove(item, options.scoped && scope === "all" ? "all" : "one", from);
  }

  const areaActions: PickerAction[] = actions.addArea
    ? [
        {
          id: "new",
          label: "New area…",
          panel: (finish: () => void) => (
            <NewAreaForm
              suggested={nextAreaColor(quick.areas.map((a) => a.color))}
              add={actions.addArea!}
              onCancel={finish}
              onAdded={(id, name) => {
                finish();
                setMadeArea({ id, name });
                write(() => actions.setArea(item.key, id, which), `${name} added, and ${title} is in it.`, () => setAreaId(id));
              }}
            />
          ),
        },
      ]
    : [];

  return (
    <Floating
      at={at}
      label={title}
      onClosed={onClosed}
      beside
      pinned
      sheet
      className="max-h-[calc(100dvh-32px)] w-[min(22rem,calc(100vw-2rem))] overflow-y-auto p-3.5 max-rail:top-auto! max-rail:bottom-0! max-rail:left-0! max-rail:max-h-[85dvh] max-rail:w-full max-rail:rounded-b-none max-rail:pb-[calc(0.875rem+env(safe-area-inset-bottom))]"
    >
      <div aria-hidden="true" className="mx-auto -mt-1.5 mb-2 h-1 w-9 rounded-full bg-rule rail:hidden" />
      {/* One grid throughout: the 16px icon column of `Row`, then everything else from the same left edge. */}
      <div data-peek className="grid gap-2.5">
        <Row icon={<Swatch color={area?.color ?? null} size={12} />}>
          {/* The field's own inset is taken back, so the title's words start on the column's edge. */}
          <div className="-mx-[7px]">
            <InlineTitle
              value={title}
              label="Title"
              onSave={(text) => actions.rename(item.key, text, which)}
              onError={(message) => message && quick.tell(message)}
              className="font-display text-lg leading-snug font-medium text-ink [overflow-wrap:anywhere]"
            />
          </div>
          <p data-peek-when className="text-[13px] text-ink-2 tabular">
            {peekWhen(item, clock)}
          </p>
          {(repeating || (!done && dueOn)) && (
            <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-ink-2">
              {repeating && (
                <span className="inline-flex items-center gap-1">
                  <RepeatMark /> Repeats
                </span>
              )}
              {!done && dueOn && <DueMark dueOn={dueOn} today={today} />}
            </p>
          )}
        </Row>

        {options.done && (
          // The line form says the state, and the words say what a press does.
          <Row
            icon={
              // Drawn at the size of the icons and scaled, so the whole line form shows, not just its head.
              <span className="block w-4">
                <Glyph type={type} state={done ? "done" : "planned"} className="!w-[30px] origin-left scale-[0.55]" />
              </span>
            }
          >
            <div className="flex items-center gap-2.5">
              <button type="button" data-autofocus className={quiet} onClick={toggleDone}>
                {done ? "Mark not done" : "Mark done"}
              </button>
              <span className="text-[13px] text-ink-2">{done ? "Done" : "Not done"}</span>
            </div>
          </Row>
        )}

        {options.scoped && (
          <Row icon={null}>
            <fieldset className="grid justify-items-start gap-1">
              <legend className="mb-1 text-[13px] text-ink-2">Changes apply to</legend>
              <span className="inline-flex rounded-md border border-rule p-0.5">
                {(["one", "all"] as const).map((s) => (
                  <label
                    key={s}
                    className="cursor-pointer rounded px-2.5 py-1 text-[13px] text-ink-2 has-checked:bg-ink has-checked:font-medium has-checked:text-paper has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent pointer-coarse:py-3"
                  >
                    <input type="radio" name="peek-scope" checked={scope === s} onChange={() => setScope(s)} className="sr-only" />
                    {s === "one" ? "This one" : "All of them"}
                  </label>
                ))}
              </span>
            </fieldset>
          </Row>
        )}

        <div role="group" aria-label="When" className={section}>
          {plan && (
            <Row icon={null}>
              <button type="button" className={chip} onClick={plan.run}>
                {plan.label}
              </button>
            </Row>
          )}
          {options.date && (
            <DateRow
              key={item.day ?? "none"}
              label="Date"
              kind="day"
              on={item.day}
              picks={[
                { label: "Tomorrow", on: planDate("tomorrow", today) },
                { label: "Next week", on: next as LocalDate },
              ]}
              save={move}
              stacked={{
                chip,
                after: options.inbox && (
                  <button type="button" className={chip} onClick={toInbox}>
                    Move to Inbox
                  </button>
                ),
              }}
            />
          )}
          {options.dateNote && (
            <Row icon={null}>
              <p className="text-[13px] text-ink-2">{options.dateNote}</p>
            </Row>
          )}
          {options.time && (
            <TimeRow
              key={`${scope}-${item.day}`}
              stacked
              time={item.time}
              save={(time) => write(() => actions.setTime(item.key, time, which), `${title} is at ${formatMinutes(time.start, clock)} now.`)}
              clear={() => write(() => actions.clearTime(item.key, which), `${title} is at any time of day now.`)}
            />
          )}
        </div>

        <div className={section}>
          <Row icon={null}>
            <div className="flex flex-wrap items-center gap-2">
              {options.type && (
                <Picker
                  label="Type"
                  value={type}
                  options={TYPE_CHOICES.map((t) => ({ value: t, label: TYPE_WORD[t] }))}
                  onChange={(v) => write(() => actions.setType(item.key, v as TypeChoice), `${title} is ${v === "event" ? "an" : "a"} ${v} now.`, () => setType(v as TypeChoice))}
                />
              )}
              <Picker
                label="Area"
                value={areaId ?? ""}
                options={[
                  { value: "", label: "No area", icon: <Swatch color={null} size={10} /> },
                  ...quick.areas.map((a) => ({ value: a.id, label: a.name, icon: <Swatch color={a.color} size={10} /> })),
                ]}
                fallback={madeArea && madeArea.id === areaId ? { value: madeArea.id, label: madeArea.name } : undefined}
                onChange={(v) => write(() => actions.setArea(item.key, v || null, which), undefined, () => setAreaId(v || null))}
                actions={areaActions}
              />
              {options.type && repeating && <p className="basis-full text-[13px] text-ink-2">The type belongs to every time it repeats.</p>}
            </div>
          </Row>
        </div>

        <div className={section}>
          <Row icon={null}>
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" className={quiet} onClick={() => write(() => actions.duplicate(item.key), `${title} is copied.`)}>
                Duplicate
              </button>
              {actions.copyText && (
                <button type="button" className={quiet} onClick={() => void copyAsText(quick, [item.key], title)}>
                  Copy as text
                </button>
              )}
              <button type="button" className={quiet} onClick={remove}>
                {options.scoped && scope === "all" ? "Delete every time" : options.scoped ? "Skip this one" : "Delete"}
              </button>
              <button type="button" data-autofocus={options.done ? undefined : ""} className={`${quiet} border-ink!`} onClick={onOpen}>
                Open details
              </button>
            </div>
          </Row>
        </div>
      </div>
    </Floating>
  );
}
