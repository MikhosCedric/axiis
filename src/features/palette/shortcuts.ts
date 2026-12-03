import { PLACES } from "@/components/shell/places";
import type { KeyPress } from "@/features/day/nav";

/** A key as `KeyboardEvent#key` names it, with Ctrl (Cmd on a Mac), Alt (Option on a Mac) or Shift held when set. */
export type Chord = { key: string; mod?: true; alt?: true; shift?: true };

export const PALETTE_KEY = "k";
export const HELP_KEY = "?";
export const GO_KEY = "g";
/** Goes to the page's capture field, or opens the palette to capture where a page has none. */
export const CAPTURE_KEY = "c";
/** How long the key after G is waited for, in milliseconds. */
export const GO_WINDOW_MS = 1500;

export const AREA_KEY = "a";
/** How many areas the A keys reach, one per digit. */
export const AREA_KEYS_MAX = 9;

/** Where G followed by a key goes. */
export const GO_PLACES = PLACES.flatMap((p) => (p.go ? [{ key: p.go, label: p.label, href: p.href }] : []));
/** Second keys after G, kept for habit; never drawn in a legend. */
export const GO_ALIASES = PLACES.flatMap((p) => (p.goAlias ? [{ key: p.goAlias, href: p.href }] : []));

export type GlobalAction = "palette" | "help";

export type GoStep = "wait" | { href: string } | null;

/**
 * The "go to" sequence: G, then a place's key. `waiting` says G was just pressed.
 * Returns "wait" for that G, the page for the key that follows it, and null for
 * anything else, which also ends the wait. Never acts while typing or with a modifier held.
 */
export function goShortcut(waiting: boolean, e: KeyPress): GoStep {
  if (e.isComposing || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.typing) return null;
  const key = e.key.toLowerCase();
  if (!waiting) return key === GO_KEY ? "wait" : null;
  const place = GO_PLACES.find((p) => p.key === key) ?? GO_ALIASES.find((p) => p.key === e.key);
  return place ? { href: place.href } : null;
}

export type AreaStep = "wait" | { index: number | null } | null;

/**
 * The area sequence: A, then a digit. 1 to 9 pick that area in the side panel's order
 * (`count` areas exist), 0 shows every area again. Like G, never while typing or
 * with a modifier held, and any other key ends the wait.
 */
export function areaShortcut(waiting: boolean, e: KeyPress, count: number): AreaStep {
  if (e.isComposing || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.typing) return null;
  if (!waiting) return e.key.toLowerCase() === AREA_KEY && count > 0 ? "wait" : null;
  if (e.key === "0") return { index: null };
  const n = /^[1-9]$/.test(e.key) ? Number(e.key) : 0;
  return n >= 1 && n <= Math.min(count, AREA_KEYS_MAX) ? { index: n - 1 } : null;
}

/**
 * What a key press anywhere in the app asks for. Ctrl or Cmd with K works even
 * while typing, unless something closer already took it (the note editor's
 * link). The question mark only counts when no text field has focus.
 */
export function globalShortcut(e: KeyPress): GlobalAction | null {
  if (e.isComposing || e.defaultPrevented || e.altKey) return null;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === PALETTE_KEY) return "palette";
  if (e.key === HELP_KEY && !e.ctrlKey && !e.metaKey && !e.typing) return "help";
  return null;
}
