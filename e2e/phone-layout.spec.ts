import { expect } from "@playwright/test";
import { hydrated, signedIn } from "./session";

// The phone's own layout: one bar at the top, Create in reach of the thumb, and the date's steps beside its title.

signedIn.use({ viewport: { width: 375, height: 740 }, hasTouch: true, isMobile: true });

signedIn.beforeEach(async ({ context, baseURL }) => {
  await context.addCookies([{ name: "axiis-e2e-account", value: "flows", url: baseURL! }]);
});

signedIn("Create goes to the page's capture field, and opens the palette where there is none", async ({ page }) => {
  await page.goto("/today");
  await hydrated(page);
  const create = page.getByRole("button", { name: "Create", exact: true });
  await page.waitForTimeout(1100);
  await page.evaluate(() => window.scrollTo(0, 500));
  await create.click();
  const field = page.locator("#capture");
  await expect(field).toBeFocused();
  const header = (await page.locator("header.glass").boundingBox())!;
  await expect.poll(async () => (await field.boundingBox())!.y).toBeGreaterThan(header.y + header.height);

  await page.goto("/due");
  await hydrated(page);
  await create.click();
  await expect(page.getByRole("combobox").first()).toBeFocused();

  await page.goto("/settings");
  await hydrated(page);
  await expect(create).toHaveCount(0);
});

signedIn("a folded title takes the wordmark's place in the one bar, and search still works", async ({ page }) => {
  await page.goto("/today");
  await hydrated(page);
  const title = page.locator(".title-bar");
  await page.waitForTimeout(1100);
  await page.evaluate(() => window.scrollTo(0, 600));
  await expect(title).toHaveAttribute("data-folded");
  await expect(page.locator("[data-phone-mark]")).toHaveCSS("opacity", "0");
  const [bar, header] = [(await title.boundingBox())!, (await page.locator("header.glass").boundingBox())!];
  expect(bar.y).toBe(header.y);
  expect(bar.y + bar.height).toBeLessThanOrEqual(header.y + header.height);
  await page.getByRole("button", { name: "Search or go to" }).click();
  await expect(page.getByRole("combobox").first()).toBeVisible();
});

for (const path of ["/today", "/week", "/month", "/year"]) {
  signedIn(`${path}: Today and the steps share the title's row`, async ({ page }) => {
    await page.goto(path);
    await hydrated(page);
    const title = (await page.getByRole("heading", { level: 1 }).boundingBox())!;
    const steps = (await page.locator("[data-calendar-bar]").boundingBox())!;
    expect(steps.x).toBeGreaterThanOrEqual(title.x + title.width);
    expect(Math.abs(steps.y + steps.height / 2 - (title.y + title.height / 2))).toBeLessThan(4);
  });
}
