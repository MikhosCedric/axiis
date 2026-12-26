"use client";

import { useEffect, useId, useRef, useState, useTransition, type KeyboardEvent } from "react";
import { tellNews } from "@/components/news-bus";
import { Picker } from "@/components/picker";
import { useClock } from "@/components/shell/clock-context";
import { durationWords } from "@/domain/estimate";
import type { LocalDate } from "@/domain/item";
import { SessionsIcon } from "@/features/detail/icons";
import { Row, rowButton } from "@/features/detail/rows";
import { formatDayIn, formatDayShort } from "@/features/today/format";
import { formatMinutes } from "@/lib/clock";
import { reach } from "@/lib/reach";
import type { SessionActions, SessionChoice } from "./model";
import { LENGTHS, TOTALS, type Part, type Session } from "./plan";

const PART_WORDS: Record<Part, string> = { morning: "Mornings first", afternoon: "Afternoons first", evening: "Evenings first" };
/** More sessions than this are counted instead of listed, so the Add button stays in sight. */
const LISTED = 6;

const many = (n: number) => `${n} session${n === 1 ? "" : "s"}`;

type Found = { sessions: (Session & { id: string })[]; asked: number };

/**
 * "Plan sessions" on a task with a due date: how much time it needs, in what pieces, and the free times Axiis found
 * for them before it is due. Nothing is stored until Add; the times on screen are the ones that are stored.
 */
export function SessionsRow({
  id,
  title,
  due,
  today,
  estimate,
  actions,
  onStatus,
}: {
  id: string;
  title: string;
  due: LocalDate;
  today: LocalDate;
  /** Its estimate in minutes, which is the total asked for first. */
  estimate: number | null;
  actions: SessionActions;
  onStatus: (message: string | null) => void;
}) {
  const clock = useClock();
  const headingId = useId();
  const opener = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const asked = useRef(0);
  const [open, setOpen] = useState(false);
  const [choice, setChoice] = useState<SessionChoice>({ total: 120, length: 60, part: "afternoon" });
  const [found, setFound] = useState<Found | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [looking, startLooking] = useTransition();
  const [saving, startSaving] = useTransition();

  /** Looks for times again. An answer to an earlier question is dropped. */
  function look(next: SessionChoice) {
    const turn = ++asked.current;
    setChoice(next);
    setError(null);
    startLooking(async () => {
      const result = await reach(actions.propose(id, next));
      if (turn !== asked.current) return;
      if (result.ok) setFound({ asked: result.asked, sessions: result.sessions.map((s) => ({ ...s, id: crypto.randomUUID() })) });
      else {
        setFound(null);
        setError(result.error);
      }
    });
  }

  function start() {
    onStatus(null);
    setOpen(true);
    look({ ...choice, total: estimate ?? choice.total });
  }

  function close() {
    asked.current += 1;
    setOpen(false);
    setFound(null);
    setError(null);
  }

  // Focus follows the part that opened, and goes back to the button that opened it.
  const was = useRef(false);
  useEffect(() => {
    if (open === was.current) return;
    was.current = open;
    (open ? heading : opener).current?.focus();
  }, [open]);

  function add() {
    if (!found) return;
    const { sessions } = found;
    setError(null);
    startSaving(async () => {
      const result = await reach(actions.add(id, sessions));
      if (!result.ok) {
        setError(result.error);
        return;
      }
      const news = `${many(sessions.length)} planned for ${title}.`;
      const undo = () =>
        void reach(actions.drop(sessions.map((s) => s.id))).then((back) => tellNews(back.ok ? `The sessions for ${title} are gone.` : back.error));
      if (!tellNews(news, undo)) onStatus(news);
      close();
    });
  }

  function onKeyDown(e: KeyboardEvent) {
    if (e.key !== "Escape" || e.defaultPrevented) return;
    e.preventDefault();
    e.stopPropagation();
    close();
  }

  if (!open)
    return (
      <Row icon={<SessionsIcon />}>
        <button ref={opener} type="button" onClick={start} className={`${rowButton} text-ink-3`}>
          Plan sessions
        </button>
      </Row>
    );

  const totals = [...new Set([...TOTALS, choice.total])].sort((a, b) => a - b);
  const rest = found ? found.sessions.length - LISTED : 0;
  return (
    <Row icon={<SessionsIcon />}>
      <section aria-labelledby={headingId} onKeyDown={onKeyDown} className="grid gap-2.5 pt-2 pb-1">
        <div>
          <h3 ref={heading} id={headingId} tabIndex={-1} className="font-medium outline-none">
            Plan sessions
          </h3>
          <p className="text-[13px] text-ink-2">In your free time, before it is due on {formatDayIn(due, today)}.</p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <Picker
            label="Time in all"
            value={String(choice.total)}
            options={totals.map((m) => ({ value: String(m), label: `${durationWords(m)} in all` }))}
            onChange={(v) => look({ ...choice, total: Number(v) })}
          />
          <Picker
            label="Each session"
            value={String(choice.length)}
            options={LENGTHS.map((m) => ({ value: String(m), label: `${durationWords(m)} each` }))}
            onChange={(v) => look({ ...choice, length: Number(v) })}
          />
          <Picker
            label="Time of day"
            value={choice.part}
            options={(Object.keys(PART_WORDS) as Part[]).map((p) => ({ value: p, label: PART_WORDS[p] }))}
            onChange={(v) => look({ ...choice, part: v as Part })}
          />
        </div>

        {found && (
          <ul aria-label="Free times found" aria-busy={looking} className={`text-[13.5px] tabular ${looking ? "opacity-55" : ""}`}>
            {found.sessions.slice(0, LISTED).map((s) => (
              <li key={s.id} className="flex justify-between gap-3 border-b border-rule-soft py-1.5">
                <span>{formatDayShort(s.on, today)}</span>
                <span className="text-ink-2">
                  {formatMinutes(s.start, clock)} to {formatMinutes(s.start + s.length, clock)}
                </span>
              </li>
            ))}
            {rest > 0 && <li className="py-1.5 text-ink-2">and {rest} more</li>}
          </ul>
        )}
        <p role="status" className="text-[13px] text-ink-2 empty:hidden">
          {error ??
            (looking && !found
              ? "Looking for free time."
              : found && found.sessions.length < found.asked
                ? `${found.sessions.length} of ${found.asked} fit before it is due.`
                : null)}
        </p>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={add}
            disabled={!found || looking || saving}
            className="h-9 rounded-full bg-ink px-4 text-[13.5px] font-medium text-paper hover:opacity-90 disabled:cursor-default disabled:bg-hover disabled:text-ink-3 pointer-coarse:h-11"
          >
            {saving ? "Adding" : found ? `Add ${many(found.sessions.length)}` : "Add sessions"}
          </button>
          <button type="button" onClick={close} className="h-9 rounded-full px-3 text-[13.5px] font-medium text-ink-2 hover:bg-hover hover:text-ink active:bg-press pointer-coarse:h-11">
            Cancel
          </button>
        </div>
      </section>
    </Row>
  );
}
