/** Who turned reminders on in this browser and what was last saved, so another account here never receives them. */
const MARK = "axiis-reminders";
const DAY_MS = 24 * 60 * 60 * 1000;

/** The saved device: its push address, the zone its times are told in and the clock they are written on. */
export type Saved = { endpoint: string; timeZone: string; clock: string };
export type Mark = Saved & { owner: string; at: number };

export function readMark(): Mark | null {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(MARK) ?? "null");
    if (typeof raw !== "object" || raw === null) return null;
    const m = raw as Mark;
    return [m.owner, m.endpoint, m.timeZone, m.clock].every((v) => typeof v === "string") && typeof m.at === "number" ? m : null;
  } catch {
    return null;
  }
}

export function writeMark(mark: Mark | null): void {
  try {
    if (mark) localStorage.setItem(MARK, JSON.stringify(mark));
    else localStorage.removeItem(MARK);
  } catch {}
}

/**
 * What to do with this browser's subscription when a page opens: `save` it again (a new address, zone or clock, or
 * a day since the last time), `drop` it (someone else's, or nobody's), or `nothing`.
 */
export function onOpen(mark: Mark | null, owner: string, now: Saved | null, at: number): "save" | "drop" | "nothing" {
  if (now === null) return "nothing";
  if (mark?.owner !== owner) return "drop";
  const same = mark.endpoint === now.endpoint && mark.timeZone === now.timeZone && mark.clock === now.clock;
  return !same || at - mark.at >= DAY_MS ? "save" : "nothing";
}
