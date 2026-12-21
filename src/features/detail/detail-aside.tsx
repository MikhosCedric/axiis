"use client";

import { createContext, startTransition, useContext, useEffect, useLayoutEffect, useOptimistic, useRef, ViewTransition, type ReactNode } from "react";
import { isTypingTarget } from "@/features/day/nav";
import { useSheetDrag } from "@/lib/use-sheet-drag";
import { useItemSelection } from "./use-item-selection";

/**
 * An item switch made from inside the panel, such as the "Part of" link. It marks the panel busy for as long as
 * the switch takes, as the screen does for a switch it makes itself. Null outside a panel column.
 */
const PanelSwitch = createContext<((id: string) => void) | null>(null);

export const usePanelSwitch = () => useContext(PanelSwitch);

/** Below this width the panel stacks under the screen instead of sitting beside it; on a phone it is a sheet over the page. */
const STACKED = "(max-width: 1179px)";

/**
 * The column the detail panel sits in. While another item is on its way in,
 * the one still showing is inert, so a click meant for the next item can never
 * land on it.
 *
 * Stacked under the screen, a newly opened item would land out of view, so it
 * is scrolled up and focus moves to it. Closing puts focus back on whatever
 * opened it.
 *
 * Escape closes it from anywhere on the page, unless something closer used
 * the key first: a text field, an open dialog or popover, a drag, or a row
 * that closes the panel itself.
 */
export function DetailAside({ pending, children }: { pending: boolean; children: ReactNode }) {
  const ref = useRef<HTMLElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const { select } = useItemSelection();
  const close = useRef(select);
  const [switching, setSwitching] = useOptimistic(false);
  const busy = pending || switching;
  // The flag and the navigation share one transition, so the flag holds until the next item is drawn.
  const switchTo = (id: string) =>
    startTransition(() => {
      setSwitching(true);
      select(id);
    });

  useLayoutEffect(() => {
    close.current = select;
  });

  useSheetDrag(ref, () => close.current(null));

  // Attached as the panel is committed, before it is painted: a passive effect can run a frame or more after the
  // panel shows on a busy machine, and an Escape pressed on sight in that gap would be lost.
  useLayoutEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key !== "Escape" || e.defaultPrevented || e.isComposing) return;
      // A checkbox (the done tick, a subtask's tick) is an input but takes no text, so Escape on it still closes.
      const target = e.target as HTMLElement | null;
      const isTick = target instanceof HTMLInputElement && (target.type === "checkbox" || target.type === "radio");
      if (isTypingTarget(target) && !isTick) return;
      if (document.querySelector("dialog[open], :popover-open")) return;
      e.preventDefault();
      close.current(null);
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  // Also before paint, so the opener is known even when the panel is closed the moment it shows.
  useLayoutEffect(() => {
    const aside = ref.current;
    if (pending || !aside) return;
    const active = document.activeElement;
    if (aside.contains(active)) return;
    if (active instanceof HTMLElement && active !== document.body) opener.current = active;
    if (!window.matchMedia(STACKED).matches) return;
    aside.focus({ preventScroll: true });
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    aside.scrollIntoView({ block: "start", behavior: still ? "auto" : "smooth" });
  }, [pending]);

  useEffect(
    () => () => {
      // Focus was inside the panel as it went, so it fell to the body; anywhere else, the person put it there.
      const to = opener.current;
      const active = document.activeElement;
      if (to?.isConnected && (active === null || active === document.body)) to.focus();
    },
    [],
  );

  // Closing is a navigation, so React can run the panel's exit: it slides out and fades (globals.css, `aside-out`). Arriving is its own CSS animation.
  return (
    <ViewTransition enter="none" exit="aside-out" default="none">
    <aside
      ref={ref}
      tabIndex={-1}
      aria-label="Details"
      aria-busy={busy}
      className="scroll-mt-2 border-t border-rule bg-sheet outline-none motion-safe:animate-panel-rise max-rail:motion-safe:animate-sheet-rise max-rail:fixed max-rail:inset-x-0 max-rail:top-12 max-rail:bottom-0 max-rail:z-50 max-rail:overflow-y-auto max-rail:overscroll-contain max-rail:rounded-t-[22px] max-rail:border-t-0 max-rail:shadow-[0_0_0_100vmax_rgb(8_7_10/0.4)] min-[1180px]:min-h-dvh min-[1180px]:border-t-0 min-[1180px]:border-l min-[1180px]:shadow-edge min-[1180px]:motion-safe:animate-panel-in"
    >
      <div aria-hidden="true" className="pointer-events-none absolute top-2 left-1/2 h-1 w-9 -translate-x-1/2 rounded-full bg-rule rail:hidden" />
      <div className="px-4 pt-2 pb-[calc(1.5rem+env(safe-area-inset-bottom))] rail:px-9 rail:pt-6 min-[1180px]:sticky min-[1180px]:top-0 min-[1180px]:max-h-dvh min-[1180px]:overflow-y-auto min-[1180px]:px-6 min-[1180px]:py-8">
        {/* The fade waits a beat, so a quick switch does not flicker. */}
        <div inert={busy} className={busy ? "opacity-40 transition-opacity delay-150 duration-200" : undefined}>
          <PanelSwitch value={switchTo}>{children}</PanelSwitch>
        </div>
      </div>
    </aside>
    </ViewTransition>
  );
}
