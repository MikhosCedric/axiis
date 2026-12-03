/**
 * The colours an area or a tag can carry, in picker order (warm to cool, then the neutral).
 * Each name is a design token (`--area-<name>` in globals.css) and a value of the
 * `areas_color_palette` and `tags_color_palette` checks in migration 0011, so adding one
 * means all three. Null, shown as None, is the ink look.
 */
export const AREA_COLORS = [
  "clay",
  "terracotta",
  "ochre",
  "mustard",
  "moss",
  "sage",
  "slate",
  "indigo",
  "plum",
  "mauve",
  "rose",
  "stone",
] as const;

export type AreaColor = (typeof AREA_COLORS)[number];

const known: ReadonlySet<string> = new Set(AREA_COLORS);

export function isAreaColor(value: unknown): value is AreaColor {
  return typeof value === "string" && known.has(value);
}

/**
 * Whether to suggest colours: two or more areas, and none coloured yet. One area needs
 * nothing to tell it apart, and someone who has picked a colour has found the picker.
 */
export function wantsColorNudge(areas: readonly { color: AreaColor | null }[]): boolean {
  return areas.length >= 2 && areas.every((a) => a.color === null);
}

/**
 * The colour a new area starts with: the first in picker order that no area wears yet, so each new one
 * stands apart. Once all twelve are taken, the one fewest areas wear, the earliest on a tie.
 */
export function nextAreaColor(used: readonly (AreaColor | null)[]): AreaColor {
  const count = new Map<AreaColor, number>(AREA_COLORS.map((c) => [c, 0]));
  for (const color of used) if (color !== null) count.set(color, (count.get(color) ?? 0) + 1);
  let best: AreaColor = AREA_COLORS[0];
  for (const color of AREA_COLORS) if (count.get(color)! < count.get(best)!) best = color;
  return best;
}

/** The name a person reads, in a picker or a label. */
export function areaColorLabel(color: AreaColor | null): string {
  return color === null ? "None" : color.charAt(0).toUpperCase() + color.slice(1);
}
