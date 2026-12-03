import type { ItemType } from "./item";

/** The least and most an estimate can be, in minutes, as the database's `items_estimate_range` check holds it. */
export const ESTIMATE_MIN = 1;
export const ESTIMATE_MAX = 24 * 60;

/** True for the types that carry an estimate: a task or a checklist. An event has real times; a note sits in no day. */
export function takesEstimate(item: { type: ItemType }): boolean {
  return item.type === "task" || item.type === "checklist";
}

/** True for a whole number of minutes the database takes. */
export function isEstimate(minutes: unknown): minutes is number {
  return typeof minutes === "number" && Number.isInteger(minutes) && minutes >= ESTIMATE_MIN && minutes <= ESTIMATE_MAX;
}

/** A length in words: "45m", "4h", "3h 30m", "0m". */
export function durationWords(minutes: number): string {
  const whole = Math.max(0, Math.round(minutes));
  const h = Math.floor(whole / 60);
  const m = whole % 60;
  if (h === 0) return `${m}m`;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

/** The small mark a row shows: "~30m", "~1h 30m". */
export function estimateMark(minutes: number): string {
  return `~${durationWords(minutes)}`;
}

/** The same, read out: "about 30 minutes", "about 1 hour 30 minutes". */
export function estimateSpoken(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  const unit = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
  const parts = [h > 0 && unit(h, "hour"), m > 0 && unit(m, "minute")].filter(Boolean);
  return `about ${parts.join(" ")}`;
}

/**
 * An estimate as typed at capture, one word with a tilde: "~30m", "~90min", "~1h", "~1h30", "~1h30m", "~2h".
 * Null for anything else, or for a length outside 1 minute to 24 hours.
 */
export function estimateWord(word: string): number | null {
  const low = word.toLowerCase();
  const hours = /^~(\d{1,2})h(?:(\d{1,2})m?)?$/.exec(low);
  if (hours) {
    const m = hours[2] === undefined ? 0 : Number(hours[2]);
    if (m >= 60) return null;
    const total = Number(hours[1]) * 60 + m;
    return isEstimate(total) ? total : null;
  }
  const minutes = /^~(\d{1,4})(?:m|min|mins)$/.exec(low);
  if (minutes) {
    const total = Number(minutes[1]);
    return isEstimate(total) ? total : null;
  }
  return null;
}
