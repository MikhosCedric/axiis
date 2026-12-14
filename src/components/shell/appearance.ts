import { DENSITY_COOKIE, THEME_COOKIE } from "./cookies";

/**
 * The accent and the paper, chosen per device in Settings, Display. Each is a cookie the root layout reads, so the
 * server HTML already carries `data-accent` and `data-paper` on <html> and the first paint has them. The default of
 * each is no attribute and no cookie. The colours themselves are tokens in globals.css (`--accent-<name>`, and a
 * block per paper); `src/lib/theme-tokens.test.ts` checks every accent on every paper, by day and by night.
 */
export const ACCENT_COOKIE = "accent";
export const PAPER_COOKIE = "paper";

/** Verdigris first, the default. Each is a token `--accent-<name>` in globals.css. */
export const ACCENTS = ["verdigris", "cobalt", "violet", "magenta"] as const;
export type Accent = (typeof ACCENTS)[number];

/** Chalk first, the default: the paper Axiis has always been drawn on. */
export const PAPERS = ["chalk", "cream", "grey"] as const;
export type Paper = (typeof PAPERS)[number];

export const DEFAULT_ACCENT: Accent = "verdigris";
export const DEFAULT_PAPER: Paper = "chalk";

const pick = <T extends string>(options: readonly T[], value: string | undefined, fallback: T): T =>
  (options as readonly string[]).includes(value ?? "") ? (value as T) : fallback;

/** The saved accent, or Verdigris for a missing or unknown value. */
export const readAccent = (value: string | undefined): Accent => pick(ACCENTS, value, DEFAULT_ACCENT);

/** The saved paper, or Chalk for a missing or unknown value. */
export const readPaper = (value: string | undefined): Paper => pick(PAPERS, value, DEFAULT_PAPER);

/** The attribute value on <html>: none for the default, so the plain tokens apply. */
export const accentAttr = (accent: Accent) => (accent === DEFAULT_ACCENT ? undefined : accent);
export const paperAttr = (paper: Paper) => (paper === DEFAULT_PAPER ? undefined : paper);

const YEAR = "path=/; max-age=31536000; samesite=lax";

/** Sets one choice on this page and in its cookie; the default clears both, so a reset leaves nothing behind. */
function save(name: string, value: string | undefined) {
  const root = document.documentElement;
  if (value === undefined) {
    root.removeAttribute(`data-${name}`);
    document.cookie = `${name}=; path=/; max-age=0; samesite=lax`;
  } else {
    root.setAttribute(`data-${name}`, value);
    document.cookie = `${name}=${value}; ${YEAR}`;
  }
}

export const saveAccent = (accent: Accent) => save(ACCENT_COOKIE, accentAttr(accent));
export const savePaper = (paper: Paper) => save(PAPER_COOKIE, paperAttr(paper));

/**
 * The inline script in the root layout's head, run before first paint. The server already wrote the attributes from
 * the cookies; this matters when the page comes from the service worker's read cache, whose HTML holds the choices
 * of the day it was saved. A constant: only these fixed names and values, no request data.
 */
export function appearanceScript(): string {
  const other = (options: readonly string[], fallback: string) => options.filter((o) => o !== fallback).join("|");
  const pairs = [
    [ACCENT_COOKIE, other(ACCENTS, DEFAULT_ACCENT)],
    [PAPER_COOKIE, other(PAPERS, DEFAULT_PAPER)],
    [DENSITY_COOKIE, "compact"],
  ];
  return (
    `(function(){try{var d=document.documentElement,c=document.cookie,` +
    `m=c.match(/(?:^|; )${THEME_COOKIE}=(light|dark)(?:;|$)/);if(m)d.setAttribute("data-theme",m[1]);` +
    `${JSON.stringify(pairs)}.forEach(function(p){var v=c.match(new RegExp("(?:^|; )"+p[0]+"=("+p[1]+")(?:;|$)"));` +
    `if(v)d.setAttribute("data-"+p[0],v[1]);else d.removeAttribute("data-"+p[0])})}catch(e){}})()`
  );
}
