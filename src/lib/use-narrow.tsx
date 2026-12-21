"use client";

import { createContext, useContext, useSyncExternalStore, type ReactNode } from "react";

/** Below the width where the side panel gives way to the phone's bar (`--breakpoint-rail`). */
const NARROW = "(max-width: 759.98px)";

const Phone = createContext(false);

/** What the server took the browser for (`isPhone`), so the first page it draws already has a phone's shape. */
export function PhoneGuess({ phone, children }: { phone: boolean; children: ReactNode }) {
  return <Phone value={phone}>{children}</Phone>;
}

function subscribe(changed: () => void) {
  const query = window.matchMedia(NARROW);
  query.addEventListener("change", changed);
  return () => query.removeEventListener("change", changed);
}

/**
 * True on a screen as narrow as a phone. The server cannot measure, so it draws for the browser it was named, and the
 * page corrects itself as it wakes (a phone on its side, a small window on a computer).
 */
export function useNarrow(): boolean {
  const phone = useContext(Phone);
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(NARROW).matches,
    () => phone,
  );
}
