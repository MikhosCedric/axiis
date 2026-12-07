"use client";

import { useCallback, useId, useRef, useState, type KeyboardEvent, type ReactNode, type Ref } from "react";
import { Floating } from "@/components/floating";
import type { Box } from "@/lib/placement";
import { TYPEAHEAD_MS, isTypeaheadKey, pickerStep, typeahead } from "./picker-model";

/** One choice: the words it reads as, and a mark before them (an area's dot, a type's glyph). */
export type PickerOption = { value: string; label: string; icon?: ReactNode };

/**
 * An entry after the choices that does something rather than choosing: "New area…", "Change colour",
 * "Manage areas". `run` acts and closes the menu; `panel` swaps the menu for a small form in the same
 * layer, which calls `done` when it is finished.
 */
export type PickerAction = {
  id: string;
  label: string;
  icon?: ReactNode;
  run?: () => void;
  panel?: (done: () => void) => ReactNode;
};

const CHIP =
  "inline-flex h-8 max-w-full items-center gap-1.5 rounded-full border border-rule pr-2.5 text-[13px] font-medium text-ink hover:bg-hover active:bg-press aria-expanded:bg-press pointer-coarse:h-11";
const FIELD =
  "inline-flex h-8 max-w-full items-center gap-1.5 rounded-md border border-rule-soft pr-1.5 pl-2 text-ink hover:border-rule aria-expanded:border-field aria-expanded:bg-sheet pointer-coarse:h-11";
const ROW =
  "flex h-9 w-full items-center gap-2.5 rounded-md px-2 text-left text-sm text-ink hover:bg-hover focus-visible:bg-hover focus-visible:outline-offset-[-2px] active:bg-press pointer-coarse:h-11";

function Chevron() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 16 16"
      width={12}
      height={12}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="flex-none text-ink-3"
    >
      <path d="M4 6.5l4 4 4-4" />
    </svg>
  );
}

/** An action's form, drawn as its own component so the menu's handles stay out of rendering. */
function Panel({ render, done }: { render: (done: () => void) => ReactNode; done: () => void }) {
  return render(done);
}

function Check() {
  return (
    <svg aria-hidden="true" viewBox="0 0 16 16" width={16} height={16} fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round">
      <path d="M3.5 8.5l3 3 6-7" />
    </svg>
  );
}

/**
 * The picker's list of choices, drawn on its own so another layer (a row's actions) can show the same menu
 * without a chip: `menuitemradio` rows with a check by the current one, any actions after a separator, arrows
 * that move and wrap, Home and End, and typing to jump. Tab asks `onLeave`. Focus starts on the current choice.
 */
export function PickerMenu({
  id,
  value,
  options,
  actions = [],
  onChoose,
  onAct,
  onLeave,
}: {
  id?: string;
  value: string;
  options: readonly PickerOption[];
  actions?: readonly PickerAction[];
  onChoose: (value: string) => void;
  onAct?: (action: PickerAction) => void;
  onLeave: () => void;
}) {
  const items = useRef<(HTMLButtonElement | null)[]>([]);
  const typed = useRef({ text: "", at: 0 });
  const labels = [...options.map((o) => o.label), ...actions.map((a) => a.label)];

  function onMenuKey(e: KeyboardEvent<HTMLDivElement>) {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const all = items.current.filter((el): el is HTMLButtonElement => el !== null);
    const now = all.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === "Tab") {
      // A menu is left by Tab as by Escape: it closes, and focus goes back to where it came from.
      e.preventDefault();
      e.stopPropagation();
      onLeave();
      return;
    }
    let to = pickerStep(e.key, now, all.length);
    if (to === null && isTypeaheadKey(e.key)) {
      // A letter typed here searches the menu, and is not also a shortcut for the page (C captures, G goes).
      e.stopPropagation();
      const stamp = e.timeStamp;
      const text = stamp - typed.current.at < TYPEAHEAD_MS ? typed.current.text + e.key : e.key;
      typed.current = { text, at: stamp };
      to = typeahead(text, now, labels);
    }
    if (to === null) return;
    e.preventDefault();
    e.stopPropagation();
    all[to]?.focus();
  }

  const choiceIndex = Math.max(
    0,
    options.findIndex((o) => o.value === value),
  );

  return (
    <div id={id} onKeyDown={onMenuKey}>
      {options.map((option, i) => {
        const chosen = option.value === value;
        return (
          <button
            key={option.value}
            ref={(el) => {
              items.current[i] = el;
            }}
            type="button"
            role="menuitemradio"
            aria-checked={chosen}
            tabIndex={i === choiceIndex ? 0 : -1}
            data-autofocus={i === choiceIndex ? "" : undefined}
            onClick={() => onChoose(option.value)}
            className={`${ROW} ${chosen ? "font-medium" : ""}`}
          >
            <span className="grid w-4 flex-none place-items-center text-ink">{chosen && <Check />}</span>
            {option.icon && <span className="grid w-[22px] flex-none place-items-center">{option.icon}</span>}
            <span className="min-w-0 flex-1 truncate">{option.label}</span>
          </button>
        );
      })}
      {actions.length > 0 && <div role="separator" className="mx-2 my-1 border-t border-rule-soft" />}
      {actions.map((action, j) => {
        const i = options.length + j;
        return (
          <button
            key={action.id}
            ref={(el) => {
              items.current[i] = el;
            }}
            type="button"
            role="menuitem"
            tabIndex={-1}
            onClick={() => onAct?.(action)}
            className={`${ROW} text-ink-2 hover:text-ink focus-visible:text-ink`}
          >
            <span className="grid w-4 flex-none place-items-center">{action.icon}</span>
            <span className="min-w-0 flex-1 truncate">{action.label}</span>
          </button>
        );
      })}
    </div>
  );
}

/**
 * A quiet chip (or a small field, `look="field"`) that opens a menu of choices anchored under it, drawn by the
 * app rather than the platform: the floating layer's surface (`Floating`), rows 36px tall (44px under a finger),
 * a check by the current choice, a neutral hover and the accent only for focus.
 *
 * The WAI-ARIA menu pattern: the chip is a button with `aria-haspopup="menu"`; the choices are
 * `menuitemradio`s with `aria-checked`, any actions after a separator are `menuitem`s. Down or Up on the chip, or
 * Enter or Space, opens it on the current choice; the arrows move and wrap, Home and End go to the ends, typing
 * jumps to an entry by its words; Enter or Space picks, and Escape or Tab closes it, focus going back to the chip.
 */
export function Picker({
  label,
  value,
  options,
  onChange,
  actions = [],
  look = "chip",
  id,
  ref,
  title,
  fallback,
  className = "",
}: {
  /** What is being chosen ("Type", "Area"); the chip is named "Type: Task", so its words are in its name. */
  label: string;
  value: string;
  options: readonly PickerOption[];
  onChange: (value: string) => void;
  actions?: readonly PickerAction[];
  look?: "chip" | "field";
  id?: string;
  ref?: Ref<HTMLButtonElement>;
  title?: string;
  /** The words shown when `value` is none of the options yet (an area just made, before the page has it). */
  fallback?: PickerOption;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [panel, setPanel] = useState<string | null>(null);
  const menuId = useId();
  const trigger = useRef<HTMLButtonElement | null>(null);
  const current = options.find((o) => o.value === value) ?? fallback ?? options[0];
  const shownPanel = actions.find((a) => a.id === panel && a.panel);

  const at = useCallback((): Box => {
    const r = trigger.current?.getBoundingClientRect();
    return r ? { left: r.left, top: r.top, width: r.width, height: r.height } : { left: 0, top: 0, width: 0, height: 0 };
  }, []);

  const setTrigger = useCallback(
    (el: HTMLButtonElement | null) => {
      trigger.current = el;
      if (typeof ref === "function") ref(el);
      else if (ref) ref.current = el;
    },
    [ref],
  );

  function close(refocus = true) {
    setOpen(false);
    setPanel(null);
    if (refocus) trigger.current?.focus();
  }

  function choose(next: string) {
    close();
    if (next !== value) onChange(next);
  }

  function act(action: PickerAction) {
    if (action.panel) return setPanel(action.id);
    close();
    action.run?.();
  }

  function onTriggerKey(e: KeyboardEvent<HTMLButtonElement>) {
    if ((e.key === "ArrowDown" || e.key === "ArrowUp") && !open) {
      e.preventDefault();
      setOpen(true);
    }
  }

  return (
    <>
      <button
        ref={setTrigger}
        id={id}
        type="button"
        title={title}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={`${label}: ${current?.label ?? ""}`}
        data-value={value}
        onClick={() => (open ? close() : setOpen(true))}
        onKeyDown={onTriggerKey}
        className={`${look === "chip" ? CHIP : FIELD} ${look === "chip" ? (current?.icon ? "pl-2.5" : "pl-3") : ""} ${className}`}
      >
        {current?.icon && <span className="grid flex-none place-items-center">{current.icon}</span>}
        <span className="min-w-0 truncate">{current?.label}</span>
        <Chevron />
      </button>
      {open && (
        <Floating
          at={at}
          label={shownPanel ? shownPanel.label.replace(/…$/, "") : label}
          role={shownPanel ? "dialog" : "menu"}
          onClosed={(refocus) => close(refocus)}
          className={`max-w-[min(320px,calc(100vw-32px))] rounded-xl! ${shownPanel ? "w-[min(296px,calc(100vw-32px))] p-3" : "w-max min-w-[208px] p-1"}`}
        >
          {shownPanel ? (
            <Panel render={shownPanel.panel!} done={close} />
          ) : (
            <PickerMenu id={menuId} value={value} options={options} actions={actions} onChoose={choose} onAct={act} onLeave={() => close()} />
          )}
        </Floating>
      )}
    </>
  );
}
