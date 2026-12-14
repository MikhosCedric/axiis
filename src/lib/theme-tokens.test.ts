import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ACCENTS, PAPERS, type Accent, type Paper } from "@/components/shell/appearance";
import { AREA_COLORS } from "@/domain/area-color";
import { contrast, distance, over, rgb, type Rgb } from "./color-math";

/*
 * Every accent on every paper, by day and by night, computed from the tokens in globals.css: the colours a person can
 * choose in Settings, Display must keep the text, the focus ring, the today mark, the drag target and the text on an
 * accent fill readable, and must never pass for an area's colour or a status.
 */
const css = readFileSync(join(__dirname, "../app/globals.css"), "utf8");
/** The :root block every token is first declared in; the chosen accent and paper blocks come after it. */
const base = css.slice(0, css.indexOf(':root[data-theme="light"]'));

type Theme = "light" | "dark";
const THEMES: Theme[] = ["light", "dark"];
type Pair = Record<Theme, Rgb>;

const HEX = "#[0-9a-f]{6}";
const RGBA = "rgba\\(([\\d.]+),\\s*([\\d.]+),\\s*([\\d.]+),\\s*([\\d.]+)\\)";

function hexToken(source: string, name: string): Pair {
  const match = source.match(new RegExp(`--${name}:\\s*light-dark\\((${HEX}),\\s*(${HEX})\\)`, "i"));
  if (!match) throw new Error(`no light-dark token --${name}`);
  return { light: rgb(match[1]), dark: rgb(match[2]) };
}

/** An ink tint token, `light-dark(rgba(...), rgba(...))`, as its colour and alpha on each side. */
function alphaToken(name: string): Record<Theme, { color: Rgb; alpha: number }> {
  const match = base.match(new RegExp(`--${name}:\\s*light-dark\\(${RGBA},\\s*${RGBA}\\)`));
  if (!match) throw new Error(`no rgba token --${name}`);
  const side = (i: number) => ({ color: [1, 2, 3].map((k) => Number(match[i + k]) / 255) as Rgb, alpha: Number(match[i + 4]) });
  return { light: side(0), dark: side(4) };
}

/** The block a `data-<attr>="<value>"` choice declares, or the :root block for the default. */
function block(attr: "accent" | "paper", value: string, fallback: string): string {
  if (value === fallback) return base;
  const match = css.match(new RegExp(`:root\\[data-${attr}="${value}"\\],[^{]*\\{([^}]*)\\}`));
  if (!match) throw new Error(`no block for data-${attr}="${value}"`);
  return match[1];
}

const accents = ACCENTS.map((name: Accent) => ({
  name,
  color: hexToken(base, `accent-${name}`),
  on: hexToken(block("accent", name, "verdigris"), "on-accent"),
}));

const papers = PAPERS.map((name: Paper) => {
  const source = block("paper", name, "chalk");
  return { name, grounds: { "Rail Paper": hexToken(source, "paper-2"), Paper: hexToken(source, "paper"), Sheet: hexToken(source, "sheet") } };
});

const ink = { Ink: hexToken(base, "ink"), "Ink Secondary": hexToken(base, "ink-2"), "Ink Quiet": hexToken(base, "ink-3") };
const areas = AREA_COLORS.map((name) => ({ name, ...hexToken(base, `area-${name}`) }));
const red: Pair = { light: rgb("#c62828"), dark: rgb("#ef5350") };
const green: Pair = { light: rgb("#2e7d32"), dark: rgb("#66bb6a") };

const combos = accents.flatMap((accent) => papers.flatMap((paper) => THEMES.map((theme) => ({ accent, paper, theme }))));

describe("theme tokens", () => {
  it("declare every accent and paper the Settings offer, and nothing else", () => {
    const declared = [...css.matchAll(/--accent-(\w+):/g)].map((m) => m[1]).filter((name) => name !== "wash");
    expect(declared).toEqual([...ACCENTS]);
    const paperBlocks = [...new Set([...css.matchAll(/:root\[data-paper="(\w+)"\]/g)].map((m) => m[1]))];
    expect(paperBlocks).toEqual(PAPERS.slice(1));
    const accentBlocks = [...new Set([...css.matchAll(/:root\[data-accent="(\w+)"\]/g)].map((m) => m[1]))];
    expect(accentBlocks).toEqual(ACCENTS.slice(1));
  });

  it.each(combos.map((c) => [c.accent.name, c.paper.name, c.theme, c] as const))(
    "%s on %s paper, %s: 4.5:1 as text and ring on every ground, under its wash, and behind its own text",
    (_a, _p, _t, { accent, paper, theme }) => {
      const color = accent.color[theme];
      for (const [ground, value] of Object.entries(paper.grounds)) {
        // The today numeral, the now label and the focus ring are drawn in the accent straight on the paper.
        expect(contrast(color, value[theme]), `on ${ground}`).toBeGreaterThanOrEqual(4.5);
        // A drop target: the accent's outline over its own wash (12% by day, 16% by night) on that ground.
        const wash = over(color, theme === "light" ? 0.12 : 0.16, value[theme]);
        expect(contrast(color, wash), `over its wash on ${ground}`).toBeGreaterThanOrEqual(3);
      }
      // A primary button: On Accent text on an accent fill.
      expect(contrast(accent.on[theme], color), "text on the accent").toBeGreaterThanOrEqual(4.5);
    },
  );

  it.each(THEMES)("keep every accent apart from every area colour, a status, and each other, in %s", (theme) => {
    for (const accent of accents) {
      const color = accent.color[theme];
      for (const area of areas) expect(distance(color, area[theme]), `${accent.name} and ${area.name}`).toBeGreaterThanOrEqual(0.08);
      expect(distance(color, red[theme]), `${accent.name} and red`).toBeGreaterThanOrEqual(0.09);
      expect(distance(color, green[theme]), `${accent.name} and green`).toBeGreaterThanOrEqual(0.09);
      for (const other of accents.filter((a) => a.name !== accent.name)) {
        expect(distance(color, other.color[theme]), `${accent.name} and ${other.name}`).toBeGreaterThanOrEqual(0.1);
      }
    }
  });

  it.each(papers.flatMap((paper) => THEMES.map((theme) => [paper.name, theme, paper] as const)))(
    "%s paper, %s: ink, hairlines, area marks and area blocks keep their contrast",
    (_p, theme, paper) => {
      const field = alphaToken("field")[theme];
      const rule = alphaToken("rule")[theme];
      for (const [ground, value] of Object.entries(paper.grounds)) {
        const g = value[theme];
        for (const [name, tone] of Object.entries(ink)) expect(contrast(tone[theme], g), `${name} on ${ground}`).toBeGreaterThanOrEqual(4.5);
        // The field stroke marks a control's edge on its own (WCAG 1.4.11); a hairline is structure, not a boundary.
        expect(contrast(over(field.color, field.alpha, g), g), `field stroke on ${ground}`).toBeGreaterThanOrEqual(3);
        expect(contrast(over(rule.color, rule.alpha, g), g), `hairline on ${ground}`).toBeGreaterThanOrEqual(1.5);
        for (const area of areas) expect(contrast(area[theme], g), `${area.name} on ${ground}`).toBeGreaterThanOrEqual(3);
      }
      // A calendar block: the area's wash over Sheet (24% by day, 38% by night) under Ink.
      const sheet = paper.grounds.Sheet[theme];
      for (const area of areas) {
        const wash = over(area[theme], theme === "light" ? 0.24 : 0.38, sheet);
        expect(contrast(ink.Ink[theme], wash), `Ink on a ${area.name} block`).toBeGreaterThanOrEqual(5.6);
        // The block's time: Ink at 86% over the wash (`.meta` in calendar.module.css).
        expect(contrast(over(ink.Ink[theme], 0.86, wash), wash), `the time on a ${area.name} block`).toBeGreaterThanOrEqual(4.5);
      }
    },
  );

  it.each(PAPERS.slice(1))("give the %s paper's bars the paper's own tone", (name) => {
    const source = block("paper", name, "chalk");
    const paper = hexToken(source, "paper");
    const rail = hexToken(source, "paper-2");
    const tone = (token: string) =>
      [...source.matchAll(new RegExp(`--${token}:\\s*light-dark\\(rgb\\((\\d+) (\\d+) (\\d+)[^)]*\\),\\s*rgb\\((\\d+) (\\d+) (\\d+)`, "g"))].map((m) => ({
        light: [m[1], m[2], m[3]].map((v) => Number(v) / 255),
        dark: [m[4], m[5], m[6]].map((v) => Number(v) / 255),
      }))[0];
    const close = (a: number[], b: number[]) => a.every((v, i) => Math.abs(v - b[i]) < 1 / 255 / 2);
    for (const theme of THEMES) {
      expect(close(tone("bar")[theme], paper[theme]), `bar ${theme}`).toBe(true);
      expect(close(tone("bar-rail")[theme], rail[theme]), `bar-rail ${theme}`).toBe(true);
    }
  });
});
