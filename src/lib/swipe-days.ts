/** How far a finger moves before it is known what it is doing, in px. Past the grid's own slop, so a swipe never picks a block up. */
const SLOP = 10;
/** A flick, in px a millisecond, and the least it has to travel to count as one. */
const FLICK = 0.4;
const FLICK_PX = 24;

/** What a finger on the calendar is doing: swiping to another day, something else (scrolling), or not yet clear. */
export function swipeGesture(dx: number, dy: number): "wait" | "swipe" | "leave" {
  if (Math.hypot(dx, dy) < SLOP) return "wait";
  return Math.abs(dx) > Math.abs(dy) * 1.3 ? "swipe" : "leave";
}

/** Where a swipe let go `dx` px along, moving at `speed` px a millisecond, goes. One turned back the other way stays. */
export function swipeEnds(dx: number, speed: number, width: number): "previous" | "next" | "stay" {
  const way = Math.sign(dx);
  if (way === 0 || speed * way < -0.1) return "stay";
  const far = Math.abs(dx) > width * 0.3;
  const flicked = speed * way > FLICK && Math.abs(dx) > FLICK_PX;
  if (!far && !flicked) return "stay";
  return way > 0 ? "previous" : "next";
}
