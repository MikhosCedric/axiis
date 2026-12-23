"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore, useTransition, type FormEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useClock } from "@/components/shell/clock-context";
import { useWeekStart } from "@/components/shell/week-start-context";
import { useAreas, type NamedArea } from "@/components/shell/areas-context";
import { AreaMark } from "@/components/area-mark";
import { captureAction as serverCapture, captureLinesAction, captureListAction } from "./actions";
import { oneLine, pastedLines, shortName } from "./capture-paste";
import type { ActionResult, CaptureResult } from "./commands";
import type { LocalDate } from "@/domain/item";
import {
  CAPTURE_EXAMPLES,
  CAPTURE_LEAD,
  capturedLine,
  firstCapturedLine,
  momentHere,
  parseCapture,
  previewWords,
  type CaptureArea,
  type Moment,
} from "./capture-syntax";
import { filteredArea, withDefaultArea } from "./capture-area";
import { CAPTURE_PARAM, readPrefill } from "./capture-prefill";
import { TITLE_MAX } from "./model";
import { useQueueCapture } from "@/components/shell/outbox";
import { reach, UNREACHABLE } from "@/lib/reach";
import { pickTemplate, templateCommand } from "@/domain/template-name";
import { insertTemplateAction } from "@/features/templates/actions";
import { useTemplates } from "@/features/templates/context";
import { insertedLine } from "@/features/templates/model";

/** How long a new item wears the accent ring once it shows up. */
const MARK_MS = 2400;
/** How long to wait for the new item to render before giving up on marking it. */
const LOOK_MS = 4000;

/**
 * Rings the element that draws item `id` once it appears: a Score beam or chip
 * and a Week chip carry `data-item`, an Inbox row's title carries `data-open`.
 * The page is not scrolled, so the field stays put for the next thought.
 * Returns a function that stops looking and takes the ring off.
 */
function markWhenShown(id: string): () => void {
  const selector = `[data-item="${CSS.escape(id)}"], [data-open="${CSS.escape(id)}"]`;
  const giveUp = Date.now() + LOOK_MS;
  let frame = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let marked: Element | null = null;
  const look = () => {
    marked = document.querySelector(selector);
    if (marked) {
      marked.setAttribute("data-captured", "");
      timer = setTimeout(() => marked?.removeAttribute("data-captured"), MARK_MS);
    } else if (Date.now() < giveUp) {
      frame = requestAnimationFrame(look);
    }
  };
  look();
  return () => {
    cancelAnimationFrame(frame);
    clearTimeout(timer);
    marked?.removeAttribute("data-captured");
  };
}

/** How long each first-day example stays in the placeholder. */
const EXAMPLE_MS = 3500;

/** The first-day placeholder: each capture example in turn, or the first one only when motion is reduced. */
function useExample(on: boolean): string {
  const [at, setAt] = useState(0);
  useEffect(() => {
    if (!on || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = window.setInterval(() => setAt((i) => (i + 1) % CAPTURE_EXAMPLES.length), EXAMPLE_MS);
    return () => window.clearInterval(id);
  }, [on]);
  return CAPTURE_EXAMPLES[on ? at : 0];
}

type Status = { text: string; error: boolean; link?: { href: string; label: string } };

/** What a pasted block of lines may become: one task a line, or a checklist named by the first line with the rest as its lines. */
/** A screen's own capture: the line, and the day the page shows when it has one. */
type ScreenCapture = (title: string, viewed?: LocalDate) => Promise<CaptureResult | ActionResult>;

export type PasteActions = {
  /** `viewed`: the day the page shows, which a pasted line with a bare time lands on. */
  items: (lines: string[], viewed?: LocalDate) => Promise<CaptureResult | ActionResult>;
  list: (lines: string[]) => Promise<CaptureResult | ActionResult>;
};

const serverPaste: PasteActions = { items: captureLinesAction, list: captureListAction };

const OFFER_BUTTON =
  "press rounded-full bg-hover px-2.5 py-0.5 font-medium text-ink hover:bg-press active:bg-press pointer-coarse:px-3.5 pointer-coarse:py-2";

const noChange = () => () => {};

/**
 * Where everything is typed in. It takes no room in the page: it is a card that waits out of sight near the top of the
 * screen and comes in when Create, or C, gives it focus (`composer` in globals.css). On a phone it lies over a scrim, at the
 * very top because a keyboard covers the foot; on a wider screen the page behind stays live, and a press on it closes the
 * card and still lands. A first day keeps the field in the page, where it leads.
 */
export function CaptureField({
  captureAction,
  pasteActions,
  label = "Capture anything",
  placeholder = "Capture",
  plans = true,
  firstDay = false,
  screenStatus,
  viewedDay,
}: {
  // Some screens still type their capture as a plain ActionResult; the server sends the full CaptureResult.
  // The app's own (the default) when not given; a screen's own gets the viewed day as its second argument.
  captureAction?: ScreenCapture | typeof serverCapture;
  /** What a pasted block of lines is offered as. The app's own capture gets the app's own; a screen with another capture offers nothing unless it says. */
  pasteActions?: PasteActions;
  label?: string;
  placeholder?: string;
  /** False where the capture takes its words as a name and plans nothing, so no preview shows. */
  plans?: boolean;
  /** The account has never stored an item: lead with a line of help, show examples, and answer the first capture in full. */
  firstDay?: boolean;
  /**
   * The screen's own status line (a move, a tick, a plan). It shares this field's status line, so the
   * page reserves one line of room for news under the field, not two.
   */
  screenStatus?: ReactNode;
  /**
   * The day the page shows (a Day page). A time with no day lands on it rather than today, and the preview
   * says so; "today", "tomorrow" and dates keep their meaning. It is sent with the line and kept with it offline.
   */
  viewedDay?: LocalDate;
}) {
  const input = useRef<HTMLInputElement>(null);
  const params = useSearchParams();
  const [value, setValue] = useState(() => readPrefill(params.get(CAPTURE_PARAM) ?? undefined) ?? "");
  const [status, setStatus] = useState<Status | null>(null);
  const [pending, startTransition] = useTransition();
  const unmark = useRef<() => void>(() => {});
  const clock = useClock();
  const weekStart = useWeekStart();
  // Read when a key is pressed, not while rendering: a repeat whose time today has passed says the day it starts.
  const [moment, setMoment] = useState<Moment | undefined>(undefined);
  const areas = useAreas() as readonly CaptureArea[] | undefined;
  // A page narrowed to one area files what is captured there in it, unless the words name another.
  const here = plans ? filteredArea(params, areas) : null;
  // The app's own capture, which can queue offline and takes the viewed day as its third argument.
  const own = captureAction === undefined || captureAction === serverCapture;
  // `/t packing` makes a copy of a template, where the app's own capture is and the account has templates.
  const templates = useTemplates();
  const asked = own && plans && templates ? templateCommand(value) : null;
  const picked = asked !== null && templates ? pickTemplate(templates, asked) : null;
  const parsed = asked === null && plans ? parseCapture(withDefaultArea(value, here, areas), { weekStart, areas }) : null;
  // The area the line files into, so the preview can show its colour as the item will wear it.
  const previewColor = (parsed?.area && (areas as readonly NamedArea[] | undefined)?.find((a) => a.id === parsed.area!.id)?.color) || null;
  const preview =
    asked !== null
      ? picked
        ? `New from template “${picked.name}”`
        : asked
          ? `No template matches “${asked}”`
          : "Type a template’s name"
      : parsed
        ? previewWords(parsed, clock, moment, viewedDay)
        : null;
  const paste = pasteActions ?? (own ? serverPaste : undefined);
  // The lines of a block just pasted, while the choice of what to make of them stands. Any typing withdraws it.
  const [pasted, setPasted] = useState<string[] | null>(null);
  const example = useExample(firstDay);
  const pathname = usePathname();
  const queue = useQueueCapture();
  const awake = useSyncExternalStore(noChange, () => true, () => false);
  const composer = !firstDay;
  const [open, setOpen] = useState(false);
  const [on, setOn] = useState(pathname);
  if (on !== pathname) {
    setOn(pathname);
    setOpen(false);
  }

  function close() {
    setOpen(false);
    setStatus(null);
    input.current?.blur();
  }

  // On a wide screen nothing covers the page, so a press beside the card, or Tab out of it, is what puts it away.
  useEffect(() => {
    if (!composer || !open) return;
    const outside = (e: Event) => {
      // A phone's scrim closes the card on the whole tap, or the end of it would press what is under.
      if (!(e.target instanceof Element) || e.target.closest(".composer")) return;
      setOpen(false);
      setStatus(null);
    };
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("focusin", outside);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("focusin", outside);
    };
  }, [composer, open]);

  useEffect(() => () => unmark.current(), []);

  // A first capture ends the first day, and the field in the page becomes the card: open, so its answer is still in view.
  const led = useRef(firstDay);
  useEffect(() => {
    if (!led.current || firstDay) return;
    led.current = false;
    input.current?.focus({ preventScroll: true });
  }, [firstDay]);

  // Words typed into the server-drawn field before React hydrated it are in the input but not in state (a typed
  // character is not replayed), and the next render would write the empty state over them. Keep them. Safari is
  // slow enough here that a quick typist lost their first words.
  useEffect(() => {
    const early = input.current?.value ?? "";
    if (early && early !== value) setValue(early);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Words from the home-screen shortcut or the share menu arrive as ?capture=. They fill the field, never save, and leave the address.
  const router = useRouter();
  const handed = params.get(CAPTURE_PARAM);
  useEffect(() => {
    if (handed === null || (composer && !awake)) return;
    input.current?.focus();
    const rest = new URLSearchParams(params.toString());
    rest.delete(CAPTURE_PARAM);
    router.replace(rest.size ? `${pathname}?${rest}` : pathname, { scroll: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [handed, composer, awake]);

  function submit(e: FormEvent) {
    e.preventDefault();
    const typed = value.trim();
    if (!typed) return;
    if (asked !== null) {
      fromTemplate(typed);
      return;
    }
    const title = withDefaultArea(typed, here, areas);
    // Clear at once so the next thought can start while this one saves.
    setValue("");
    setStatus(null);
    setPasted(null);
    unmark.current();
    // The answer lands after a refresh that ends the first day, so remember whether this was it.
    const first = firstDay;
    startTransition(async () => {
      const result = await reach(own ? serverCapture(title, undefined, viewedDay) : (captureAction as ScreenCapture)(title, viewedDay));
      if (!result.ok && result.error === UNREACHABLE && own && queue) {
        // No connection: keep the words on this device and send them when it returns (ADR-0002).
        const queued = queue(title, viewedDay);
        if (queued.ok) {
          setStatus({ text: "Saved on this device. It will be sent when you are back online.", error: false });
          return;
        }
        setValue((current) => current || typed);
        setStatus({ text: queued.error, error: true });
        return;
      }
      if (!result.ok) {
        setValue((current) => current || typed);
        setStatus({ text: result.error, error: true });
        return;
      }
      if ("id" in result) {
        setStatus(first ? { ...firstCapturedLine(result, clock), error: false } : { text: capturedLine(result, "field", clock), error: false });
        unmark.current = markWhenShown(result.id);
      }
    });
  }

  /** A fresh copy of the template `/t` named, planned for the day the page shows when it has one. The words stay until it has saved. */
  function fromTemplate(typed: string) {
    if (!picked) {
      setStatus({ text: asked ? `No template matches “${asked}”. Templates are kept from a checklist’s menu.` : "Type a template’s name after /t.", error: true });
      return;
    }
    setValue("");
    setStatus(null);
    unmark.current();
    startTransition(async () => {
      const result = await reach(insertTemplateAction(picked.id, viewedDay));
      if (!result.ok) {
        setValue((current) => current || typed);
        setStatus({ text: result.error, error: true });
        return;
      }
      setStatus({ text: insertedLine(result, momentHere().today), error: false });
      unmark.current = markWhenShown(result.id);
    });
  }

  /** Makes the pasted lines into items or a checklist. The field keeps the words until they have saved. */
  function addPasted(make: PasteActions["items"], lines: string[]) {
    const kept = value;
    setPasted(null);
    setValue("");
    setStatus(null);
    unmark.current();
    startTransition(async () => {
      const result = await reach(make(lines, viewedDay));
      if (!result.ok) {
        setValue((current) => current || kept);
        setStatus({ text: result.error, error: true });
        return;
      }
      if ("id" in result) {
        setStatus({ text: capturedLine(result, "field", clock), error: false });
        unmark.current = markWhenShown(result.id);
      }
      input.current?.focus();
    });
  }

  const form = (
    <form
      onSubmit={submit}
      autoComplete="off"
      className={composer ? (awake ? "composer-card" : "hidden") : "max-w-[440px]"}
    >
      <label htmlFor="capture" className="sr-only">
        {label}
      </label>
      {firstDay && (
        <p id="capture-lead" className="mb-2 text-[15px] text-ink-2">
          {CAPTURE_LEAD}
        </p>
      )}
      <div className="relative">
        <input
          ref={input}
          id="capture"
          name="title"
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            setMoment(momentHere());
            setPasted(null);
          }}
          onPaste={(e) => {
            const text = e.clipboardData.getData("text");
            const lines = plans && paste ? pastedLines(text) : null;
            if (!lines) return;
            // The block goes in as the one line a plain paste makes of it, and the choice is offered under the field.
            e.preventDefault();
            const { selectionStart, selectionEnd } = e.currentTarget;
            const next = `${value.slice(0, selectionStart ?? value.length)}${oneLine(text)}${value.slice(selectionEnd ?? value.length)}`.slice(0, TITLE_MAX);
            setValue(next);
            setMoment(momentHere());
            setPasted(lines);
          }}
          onKeyDown={(e) => {
            if (e.key !== "Escape") return;
            // The first Escape withdraws a paste's offer; the next leaves the field.
            if (pasted) setPasted(null);
            else if (composer) close();
            else e.currentTarget.blur();
          }}
          onFocus={composer ? () => setOpen(true) : undefined}
          maxLength={TITLE_MAX}
          placeholder={firstDay ? example : composer && placeholder === "Capture" ? "What needs doing?" : placeholder}
          enterKeyHint={composer ? "done" : undefined}
          aria-keyshortcuts="c"
          aria-describedby={`${firstDay ? "capture-lead " : ""}capture-status capture-preview${pasted ? " capture-pasted" : ""}`}
          className={composer ? "w-full bg-transparent py-3 pr-14 pl-1 text-[17px]! text-ink outline-none!" : "w-full rounded-xl border border-rule bg-sheet py-2.5 shadow-raise pr-10 pl-3.5 text-ink"}
        />
        {composer && (
          <button
            type="submit"
            aria-label="Add item"
            disabled={!value.trim()}
            // Kept from taking focus, or the keyboard would drop between one thought and the next.
            onPointerDown={(e) => e.preventDefault()}
            className="press absolute top-1/2 right-0 grid size-9 -translate-y-1/2 place-items-center rounded-full bg-ink text-paper transition-opacity before:absolute before:-inset-1 disabled:opacity-25"
          >
            <svg viewBox="0 0 16 16" width={18} height={18} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">
              <path d="M8 13V3M3.5 7.5 8 3l4.5 4.5" />
            </svg>
          </button>
        )}
        {!composer && (
          <kbd
            aria-hidden="true"
            className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded border border-rule px-1.5 font-sans text-xs font-semibold text-ink-3 pointer-coarse:hidden"
          >
            C
          </kbd>
        )}
      </div>
      <div className="mt-1.5">
        <div className="min-h-6 min-w-0 pt-0.5 text-[13px] max-rail:min-h-5">
          {/* While the line reads as a plan, the preview takes the status line's place; the status stays for screen readers. */}
          <p id="capture-status" role="status" className={preview || pasted ? "sr-only" : status?.error ? "font-medium text-ink" : "text-ink-2"}>
            {pending ? "Saving" : status?.text}
            {!pending && status?.link && status.link.href !== pathname && (
              <>
                {" "}
                <Link href={status.link.href} className="font-medium text-ink underline decoration-rule underline-offset-2 hover:decoration-ink">
                  {status.link.label}
                </Link>
                .
              </>
            )}
          </p>
          {pasted && paste && (
            <div role="group" aria-labelledby="capture-pasted" className="flex flex-wrap items-center gap-x-2 gap-y-1.5 pb-1 text-ink-2">
              <p id="capture-pasted">You pasted {pasted.length} lines.</p>
              <button type="button" className={OFFER_BUTTON} onClick={() => addPasted(paste.items, pasted)}>
                Add {pasted.length} items
              </button>
              <button type="button" className={OFFER_BUTTON} onClick={() => addPasted(paste.list, pasted)}>
                Add as a checklist named “{shortName(pasted[0])}”
              </button>
              <span>or press Enter to keep one line.</span>
            </div>
          )}
          {preview && !pasted && (
            <p id="capture-preview" className="text-ink-2">
              <span className="sr-only">Understood: </span>
              <span className="rounded-full bg-hover px-2 py-0.5 [box-decoration-break:clone]">
                {/* Inline, in the line's own box, so the preview keeps its height with or without a dot. */}
                {previewColor && <AreaMark color={previewColor} className="mr-1.5 align-baseline" />}
                {preview}
              </span>
            </p>
          )}
          {composer && !preview && !pasted && !pending && !status && (
            <p aria-hidden="true" className="text-ink-3">
              {plans ? "Add a day, a time or a #tag in plain words." : label}
            </p>
          )}
          {!composer && screenStatus}
        </div>
      </div>
    </form>
  );

  if (!composer) return form;
  return (
    <>
      {screenStatus && <div className="text-[13px] rail:h-5">{screenStatus}</div>}
      {awake
        ? createPortal(
            <div role="region" aria-label="Create" className="composer" data-open={open || undefined}>
              <div aria-hidden="true" className="composer-scrim" onClick={close} />
              {form}
            </div>,
            document.body,
          )
        : form}
    </>
  );
}
