"use client";

import { useEffect, useRef, type RefObject } from "react";
import { sheetGesture, sheetReleases } from "./sheet-drag";

const PHONE = "(max-width: 759.98px)";
const OUT_MS = 220;

/**
 * A phone's sheet follows a finger that pulls it down, and leaves when it is let go far enough down or thrown. Let go
 * sooner it settles back. A pull that starts on content scrolled down scrolls it instead, and one on a field, a drag
 * handle or a sideways strip is left to that. The buttons and Escape that close the sheet still do.
 */
export function useSheetDrag(sheet: RefObject<HTMLElement | null>, onClose: () => void, on = true) {
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });

  useEffect(() => {
    const el = sheet.current;
    if (!el || !on) return;
    let from: { x: number; y: number; at: number } | null = null;
    let last = { y: 0, at: 0, speed: 0 };
    let pulling = false;
    let timer = 0;

    const still = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const clear = () => {
      el.style.removeProperty("transform");
      el.style.removeProperty("transition");
      el.style.removeProperty("animation");
    };

    /** Whether anything between the finger and the sheet still has content above it to scroll back to. */
    function scrolled(target: Element): boolean {
      for (let at: Element | null = target; at; at = at.parentElement) {
        if (at.scrollTop > 0) return true;
        if (at === el) return false;
      }
      return false;
    }

    function onStart(e: TouchEvent) {
      from = null;
      pulling = false;
      const target = e.target as Element;
      if (e.touches.length !== 1 || !window.matchMedia(PHONE).matches) return;
      // A layer opened over the sheet from inside it answers its own touches.
      if (target.closest("[popover], dialog") !== el!.closest("[popover], dialog")) return;
      if (target.closest("input, textarea, select, [contenteditable=true], .touch-none") || scrolled(target)) return;
      const t = e.touches[0];
      from = { x: t.clientX, y: t.clientY, at: e.timeStamp };
      last = { y: t.clientY, at: e.timeStamp, speed: 0 };
    }

    function onMove(e: TouchEvent) {
      if (!from) return;
      const t = e.touches[0];
      const dy = t.clientY - from.y;
      if (!pulling) {
        const kind = sheetGesture(t.clientX - from.x, dy);
        if (kind === "wait") return;
        if (kind === "leave" || !e.cancelable) {
          from = null;
          return;
        }
        pulling = true;
        window.clearTimeout(timer);
        el!.style.transition = "none";
        el!.style.animation = "none";
      }
      // The page behind and the sheet's own scroller hold still while it is pulled.
      e.preventDefault();
      const gone = Math.max(1, e.timeStamp - last.at);
      last = { y: t.clientY, at: e.timeStamp, speed: (t.clientY - last.y) / gone };
      el!.style.transform = `translateY(${Math.max(0, dy)}px)`;
    }

    function onEnd(e: TouchEvent) {
      const start = from;
      from = null;
      if (!start || !pulling) return;
      pulling = false;
      const dy = last.y - start.y;
      // A finger that stopped before it lifted has no throw left in it.
      const speed = e.timeStamp - last.at > 80 ? 0 : last.speed;
      const leaves = e.type === "touchend" && sheetReleases(dy, speed, el!.offsetHeight);
      if (still()) {
        if (leaves) close.current();
        clear();
        return;
      }
      el!.style.transition = `transform ${leaves ? OUT_MS : 320}ms cubic-bezier(0.32, 0.72, 0, 1)`;
      el!.style.transform = leaves ? "translateY(100%)" : "translateY(0)";
      timer = window.setTimeout(() => {
        if (!leaves) return clear();
        close.current();
        // A sheet that stays in the page once closed (a dialog) opens again from its own rest. One closed by the
        // address leaves when the page answers; if it never does, it comes back rather than stay lost.
        timer = window.setTimeout(clear, el!.matches("dialog, [popover]") ? 0 : 4000);
      }, leaves ? OUT_MS : 320);
    }

    el.addEventListener("touchstart", onStart, { passive: true });
    el.addEventListener("touchmove", onMove, { passive: false });
    el.addEventListener("touchend", onEnd);
    el.addEventListener("touchcancel", onEnd);
    return () => {
      window.clearTimeout(timer);
      el.removeEventListener("touchstart", onStart);
      el.removeEventListener("touchmove", onMove);
      el.removeEventListener("touchend", onEnd);
      el.removeEventListener("touchcancel", onEnd);
    };
  }, [sheet, on]);
}
