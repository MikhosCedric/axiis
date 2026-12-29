// The promo film's plan, in beats: which scenes, how long, how each one arrives, and what lands on which beat. The
// stage draws from it and the soundtrack plays from it, so every cut, tick and number falls on the music.
export const BEAT = 0.5;
export const TYPED = "chemistry revision friday 4pm to 5:30pm";
export const NOTED = "Ask about fermentation";
/** Beats between two typed letters. */
export const KEY = 1 / 8;

/**
 * `part` is the music's: intro, build, drop, groove, break, lift, end. `enter` is how the scene arrives over the one
 * before. `hits` are the beats, from the scene's start, on which something lands.
 */
const WIDE = [
  { name: "title", beats: 8, part: "intro", hits: [0, 2, 4] },
  { name: "type", beats: 8, part: "build", enter: "zoom", keys: { from: 1, count: TYPED.length } },
  { name: "lands", beats: 6, part: "drop", enter: "push", hits: [2] },
  { name: "classes", beats: 6, part: "drop", enter: "columns" },
  { name: "sessions", beats: 6, part: "drop", enter: "rise", hits: [2, 2.5, 3, 3.5] },
  { name: "free", beats: 6, part: "drop", enter: "slash", hits: [1.5, 2, 2.5, 3] },
  { name: "list", beats: 6, part: "groove", enter: "iris", hits: [2, 3] },
  { name: "note", beats: 6, part: "groove", enter: "push", keys: { from: 1, count: NOTED.length } },
  { name: "goal", beats: 6, part: "groove", enter: "rise", hits: [2] },
  { name: "days", beats: 6, part: "break", enter: "cut", hits: [0, 2, 4] },
  { name: "spans", beats: 8, part: "lift", enter: "zoom", hits: [2, 4, 6] },
  { name: "night", beats: 6, part: "lift", enter: "cut", hits: [2] },
  { name: "devices", beats: 6, part: "lift", enter: "columns", hits: [0.5, 1, 1.5] },
  { name: "end", beats: 8, part: "end", enter: "iris", hits: [0] },
];
/** The phone cut leaves out what only a wide screen shows well. */
const TALL = WIDE.filter((s) => !["sessions", "free", "goal", "devices"].includes(s.name));

export function score(tall) {
  let from = 0;
  return (tall ? TALL : WIDE).map((s) => {
    const scene = { hits: [], enter: "cut", ...s, start: from };
    from += s.beats;
    return scene;
  });
}
export const beatsOf = (scenes) => scenes.reduce((n, s) => n + s.beats, 0);
