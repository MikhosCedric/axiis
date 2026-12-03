/**
 * The keys of a picker's menu (picker.tsx), kept out of React so they can be tested. Arrows wrap, Home and End go
 * to the ends, and typing goes to the next entry whose words start with what was typed in the last moment.
 */

/** How long typed letters keep adding to one search before a new one starts, in milliseconds. */
export const TYPEAHEAD_MS = 600;

/** The entry an arrow, Home or End moves to from `at` among `count`; null for any other key. */
export function pickerStep(key: string, at: number, count: number): number | null {
  if (count === 0) return null;
  if (key === "ArrowDown") return (at + 1) % count;
  if (key === "ArrowUp") return (at - 1 + count) % count;
  if (key === "Home" || key === "PageUp") return 0;
  if (key === "End" || key === "PageDown") return count - 1;
  return null;
}

/** Whether a key is a letter, digit or sign that searches, rather than a key that moves or acts. */
export function isTypeaheadKey(key: string): boolean {
  return key.length === 1 && key !== " ";
}

/**
 * The entry `typed` reaches from `at`. One letter moves on to the next entry starting with it, so pressing it again
 * walks through them; more letters keep the current entry while it still matches. The same letter typed over and
 * over ("ttt") also walks, as a native menu does. Null when nothing matches.
 */
export function typeahead(typed: string, at: number, labels: readonly string[]): number | null {
  const n = labels.length;
  if (n === 0 || typed === "") return null;
  const query = typed.toLowerCase();
  const repeated = [...query].every((c) => c === query[0]);
  const search = repeated ? query[0] : query;
  const from = search.length === 1 ? 1 : 0;
  for (let i = from; i < n + from; i++) {
    const j = (at + i + n) % n;
    if (labels[j].toLowerCase().startsWith(search)) return j;
  }
  return null;
}
