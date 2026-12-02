"use client";

import { useLayoutEffect, type RefObject } from "react";

/**
 * Grows a one-line textarea (a title) to hold all its text where the browser has no `field-sizing: content`
 * (Firefox, Safari before 26.2). Those browsers keep the box at `rows={1}`, and with `overflow: hidden` a long title
 * is cut to its first line. Where `field-sizing` works this does nothing and the CSS sizes the box.
 */
export function useFitHeight(ref: RefObject<HTMLTextAreaElement | null>, value: string) {
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || typeof CSS === "undefined" || CSS.supports("field-sizing", "content")) return;
    const fit = () => {
      el.style.height = "auto";
      // scrollHeight holds the padding; the border is added back, since the box is border-box.
      el.style.height = `${el.scrollHeight + el.offsetHeight - el.clientHeight}px`;
    };
    fit();
    // A new width rewraps the text (the panel opening, the window turning, the display font arriving).
    let width = el.clientWidth;
    const observer = new ResizeObserver(() => {
      if (el.clientWidth === width) return;
      width = el.clientWidth;
      fit();
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref, value]);
}
