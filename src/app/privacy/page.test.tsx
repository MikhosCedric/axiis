import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import PrivacyPage from "./page";

// The header and footer read the session, which a static render has none of; the page's own words are what is checked.
vi.mock("@/components/public/site-frame", () => ({ SiteHeader: () => null, SiteFooter: () => null }));

const SRC = fileURLToPath(new URL("../..", import.meta.url));

/** Every cookie the app names, by the `SOMETHING_COOKIE = "name"` constants. The browser tests' own are never set for a reader. */
function cookieNames(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return cookieNames(path);
    if (!/\.tsx?$/.test(entry.name) || /\.test\./.test(entry.name)) return [];
    return [...readFileSync(path, "utf8").matchAll(/const (\w+_COOKIE) = "([^"]+)"/g)].filter((m) => !m[1].startsWith("E2E_")).map((m) => m[2]);
  });
}

it("names every cookie the app sets", () => {
  const names = [...new Set(cookieNames(SRC))];
  expect(names.length).toBeGreaterThan(10);
  const page = renderToStaticMarkup(<PrivacyPage />);
  expect(names.filter((name) => !page.includes(`<code>${name}</code>`))).toEqual([]);
});
