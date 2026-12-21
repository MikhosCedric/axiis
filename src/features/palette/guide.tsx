"use client";

import { createContext, useContext, useEffect, type ReactNode } from "react";
import { HELP_KEY } from "./shortcuts";

/** A part of the Guide that explains one screen's own words and gestures. */
export type GuideTopic = "capture" | "grid" | "week" | "month";

type GuideControls = {
  open: () => void;
  /** Puts these topics at the head of the Guide while the screen that shows them is up. Returns the undo. */
  show: (topics: readonly GuideTopic[]) => () => void;
};

export const GuideContext = createContext<GuideControls>({ open: () => {}, show: () => () => {} });

/** For a page with no words or gestures of its own to explain: its Guide opens on the shortcuts. */
export const NO_TOPICS: readonly GuideTopic[] = [];

/** Opens the Guide, on the screen's own topics. */
export const useOpenGuide = () => useContext(GuideContext).open;

/**
 * The way into the Guide on a screen, at the end of its tool row; a phone has it in the More sheet instead. It also
 * tells the Guide which topics this screen has, so ? opens on the same ones.
 */
export function GuideButton({ topics, className = "" }: { topics: readonly GuideTopic[]; className?: string }) {
  const { open, show } = useContext(GuideContext);
  const key = topics.join(" ");
  useEffect(() => show(key ? (key.split(" ") as GuideTopic[]) : NO_TOPICS), [show, key]);
  return (
    <button
      type="button"
      onClick={open}
      aria-haspopup="dialog"
      aria-keyshortcuts={HELP_KEY}
      title="Guide ( ? )"
      className={`press inline-flex size-[38px] flex-none items-center justify-center rounded-full text-ink-3 max-rail:hidden hover:bg-hover hover:text-ink active:bg-press pointer-coarse:size-12 ${className}`}
    >
      <svg viewBox="0 0 16 16" width={20} height={20} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth={1.3} strokeLinecap="round">
        <circle cx="8" cy="8" r="6.4" />
        <path d="M6.3 6.4a1.75 1.75 0 1 1 2.4 1.62c-.42.18-.7.55-.7 1v.38" />
        <circle cx="8" cy="11.35" r=".2" fill="currentColor" strokeWidth={1.2} />
      </svg>
      <span className="sr-only">Guide</span>
    </button>
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="rounded border border-rule px-1.5 font-sans text-xs font-semibold text-ink-2">{children}</kbd>;
}
