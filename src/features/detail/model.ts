import type { AreaColor } from "@/domain/area-color";
import { takesEstimate } from "@/domain/estimate";
import { isStored, repeats, type Area, type AreaId, type Item, type ItemId, type ItemType, type LocalDate, type Schedule, type ShownItem } from "@/domain/item";
import { occurrenceKey, type ItemKey } from "@/domain/item-key";
import type { Rule, RuleEnd } from "@/domain/recurrence";
import type { TagColors, TagName } from "@/domain/tag";
import { addDays, localMinutes, toLocalDate } from "@/lib/dates";
import { customOf, describeRule, presetOf, type CustomRepeat, type RepeatChoice, type RepeatPreset } from "./repeat";
import type { ActionResult } from "@/features/today/commands";
import type { DeleteResult } from "./commands";
import type { SessionActions } from "@/features/sessions/model";
import { formatDayHeading, formatDayIn, formatDayShort } from "@/features/today/format";
import { formatClock, parseClock, type Clock } from "@/lib/clock";
import type { Created, SearchRow } from "@/features/notes/model";
import type { PlanFor } from "@/features/inbox/model";
import { DEFAULT_MINUTES } from "@/features/score/drop";
import { DAY_MINUTES } from "@/features/calendar/grid-layout";
import { lately, latelyView, type HabitMark, type LatelyView } from "@/features/habits/lately";

/**
 * What an item may do with subtasks, mirroring the database trigger: only a
 * top-level task or checklist holds subtasks, and nesting stops at two levels.
 */
export type SubtaskPolicy =
  | { kind: "holds-subtasks" }
  | { kind: "is-subtask"; parentId: ItemId }
  | { kind: "no-subtasks" };

export function subtaskPolicy(item: Pick<ShownItem, "type" | "parentId" | "recurrence">): SubtaskPolicy {
  if (item.parentId !== null) return { kind: "is-subtask", parentId: item.parentId };
  if (repeats(item)) return { kind: "no-subtasks" };
  if (item.type === "task" || item.type === "checklist") return { kind: "holds-subtasks" };
  return { kind: "no-subtasks" };
}

/** The types an item may switch between in the panel, in menu order. Nothing becomes a note or stops being one. */
export const TYPE_CHOICES = ["task", "event", "checklist"] as const;
export type TypeChoice = (typeof TYPE_CHOICES)[number];

/** A note stays a note, and a subtask stays what it is. */
export function retypable(item: Pick<ShownItem, "type" | "parentId">): boolean {
  return item.type !== "note" && item.parentId === null;
}

/** Which way a change to one occurrence goes: to that occurrence alone, or to the whole series. */
export type Scope = "one" | "all";

/** A time of day as the client sends it: local wall-clock minutes past midnight and a length in minutes. */
export type TimeOfDay = { start: number; length: number };


/**
 * The time two clock fields describe, typed on either clock, or null without
 * a readable start or with an end that cannot be read. An end at or before the
 * start runs past midnight; no end gives the default length.
 */
export function timeFrom(start: string, end: string): TimeOfDay | null {
  const from = parseClock(start);
  if (from === null) return null;
  if (end.trim() === "") return { start: from, length: DEFAULT_MINUTES };
  const to = parseClock(end);
  return to === null ? null : { start: from, length: (to - from + DAY_MINUTES) % DAY_MINUTES || DAY_MINUTES };
}

/**
 * The time the fields describe after an edit. `endChanged` is whether the end has been typed in at all while the
 * fields are open, so an end the person chose is never moved. When only the start was changed, the item keeps its length and the
 * end moves with it, as in any calendar; read as typed, 09:30 to 09:45 with the start set to 11:00 would run
 * through the night to 09:45 the next morning.
 */
export function retimed(before: TimeOfDay | null, start: string, end: string, endChanged: boolean): TimeOfDay | null {
  const next = timeFrom(start, end);
  if (!next || !before || endChanged || next.start === before.start) return next;
  return { start: next.start, length: before.length };
}

/**
 * How the item takes part in repetition, as the sheet shows it. Only a top-level
 * task, event or checklist with no subtasks may start repeating.
 */
export type RepeatView =
  | { kind: "hidden" }
  | { kind: "unavailable"; reason: string }
  | { kind: "off" }
  | ({ kind: "series"; skipped: SkippedDate[] } & RuleView)
  | ({
      kind: "occurrence";
      on: string;
      skipped: SkippedDate | null;
      /** The series' other skipped dates, so they can be restored from any time it happens. */
      otherSkipped: SkippedDate[];
    } & RuleView);

/** A skipped occurrence of a series: the key that restores it and its date for reading. */
export type SkippedDate = { key: ItemKey; on: string };

function skippedDate(seriesId: ItemId, on: LocalDate, today: LocalDate): SkippedDate {
  return { key: occurrenceKey(seriesId, on), on: formatDayIn(on, today) };
}

/** A series' rule as the sheet edits it. `preset` is null for a rule only the editor can make. */
export type RuleView = {
  preset: RepeatPreset | null;
  /** The rule as the editor's fields hold it, whether or not the menu names it. */
  custom: CustomRepeat;
  end: RuleEnd;
  summary: string;
  /** The series' first date. */
  firstOn: LocalDate;
  /** Where the end date starts when someone first picks "On a date". */
  defaultUntil: LocalDate;
};

function ruleView(rule: Rule, firstOn: LocalDate, shownOn: LocalDate, today: LocalDate): RuleView {
  return {
    preset: presetOf(rule),
    custom: customOf(rule, firstOn),
    end: rule.end,
    summary: describeRule(rule, firstOn, today),
    firstOn,
    defaultUntil: addDays(shownOn, 28),
  };
}

/** `when` is its day and start time in short, for one that has a day of its own. */
export type DetailSubtask = { id: ItemId; title: string; done: boolean; when: string | null };

/** How the item relates to others. Only a parent carries subtasks, so a subtask list on anything else cannot be built. */
export type Nesting =
  | { kind: "holds-subtasks"; subtasks: DetailSubtask[] }
  | { kind: "is-subtask"; parent: { id: ItemId; title: string } | null }
  | { kind: "no-subtasks" };

/** Everything the detail sheet draws, already formatted for the user's zone and safe to send to the client. */
export type DetailView = {
  /** `id` is the occurrence key until the occurrence is stored, then its stored id, so either can be acted on. */
  item: { id: ItemKey; type: ItemType; title: string; done: boolean; areaId: AreaId | null };
  /** Whether the panel offers Task, Event and Checklist. A note stays a note and a subtask stays a task. */
  retype: boolean;
  /** Null for notes, which never sit in time. */
  when: string | null;
  /** The local date it sits on, null while it waits for a day. */
  day: LocalDate | null;
  /** The user's local date, so the panel can plan for today or tomorrow and say so. */
  today: LocalDate;
  /** The clock time of a timed item on its first day, null for anything without one. */
  time: TimeOfDay | null;
  /** The deadline, and whether the panel may set or clear it. */
  due: { on: LocalDate | null; editable: boolean };
  /** How long it is expected to take, in minutes; null when the panel offers no estimate (an event, a note, or a database without migration 0018). */
  estimate: { minutes: number | null } | null;
  /** Whether sessions can be planned for it (`takesSessions`). */
  sessions: boolean;
  areas: { id: AreaId; name: string; color: AreaColor | null }[];
  nesting: Nesting;
  repeat: RepeatView;
  /** The stored item linked notes and tags attach to. Notes and tags on any occurrence attach to its series. */
  notesFor: ItemId;
  /** The tags it wears, by name, and every tag the user has, most used first, for suggestions. */
  /** `colors` holds the colour of every coloured tag the user has, by `tagKey`. */
  tags: { on: TagName[]; known: TagName[]; colors: TagColors };
  /** How a repeating task or checklist has gone lately; null for anything else, or before it has happened. */
  lately: LatelyView | null;
};

/** The writes the sheet can ask for. Server actions in the app, in-memory fakes in the dev harness. */
export type DetailActions = {
  rename: (id: string, title: string, scope?: Scope) => Promise<ActionResult>;
  setDone: (id: string, done: boolean) => Promise<ActionResult>;
  setArea: (id: string, areaId: string | null, scope?: Scope) => Promise<ActionResult>;
  /** Puts it on a day the server works out from "today", "tomorrow" or a date, keeping any time it has. */
  plan: (id: string, when: PlanFor) => Promise<ActionResult>;
  /** Takes it off its day, back to waiting. */
  unplan: (id: string) => Promise<ActionResult>;
  setTime: (id: string, time: TimeOfDay, scope?: Scope) => Promise<ActionResult>;
  /** Sets the estimate in minutes, or clears it with null. Optional: without it the panel offers no estimate. */
  setEstimate?: (id: string, minutes: number | null, scope?: Scope) => Promise<ActionResult>;
  /** Finds times for sessions before the due date, stores the ones shown, and takes them away again. Optional: without it the panel offers no sessions. */
  sessions?: SessionActions;
  /** Sets the deadline to a local date, or clears it with null. */
  setDue: (id: string, on: LocalDate | null) => Promise<ActionResult>;
  /** Changes the type; on anything that repeats, of the series and every occurrence. */
  setType: (id: string, type: TypeChoice) => Promise<ActionResult>;
  /** Leaves it on its day at any time. */
  clearTime: (id: string, scope?: Scope) => Promise<ActionResult>;
  /** Moves the first date of the series the item belongs to. */
  setFirstDay: (id: string, on: LocalDate) => Promise<ActionResult>;
  addSubtask: (parentId: string, title: string) => Promise<ActionResult>;
  /** Stores the subtasks or checklist lines of one parent in the order given. */
  reorder: (parentId: string, ids: string[]) => Promise<ActionResult>;
  promote: (id: string) => Promise<ActionResult>;
  /** Deletes it, or skips one occurrence. The app's action also says what went, so the panel can offer Undo. */
  remove: (id: string, scope?: Scope) => Promise<ActionResult | DeleteResult>;
  /** Brings back what a delete took. Optional: without it the panel offers no Undo after a delete. */
  restoreItems?: (ids: string[]) => Promise<ActionResult>;
  setRepeat: (id: string, choice: RepeatChoice) => Promise<ActionResult>;
  stopRepeating: (id: string) => Promise<ActionResult>;
  /** Brings back a skipped occurrence, named by its occurrence key. */
  restore: (key: string) => Promise<ActionResult>;
  /** Puts a tag on the item, or on its series for an occurrence. */
  addTag: (id: string, name: string) => Promise<ActionResult>;
  removeTag: (id: string, name: string) => Promise<ActionResult>;
  /** Makes a note linked to the item and answers with its id, so the sheet can open it. */
  newLinkedNote: (itemId: string) => Promise<Created>;
  /** Links the item to another note or task, takes a link away, and finds what to link. Optional: a harness may have no notes. */
  linkNote?: (itemId: string, otherId: string) => Promise<ActionResult>;
  unlinkNote?: (linkId: string) => Promise<ActionResult>;
  searchNotes?: (query: string) => Promise<SearchRow[]>;
  /** Adds an area by name and colour, so one can be made without leaving the panel, and gives back its id. */
  addArea?: (name: string, color?: AreaColor | null) => Promise<{ ok: true; id: string } | { ok: false; error: string }>;
  /** Recolours an area from the Area menu's Change colour. */
  setAreaColor?: (id: string, color: AreaColor | null) => Promise<ActionResult>;
  /** Keeps a checklist, or a task with subtasks, as a template. Offered only where given and the account has templates. */
  saveTemplate?: (id: string) => Promise<{ ok: true; name: string } | { ok: false; error: string }>;
};

/**
 * What the When part of the panel lets someone change. A note has none. A
 * series moves by its First day; one occurrence moves on its own only with
 * "This one", and never off its day, since it stands for that date. Anything
 * else can go to any day or back to waiting, and takes a time once it has a day.
 */
export type PlanOptions = { days: boolean; unplan: boolean; time: boolean; firstDay: boolean };

export function planOptions(view: Pick<DetailView, "when" | "day" | "repeat">, scope: Scope): PlanOptions {
  const { repeat } = view;
  if (view.when === null) return { days: false, unplan: false, time: false, firstDay: false };
  if (repeat.kind === "series") return { days: false, unplan: false, time: true, firstDay: true };
  if (repeat.kind === "occurrence") return { days: scope === "one", unplan: false, time: true, firstDay: scope === "all" };
  return { days: true, unplan: view.day !== null, time: view.day !== null, firstDay: false };
}

/** The plan in words. With `today`, a day in another year names its year: "Thursday 7 January 2027". */
export function describeWhen(schedule: Schedule, timeZone: string, clock: Clock, today?: LocalDate): string {
  const day = (date: LocalDate) => (today ? formatDayIn(date, today) : formatDayHeading(date));
  if (schedule.kind === "unscheduled") return "No day yet, in the Inbox";
  if (schedule.kind === "day") return day(schedule.on);
  const startDay = toLocalDate(schedule.start, timeZone);
  const endDay = toLocalDate(schedule.end, timeZone);
  const start = `${day(startDay)}, ${formatClock(schedule.start, timeZone, clock)}`;
  const end = formatClock(schedule.end, timeZone, clock);
  return endDay === startDay ? `${start} to ${end}` : `${start} to ${day(endDay)}, ${end}`;
}

/**
 * Whether a due date can be set or cleared: on a task or checklist that does
 * not repeat. A deadline on every occurrence of a series would be the same date
 * each time, and a note never sits in time.
 */
export function takesDue(item: Pick<ShownItem, "type" | "recurrence">): boolean {
  return (item.type === "task" || item.type === "checklist") && item.recurrence.kind === "none";
}

/**
 * Whether sessions can be planned for it: an open task of its own that does not repeat and is due today or later.
 * Without a due date there is nothing to spread them before.
 */
export function takesSessions(item: Pick<ShownItem, "type" | "parentId" | "recurrence" | "status" | "dueOn">, today: LocalDate): boolean {
  return item.type === "task" && subtaskPolicy(item).kind === "holds-subtasks" && item.status === "open" && item.dueOn !== null && item.dueOn >= today;
}

function shortWhen(schedule: Schedule, timeZone: string, clock: Clock, today: LocalDate): string | null {
  const on = firstDay(schedule, timeZone);
  if (!on) return null;
  const day = formatDayShort(on, today);
  return schedule.kind === "timed" ? `${day}, ${formatClock(schedule.start, timeZone, clock)}` : day;
}

export function firstDay(schedule: Schedule, timeZone: string): LocalDate | null {
  if (schedule.kind === "day") return schedule.on;
  if (schedule.kind === "timed") return toLocalDate(schedule.start, timeZone);
  return null;
}

function timeOf(schedule: Schedule, timeZone: string): TimeOfDay | null {
  if (schedule.kind !== "timed") return null;
  const on = toLocalDate(schedule.start, timeZone);
  const start = localMinutes(schedule.start, on, timeZone);
  return { start, length: localMinutes(schedule.end, on, timeZone) - start };
}

function repeatView(
  item: ShownItem,
  series: Item | null,
  subtasks: Item[],
  skipped: LocalDate[],
  timeZone: string,
  today: LocalDate,
): RepeatView {
  if (item.type === "note") return { kind: "hidden" };
  const r = item.recurrence;
  if (r.kind === "none") {
    if (item.parentId !== null) return { kind: "unavailable", reason: "A subtask does not repeat on its own." };
    if (subtasks.length > 0) return { kind: "unavailable", reason: item.type === "checklist" ? "A checklist with lines cannot repeat." : "Something with subtasks cannot repeat." };
    return { kind: "off" };
  }
  if (r.kind === "series") {
    const firstOn = firstDay(item.schedule, timeZone)!;
    return {
      kind: "series",
      skipped: skipped.toSorted().map((on) => skippedDate(item.id as ItemId, on, today)),
      ...ruleView(r.rule, firstOn, firstOn, today),
    };
  }
  // An override whose series was deleted is an ordinary item now.
  if (series?.recurrence.kind !== "series") return { kind: "hidden" };
  return {
    kind: "occurrence",
    on: formatDayIn(r.originalOn, today),
    skipped: item.status === "dropped" ? skippedDate(r.seriesId, r.originalOn, today) : null,
    otherSkipped: skipped
      .filter((on) => on !== r.originalOn)
      .toSorted()
      .map((on) => skippedDate(r.seriesId, on, today)),
    ...ruleView(series.recurrence.rule, firstDay(series.schedule, timeZone)!, r.originalOn, today),
  };
}

export function buildDetail(input: {
  item: ShownItem;
  /** The series an occurrence or override belongs to, when it is still there. */
  series?: Item | null;
  areas: Area[];
  subtasks: Item[];
  parent: Item | null;
  timeZone: string;
  clock: Clock;
  /** The user's local date, so a date in another year can say which. */
  today: LocalDate;
  /** The dates a series was skipped on. */
  skipped?: LocalDate[];
  tags?: DetailView["tags"];
  /** What the series' overrides say about the times they stand for, for Lately. */
  marks?: HabitMark[];
  /** False while the database has no estimate column (migration 0018), so the panel offers none. */
  estimates?: boolean;
}): DetailView {
  const { item, series = null, areas, subtasks, parent, timeZone, clock, today, skipped = [], tags = { on: [], known: [], colors: {} }, estimates = true } = input;
  const policy = subtaskPolicy(item);
  const nesting: Nesting =
    policy.kind === "holds-subtasks"
      ? {
          kind: "holds-subtasks",
          subtasks: subtasks.map((s) => ({ id: s.id, title: s.title, done: s.status === "done", when: shortWhen(s.schedule, timeZone, clock, today) })),
        }
      : policy.kind === "is-subtask"
        ? { kind: "is-subtask", parent: parent && { id: parent.id, title: parent.title } }
        : { kind: "no-subtasks" };
  return {
    item: { id: item.id, type: item.type, title: item.title, done: item.status === "done", areaId: item.areaId },
    retype: retypable(item),
    when: item.type === "note" ? null : describeWhen(item.schedule, timeZone, clock, today),
    day: firstDay(item.schedule, timeZone),
    today,
    time: timeOf(item.schedule, timeZone),
    due: { on: item.dueOn, editable: takesDue(item) },
    estimate: estimates && takesEstimate(item) ? { minutes: item.estimateMinutes } : null,
    sessions: takesSessions(item, today),
    areas: areas.map((a) => ({ id: a.id, name: a.name, color: a.color })),
    nesting,
    repeat: repeatView(item, series, subtasks, skipped, timeZone, today),
    notesFor: series?.id ?? (isStored(item) ? item.id : item.recurrence.seriesId),
    tags,
    lately: latelyOf(item, series, input.marks ?? [], today, timeZone),
  };
}

/**
 * Lately for a repeating task or checklist, read from its series. An event happens whether or not it is
 * ticked, so it has no Lately; nor does an override whose series is gone.
 */
function latelyOf(item: ShownItem, series: Item | null, marks: HabitMark[], today: LocalDate, timeZone: string): LatelyView | null {
  const owner = item.recurrence.kind === "series" ? item : series;
  if (!owner || owner.recurrence.kind !== "series" || (owner.type !== "task" && owner.type !== "checklist")) return null;
  const l = lately({ id: owner.id as ItemId, schedule: owner.schedule, rule: owner.recurrence.rule }, marks, today, timeZone);
  return l && latelyView(l, today);
}

export function progressLine(subtasks: { done: boolean }[]): string | null {
  if (subtasks.length === 0) return null;
  return `${subtasks.filter((s) => s.done).length} of ${subtasks.length} done`;
}
