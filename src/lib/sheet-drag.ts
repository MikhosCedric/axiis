/** How far a finger moves before it is known what it is doing, in px. */
const SLOP = 6;
/** A throw, in px a millisecond. */
const THROW = 0.5;

/** What a finger that started on a sheet at its top is doing: pulling it down, something else (scrolling, a sideways swipe), or not yet clear. */
export function sheetGesture(dx: number, dy: number): "wait" | "pull" | "leave" {
  if (Math.hypot(dx, dy) < SLOP) return "wait";
  return dy > Math.abs(dx) ? "pull" : "leave";
}

/** Whether a sheet let go `dy` px down, moving at `speed` px a millisecond, leaves. One moving back up never does. */
export function sheetReleases(dy: number, speed: number, height: number): boolean {
  if (dy <= 0 || speed < -0.1) return false;
  return speed > THROW || dy > Math.min(160, height * 0.3);
}
