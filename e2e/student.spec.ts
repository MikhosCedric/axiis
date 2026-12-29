import { expect, type Page } from "@playwright/test";
import { hydrated, signedIn } from "./session";

// The made-up student account of src/lib/supabase/showcase.ts, on its fixed Wednesday: a full term, five classes and
// a week of work. These tests only read it. It is the account the pictures are taken of, so it also keeps those true.
const NOW = "2027-02-10T10:40";

signedIn.beforeEach(async ({ page, baseURL }) => {
  await page.context().addCookies(Object.entries({ "axiis-e2e-account": "showcase", "axiis-e2e-at": NOW, tour: "done" }).map(([name, value]) => ({ name, value, url: baseURL! })));
});

async function open(page: Page, path: string) {
  await page.goto(path);
  await hydrated(page);
}

signedIn.describe("a term's worth of classes", () => {
  signedIn("counts work, not classes, and never lists a past shift as left over", async ({ page }) => {
    await open(page, "/today");
    await expect(page.locator("[data-glance]")).toHaveText(/^Today · \d of 7 done/);
    await expect(page.getByText("Library shift")).toHaveCount(0);
    await open(page, "/review?step=leftover");
    await expect(page.getByRole("heading", { level: 2, name: "Left over" })).toBeVisible();
    await expect(page.getByText("Library shift")).toHaveCount(0);
  });

  signedIn("an event that is over steps back on the grid without being struck through", async ({ page }) => {
    await open(page, "/today");
    const title = page.locator("[data-calendar-grid] [data-item]", { hasText: "Biology" }).getByText("Biology").first();
    await expect(title).toHaveCSS("text-decoration-line", "none");
    await expect(title).toHaveCSS("font-weight", "500");
  });

  for (const width of [320, 390]) {
    signedIn(`on a ${width}px phone the Month's list and the timetable stay inside the screen`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      await open(page, "/month");
      const rows = page.getByRole("region", { name: /Wednesday 10 February/ }).getByRole("listitem");
      expect(await rows.count()).toBeGreaterThan(5);
      for (const area of await rows.getByText(/^(Biology|Literature|Home)$/).all()) {
        const box = (await area.boundingBox())!;
        expect(box.x + box.width).toBeLessThanOrEqual(width - 16);
      }
      await open(page, "/timetable");
      const week = page.getByRole("region", { name: "Your week" });
      const box = (await week.boundingBox())!;
      expect(box.x + box.width).toBeLessThanOrEqual(width);
      // Every class says its whole name: no block is so narrow that its words run out of it.
      for (const link of await week.getByRole("link").all()) expect(await link.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
    });
  }
});
