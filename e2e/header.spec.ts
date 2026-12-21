import { expect, type Page } from "@playwright/test";
import { signedIn } from "./session";

// The page head (page-header.tsx, the page-header utility): its parts never overlap, nothing hangs outside it,
// and the capture's preview line has room of its own, so the grid below does not move when it appears.

const box = (page: Page, selector: string) =>
  page.evaluate((s) => {
    const el = document.querySelector(s);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { left: r.left, right: r.right, top: r.top, bottom: r.bottom };
  }, selector);

type Box = NonNullable<Awaited<ReturnType<typeof box>>>;
const apart = (a: Box, b: Box) => a.right <= b.left + 0.5 || b.right <= a.left + 0.5 || a.bottom <= b.top + 0.5 || b.bottom <= a.top + 0.5;

const pages = [
  { path: "/today", title: "#day-title" },
  { path: "/week", title: "#week-title" },
  { path: "/month", title: "#month-h" },
];

for (const width of [1160, 1440, 1920]) {
  signedIn.describe(`at ${width}px`, () => {
    signedIn.use({ viewport: { width, height: 900 } });

    for (const { path, title } of pages) {
      signedIn(`${path}: title, steps, capture, controls and preview do not overlap and stay inside the head`, async ({ page }) => {
        await page.goto(path);
        await page.locator("html[data-hydrated]").waitFor({ state: "attached" });
        await page.evaluate(() => document.fonts.ready);
        await expect(page.locator(title)).toBeVisible();

        const before = await box(page, "[data-calendar-grid], section[aria-label='Days of the month']");
        await page.locator("#capture").fill("Test tomorrow 10:30");
        await expect(page.locator("#capture-preview")).toBeVisible();

        const parts = {
          steps: await box(page, "main header nav"),
          title: await box(page, title),
          capture: await box(page, "#capture"),
          controls: await box(page, "main header [data-slot='ctl']"),
          preview: await box(page, "#capture-preview"),
        };
        const head = (await box(page, "main header"))!;
        for (const [name, b] of Object.entries(parts)) {
          expect(b, name).not.toBeNull();
          expect(b!.left, `${name} left`).toBeGreaterThanOrEqual(head.left - 0.5);
          expect(b!.right, `${name} right`).toBeLessThanOrEqual(head.right + 0.5);
          expect(b!.bottom, `${name} bottom`).toBeLessThanOrEqual(head.bottom + 0.5);
        }
        const names = Object.keys(parts) as (keyof typeof parts)[];
        for (let i = 0; i < names.length; i++)
          for (let j = i + 1; j < names.length; j++) {
            // The preview sits under the capture field, which is the one pair allowed to share edges, never area.
            expect(apart(parts[names[i]]!, parts[names[j]]!), `${names[i]} overlaps ${names[j]}`).toBe(true);
          }
        // Nothing moved: the grid is where it was before the preview showed.
        const after = await box(page, "[data-calendar-grid], section[aria-label='Days of the month']");
        expect(after!.top).toBeCloseTo(before!.top, 0);
      });
    }
  });
}

signedIn.describe("on a laptop, 1440 by 900", () => {
  signedIn.use({ viewport: { width: 1440, height: 900 } });

  signedIn("the title keeps its place from the day to the week, month and year, and the side panel fits without scrolling", async ({ page }) => {
    await page.goto("/today");
    await page.locator("html[data-hydrated]").waitFor({ state: "attached" });
    const rail = page.getByRole("navigation", { name: "Primary" });
    expect(await rail.evaluate((el) => el.firstElementChild!.scrollHeight - el.firstElementChild!.clientHeight)).toBeLessThanOrEqual(0);
    const at = async () => {
      const b = (await page.getByRole("heading", { level: 1 }).getByRole("button").boundingBox())!;
      return `${Math.round(b.x)},${Math.round(b.y)}`;
    };
    const first = await at();
    for (const span of ["Week", "Month", "Year"]) {
      await rail.getByRole("link", { name: span, exact: true }).click();
      await expect(rail.getByRole("link", { name: span, exact: true })).toHaveAttribute("aria-current", "page");
      await expect.poll(at, span).toBe(first);
    }
  });
});

signedIn.describe("on a wide window, 1920 by 1080", () => {
  signedIn.use({ viewport: { width: 1920, height: 1080 } });

  for (const [name, path] of [["Due", "/due"], ["Week", "/week"], ["Notes", "/notes"]] as const) {
    signedIn(`${name}'s placeholder stands where its page lands, so nothing shifts sideways`, async ({ page }) => {
      await page.goto("/inbox");
      await page.locator("html[data-hydrated]").waitFor({ state: "attached" });
      await page.waitForLoadState("networkidle");
      // Hold the page's own data back, so the placeholder it fetched ahead is what shows first.
      let release = () => {};
      const held = new Promise<void>((r) => (release = r));
      await page.route((url) => url.pathname === path && url.searchParams.has("_rsc"), async (route) => {
        await held;
        await route.continue();
      });
      await page.getByRole("navigation", { name: "Primary" }).getByRole("link", { name: new RegExp(`^${name}`) }).first().click();
      const bone = page.getByRole("status").filter({ hasText: "Loading" }).locator("[aria-hidden] > div").first();
      const from = (await bone.boundingBox())!.x;
      release();
      const title = page.getByRole("heading", { level: 1 });
      await expect(title).toContainText(name === "Week" ? " to " : name);
      expect(Math.abs((await title.boundingBox())!.x - from)).toBeLessThanOrEqual(2);
    });
  }
});

signedIn.describe("at 375px", () => {
  signedIn.use({ viewport: { width: 375, height: 812 } });

  signedIn("/week: the folded title names the same three days as the heading, not the whole week", async ({ page }) => {
    await page.goto("/week");
    await page.locator("html[data-hydrated]").waitFor({ state: "attached" });
    const heading = page.locator("#week-title");
    await expect(heading).toBeVisible();
    const bar = page.locator(".title-bar-text");
    const compare = async () => {
      const [h, b] = [await heading.innerText(), ((await bar.textContent()) ?? "").trim()];
      return b !== "" && h.includes(b) ? "same" : `bar "${b}" vs heading "${h}"`;
    };
    await expect.poll(compare).toBe("same");
  });
});
