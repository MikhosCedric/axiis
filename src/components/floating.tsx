"use client";

import { useSheetDrag } from "@/lib/use-sheet-drag";
import { useEffect, useLayoutEffect, useRef, type KeyboardEvent, type ReactNode } from "react";
import { placeBeside, placeNear, rovingStep, type Box } from "@/lib/placement";

const FOCUSABLE = "button:not(:disabled), input:not(:disabled), textarea:not(:disabled), a[href], [tabindex='0']";

/**
 * A floating layer over the page (a popover or a menu), as DESIGN.md's
 * Interaction tokens draw it: a native `popover`, placed beside `at` and held
 * inside the window, with the browser's light dismiss (Escape and a click
 * outside close it). It closes too when Tab goes past its last control (or
 * Shift Tab before its first), or the page scrolls or resizes under it. The control marked `data-autofocus`, else the
 * first, takes focus as it opens. Arrow keys move between the buttons of a
 * `data-roving` group.
 *
 * `onClosed(refocus)` says whether focus should go back to what opened it:
 * true after Escape or a choice, false when a click outside put focus on
 * something else, which keeps it.
 */
export function Floating({
  at,
  label,
  role = "dialog",
  className = "",
  onClosed,
  beside = false,
  pinned = false,
  sheet = false,
  children,
}: {
  at: Box | (() => Box);
  label: string;
  role?: "dialog" | "menu" | "group";
  className?: string;
  onClosed: (refocus: boolean) => void;
  /** Placed to the side of `at` where there is room, so a tall layer does not cover what opened it. */
  beside?: boolean;
  /** Stays open when the page scrolls under it: a layer edited in, which a save's redraw may scroll beneath. */
  pinned?: boolean;
  /** Drawn as a sheet at the foot of a phone (its class places it there), so a pull down closes it. */
  sheet?: boolean;
  children: ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  const closed = useRef(onClosed);
  useSheetDrag(box, () => box.current?.hidePopover(), sheet);
  useEffect(() => {
    closed.current = onClosed;
  });

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    el.showPopover();
    // Laid-out size, not the drawn one: the popover is scaling in as it opens.
    // A function is measured here, as it opens, so a caller never has to read a ref while rendering.
    const anchor = typeof at === "function" ? at() : at;
    const place = () => {
      const { offsetWidth: width, offsetHeight: height } = el;
      const { left, top } = (beside ? placeBeside : placeNear)(anchor, { width, height }, { width: window.innerWidth, height: window.innerHeight });
      el.style.left = `${left}px`;
      el.style.top = `${top}px`;
    };
    place();
    // Its content can change while it is open (a menu that becomes a small form), so it is placed again when its
    // laid-out size changes. The opening scale is a transform, which does not change that size.
    const sized = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(place);
    sized?.observe(el);
    // Focusing must not scroll: a scroll right after it opens would close it again, as the page "moving under" it.
    (el.querySelector<HTMLElement>("[data-autofocus]") ?? el.querySelector<HTMLElement>(FOCUSABLE))?.focus({ preventScroll: true });
    const away = () => el.hidePopover();
    const openedAt = performance.now();
    // The page settling in the moment after it opens (a sheet re-measuring) is not the reader scrolling away.
    const scrolled = (e: Event) => {
      // Its own content scrolling (or a menu inside it) is not the page moving.
      if (pinned || (e.target instanceof Node && el.contains(e.target))) return;
      if (performance.now() - openedAt > 250) away();
    };
    // A phone's address bar sliding in or out resizes the window in height only, and a layer opened by a long press
    // would close a moment after it appeared. A change of width (rotating, resizing a window) is what moves things.
    const width0 = window.innerWidth;
    const resized = () => {
      if (window.innerWidth !== width0) away();
    };
    // A native listener: the toggle event of a popover that is not a `details` is not one React dispatches everywhere.
    const toggled = (e: Event) => {
      if ((e as ToggleEvent).newState !== "closed") return;
      const now = document.activeElement;
      closed.current(!now || now === document.body || el.contains(now));
    };
    el.addEventListener("toggle", toggled);
    // The page moving under it would leave it pointing at nothing, so it closes, as a native menu does.
    window.addEventListener("resize", resized);
    window.addEventListener("scroll", scrolled, true);
    return () => {
      sized?.disconnect();
      el.removeEventListener("toggle", toggled);
      window.removeEventListener("resize", resized);
      window.removeEventListener("scroll", scrolled, true);
      if (el.matches(":popover-open")) el.hidePopover();
    };
  }, [at, beside, pinned]);

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    // Escape belongs to this layer: the browser closes it, and nothing behind it should also act.
    if (e.key === "Escape") {
      e.stopPropagation();
      return;
    }
    const target = e.target as HTMLElement;
    // A menu or form opened inside this layer answers its own keys.
    if (target.closest("[popover]") !== e.currentTarget) return;
    if (e.key === "Tab") {
      // Tab past the last control, or Shift Tab before the first, closes it and goes back to what opened it,
      // rather than on to whatever follows the layer at the end of the page.
      const all = [...e.currentTarget.querySelectorAll<HTMLElement>(FOCUSABLE)];
      if (target === (e.shiftKey ? all[0] : all[all.length - 1])) {
        e.preventDefault();
        e.currentTarget.hidePopover();
      }
      return;
    }
    const group = target.closest<HTMLElement>("[data-roving]");
    if (!group || target.tagName !== "BUTTON" || e.altKey || e.ctrlKey || e.metaKey) return;
    const buttons = [...group.querySelectorAll<HTMLButtonElement>("button:not(:disabled)")];
    const to = rovingStep(e.key, buttons.indexOf(target as HTMLButtonElement), buttons.length);
    if (to === null) return;
    e.preventDefault();
    buttons[to].focus();
  }

  return (
    <div
      ref={box}
      popover="auto"
      role={role}
      aria-label={label}
      onKeyDown={onKeyDown}
      className={`pointer-events-auto fixed inset-auto m-0 rounded-2xl border border-rule-soft glass-float text-ink shadow-float [--ground:var(--sheet)] motion-safe:animate-pop-in ${sheet ? "max-rail:motion-safe:animate-sheet-rise" : ""} ${className}`}
    >
      {children}
    </div>
  );
}
