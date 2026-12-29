"use client";

import Link from "next/link";
import { startTransition, useId, useState, type FormEvent } from "react";
import { AreaLabel } from "@/components/area-mark";
import { Picker } from "@/components/picker";
import { useClock } from "@/components/shell/clock-context";
import { PageHeader } from "@/components/shell/page-header";
import type { AreaColor } from "@/domain/area-color";
import { WEEKDAYS, type Weekday } from "@/domain/recurrence";
import type { LocalDate } from "@/domain/item";
import { ConfirmDelete } from "@/features/detail/confirm-delete";
import { smallField } from "@/features/detail/rows";
import { timeFrom } from "@/features/detail/model";
import { DAY_NAME } from "@/features/detail/repeat";
import { GuideButton, NO_TOPICS } from "@/features/palette/guide";
import { formatDayIn } from "@/features/today/format";
import type { ActionResult } from "@/features/today/commands";
import { formatMinutes } from "@/lib/clock";
import { reach } from "@/lib/reach";
import { TimetableWeek } from "./timetable-week";
import { BREAKS_MAX, CLASSES_MAX, CLASS_NAME_MAX, ROOM_MAX, TIMETABLE_PATH, type Break, type ClassInput, type ClassView, type Term, type TimetableView } from "./model";

export type TimetableActions = {
  saveTerm(term: Term): Promise<ActionResult>;
  saveBreaks(breaks: Break[]): Promise<ActionResult>;
  addClass(input: ClassInput): Promise<ActionResult>;
  updateClass(id: string, input: ClassInput): Promise<ActionResult>;
  removeClass(id: string): Promise<ActionResult>;
};

export type TimetableArea = { id: string; name: string; color: AreaColor | null };

const quietButton =
  "inline-flex h-8 items-center rounded-full bg-hover px-3 font-medium text-ink hover:bg-press active:bg-press disabled:opacity-60 pointer-coarse:min-h-11";
const field = `${smallField} min-w-0`;
const label = "text-[13px] text-ink-2";

/**
 * The timetable page: the term, the classes and the breaks. A class is a repeating event, so everything here ends up
 * on the Day, Week and Month like any other event; this page only makes the setup one short pass.
 */
export function TimetableScreen({
  view,
  areas,
  today,
  suggested,
  actions,
  onSaved,
}: {
  /** Null until a term is set. */
  view: TimetableView | null;
  areas: readonly TimetableArea[];
  today: LocalDate;
  /** What the term fields hold on a first visit. */
  suggested: Term;
  actions: TimetableActions;
  /** Called after each save that went through, for a page that has to read its data again. */
  onSaved?: () => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<ClassView | "new" | null>(null);

  /** Runs one save. Resolves true when it went through, so a form knows to close. */
  function run(work: () => Promise<ActionResult>): Promise<boolean> {
    setError(null);
    setBusy(true);
    return new Promise((resolve) => {
      startTransition(async () => {
        const result = await reach(work());
        setBusy(false);
        if (result.ok) onSaved?.();
        else setError(result.error);
        resolve(result.ok);
      });
    });
  }

  const classes = view?.classes ?? [];
  const summary = !view
    ? "Set your term once and your classes fill every week of it."
    : `${classes.length === 0 ? "No classes yet" : classes.length === 1 ? "One class" : `${classes.length} classes`}, ${formatDayIn(view.term.start, today)} to ${formatDayIn(view.term.end, today)}.`;

  return (
    <div className="mx-auto max-w-[880px] px-4 pt-0.5 pb-14 rail:px-9 rail:pt-8">
      <PageHeader heading={<h1 className="headline">Timetable</h1>} controls={<GuideButton topics={NO_TOPICS} />}>
        <p className="page-summary">{summary}</p>
      </PageHeader>
      {/* Under the header, as on Due and Countdowns, so a failed save is read where the page starts and not past the last form. */}
      <p role="status" className="mt-4 min-h-5 text-[13px] font-medium text-ink empty:mt-0 empty:min-h-0">
        {error}
      </p>

      {/* Once there is a timetable it comes first; the term, set once and seldom changed, moves to the end. */}
      {!view && <TermSection view={null} suggested={suggested} busy={busy} save={(term) => run(() => actions.saveTerm(term))} />}

      {view && (
        <>
          <TimetableWeek view={view} areas={areas} today={today} />
          <ClassesSection
            view={view}
            areas={areas}
            editing={editing}
            setEditing={setEditing}
            busy={busy}
            add={(input) => run(() => actions.addClass(input))}
            update={(id, input) => run(() => actions.updateClass(id, input))}
            remove={(id) => run(() => actions.removeClass(id))}
          />
          <BreaksSection view={view} today={today} busy={busy} save={(breaks) => run(() => actions.saveBreaks(breaks))} />
          <TermSection view={view} suggested={suggested} busy={busy} save={(term) => run(() => actions.saveTerm(term))} />
        </>
      )}
    </div>
  );
}

function Heading({ id, children }: { id: string; children: string }) {
  return (
    <h2 id={id} className="font-display text-xl font-medium">
      {children}
    </h2>
  );
}

function TermSection({ view, suggested, busy, save }: { view: TimetableView | null; suggested: Term; busy: boolean; save: (term: Term) => Promise<boolean> }) {
  const id = useId();
  const current = view?.term ?? suggested;
  const [start, setStart] = useState<string>(current.start);
  const [end, setEnd] = useState<string>(current.end);
  const changed = !view || start !== view.term.start || end !== view.term.end;

  function submit(e: FormEvent) {
    e.preventDefault();
    void save({ start: start as LocalDate, end: end as LocalDate });
  }

  return (
    <section aria-labelledby={`${id}-h`} className={view ? "mt-10" : "mt-2"}>
      <Heading id={`${id}-h`}>Term</Heading>
      <p className="mt-1.5 max-w-[60ch] text-ink-2">
        {view ? "Classes start on the first matching day and stop after the last day." : "The first and last day of classes. You can change them later and every class follows."}
      </p>
      <form onSubmit={submit} className="mt-3 flex flex-wrap items-end gap-x-4 gap-y-3 max-rail:gap-x-2">
        <label className="grid gap-1 max-rail:min-w-32 max-rail:flex-1">
          <span className={label}>First day</span>
          <input type="date" required value={start} onChange={(e) => setStart(e.target.value)} className={field} />
        </label>
        <label className="grid gap-1 max-rail:min-w-32 max-rail:flex-1">
          <span className={label}>Last day</span>
          <input type="date" required value={end} min={start} onChange={(e) => setEnd(e.target.value)} className={field} />
        </label>
        {changed && (
          <button type="submit" disabled={busy} className={quietButton}>
            {view ? "Save term" : "Set term"}
          </button>
        )}
      </form>
    </section>
  );
}

/** A class's weekly times: "Mon, Wed, 09:00 to 10:00". The class page reads it too. */
export function describe(c: ClassView, clock: "12" | "24"): string {
  const days = c.days.length === 7 ? "Every day" : [...c.days].sort((a, b) => WEEKDAYS.indexOf(a) - WEEKDAYS.indexOf(b)).map((d) => DAY_NAME[d].slice(0, 3)).join(", ");
  return `${days}, ${formatMinutes(c.start, clock)} to ${formatMinutes((c.start + c.length) % 1440, clock)}`;
}

function ClassesSection({
  view,
  areas,
  editing,
  setEditing,
  busy,
  add,
  update,
  remove,
}: {
  view: TimetableView;
  areas: readonly TimetableArea[];
  editing: ClassView | "new" | null;
  setEditing: (next: ClassView | "new" | null) => void;
  busy: boolean;
  add: (input: ClassInput) => Promise<boolean>;
  update: (id: string, input: ClassInput) => Promise<boolean>;
  remove: (id: string) => Promise<boolean>;
}) {
  const id = useId();
  const clock = useClock();
  const areaOf = (areaId: string | null) => areas.find((a) => a.id === areaId);

  return (
    <section aria-labelledby={`${id}-h`} className="mt-10">
      <Heading id={`${id}-h`}>Classes</Heading>
      {view.classes.length === 0 && editing === null ? (
        <div className="mt-3">
          <p className="max-w-[60ch] text-ink-2">No classes yet. Add the first and it appears on every week of the term.</p>
          <button type="button" onClick={() => setEditing("new")} className={`${quietButton} mt-3`}>
            Add a class
          </button>
        </div>
      ) : (
        <>
          {view.classes.length > 0 && (
            <ul className="surface mt-3 overflow-hidden px-3 py-1.5 [&_li:last-child]:border-b-0">
              {view.classes.map((c) => (
                <li key={c.id} className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-1 border-b border-rule-soft py-1.5">
                  <div className="min-w-0 px-2">
                    <Link href={`${TIMETABLE_PATH}/${c.id}`} className="block max-w-full rounded hover:underline">
                      <AreaLabel name={c.name} color={areaOf(c.areaId)?.color ?? null} className="flex max-w-full text-[15px] text-ink" />
                    </Link>
                    {/* The room keeps to one line of its own when it does not fit: "Hall 3", never "Hall" and then "3". */}
                    <p className="flex flex-wrap gap-x-2.5 text-[13px] text-ink-2">
                      <span>{describe(c, clock)}</span>
                      {c.room && <span className="min-w-0 break-words">{c.room}</span>}
                    </p>
                  </div>
                  <button type="button" aria-label={`Edit ${c.name}`} onClick={() => setEditing(c)} className="rounded-md px-2 py-1 font-medium text-ink-2 hover:bg-hover hover:text-ink active:bg-press pointer-coarse:min-h-11">
                    Edit
                  </button>
                  <span className="max-rail:hidden">
                    <ConfirmDelete compact label={`Remove ${c.name}`} prompt="Remove this class from every week?" onConfirm={() => void remove(c.id)} />
                  </span>
                </li>
              ))}
            </ul>
          )}
          {editing === null && (
            <button type="button" disabled={view.classes.length >= CLASSES_MAX} onClick={() => setEditing("new")} className={`${quietButton} mt-3`}>
              Add a class
            </button>
          )}
        </>
      )}
      {editing !== null && (
        <ClassForm
          key={editing === "new" ? "new" : editing.id}
          initial={editing === "new" ? null : editing}
          areas={areas}
          busy={busy}
          cancel={() => setEditing(null)}
          remove={
            editing === "new"
              ? undefined
              : async () => {
                  if (await remove(editing.id)) setEditing(null);
                }
          }
          save={async (input) => {
            const ok = editing === "new" ? await add(input) : await update(editing.id, input);
            if (ok) setEditing(null);
          }}
        />
      )}
    </section>
  );
}

function ClassForm({
  initial,
  areas,
  busy,
  save,
  cancel,
  remove,
}: {
  initial: ClassView | null;
  areas: readonly TimetableArea[];
  busy: boolean;
  save: (input: ClassInput) => Promise<void>;
  cancel: () => void;
  /** Takes the class away. Drawn on a phone, where the row has no room for it. */
  remove?: () => Promise<void>;
}) {
  const id = useId();
  const clock = useClock();
  const [name, setName] = useState(initial?.name ?? "");
  const [room, setRoom] = useState(initial?.room ?? "");
  const [days, setDays] = useState<Weekday[]>(initial?.days ?? []);
  const [start, setStart] = useState(initial ? formatMinutes(initial.start, clock) : "");
  const [end, setEnd] = useState(initial ? formatMinutes((initial.start + initial.length) % 1440, clock) : "");
  const [areaId, setAreaId] = useState<string>(initial?.areaId ?? "");
  const [problem, setProblem] = useState<string | null>(null);
  const placeholder = clock === "24" ? "hh:mm" : "h:mm am";

  function submit(e: FormEvent) {
    e.preventDefault();
    const time = timeFrom(start, end);
    if (!name.trim()) return setProblem("Give the class a name.");
    if (days.length === 0) return setProblem("Pick at least one weekday.");
    if (!time || end.trim() === "") return setProblem(`Enter a start and an end time, such as ${clock === "24" ? "09:00 and 10:00" : "9:00 am and 10:00 am"}.`);
    setProblem(null);
    void save({ name: name.trim(), room: room.trim(), days, start: time.start, length: time.length, areaId: (areaId || null) as ClassInput["areaId"] });
  }

  const toggle = (day: Weekday) => setDays((now) => (now.includes(day) ? now.filter((d) => d !== day) : [...now, day]));

  return (
    <form onSubmit={submit} aria-label={initial ? `Edit ${initial.name}` : "New class"} className="surface mt-3 grid gap-4 p-4" noValidate>
      <div className="flex flex-wrap gap-x-4 gap-y-3">
        <label className="grid min-w-[12rem] flex-1 gap-1">
          <span className={label}>Class</span>
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={CLASS_NAME_MAX} autoComplete="off" autoFocus className={field} />
        </label>
        <label className="grid min-w-[8rem] gap-1">
          <span className={label}>Room (optional)</span>
          <input value={room} onChange={(e) => setRoom(e.target.value)} maxLength={ROOM_MAX} autoComplete="off" className={field} />
        </label>
      </div>

      <fieldset className="grid gap-1.5">
        <legend className={label}>Days</legend>
        <div className="flex flex-wrap gap-1.5 max-rail:grid max-rail:grid-cols-7 max-rail:gap-1">
          {WEEKDAYS.map((d) => (
            <button
              key={d}
              type="button"
              aria-pressed={days.includes(d)}
              aria-label={DAY_NAME[d]}
              onClick={() => toggle(d)}
              className="min-w-11 rounded-md border border-rule px-2.5 py-1.5 text-ink hover:bg-hover active:bg-press aria-pressed:border-ink aria-pressed:bg-hover aria-pressed:font-medium max-rail:min-w-0 max-rail:px-0 pointer-coarse:min-h-11"
            >
              {DAY_NAME[d].slice(0, 3)}
            </button>
          ))}
        </div>
      </fieldset>

      <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
        <label className="grid gap-1">
          <span className={label}>Starts</span>
          <input value={start} onChange={(e) => setStart(e.target.value)} placeholder={placeholder} inputMode={clock === "24" ? "numeric" : "text"} autoComplete="off" className={`${field} w-[10ch] text-center`} />
        </label>
        <label className="grid gap-1">
          <span className={label}>Ends</span>
          <input value={end} onChange={(e) => setEnd(e.target.value)} placeholder={placeholder} inputMode={clock === "24" ? "numeric" : "text"} autoComplete="off" className={`${field} w-[10ch] text-center`} />
        </label>
        {areas.length > 0 && (
          <div className="grid gap-1">
            <span id={`${id}-area`} className={label}>
              Area, which sets its colour
            </span>
            <Picker
              look="field"
              label="Area"
              value={areaId}
              options={[{ value: "", label: "No area" }, ...areas.map((a) => ({ value: a.id, label: a.name }))]}
              onChange={setAreaId}
            />
          </div>
        )}
      </div>

      <p role="status" className="min-h-5 text-[13px] text-ink-2">
        {problem}
      </p>
      <div className="flex gap-2">
        <button type="submit" disabled={busy} className={quietButton}>
          {initial ? "Save class" : "Add class"}
        </button>
        <button type="button" onClick={cancel} className="rounded-md px-3 py-1.5 font-medium text-ink-2 hover:bg-hover hover:text-ink active:bg-press pointer-coarse:min-h-11">
          Cancel
        </button>
        {remove && (
          <span className="ml-auto rail:hidden">
            <ConfirmDelete compact label={`Remove ${initial?.name}`} prompt="Remove this class from every week?" onConfirm={() => void remove()} />
          </span>
        )}
      </div>
    </form>
  );
}

function BreaksSection({ view, today, busy, save }: { view: TimetableView; today: LocalDate; busy: boolean; save: (breaks: Break[]) => Promise<boolean> }) {
  const id = useId();
  const [name, setName] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [problem, setProblem] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!from) return setProblem("Enter the first day of the break.");
    setProblem(null);
    const last = (to || from) as LocalDate;
    const ok = await save([...view.breaks, { from: from as LocalDate, to: last, name: name.trim() }]);
    if (ok) {
      setName("");
      setFrom("");
      setTo("");
    }
  }

  const range = (b: Break) => (b.from === b.to ? formatDayIn(b.from, today) : `${formatDayIn(b.from, today)} to ${formatDayIn(b.to, today)}`);

  return (
    <section aria-labelledby={`${id}-h`} className="mt-10">
      <Heading id={`${id}-h`}>Breaks</Heading>
      <p className="mt-1.5 max-w-[60ch] text-ink-2">Holidays and half terms. Classes skip these days; take a break away and they come back.</p>
      {view.breaks.length > 0 ? (
        <ul className="surface mt-3 overflow-hidden px-3 py-1.5 [&_li:last-child]:border-b-0">
          {view.breaks.map((b, i) => (
            <li key={`${b.from}-${b.to}-${i}`} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-1 border-b border-rule-soft py-1.5">
              <div className="min-w-0 px-2">
                <p className="truncate text-[15px] text-ink">{b.name || "Break"}</p>
                <p className="truncate text-[13px] text-ink-2">{range(b)}</p>
              </div>
              <ConfirmDelete
                compact
                label={`Remove ${b.name || "the break"} ${range(b)}`}
                prompt="Remove this break? Classes come back on those days."
                onConfirm={() => void save(view.breaks.filter((_, at) => at !== i))}
              />
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-3 text-ink-3">No breaks yet. Add the first day off below.</p>
      )}
      {view.breaks.length < BREAKS_MAX && (
        <form onSubmit={submit} noValidate aria-label="Add a break" className="mt-3 flex flex-wrap items-end gap-x-4 gap-y-3">
          <label className="grid min-w-[10rem] gap-1">
            <span className={label}>Name (optional)</span>
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} autoComplete="off" className={field} />
          </label>
          <label className="grid gap-1">
            <span className={label}>From</span>
            <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className={field} />
          </label>
          <label className="grid gap-1">
            <span className={label}>To (blank for one day)</span>
            <input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} className={field} />
          </label>
          <button type="submit" disabled={busy} className={quietButton}>
            Add break
          </button>
        </form>
      )}
      <p role="status" className="mt-1.5 min-h-5 text-[13px] text-ink-2">
        {problem}
      </p>
    </section>
  );
}
