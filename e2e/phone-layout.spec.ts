import { expect, type Locator, type Page } from "@playwright/test";
import { hydrated, signedIn } from "./session";

// The phone's own layout and feel: the title in the top line, Create in reach of the thumb, and sheets a finger pulls down.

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

signedIn("a folded title shows in the header's own line, and search still works", async ({ page }) => {
  await page.goto("/today");
  await hydrated(page);
  const title = page.locator(".title-bar");
  await page.waitForTimeout(1100);
  await page.evaluate(() => window.scrollTo(0, 600));
  await expect(title).toHaveAttribute("data-folded");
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

signedIn("a page's title shares the header's line, and folds into it once it scrolls away", async ({ page }) => {
  await page.goto("/settings");
  await hydrated(page);
  const header = page.locator(".phone-header");
  await expect(header).toHaveAttribute("data-clear");
  await page.goto("/inbox");
  await hydrated(page);
  const title = (await page.getByRole("heading", { level: 1 }).boundingBox())!;
  const search = (await page.getByRole("button", { name: "Search or go to" }).boundingBox())!;
  expect(Math.abs(title.y + title.height / 2 - (search.y + search.height / 2))).toBeLessThan(4);

  await page.goto("/settings");
  await hydrated(page);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 500));
  await expect(header).not.toHaveAttribute("data-clear");
  await expect(header.getByText("Settings")).toHaveCSS("opacity", "1");
  // The words under it are not the page's: what sits in the clear line still answers.
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.getByRole("link", { name: "Back" }).click();
  await expect(page).toHaveURL(/inbox/);
});

/** A finger put down in the middle of `on`, moved by `dy` in steps, then lifted. Slow, so it is a pull and not a throw. */
async function pull(page: Page, on: Locator, dy: number) {
  const box = (await on.boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  const cdp = await page.context().newCDPSession(page);
  const send = (type: "touchStart" | "touchMove" | "touchEnd", at?: number) =>
    cdp.send("Input.dispatchTouchEvent", { type, touchPoints: at === undefined ? [] : [{ x, y: at }] });
  await send("touchStart", y);
  for (let i = 1; i <= 8; i++) {
    await send("touchMove", y + (dy * i) / 8);
    await page.waitForTimeout(16);
  }
  await page.waitForTimeout(120);
  return { lift: () => send("touchEnd") };
}

signedIn("a pull closes the More sheet, a short one lets it settle back, and it opens again", async ({ page }) => {
  await page.goto("/inbox");
  await hydrated(page);
  const more = page.getByRole("navigation", { name: "Primary" }).getByRole("button", { name: "More" });
  const sheet = page.getByRole("dialog", { name: "More" });
  await more.click();
  await expect(sheet).toBeVisible();
  const top = (await sheet.boundingBox())!.y;

  const short = await pull(page, sheet.getByRole("link", { name: "Notes" }), 60);
  expect((await sheet.boundingBox())!.y).toBeCloseTo(top + 60, 0);
  await short.lift();
  await expect.poll(async () => Math.round((await sheet.boundingBox())!.y)).toBe(Math.round(top));
  // The finger moved, so what it started on is not opened.
  await expect(page).toHaveURL(/inbox$/);

  await (await pull(page, sheet.getByRole("link", { name: "Notes" }), 260)).lift();
  await expect(sheet).toBeHidden();
  await expect(page).toHaveURL(/inbox$/);
  await more.click();
  await expect.poll(async () => Math.round((await sheet.boundingBox())?.y ?? -1)).toBe(Math.round(top));
});

signedIn("a pull closes an item's details", async ({ page }) => {
  await page.goto("/inbox");
  await hydrated(page);
  await page.getByRole("button", { name: /Pack for the trip/ }).first().click();
  const details = page.getByRole("complementary", { name: "Details" });
  await expect(details.getByText("Does not repeat").or(details.getByText("Subtasks")).first()).toBeVisible();
  await (await pull(page, details.getByText("Subtasks"), 280)).lift();
  await expect(details).toHaveCount(0);
  await expect(page).toHaveURL(/inbox$/);
});

signedIn("the tab of the page on screen goes back to its top", async ({ page }) => {
  await page.goto("/week");
  await hydrated(page);
  await page.waitForTimeout(1100);
  await page.evaluate(() => window.scrollTo(0, 400));
  const url = page.url();
  await page.getByRole("navigation", { name: "Primary" }).getByRole("link", { name: "Week" }).click();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  expect(page.url()).toBe(url);
});
