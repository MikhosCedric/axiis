import { afterEach, describe, expect, it, vi } from "vitest";
import { ACCENTS, accentAttr, appearanceScript, PAPERS, paperAttr, readAccent, readPaper, saveAccent, savePaper } from "./appearance";

/** A stand-in for <html> and document.cookie: attributes in a map, and every cookie written, in order. */
function fakeDocument(cookie = "") {
  const attrs = new Map<string, string>();
  const written: string[] = [];
  const doc = {
    documentElement: {
      setAttribute: (name: string, value: string) => void attrs.set(name, value),
      removeAttribute: (name: string) => void attrs.delete(name),
    },
    get cookie() {
      return cookie;
    },
    set cookie(value: string) {
      written.push(value);
    },
  };
  return { doc, attrs, written };
}

afterEach(() => vi.unstubAllGlobals());

describe("readAccent and readPaper", () => {
  it("read every choice back, and the default for a missing or unknown value", () => {
    for (const accent of ACCENTS) expect(readAccent(accent)).toBe(accent);
    for (const paper of PAPERS) expect(readPaper(paper)).toBe(paper);
    for (const junk of [undefined, "", "Cobalt", "red", "chalk"]) expect(readAccent(junk)).toBe("verdigris");
    for (const junk of [undefined, "", "Cream", "white", "cobalt"]) expect(readPaper(junk)).toBe("chalk");
  });

  it("put no attribute on the page for a default", () => {
    expect(accentAttr("verdigris")).toBeUndefined();
    expect(paperAttr("chalk")).toBeUndefined();
    expect(accentAttr("violet")).toBe("violet");
    expect(paperAttr("grey")).toBe("grey");
  });
});

describe("saveAccent and savePaper", () => {
  it("set the attribute and a year's cookie, and a default clears both", () => {
    const { doc, attrs, written } = fakeDocument();
    vi.stubGlobal("document", doc);
    saveAccent("cobalt");
    savePaper("cream");
    expect(attrs.get("data-accent")).toBe("cobalt");
    expect(attrs.get("data-paper")).toBe("cream");
    expect(written).toEqual(["accent=cobalt; path=/; max-age=31536000; samesite=lax", "paper=cream; path=/; max-age=31536000; samesite=lax"]);
    saveAccent("verdigris");
    savePaper("chalk");
    expect(attrs.has("data-accent")).toBe(false);
    expect(attrs.has("data-paper")).toBe(false);
    expect(written.slice(2)).toEqual(["accent=; path=/; max-age=0; samesite=lax", "paper=; path=/; max-age=0; samesite=lax"]);
  });
});

describe("appearanceScript", () => {
  const run = (cookie: string, before: Record<string, string> = {}) => {
    const { doc, attrs } = fakeDocument(cookie);
    for (const [k, v] of Object.entries(before)) attrs.set(k, v);
    new Function("document", appearanceScript())(doc);
    return Object.fromEntries(attrs);
  };

  it("puts the saved theme, accent, paper and density on the page before it paints", () => {
    expect(run("tz=Asia%2FManila; theme=dark; accent=magenta; paper=grey; density=compact")).toEqual({
      "data-theme": "dark",
      "data-accent": "magenta",
      "data-paper": "grey",
      "data-density": "compact",
    });
  });

  it("clears what a page from the read cache carried once the cookie is gone, and ignores unknown values", () => {
    expect(run("accent=red; paper=chalk", { "data-accent": "violet", "data-paper": "cream", "data-density": "compact" })).toEqual({});
  });

  it("does not read a cookie whose name only ends the same", () => {
    expect(run("xaccent=cobalt; mypaper=grey")).toEqual({});
  });
});
