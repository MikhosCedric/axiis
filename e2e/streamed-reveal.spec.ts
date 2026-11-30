import { expect } from "@playwright/test";
import { hydrated, signedIn } from "./session";

// The shell (layout, side panel) streams first and the page follows in React's hidden holder (`<div hidden id="S:0">`),
// which React's reveal script moves into place a moment later. On a slow machine the shell can hydrate before that
// reveal (React batches reveals, up to 300ms apart or longer, and waits out a running view transition). If a context
// value above the page changes in that time, React gives up on the server's page and draws it again in the browser,
// while the holder still waits: the document holds two pages, two `#capture` fields and two grids until the reveal
// script drops the holder (the strict-mode failures in CI after #196; the cause was the palette's open function, a new
// value on every render of PaletteProvider). Here the reveal is held back for two seconds, as a slow runner does, and
// the page must still be one page throughout.
const HOLD_MS = 2000;

signedIn.describe("a page streamed in after the shell hydrates", () => {
  signedIn.beforeEach(async ({ page }) => {
    await page.addInitScript((hold) => {
      const w = window as unknown as { __dupes: string[]; __held?: number };
      w.__dupes = [];
      // React's inline $RV moves finished parts out of their holders; wrap it so the reveal waits.
      let reveal: ((...args: unknown[]) => void) | undefined;
      Object.defineProperty(window, "$RV", {
        configurable: true,
        get: () =>
          reveal &&
          ((...args: unknown[]) => {
            w.__held = (w.__held ?? 0) + 1;
            setTimeout(() => reveal!(...args), hold);
          }),
        set: (fn) => (reveal = fn),
      });
      new MutationObserver(() => {
        const fields = document.querySelectorAll("#capture").length;
        const grids = document.querySelectorAll("[data-calendar-grid]").length;
        const headings = document.querySelectorAll("h1").length;
        if (fields > 1 || grids > 1 || headings > 1) w.__dupes.push(`capture ${fields}, grids ${grids}, h1 ${headings}`);
      }).observe(document, { childList: true, subtree: true });
    }, HOLD_MS);
  });

  for (const path of ["/today", "/week", "/inbox"]) {
    signedIn(`${path} never holds two copies of the page`, async ({ page }) => {
      await page.goto(path);
      await hydrated(page);
      // Past the held reveal, so the holder has been moved into place (or dropped).
      await expect(page.locator('body > div[hidden][id^="S:"]')).toHaveCount(0, { timeout: HOLD_MS + 5000 });
      await expect(page.locator("h1")).toHaveCount(1);
      const seen = await page.evaluate(() => {
        const w = window as unknown as { __dupes: string[]; __held?: number };
        return { dupes: w.__dupes, held: w.__held ?? 0 };
      });
      // The page did stream in behind the shell, so this run tested the held reveal.
      expect(seen.held).toBeGreaterThan(0);
      expect(seen.dupes).toEqual([]);
    });
  }
});
