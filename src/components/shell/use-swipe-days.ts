"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import { swipeEnds, swipeGesture } from "@/lib/swipe-days";

const PHONE = "(max-width: 759.98px)";
const EASE = "cubic-bezier(0.32, 0.72, 0, 1)";
/** An iPhone keeps its screen's edges for going back and forward. */
const EDGE_PX = 24;
/** How long the next days may take to arrive and still slide in from the side they were swiped from. */
const KEEP_MS = 4000;

type Way = "previous" | "next";

/** The swipe last let go. It outlives the page it was made on, which a step to another day may replace. */
let last: { way: Way; at: number; played: number | null } | null = null;

const recent = () => last !== null && Date.now() - last.at < KEEP_MS;
const sheetOf = () => document.querySelector<HTMLElement>("[data-day-sheet]");
const still = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Whether the days on screen were swiped to, so they arrive with the sheet and their columns do not slide as well. */
export const cameBySwipe = () => recent() && (last!.played === null || Date.now() - last!.played < 100);

function sideways(target: Element): boolean {
  for (let at: Element | null = target; at && at.id !== "main"; at = at.parentElement) {
    if (at.scrollWidth > at.clientWidth + 1 && /auto|scroll/.test(getComputedStyle(at).overflowX)) return true;
  }
  return false;
}

/**
 * On a phone, a swipe across the Day, the Week or the Month goes to the days before or after, as the arrows do. The sheet
 * (`data-day-sheet`) follows the finger, leaves on that side and the next comes in from the other. A list's rows keep
 * their own swipes, a block held for a moment is being moved, and anything that scrolls sideways scrolls.
 *
 * `place` names the days on screen. `near` is told which way a swipe is heading, in time to fetch it.
 */
export function useSwipeDays({ on, place, near, go }: { on: boolean; place: string; near: (way: Way) => void; go: (way: Way) => boolean }) {
  const latest = useRef({ near, go });
  useLayoutEffect(() => {
    latest.current = { near, go };
  });

  useLayoutEffect(() => {
    const sheet = sheetOf();
    if (!on || !sheet || !last || last.played !== null || !recent()) return;
    last.played = Date.now();
    sheet.style.removeProperty("transform");
    sheet.style.removeProperty("transition");
    if (still()) return;
    sheet.animate([{ transform: `translateX(${last.way === "next" ? 100 : -100}%)` }, { transform: "none" }], { duration: 300, easing: EASE });
  }, [on, place]);

  useEffect(() => {
    if (!on) return;
    let from: { x: number; y: number } | null = null;
    let at = { x: 0, time: 0, speed: 0 };
    let sheet: HTMLElement | null = null;
    let heading: Way | null = null;
    let timer = 0;

    function rest() {
      sheet?.style.removeProperty("transform");
      sheet?.style.removeProperty("transition");
      sheet = null;
    }

    function settle() {
      if (!sheet) return;
      if (still()) return rest();
      sheet.style.transition = `transform 280ms ${EASE}`;
      sheet.style.transform = "translateX(0)";
      timer = window.setTimeout(rest, 280);
    }

    function onStart(e: TouchEvent) {
      // A second finger makes it something else.
      if (from && sheet) settle();
      from = null;
      const target = e.target as Element;
      if (e.touches.length !== 1 || !window.matchMedia(PHONE).matches || !target.closest("#main")) return;
      if (target.closest("input, textarea, select, [contenteditable=true], [data-swipe], .touch-none, [popover], dialog, aside")) return;
      const t = e.touches[0];
      if (t.clientX < EDGE_PX || t.clientX > window.innerWidth - EDGE_PX || sideways(target)) return;
      from = { x: t.clientX, y: t.clientY };
      at = { x: t.clientX, time: e.timeStamp, speed: 0 };
      heading = null;
    }

    function onMove(e: TouchEvent) {
      if (!from) return;
      // Held long enough to be picked up: the grid has it now.
      if (document.documentElement.dataset.scoreDragging !== undefined) {
        from = null;
        return;
      }
      const t = e.touches[0];
      const dx = t.clientX - from.x;
      if (!heading) {
        const kind = swipeGesture(dx, t.clientY - from.y);
        if (kind === "wait") return;
        if (kind === "leave" || !e.cancelable) {
          from = null;
          return;
        }
        window.clearTimeout(timer);
        rest();
        sheet = sheetOf();
        if (sheet) sheet.style.transition = "none";
      }
      e.preventDefault();
      const way: Way = dx > 0 ? "previous" : "next";
      if (way !== heading) latest.current.near(way);
      heading = way;
      at = { x: t.clientX, time: e.timeStamp, speed: (t.clientX - at.x) / Math.max(1, e.timeStamp - at.time) };
      if (sheet) sheet.style.transform = `translateX(${dx}px)`;
    }

    function onEnd(e: TouchEvent) {
      const start = from;
      from = null;
      if (!start || !heading) return;
      // A finger that stopped before it lifted has no flick left in it.
      const speed = e.timeStamp - at.time > 80 ? 0 : at.speed;
      const way = e.type === "touchend" ? swipeEnds(at.x - start.x, speed, window.innerWidth) : "stay";
      if (way === "stay") return settle();
      last = { way, at: Date.now(), played: null };
      if (!latest.current.go(way)) {
        last = null;
        return settle();
      }
      if (sheet && !still()) {
        sheet.style.transition = `transform 200ms ${EASE}`;
        sheet.style.transform = `translateX(${way === "next" ? -110 : 110}%)`;
      }
      // The next days clear this as they arrive. If they never do, these come back rather than stay lost.
      timer = window.setTimeout(settle, KEEP_MS);
    }

    document.addEventListener("touchstart", onStart, { passive: true });
    document.addEventListener("touchmove", onMove, { passive: false });
    document.addEventListener("touchend", onEnd);
    document.addEventListener("touchcancel", onEnd);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("touchstart", onStart);
      document.removeEventListener("touchmove", onMove);
      document.removeEventListener("touchend", onEnd);
      document.removeEventListener("touchcancel", onEnd);
    };
  }, [on, place]);
}
