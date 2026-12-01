import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { hydrated, signedIn } from "./session";

const PAGES = [
  "/",
  "/login",
  "/privacy",
  "/terms",
  "/help",
  "/changelog",
  "/dev/no-such-page",
  "/dev/day",
  "/dev/day?view=list",
  "/dev/day?view=list&item=f0000000-0000-4000-8000-000000000006",
  "/dev/day?view=list&item=f0000000-0000-4000-8000-000000000007",
  "/dev/day?tray=empty",
  "/dev/day?firstday",
  "/dev/calendar",
  "/dev/inbox",
  "/dev/inbox?empty",
  "/dev/inbox?item=f2000000-0000-4000-8000-000000000003",
  "/dev/inbox?item=f2000000-0000-4000-8000-000000000005",
  "/dev/lists",
  "/dev/lists?empty",
  "/dev/lists?item=f3000000-0000-4000-8000-000000000002",
  "/dev/lists?item=f3000000-0000-4000-8000-000000000005",
  "/dev/detail",
  "/dev/detail?item=00000000-0000-4000-8000-000000000001",
  "/dev/detail?item=00000000-0000-4000-8000-000000000060~2026-10-09",
  "/dev/detail?item=00000000-0000-4000-8000-000000000060",
  // The repeat editor open: weekday toggles, and a weekday by its place in the month.
  "/dev/detail?item=00000000-0000-4000-8000-000000000081",
  "/dev/detail?item=00000000-0000-4000-8000-000000000082",
  "/dev/notes",
  "/dev/notes/00000000-0000-4000-8000-000000000020",
  "/dev/notes/search?q=bulbs",
  "/dev/settings",
  "/dev/tags",
  "/dev/tags/errands",
  "/dev/tags/errands?item=00000000-0000-4000-8000-000000000004",
];

const VARIANTS = [
  { name: "light", colorScheme: "light", viewport: { width: 1280, height: 800 } },
  { name: "dark", colorScheme: "dark", viewport: { width: 1280, height: 800 } },
  { name: "phone", colorScheme: "light", viewport: { width: 390, height: 844 } },
] as const;

// Pages whose layout changes at a wide window, checked again at 1920 in both themes.
const WIDE_PAGES = ["/", "/login", "/dev/settings", "/dev/notes", "/dev/notes/00000000-0000-4000-8000-000000000020"];

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(`wide ${colorScheme}`, () => {
    // The public pages are checked as people with motion see them (their reduced form is checked in landing.spec.ts).
    test.use({ colorScheme, viewport: { width: 1920, height: 1080 }, reducedMotion: "no-preference" });

    for (const path of WIDE_PAGES) {
      test(`${path} has no serious or critical axe violations`, async ({ page }) => {
        await page.goto(path);
        await expect(page.locator("h1").first()).toBeVisible();
        const { violations } = await new AxeBuilder({ page }).analyze();
        expect(violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => v.id)).toEqual([]);
      });
    }
  });
}

// The public pages again with reduced motion on (the suite's default), at 375px as well: the landing's reduced form once
// failed label-content-name-mismatch while its animated form passed.
const PUBLIC_PAGES = ["/", "/help", "/changelog", "/login", "/privacy"];
for (const variant of [...VARIANTS, { name: "phone at night", colorScheme: "dark", viewport: { width: 375, height: 812 } }] as const) {
  test.describe(`${variant.name}, reduced motion`, () => {
    test.use({ colorScheme: variant.colorScheme, viewport: variant.viewport, reducedMotion: "reduce" });

    for (const path of PUBLIC_PAGES) {
      test(`${path} has no serious or critical axe violations`, async ({ page }) => {
        await page.goto(path);
        await expect(page.locator("h1").first()).toBeVisible();
        expect(await blockingViolations(page)).toEqual([]);
      });
    }
  });
}

for (const variant of VARIANTS) {
  test.describe(variant.name, () => {
    test.use({ colorScheme: variant.colorScheme, viewport: variant.viewport, reducedMotion: "no-preference" });

    for (const path of PAGES) {
      test(`${path} has no serious or critical axe violations`, async ({ page }) => {
        await page.goto(path);
        await expect(page.locator("h1").first()).toBeVisible();
        expect(await blockingViolations(page)).toEqual([]);
      });
    }
  });
}

// The real signed-in screens on the busy account, which draws every kind of item: blocks, chips, due marks, tags,
// rows and month marks. Read only, so they can share the account with the specs that tick it.
const SIGNED_IN = ["/today", "/today?view=list", "/week", "/month", "/inbox", "/due", "/lists", "/tags"];
const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;

async function blockingViolations(page: Page) {
  const { violations } = await new AxeBuilder({ page }).analyze();
  return violations
    .filter((v) => v.impact === "serious" || v.impact === "critical")
    .map((v) => ({ rule: v.id, impact: v.impact, help: v.help, targets: v.nodes.map((n) => n.target.join(" ")) }));
}

for (const variant of VARIANTS) {
  for (const clock of ["12", "24"] as const) {
    signedIn.describe(`signed in, ${variant.name}, ${clock}-hour`, () => {
      signedIn.use({ colorScheme: variant.colorScheme, viewport: variant.viewport, timezoneId: zone });

      for (const path of SIGNED_IN) {
        signedIn(`${path} has no serious or critical axe violations`, async ({ page, baseURL }) => {
          await page.context().addCookies([
            { name: "axiis-e2e-account", value: "busy", url: baseURL },
            { name: "clock", value: clock, url: baseURL },
          ]);
          await page.goto(path);
          await expect(page.locator("h1").first()).toBeVisible();
          expect(await blockingViolations(page)).toEqual([]);
        });
      }
    });
  }
}

// A week across two months puts the other month's days on the small month's band, which the real today only does a
// few weeks a year (it broke on 2026-12-01, when the band held 30 November under December). A fixed week keeps that
// case checked every run. Axe skips one-digit days as too short to judge, so the band must hold two-digit ones: the
// small month is turned on to July, leaving 29 and 30 June on the band as the neighbouring month.
for (const colorScheme of ["light", "dark"] as const) {
  signedIn.describe(`signed in, ${colorScheme}, a week across two months`, () => {
    signedIn.use({ colorScheme, viewport: { width: 1280, height: 800 }, timezoneId: zone });

    signedIn("/week has no serious or critical axe violations with last month's days on the small month's band", async ({ page, baseURL }) => {
      await page.context().addCookies([{ name: "axiis-e2e-account", value: "busy", url: baseURL }]);
      await page.goto("/week/2099-07-01");
      await hydrated(page);
      await expect(page.locator("h1").first()).toBeVisible();
      const rail = page.getByRole("navigation", { name: "Primary" });
      await rail.getByRole("button", { name: "Show July 2099" }).click();
      await expect(rail.getByText("July 2099")).toBeVisible();
      await expect(rail.locator('a[data-date="2099-06-30"][aria-label$=", in view"]')).toBeVisible();
      expect(await blockingViolations(page)).toEqual([]);
    });
  });
}

// Where now falls decides how the grid scrolls and which blocks say "passed", so Label in Name is checked at every
// half hour of the day, on both clocks, at phone width, where blocks sit half out of view.
const HALF_HOURS = Array.from({ length: 48 }, (_, i) => `${String(Math.floor(i / 2)).padStart(2, "0")}:${i % 2 ? "30" : "00"}`);
for (const clock of ["12", "24"] as const) {
  test.describe(`the day grid at phone width on the ${clock}-hour clock, all day`, () => {
    test.use({ viewport: { width: 390, height: 844 } });
    for (const at of HALF_HOURS) {
      test(`at ${at} every block and chip is named with the words it draws`, async ({ page, baseURL }) => {
        await page.context().addCookies([{ name: "clock", value: clock, url: baseURL }]);
        await page.goto(`/dev/day?at=${at}`);
        await hydrated(page);
        await expect(page.locator("[data-calendar-grid]")).toBeVisible();
        const { violations } = await new AxeBuilder({ page }).withRules(["label-content-name-mismatch"]).analyze();
        expect(violations.flatMap((v) => v.nodes.map((n) => n.html.slice(0, 200)))).toEqual([]);
      });
    }
  });
}
