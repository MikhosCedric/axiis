"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import type { Accent } from "@/components/shell/appearance";
import { OPEN_WELCOME, type Theme } from "@/components/shell/cookies";

// Its own chunk, fetched only by a page that opens it: every other visit to Today pays for this file alone.
const WelcomeDialog = dynamic(() => import("./welcome-dialog").then((m) => m.WelcomeDialog));

/**
 * The welcome a new account meets on its first Today, and any account the Guide asks for it (`readTour`). Once open it
 * stays open until it is finished or skipped: the first capture made in it ends the first day, so the page behind is
 * drawn again without asking for it.
 */
export function Welcome({ asked, theme, accent }: { asked: boolean; theme: Theme; accent: Accent }) {
  // Which opening is on screen, or 0. Each is its own, so one still fading out cannot shut the next.
  const [open, setOpen] = useState(asked ? 1 : 0);
  const [was, setWas] = useState(asked);
  if (asked !== was) {
    setWas(asked);
    if (asked) setOpen(open || 1);
  }
  // Asked for by the Guide while Today is on screen: it opens here and now, with nothing to read from the server.
  useEffect(() => {
    const openNow = (e: Event) => {
      e.preventDefault();
      setOpen((n) => n + 1);
    };
    window.addEventListener(OPEN_WELCOME, openNow);
    return () => window.removeEventListener(OPEN_WELCOME, openNow);
  }, []);
  return open ? <WelcomeDialog key={open} theme={theme} accent={accent} onClosed={() => setOpen((n) => (n === open ? 0 : n))} /> : null;
}
