import { expect } from "@playwright/test";
import { hydrated, signedIn } from "./session";

// Rows on a phone say one thing and carry one button. What they gave up has to be somewhere else, and this says where.

signedIn.use({ viewport: { width: 375, height: 740 }, hasTouch: true, isMobile: true });

signedIn.beforeEach(async ({ context, baseURL }) => {
  await context.addCookies([{ name: "axiis-e2e-account", value: "showcase", url: baseURL! }]);
});

signedIn("the year opens on this month with its name in sight under the header", async ({ page, context, baseURL }) => {
  await context.addCookies([{ name: "axiis-e2e-at", value: "2027-06-10T10:40", url: baseURL! }]);
  await page.goto("/year");
  await hydrated(page);
  const june = page.getByRole("link", { name: "June", exact: true });
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(200);
  const bar = (await page.locator("[data-phone-bar]").boundingBox())!;
  const name = (await june.boundingBox())!;
  expect(name.y).toBeGreaterThanOrEqual(bar.y + bar.height);
  expect(name.y).toBeLessThan(bar.y + bar.height + 60);
});

signedIn("a tag is a row that opens, and Settings is where it is renamed or merged", async ({ page }) => {
  await page.goto("/tags");
  await hydrated(page);
  await expect(page.getByRole("button", { name: /^Delete #/ })).toHaveCount(0);
  await page.getByRole("link", { name: /errands/ }).tap();
  await expect(page).toHaveURL(/\/tags\/errands$/);
  await page.goBack();
  await page.getByRole("link", { name: "Rename, colour or merge tags" }).tap();
  await expect(page.getByRole("button", { name: "Merge #errands into another tag" })).toBeVisible();
});
