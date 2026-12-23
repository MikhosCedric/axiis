"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import { AreaMark } from "@/components/area-mark";
import { Floating } from "@/components/floating";
import { useClock } from "@/components/shell/clock-context";
import type { TagColors, TagName } from "@/domain/tag";
import {
  dayWords,
  planDate,
  quickPlans,
  type PlanFor,
} from "@/features/inbox/model";
import { DEFAULT_MINUTES } from "@/features/score/drop";
import { TagField } from "@/features/tags/tag-field";
import { TITLE_MAX } from "@/features/today/model";
import { formatMinutes, parseClock } from "@/lib/clock";
import { reach } from "@/lib/reach";
import { FIRST_DATE, LAST_DATE, parseLocalDate } from "@/lib/dates";
import { QuickIcon } from "./icons";
import type { QuickIconName } from "./icon-sprite";
import type { LocalDate } from "@/domain/item";
import {
  canDo,
  CLUSTER_ORDER,
  deleteKind,
  dueChoices,
  menuStep,
  moreEntries,
  rowDueNews,
  type MoreEntry,
  type QuickAction,
  type QuickItem,
} from "./model";
import {
  focusTarget,
  rowEntries,
  useQuick,
  type OpenLayer,
  type Quick,
  type RowEntry,
} from "./context";
import { ACTION_KEY, ACTION_LABEL } from "./cluster";
import { backNews, deletedNews } from "./delete-news";
import { copyAsText } from "./copy";
import { useTemplates } from "@/features/templates/context";
import { useGoalChoices } from "@/features/goals/context";
import { Swatch } from "@/components/color-picker";
import { PickerMenu } from "@/components/picker";

export default function Layer({ layer }: { layer: OpenLayer }) {
  const quick = useQuick();
  if (!quick) return null;
  const onClosed = (refocus: boolean) => quick.close(refocus);
  switch (layer.kind) {
    case "more":
    case "context":
      return <ActionMenu quick={quick} layer={layer} onClosed={onClosed} />;
    case "plan":
      return <PlanPanel quick={quick} layer={layer} onClosed={onClosed} />;
    case "due":
      return <DuePanel quick={quick} layer={layer} onClosed={onClosed} />;
    case "goal":
      return <GoalPanel quick={quick} layer={layer} onClosed={onClosed} />;
    case "labels":
      return <LabelsPanel quick={quick} layer={layer} onClosed={onClosed} />;
    case "delete":
    case "delete-all":
      return <DeleteAsk quick={quick} layer={layer} onClosed={onClosed} />;
    case "rename":
      return <RenamePanel quick={quick} layer={layer} onClosed={onClosed} />;
  }
}

type PanelProps = {
  quick: Quick;
  layer: OpenLayer;
  onClosed: (refocus: boolean) => void;
};

const MORE_LABEL: Record<MoreEntry, string> = {
  duplicate: "Duplicate",
  copy: "Copy as text",
  due: "Due…",
  countdown: "Pin as countdown",
  template: "Save as template",
  goal: "Add to goal…",
  "make-event": "Make it an event",
  "make-task": "Make it a task",
  inbox: "Move to the Inbox",
  note: "Add a note",
  "delete-all": "Delete every time",
  open: "Open details",
};

const MORE_ICON: Record<MoreEntry, QuickIconName> = {
  duplicate: "duplicate",
  copy: "copy",
  due: "due",
  countdown: "countdown",
  template: "template",
  goal: "goal",
  "make-event": "event",
  "make-task": "task",
  inbox: "inbox",
  note: "note",
  "delete-all": "delete",
  open: "open",
};

type Entry = {
  id: string;
  label: string;
  key?: string;
  icon: QuickIconName;
  run: () => void;
  rule?: boolean;
};

/** The More menu, or on a right-click every action then More's entries. */
function ActionMenu({ quick, layer, onClosed }: PanelProps) {
  const { item, hooks, row } = layer;
  const done = quick.patched(item.key)?.done ?? item.done;
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const [active, setActive] = useState(0);
  // Null until the account has the templates table (and in a harness), so Save as template stays hidden.
  const templates = useTemplates();
  // Null without the goals tables (and in a harness), empty with no open goal: either way Add to goal stays hidden.
  const goals = useGoalChoices();

  const swap = (kind: OpenLayer["kind"]) =>
    quick.open(kind, item, hooks, layer.at, row);
  const act = (action: QuickAction) => {
    if (action === "plan" || action === "labels") return swap(action);
    if (action === "delete" && deleteKind(item) !== "now")
      return swap("delete");
    quick.close(true);
    if (row) quick.run(action, item, hooks, row);
  };
  const more = (entry: MoreEntry) => {
    if (entry === "delete-all") return swap("delete-all");
    if (entry === "due") return swap("due");
    if (entry === "goal") return swap("goal");
    quick.close(true);
    runMore(quick, item, entry, hooks.onOpen);
  };

  const first: Entry[] =
    layer.kind === "context"
      ? CLUSTER_ORDER.filter((a) => a !== "more" && canDo(item, a)).map(
          (a) => ({
            id: a,
            label:
              a === "done" && done
                ? "Open again"
                : a === "plan" || a === "labels"
                  ? `${ACTION_LABEL[a]}…`
                  : ACTION_LABEL[a],
            key: ACTION_KEY[a],
            icon: a,
            run: () => act(a),
          }),
        )
      : [];
  const offered = (m: MoreEntry) =>
    (m !== "note" || quick.actions.addNote) &&
    (m !== "copy" || quick.actions.copyText) &&
    (m !== "due" || quick.actions.setDues) &&
    (m !== "countdown" || quick.actions.setCountdown) &&
    (m !== "template" || (templates !== null && !!quick.actions.saveTemplate)) &&
    (m !== "goal" ||
      (goals !== null &&
        goals.length > 0 &&
        !!quick.actions.currentGoal &&
        !!quick.actions.linkGoal &&
        !!quick.actions.unlinkGoal));
  const rest: Entry[] = moreEntries(item)
    .filter(offered)
    .map((m, i) => ({
      id: m,
      label: m === "delete-all" ? `${MORE_LABEL[m]}…` : MORE_LABEL[m],
      icon: MORE_ICON[m],
      run: () => more(m),
      rule: i === 0 && first.length > 0,
    }));
  // Choosing rows for a change to many: on a touch screen this is how Select mode starts.
  const select: Entry[] =
    layer.kind === "context" && row
      ? [
          {
            id: "select",
            label: quick.picked.has(item.key) ? "Unchoose" : "Choose",
            key: "X",
            icon: "done",
            run: () => {
              quick.close(true);
              quick.setSelecting(true);
              quick.pick(row, "toggle");
            },
            rule: true,
          },
        ]
      : [];
  // Where a view orders its rows by hand, the menu is a way to move one without dragging.
  const moves = hooks.moves;
  const move: Entry[] = [
    ...(moves?.up
      ? [
          {
            id: "move-up",
            label: "Move up",
            icon: "up" as const,
            run: () => {
              quick.close(true);
              moves.up?.();
            },
          },
        ]
      : []),
    ...(moves?.down
      ? [
          {
            id: "move-down",
            label: "Move down",
            icon: "down" as const,
            run: () => {
              quick.close(true);
              moves.down?.();
            },
          },
        ]
      : []),
  ].map((e, i) => ({ ...e, rule: i === 0 }));
  const archive = hooks.archive;
  const shelve: Entry[] = archive ? [{ id: "archive", label: "Archive", icon: "archive", rule: true, run: () => { quick.close(true); archive(); } }] : [];
  const entries = [...first, ...rest, ...move, ...shelve, ...select];

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key === "Tab") {
      e.preventDefault();
      quick.close(true);
      return;
    }
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const to = menuStep(
      e.key,
      active,
      entries.map((x) => x.label),
    );
    if (to === null) return;
    e.preventDefault();
    setActive(to);
    refs.current[to]?.focus();
  }

  return (
    <Floating
      at={layer.at}
      label={`Actions for ${item.title}`}
      role="menu"
      onClosed={onClosed}
      className="w-max min-w-[200px] max-w-[280px] p-1"
    >
      <div onKeyDown={onKeyDown}>
        {entries.map((entry, i) => (
          <div key={entry.id}>
            {entry.rule && (
              <div
                role="separator"
                className="mx-1 my-1 border-t border-rule-soft"
              />
            )}
            <button
              ref={(el) => {
                refs.current[i] = el;
              }}
              type="button"
              role="menuitem"
              tabIndex={i === active ? 0 : -1}
              onFocus={() => setActive(i)}
              onClick={entry.run}
              className="flex h-8 w-full items-center gap-2.5 rounded-md px-2 text-left text-[13px] font-medium text-ink hover:bg-hover focus-visible:bg-hover active:bg-press pointer-coarse:h-11"
            >
              <span className="text-ink-2">
                <QuickIcon name={entry.icon} />
              </span>
              <span className="min-w-0 flex-1 truncate">{entry.label}</span>
              {entry.key && (
                <kbd
                  aria-hidden="true"
                  className="ml-4 font-sans text-xs text-ink-3 pointer-coarse:hidden"
                >
                  {entry.key}
                </kbd>
              )}
            </button>
          </div>
        ))}
      </div>
    </Floating>
  );
}

function runMore(
  quick: Quick,
  item: QuickItem,
  entry: MoreEntry,
  onOpen: () => void,
) {
  const { actions } = quick;
  switch (entry) {
    case "duplicate":
      return quick.save(
        item,
        {},
        () => actions.duplicate(item.key),
        `${item.title} is copied.`,
      );
    case "copy":
      return void copyAsText(quick, [item.key], item.title);
    case "countdown": {
      const set = (pinned: boolean) => reach(actions.setCountdown!(item.key, pinned));
      return void set(true).then((made) =>
        quick.tell(
          made.ok ? `${item.title} is a countdown now.` : made.error,
          made.ok ? () => void set(false).then((r) => quick.tell(r.ok ? `${item.title} is no longer a countdown.` : r.error)) : undefined,
        ),
      );
    }
    case "template":
      return void reach(actions.saveTemplate!(item.key)).then((made) =>
        quick.tell(
          made.ok ? `“${made.name}” is saved as a template.` : made.error,
        ),
      );
    case "make-event":
      return quick.save(
        item,
        {},
        () => actions.setType(item.key, "event"),
        `${item.title} is an event now.`,
      );
    case "make-task":
      return quick.save(
        item,
        {},
        () => actions.setType(item.key, "task"),
        `${item.title} is a task now.`,
      );
    case "inbox": {
      const day = item.day;
      return quick.save(
        item,
        {},
        () => actions.unplan(item.key),
        `${item.title} is in the Inbox.`,
        day
          ? () =>
              quick.save(
                item,
                {},
                () => actions.plan(item.key, day),
                `${item.title} is back on its day.`,
              )
          : undefined,
      );
    }
    case "note":
      return void reach(actions.addNote!(item.key)).then((made) => {
        if (made.ok) quick.go(`/notes/${made.id}`);
        else quick.tell(made.error);
      });
    case "open":
      return onOpen();
  }
}

const choice = "pill h-9 px-3.5";
const head = "text-xs font-medium text-ink-3";

/** Today, Tomorrow, Next week or a date, and a time once it has a day. */
function PlanPanel({ quick, layer, onClosed }: PanelProps) {
  const { item } = layer;
  const clock = useClock();
  const dateId = useId();
  const timeId = useId();
  const [picked, setPicked] = useState("");
  const [time, setTime] = useState(
    item.time ? formatMinutes(item.time.start, clock) : "",
  );
  const [error, setError] = useState<string | null>(null);
  const today = quick.today;

  function plan(when: PlanFor) {
    const on = planDate(when, today);
    quick.close(true);
    if (on === item.day) return;
    const back = item.day;
    quick.save(
      item,
      {},
      () => quick.actions.plan(item.key, when),
      `${item.title} is planned for ${dayWords(on, today)}.`,
      item.series === "none"
        ? () =>
            quick.save(
              item,
              {},
              () =>
                back
                  ? quick.actions.plan(item.key, back)
                  : quick.actions.unplan(item.key),
              `${item.title} is back where it was.`,
            )
        : undefined,
    );
  }

  function submitDate(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const on = parseLocalDate(picked);
    if (on) plan(on);
  }

  function submitTime(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const start = parseClock(time);
    if (start === null) {
      setError("Try a time such as 9:30 or 2pm.");
      return;
    }
    quick.close(true);
    const length = item.time?.length ?? DEFAULT_MINUTES;
    quick.save(
      item,
      {},
      () => quick.actions.setTime(item.key, { start, length }),
      `${item.title} is at ${formatMinutes(start, clock)} now.`,
    );
  }

  function placeFree(place: NonNullable<Quick["actions"]["placeFree"]>) {
    const before = item.time;
    quick.close(true);
    quick.batch([], async () => {
      const result = await reach(place(item.key));
      if (!result.ok) return { news: result.error };
      return {
        news: `${item.title} is at ${formatMinutes(result.start, clock)} now.`,
        undo: () =>
          quick.save(
            item,
            {},
            () =>
              before
                ? quick.actions.setTime(item.key, before)
                : quick.actions.clearTime(item.key),
            `${item.title} is back where it was.`,
          ),
      };
    });
  }

  return (
    <Floating
      at={layer.at}
      label={`Plan ${item.title}`}
      onClosed={onClosed}
      className="w-[min(320px,calc(100vw-32px))] p-3"
    >
      <p className={head}>Plan for</p>
      <div data-roving className="mt-2 flex flex-wrap gap-2">
        {quickPlans(today).map((q) => (
          <button
            key={q.key}
            type="button"
            className={choice}
            aria-pressed={planDate(q.when, today) === item.day}
            onClick={() => plan(q.when)}
          >
            {q.label}
          </button>
        ))}
      </div>
      <form onSubmit={submitDate} className="mt-3 flex items-center gap-2">
        <label htmlFor={dateId} className="text-[13px] text-ink-2">
          Another day
        </label>
        <input
          id={dateId}
          type="date"
          required
          min={FIRST_DATE}
          max={LAST_DATE}
          value={picked}
          onChange={(e) => setPicked(e.currentTarget.value)}
          className="h-9 min-w-0 flex-1 rounded-[10px] border border-rule bg-sheet px-2 text-ink tabular"
        />
        <button type="submit" className={choice} disabled={!picked}>
          Plan
        </button>
      </form>
      {item.day !== null && (
        <form
          onSubmit={submitTime}
          className="mt-3 border-t border-rule-soft pt-3"
        >
          <div className="flex items-center gap-2">
            <label htmlFor={timeId} className="text-[13px] text-ink-2">
              At
            </label>
            <input
              id={timeId}
              type="text"
              inputMode="numeric"
              autoComplete="off"
              placeholder={formatMinutes(9 * 60, clock)}
              value={time}
              onChange={(e) => {
                setTime(e.currentTarget.value);
                setError(null);
              }}
              aria-invalid={error !== null}
              aria-describedby={error ? `${timeId}-error` : undefined}
              className="h-9 w-24 rounded-[10px] border border-rule bg-sheet px-2 text-ink tabular"
            />
            <button type="submit" className={choice}>
              Set time
            </button>
            {item.time && (
              <button
                type="button"
                className={choice}
                onClick={() => {
                  quick.close(true);
                  quick.save(
                    item,
                    {},
                    () => quick.actions.clearTime(item.key),
                    `${item.title} is at any time of day now.`,
                  );
                }}
              >
                Any time
              </button>
            )}
          </div>
          {error && (
            <p id={`${timeId}-error`} className="mt-1.5 text-[13px] text-ink">
              {error}
            </p>
          )}
          {quick.actions.placeFree && item.day >= today && (
            <button
              type="button"
              className={`${choice} mt-2`}
              onClick={() => placeFree(quick.actions.placeFree!)}
            >
              First free time
            </button>
          )}
        </form>
      )}
    </Floating>
  );
}

/** Today, Tomorrow, Next week or a picked day as the deadline, or none; the same choices the bar for many rows offers. */
function DuePanel({ quick, layer, onClosed }: PanelProps) {
  const { item } = layer;
  const dateId = useId();
  const [picked, setPicked] = useState("");
  const today = quick.today;

  function due(on: LocalDate | null) {
    quick.close(true);
    const set = quick.actions.setDues;
    if (!set) return;
    quick.batch([], async () => {
      const result = await reach(set([{ id: item.key, on }]));
      if (!result.ok) return { news: result.error };
      const before = result.before;
      if (before.length === 0)
        return { news: `${item.title} cannot have a due date.` };
      return {
        news: rowDueNews(item.title, on === null ? null : dayWords(on, today)),
        undo: () =>
          quick.batch([], async () => {
            const back = await reach(set(before));
            return {
              news: back.ok ? `${item.title} is back as it was.` : back.error,
            };
          }),
      };
    });
  }

  function submitDate(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const on = parseLocalDate(picked);
    if (on) due(on);
  }

  return (
    <Floating
      at={layer.at}
      label={`Due date for ${item.title}`}
      onClosed={onClosed}
      className="w-[min(320px,calc(100vw-32px))] p-3"
    >
      <p className={head}>Due by</p>
      <div data-roving className="mt-2 flex flex-wrap gap-2">
        {dueChoices(today).map((q) => (
          <button
            key={q.label}
            type="button"
            className={choice}
            onClick={() => due(q.on)}
          >
            {q.label}
          </button>
        ))}
        <button type="button" className={choice} onClick={() => due(null)}>
          No due date
        </button>
      </div>
      <form
        onSubmit={submitDate}
        className="mt-3 flex items-center gap-2 border-t border-rule-soft pt-3"
      >
        <label htmlFor={dateId} className="text-[13px] text-ink-2">
          Pick a day
        </label>
        <input
          id={dateId}
          type="date"
          required
          min={FIRST_DATE}
          max={LAST_DATE}
          value={picked}
          onChange={(e) => setPicked(e.currentTarget.value)}
          className="h-9 min-w-0 flex-1 rounded-[10px] border border-rule bg-sheet px-2 text-ink tabular"
        />
        <button type="submit" className={choice} disabled={!picked}>
          Set
        </button>
      </form>
    </Floating>
  );
}

/**
 * The goals an item can be put in, as the detail panel's Goal chip lists them: No goal, then each open goal,
 * with a check by the one it is in (a completed or archived one too, while the item is in it). Drawn once the
 * item's own goal is known, so the check and the first focus are right.
 */
function GoalPanel({ quick, layer, onClosed }: PanelProps) {
  const { item } = layer;
  const goals = useGoalChoices() ?? [];
  const [current, setCurrent] = useState<
    { id: string; title: string } | null | undefined
  >(undefined);
  const { currentGoal, linkGoal, unlinkGoal } = quick.actions;

  useEffect(() => {
    let live = true;
    if (!currentGoal) return;
    currentGoal(item.key)
      .then((c) => live && setCurrent(c))
      .catch(() => live && setCurrent(null));
    return () => {
      live = false;
    };
  }, [currentGoal, item.key]);

  if (current === undefined || !linkGoal || !unlinkGoal) return null;
  const known =
    current && !goals.some((g) => g.id === current.id)
      ? [{ id: current.id, title: current.title, areaColor: null }]
      : [];
  const listed = [...known, ...goals];
  const titleOf = (id: string) => listed.find((g) => g.id === id)?.title ?? "";
  const was = current?.id ?? "";
  const put = (to: string) => (to ? linkGoal(to, [item.key]) : unlinkGoal([item.key]));

  function choose(to: string) {
    quick.close(true);
    if (to === was) return;
    quick.batch([], async () => {
      const result = await reach(put(to));
      if (!result.ok) return { news: result.error };
      return {
        news: to
          ? `${item.title} is part of ${titleOf(to)} now.`
          : `${item.title} is out of ${titleOf(was)}. It is still in your lists.`,
        undo: () =>
          quick.batch([], async () => {
            const back = await reach(put(was));
            return {
              news: back.ok ? `${item.title} is back as it was.` : back.error,
            };
          }),
      };
    });
  }

  return (
    <Floating
      at={layer.at}
      label={`Goal for ${item.title}`}
      role="menu"
      onClosed={onClosed}
      className="w-max min-w-[208px] max-w-[min(320px,calc(100vw-32px))] p-1"
    >
      <PickerMenu
        value={was}
        options={[
          { value: "", label: "No goal", icon: <Swatch color={null} size={10} /> },
          ...listed.map((g) => ({
            value: g.id,
            label: g.title,
            icon: <Swatch color={g.areaColor} size={10} />,
          })),
        ]}
        onChoose={choose}
        onLeave={() => quick.close(true)}
      />
    </Floating>
  );
}

/** The area, as swatches, and the tags, as chips with a field, as in the detail panel. */
function LabelsPanel({ quick, layer, onClosed }: PanelProps) {
  const { item } = layer;
  const [area, setArea] = useState(item.areaId);
  const [tags, setTags] = useState<TagName[]>([]);
  const [choices, setChoices] = useState<{
    known: TagName[];
    colors: TagColors;
  } | null>(null);
  const headId = useId();

  useEffect(() => {
    let live = true;
    quick.actions
      .tagChoices(item.key)
      .then((c) => {
        if (!live) return;
        setTags(c?.on ?? []);
        setChoices(c ?? { on: [], known: [], colors: {} });
      })
      .catch(() => live && setChoices({ known: [], colors: {} }));
    return () => {
      live = false;
    };
  }, [quick.actions, item.key]);

  function pickArea(id: string | null) {
    if (id === area) return;
    const was = area;
    setArea(id);
    const name =
      id === null
        ? "no area"
        : (quick.areas.find((a) => a.id === id)?.name ?? "that area");
    quick.save(
      item,
      {},
      async () => {
        const result = await quick.actions.setArea(item.key, id);
        if (!result.ok) setArea(was);
        return result;
      },
      id === null
        ? `${item.title} has no area now.`
        : `${item.title} is in ${name} now.`,
    );
  }

  const options = [{ id: null, name: "None", color: null }, ...quick.areas];

  return (
    <Floating
      at={layer.at}
      label={`Area and tags for ${item.title}`}
      onClosed={onClosed}
      className="w-[min(320px,calc(100vw-32px))] p-3"
    >
      <p id={headId} className={head}>
        Area
      </p>
      <div
        role="radiogroup"
        aria-labelledby={headId}
        className="mt-2 flex flex-wrap gap-1.5"
      >
        {options.map((a, i) => (
          <button
            key={a.id ?? "none"}
            type="button"
            role="radio"
            aria-checked={area === a.id}
            data-autofocus={area === a.id ? "" : undefined}
            tabIndex={area === a.id || (area === null && i === 0) ? 0 : -1}
            onClick={() => pickArea(a.id)}
            onKeyDown={(e) => {
              const step =
                e.key === "ArrowRight" || e.key === "ArrowDown"
                  ? 1
                  : e.key === "ArrowLeft" || e.key === "ArrowUp"
                    ? -1
                    : 0;
              if (!step) return;
              e.preventDefault();
              const next =
                options[(i + step + options.length) % options.length];
              pickArea(next.id);
              (
                e.currentTarget.parentElement?.children[
                  (i + step + options.length) % options.length
                ] as HTMLElement | undefined
              )?.focus();
            }}
            className="inline-flex h-8 items-center gap-1.5 rounded-full border border-rule px-2.5 text-[13px] font-medium text-ink hover:bg-hover active:bg-press aria-checked:border-ink aria-checked:ring-1 aria-checked:ring-ink pointer-coarse:h-11"
          >
            {a.id !== null && <AreaMark color={a.color} />}
            {a.name}
          </button>
        ))}
      </div>
      <div className="mt-3 border-t border-rule-soft pt-3">
        {choices ? (
          <TagField
            itemId={item.key}
            tags={tags}
            known={choices.known}
            colors={choices.colors}
            series={item.series !== "none"}
            add={async (id, name) => {
              const result = await quick.actions.addTag(id, name);
              if (result.ok)
                setTags((t) =>
                  t.some((x) => x.toLowerCase() === name.toLowerCase())
                    ? t
                    : [...t, name as TagName],
                );
              return result;
            }}
            remove={async (id, name) => {
              const result = await quick.actions.removeTag(id, name);
              if (result.ok)
                setTags((t) =>
                  t.filter((x) => x.toLowerCase() !== name.toLowerCase()),
                );
              return result;
            }}
          />
        ) : (
          <p className="text-[13px] text-ink-3" role="status">
            Loading tags
          </p>
        )}
      </div>
    </Floating>
  );
}

/** Skip this day or delete every time, for an occurrence; delete every time, for a series' own row. */
function DeleteAsk({ quick, layer, onClosed }: PanelProps) {
  const { item, row } = layer;
  const [all, setAll] = useState(
    layer.kind === "delete-all" || deleteKind(item) === "ask-series",
  );
  const prompt =
    deleteKind(item) === "ask-series"
      ? "Delete it and every time it repeats?"
      : "Delete every time it repeats?";

  function go(scope: "one" | "all") {
    quick.close(true);
    quick.remove(item, scope, row);
  }

  return (
    <Floating
      at={layer.at}
      label={all ? prompt : `Delete ${item.title}`}
      onClosed={onClosed}
      className="w-max max-w-[min(320px,calc(100vw-32px))] p-3"
    >
      {all ? (
        <>
          <p className="text-[13px] text-ink-2">{prompt}</p>
          <div data-roving className="mt-2.5 flex flex-wrap gap-2">
            <button
              type="button"
              className={`${choice} inline-flex items-center gap-2`}
              onClick={() => go("all")}
            >
              <QuickIcon name="delete" />
              Delete every time
            </button>
            <button
              type="button"
              data-autofocus=""
              className={choice}
              onClick={() => quick.close(true)}
            >
              Keep it
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="text-[13px] text-ink-2">It repeats.</p>
          <div data-roving className="mt-2.5 flex flex-wrap gap-2">
            <button
              type="button"
              className={`${choice} inline-flex items-center gap-2`}
              onClick={() => go("one")}
            >
              <QuickIcon name="skip" />
              Skip this day
            </button>
            <button
              type="button"
              className={`${choice} inline-flex items-center gap-2`}
              onClick={() => setAll(true)}
            >
              <QuickIcon name="delete" />
              Delete every time…
            </button>
          </div>
        </>
      )}
    </Floating>
  );
}

/** A title field over a beam, chip or mark, which cannot hold a field of its own. */
function RenamePanel({ quick, layer, onClosed }: PanelProps) {
  const { item, row } = layer;
  const id = useId();
  const field = useRef<HTMLInputElement>(null);

  useEffect(() => field.current?.select(), []);

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const title = field.current?.value ?? "";
    quick.close(true);
    quick.commitRename(item, title, row);
  }

  return (
    <Floating
      at={layer.at}
      label={`Rename ${item.title}`}
      onClosed={onClosed}
      className="w-[min(360px,calc(100vw-32px))] p-3"
    >
      <form onSubmit={submit} className="flex items-center gap-2">
        <label htmlFor={id} className="sr-only">
          Title
        </label>
        <input
          ref={field}
          id={id}
          type="text"
          defaultValue={item.title}
          maxLength={TITLE_MAX}
          className="h-9 min-w-0 flex-1 rounded-md border border-field bg-sheet px-2.5 text-ink"
        />
        <button type="submit" className={choice}>
          Save
        </button>
      </form>
    </Floating>
  );
}

/**
 * Puts focus on the row for `key` once it is drawn again (after an undo brings it back), for up to a
 * second, in the section it was in: one item can be drawn twice on a page (Next up and the List).
 */
function focusWhenBack(key: string, section: string | null) {
  let tries = 0;
  const look = () => {
    const within =
      (section &&
        document.querySelector(
          `section[aria-labelledby="${CSS.escape(section)}"]`,
        )) ||
      document;
    const row = within.querySelector<HTMLElement>(
      `[data-quick="${CSS.escape(key)}"]`,
    );
    const target = row && focusTarget(row);
    if (target) target.focus();
    else if (++tries < 40) setTimeout(look, 25);
  };
  setTimeout(look, 0);
}

/** Deletes an item (or skips one time a series happens), and says what it did with an Undo that brings it back. */
export async function removeItem(
  quick: Quick,
  item: QuickItem,
  scope: "one" | "all",
  section: string | null,
) {
  const { actions } = quick;
  const result = await reach(actions.remove(item.key, scope));
  if (!result.ok) return { news: result.error };
  const undo = () =>
    quick.batch([], async () => {
      const undone = await reach(
        result.skipped
          ? actions.unskip(result.skipped)
          : actions.restore(result.deleted),
      );
      if (!undone.ok) return { news: undone.error };
      focusWhenBack(item.key, section);
      return { news: backNews(item.title, result.skipped !== null) };
    });
  return {
    news: deletedNews(item.title, result.skipped !== null, scope === "all"),
    undo,
  };
}

/**
 * The rows chosen after one more choice: `row` added, or taken out when it was in; with "range", every row
 * drawn from `last` (the one chosen before) to it, added.
 */
export function picking(
  now: ReadonlyMap<string, RowEntry>,
  row: HTMLElement,
  how: "toggle" | "range",
  last: HTMLElement | null,
): ReadonlyMap<string, RowEntry> {
  const rows = [...document.querySelectorAll<HTMLElement>("[data-quick]")];
  const from = how === "range" && last ? rows.indexOf(last) : -1;
  const to = rows.indexOf(row);
  const span =
    from === -1 || to === -1
      ? [row]
      : rows.slice(Math.min(from, to), Math.max(from, to) + 1);
  const next = new Map(now);
  const adding = how === "range" || !next.has(row.dataset.quick ?? "");
  for (const el of span) {
    const entry = rowEntries.get(el);
    if (!entry) continue;
    if (adding) next.set(entry.item.key, entry);
    else next.delete(entry.item.key);
  }
  return next;
}

/**
 * Listens on the page for the Escape that lets chosen rows go and, on a touch screen, for the swipes and long
 * presses on rows (gestures.ts, loaded only there). Returns a function that stops.
 */
export function listen(self: { current: Quick | null }): () => void {
  let gestures: (() => void) | undefined;
  let live = true;
  if (window.matchMedia("(pointer: coarse)").matches) {
    void import("./gestures").then((m) => {
      if (live) gestures = m.attachGestures(self);
    });
  }
  function onKey(e: globalThis.KeyboardEvent) {
    const quick = self.current;
    if (
      e.key !== "Escape" ||
      !quick ||
      !(quick.picked.size > 0 || quick.selecting)
    )
      return;
    if (e.defaultPrevented || document.querySelector(":popover-open")) return;
    e.preventDefault();
    quick.clearPicked();
  }
  document.addEventListener("keydown", onKey);
  return () => {
    live = false;
    gestures?.();
    document.removeEventListener("keydown", onKey);
  };
}
