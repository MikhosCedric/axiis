"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useLayoutEffect, useRef, useState, useTransition, type FormEvent, type ReactNode, type RefObject } from "react";
import { AccentPicker, useAppearance } from "@/components/appearance-picker";
import { AreaMark } from "@/components/area-mark";
import { Segmented } from "@/components/segmented";
import { readAccent, saveAccent, type Accent } from "@/components/shell/appearance";
import { useAreas } from "@/components/shell/areas-context";
import { useClock } from "@/components/shell/clock-context";
import { TOUR_COOKIE, type Theme } from "@/components/shell/cookies";
import { useQueueCapture } from "@/components/shell/outbox";
import { applyTheme, useTheme } from "@/components/shell/theme-toggle";
import { addAreaAction } from "@/features/account/actions";
import { captureAction } from "@/features/today/actions";
import { firstCapturedLine, momentHere, parseCapture, previewWords, type CaptureArea, type Captured } from "@/features/today/capture-syntax";
import { TITLE_MAX } from "@/features/today/model";
import { formatHour } from "@/lib/clock";
import { reach, UNREACHABLE } from "@/lib/reach";
import { landingOf, TRY_LINES } from "./model";
import styles from "./welcome.module.css";

const STEPS = 3;
/** As long as the exit in welcome.module.css, so the dialog leaves the page once it has faded. */
const LEAVE_MS = 200;
const AREA_NAME_MAX = 40;

const primary = "press h-11 rounded-xl bg-ink px-5 font-medium text-paper hover:opacity-90 max-rail:h-[50px] max-rail:w-full max-rail:text-[17px]";
const quiet = "press h-11 rounded-xl px-4 font-medium text-ink-2 hover:bg-hover hover:text-ink max-rail:h-[50px]";
// 16px on a phone, or iOS zooms the page in when the field takes focus.
const field =
  "h-11 w-full min-w-0 rounded-xl border border-rule bg-paper px-3.5 text-ink placeholder:text-ink-3 max-rail:h-[50px] max-rail:text-base";

/** The first login's three screens: what Axiis is, how it looks and what it is for, and a first real task. */
export function WelcomeDialog({ theme, accent, onClosed }: { theme: Theme; accent: Accent; onClosed: () => void }) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const leaving = useRef(false);
  const [step, setStep] = useState(0);
  /** The first task is in, so there is nothing left to skip. */
  const [added, setAdded] = useState(false);
  const titleId = useId();

  // The server draws it open, so a new account never sees the page flash first. Awake, it becomes a real modal: the
  // page behind goes inert and focus stays inside. The attribute is taken off first since an open dialog cannot be made one.
  useLayoutEffect(() => {
    const el = dialog.current;
    if (!el || el.matches(":modal")) return;
    el.removeAttribute("open");
    el.showModal();
    heading.current?.focus({ preventScroll: true });
  }, []);

  const drawn = useRef(step);
  useEffect(() => {
    if (drawn.current === step) return;
    drawn.current = step;
    heading.current?.focus({ preventScroll: true });
  }, [step]);

  /** Done or skipped: remembered on this device, so it shows again only when the Guide asks for it. */
  function finish(href?: string) {
    if (leaving.current) return;
    leaving.current = true;
    document.cookie = `${TOUR_COOKIE}=done; path=/; max-age=31536000; samesite=lax`;
    dialog.current?.close();
    if (href) router.push(href);
    // Today as it was fetched while the welcome was due would open it again.
    router.refresh();
    window.setTimeout(onClosed, LEAVE_MS);
  }

  return (
    <dialog
      ref={dialog}
      open
      data-welcome=""
      aria-labelledby={titleId}
      className={styles.dialog}
      onCancel={(e) => {
        e.preventDefault();
        finish();
      }}
      // A browser may close it on a second Escape without asking first.
      onClose={() => finish()}
    >
      <div className={styles.top}>
        <p className="text-[13px] text-ink-3 tabular">
          <span className="sr-only">Welcome, </span>
          {step + 1} of {STEPS}
        </p>
        {!added && (
          <button type="button" onClick={() => finish()} className="press -mr-2 min-h-9 rounded-lg px-2.5 font-medium text-ink-2 hover:bg-hover hover:text-ink pointer-coarse:min-h-11">
            Skip
          </button>
        )}
      </div>
      {step === 0 && <Hello heading={heading} titleId={titleId} onNext={() => setStep(1)} />}
      {step === 1 && <Yours heading={heading} titleId={titleId} theme={theme} accent={accent} onBack={() => setStep(0)} onNext={() => setStep(2)} />}
      {step === 2 && <FirstTask heading={heading} titleId={titleId} onBack={() => setStep(1)} onAdded={() => setAdded(true)} onDone={finish} />}
    </dialog>
  );
}

type StepProps = { heading: RefObject<HTMLHeadingElement | null>; titleId: string };

function Heading({ heading, titleId, large = false, children }: StepProps & { large?: boolean; children: ReactNode }) {
  return (
    <h2 ref={heading} id={titleId} tabIndex={-1} className={`font-display leading-[1.1] font-medium tracking-[-0.015em] text-balance outline-none ${large ? "text-[36px]" : "text-[30px]"}`}>
      {children}
    </h2>
  );
}

const POINTS: { term: string; says: string; art: ReactNode }[] = [
  {
    term: "Write it down",
    says: "Type “essay due friday” and the date is kept for you.",
    art: (
      <>
        <rect x="4" y="14" width="40" height="20" rx="7" className={styles.block} />
        <path d="M11 24h17" />
        <path d="M34 19v10" className={styles.now} />
      </>
    ),
  },
  {
    term: "See your day",
    says: "Classes, tasks and free time on one page.",
    art: (
      <>
        <path d="M4 7h40M4 24h40M4 41h40" className={styles.faint} />
        <rect x="14" y="9.5" width="28" height="12" rx="4" className={styles.solid} />
        <path d="M9 32h35" className={styles.now} />
        <circle cx="7" cy="32" r="3" className={styles.dot} />
      </>
    ),
  },
  {
    term: "Plan it",
    says: "Put a task in your free time, and move it when the day changes.",
    art: (
      <>
        <rect x="5" y="5" width="38" height="11" rx="4" className={styles.block} />
        <rect x="6" y="19.5" width="36" height="10" rx="4" strokeDasharray="4 4.2" />
        <rect x="5" y="33" width="38" height="11" rx="4" className={styles.block} />
      </>
    ),
  },
];

function Hello({ heading, titleId, onNext }: StepProps & { onNext: () => void }) {
  return (
    <div className={styles.step}>
      <div className={`${styles.body} ${styles.centred}`}>
        {/* The mark draws itself: the two axes cross, the ticks land, then now. */}
        <svg viewBox="0 0 32 32" width="92" height="92" aria-hidden="true" className={styles.mark}>
          <path d="M5 20.5h22" pathLength="1" />
          <path d="M12 27V5" pathLength="1" />
          <path d="M19.5 25v-9" pathLength="1" />
          <path d="M24.5 25v-9" pathLength="1" />
          <circle cx="12" cy="20.5" r="3.75" />
        </svg>
        <div className="mt-7">
          <Heading heading={heading} titleId={titleId} large>
            Welcome to Axiis
          </Heading>
        </div>
        <dl className="mt-8 grid gap-6">
          {POINTS.map((p) => (
            <div key={p.term} className="grid grid-cols-[48px_minmax(0,1fr)] content-center gap-x-5">
              <svg viewBox="0 0 48 48" width="48" height="48" aria-hidden="true" className={`${styles.art} row-span-2`}>
                {p.art}
              </svg>
              <dt className="font-semibold text-ink">{p.term}</dt>
              <dd className="leading-snug text-ink-2">{p.says}</dd>
            </div>
          ))}
        </dl>
      </div>
      <div className={styles.foot}>
        <button type="button" onClick={onNext} className={primary}>
          Continue
        </button>
      </div>
    </div>
  );
}

const THEME_SEGMENTS = [
  { key: "system", label: "System" },
  { key: "light", label: "Light" },
  { key: "dark", label: "Dark" },
];

function Yours({ heading, titleId, theme, accent, onBack, onNext }: StepProps & { theme: Theme; accent: Accent; onBack: () => void; onNext: () => void }) {
  const shownTheme = useTheme(theme);
  const shownAccent = useAppearance(readAccent, "accent", accent);
  const areas = useAreas();
  const input = useRef<HTMLInputElement>(null);
  const nameId = useId();
  const [name, setName] = useState("");
  const [added, setAdded] = useState<{ id: string; name: string }[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saving, startSaving] = useTransition();

  /** Adds the area typed, then goes on. One that could not be saved stays in the field, with the reason under it. */
  function add(typed: string, then: () => void) {
    setError(null);
    startSaving(async () => {
      const result = await reach(addAreaAction(typed));
      if (!result.ok) {
        setError(result.error);
        input.current?.focus();
        return;
      }
      setAdded((list) => [...list, { id: result.id, name: typed }]);
      setName("");
      then();
    });
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    if (name.trim() && !saving) add(name.trim(), () => input.current?.focus());
  }

  // The ones every account starts with too, so it is plain that this is the list in the side panel.
  const shown = [...(areas ?? []), ...added.filter((a) => !areas?.some((x) => x.id === a.id))];

  /** A name left in the field is saved on the way out, not lost. */
  function next() {
    if (saving) return;
    if (name.trim()) add(name.trim(), onNext);
    else onNext();
  }

  return (
    <div className={styles.step}>
      <div className={styles.body}>
        <Heading heading={heading} titleId={titleId}>
          Make it yours
        </Heading>
        <p className="mt-2 text-ink-2">You can change all of this later in Settings.</p>

        <h3 className="mt-7 font-semibold text-ink">Theme</h3>
        <Segmented
          label="Theme"
          segments={THEME_SEGMENTS}
          chosen={shownTheme}
          onChoose={(key) => applyTheme(key as Theme)}
          className="mt-2 h-[38px] w-full pointer-coarse:h-11 [&>.segment]:flex-1 [&>.segment]:justify-center"
        />
        <h3 className="mt-6 font-semibold text-ink">Accent</h3>
        <AccentPicker value={shownAccent} onChoose={saveAccent} />

        <form onSubmit={submit} autoComplete="off" className="mt-6">
          <label htmlFor={nameId} className="font-semibold text-ink">
            Your areas
          </label>
          <p id={`${nameId}-hint`} className="mt-0.5 leading-snug text-ink-2">
            Groups for your tasks, each with its own colour. Add a subject, a job or a hobby.
          </p>
          <div className="mt-2.5 flex gap-2">
            <input
              ref={input}
              id={nameId}
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={AREA_NAME_MAX}
              placeholder="Biology"
              enterKeyHint="done"
              aria-describedby={`${nameId}-hint ${nameId}-status`}
              aria-invalid={error ? true : undefined}
              className={field}
            />
            <button type="submit" disabled={!name.trim()} aria-disabled={saving || undefined} className="press flex-none rounded-xl bg-press px-4 font-medium text-ink disabled:text-ink-3">
              Add
            </button>
          </div>
          <p id={`${nameId}-status`} role="status" className={error ? "mt-2 text-ink" : "sr-only"}>
            {error ?? (added.length ? `${added[added.length - 1].name} added.` : "")}
          </p>
        </form>
        {shown.length > 0 && (
          <ul aria-label="Your areas" className="mt-3 flex flex-wrap gap-2">
            {shown.map((a) => (
              <li key={a.id} className={`${styles.chip} inline-flex min-w-0 items-center gap-2 rounded-full bg-press px-3 py-1.5 text-[13px] font-medium text-ink`}>
                <AreaMark color={areas?.find((x) => x.id === a.id)?.color ?? null} />
                <span className="truncate">{a.name}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className={styles.foot}>
        <button type="button" onClick={onBack} className={quiet}>
          Back
        </button>
        <button type="button" onClick={next} aria-disabled={saving || undefined} className={primary}>
          Continue
        </button>
      </div>
    </div>
  );
}

function FirstTask({ heading, titleId, onBack, onAdded, onDone }: StepProps & { onBack: () => void; onAdded: () => void; onDone: (href?: string) => void }) {
  const clock = useClock();
  const areas = useAreas();
  const queue = useQueueCapture();
  const input = useRef<HTMLInputElement>(null);
  const fieldId = useId();
  const [value, setValue] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [kept, setKept] = useState(false);
  const [made, setMade] = useState<Captured | null>(null);
  const [saving, startSaving] = useTransition();
  const preview = value.trim() ? previewWords(parseCapture(value, { areas: areas as readonly CaptureArea[] | undefined }), clock, momentHere()) : null;

  // A keyboard is at hand on a computer; on a phone it would cover the examples before they are read.
  useEffect(() => {
    if (window.matchMedia("(pointer: fine)").matches) input.current?.focus({ preventScroll: true });
  }, []);

  function submit(e: FormEvent) {
    e.preventDefault();
    const typed = value.trim();
    if (!typed || saving) return;
    setProblem(null);
    startSaving(async () => {
      const result = await reach(captureAction(typed));
      if (result.ok) {
        setMade(result);
        onAdded();
        setValue("");
        // Its own words say where it went, so the keyboard goes and the picture is in view.
        input.current?.blur();
        heading.current?.focus({ preventScroll: true });
        return;
      }
      if (result.error === UNREACHABLE && queue?.(typed).ok) {
        setKept(true);
        onAdded();
        setValue("");
        return;
      }
      setProblem(result.error);
    });
  }

  const line = made && firstCapturedLine(made, clock);
  const done = made !== null || kept;

  return (
    <div className={styles.step}>
      <div className={styles.body}>
        <Heading heading={heading} titleId={titleId}>
          {done ? "That’s all there is to it" : "Add your first task"}
        </Heading>
        {!done && (
          <>
            <p className="mt-2 text-ink-2">Something real you have to do. Say when in your own words.</p>
            <form onSubmit={submit} autoComplete="off" className="mt-6">
              <label htmlFor={fieldId} className="sr-only">
                Your first task
              </label>
              <div className="flex gap-2">
                <input
                  ref={input}
                  id={fieldId}
                  value={value}
                  onChange={(e) => setValue(e.target.value)}
                  maxLength={TITLE_MAX}
                  placeholder="What needs doing?"
                  enterKeyHint="done"
                  aria-describedby={`${fieldId}-says`}
                  className={field}
                />
                <button type="submit" disabled={!value.trim()} aria-disabled={saving || undefined} className="press flex-none rounded-xl bg-ink px-5 font-medium text-paper disabled:bg-press disabled:text-ink-3">
                  Add
                </button>
              </div>
              <p id={`${fieldId}-says`} role="status" className="mt-2 min-h-5 text-[13px] text-ink-2 first-letter:uppercase">
                {problem ?? preview}
              </p>
            </form>
            <h3 className="mt-4 font-semibold text-ink">Or try one of these</h3>
            <ul className="mt-2 flex flex-wrap gap-2">
              {TRY_LINES.map((t) => (
                <li key={t}>
                  <button
                    type="button"
                    onClick={() => {
                      setValue(t);
                      setProblem(null);
                      input.current?.focus({ preventScroll: true });
                    }}
                    className="press rounded-full bg-press px-3.5 py-2 text-left text-ink hover:bg-hover pointer-coarse:min-h-11"
                  >
                    {t}
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
        {made && line && (
          <>
            <p role="status" className="mt-2 text-ink-2">
              {line.text}
            </p>
            <Landed made={made} color={areas?.find((a) => a.name === made.area)?.color ?? null} />
            <p className="mt-5 text-ink-2">
              <span className="rail:hidden">The plus button adds the next one, from any page.</span>
              <span className="max-rail:hidden">
                Press <kbd className="rounded-md border border-rule px-1.5 py-0.5 font-sans text-[13px] text-ink">C</kbd> to add the next one, from any page.
              </span>{" "}
              {line.link.href !== "/today" && (
                <Link
                  href={line.link.href}
                  onClick={(e) => {
                    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
                    e.preventDefault();
                    onDone(line.link.href);
                  }}
                  className="font-medium text-ink underline underline-offset-2"
                >
                  {line.link.label}
                </Link>
              )}
            </p>
          </>
        )}
        {kept && (
          <p role="status" className="mt-2 text-ink-2">
            Saved on this device. It will be sent when you are back online.
          </p>
        )}
      </div>
      <div className={styles.foot}>
        {!done && (
          <button type="button" onClick={onBack} className={`${quiet} mr-auto -ml-4`}>
            Back
          </button>
        )}
        {done && (
          <button type="button" onClick={() => onDone()} className={primary}>
            Open my day
          </button>
        )}
      </div>
    </div>
  );
}

/** A small picture of the day the task went to, with the task dropping into its place. The sentence above it says the same. */
function Landed({ made, color }: { made: Captured; color: string | null }) {
  const clock = useClock();
  const at = landingOf(made);
  const tint = { "--tint": color ? `var(--area-${color})` : "var(--ink-3)" } as React.CSSProperties;
  const block = (
    <span className={`${styles.landed} truncate`} style={tint}>
      {made.title}
    </span>
  );
  return (
    <div aria-hidden="true" data-landed={at.place} className="mt-5 rounded-2xl border border-rule-soft bg-paper p-4">
      <p className="text-[13px] font-semibold text-ink first-letter:uppercase">{at.place === "inbox" ? "Inbox" : at.day}</p>
      {at.place === "hours" ? (
        <div className={styles.hours}>
          {at.hours.map((h) => (
            <span key={h} className="tabular">
              {formatHour(h / 60, clock)}
            </span>
          ))}
          <div className={styles.slot} style={{ top: `${at.top * 100}%`, height: `${at.height * 100}%` }}>
            {block}
          </div>
        </div>
      ) : (
        <div className="mt-2.5 grid gap-1.5">
          <span className="text-xs text-ink-3">{at.place === "day" ? "Any time" : at.due ? `Due ${at.due}` : "No day yet"}</span>
          <div className="h-10">{block}</div>
        </div>
      )}
    </div>
  );
}
