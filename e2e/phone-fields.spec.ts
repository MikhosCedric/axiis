import { expect, type Page } from "@playwright/test";
import { hydrated, signedIn } from "./session";

// An iPhone zooms in on a focused field whose text is under 16px, and the page is then wider than its screen. No test
// browser does that zoom, so what is checked is its cause, and that no page is too wide by itself.

signedIn.use({ viewport: { width: 375, height: 740 }, hasTouch: true, isMobile: true });

async function fits(page: Page) {
  const found = await page.evaluate(() => ({
    over: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    small: [...document.querySelectorAll("input:not([type=checkbox], [type=radio], [type=hidden], [type=range]), textarea, select, [contenteditable=true]")]
      .filter((e) => parseFloat(getComputedStyle(e).fontSize) < 16)
      .map((e) => `${getComputedStyle(e).fontSize} ${e.getAttribute("aria-label") ?? e.id}`),
    // A field whose own box cannot hold a line of its text.
    cut: [...document.querySelectorAll<HTMLElement>("input:not([type=checkbox], [type=radio], [type=hidden], [type=range]), select")]
      .filter((e) => e.offsetHeight > 0 && e.clientHeight < 20)
      .map((e) => `${e.clientHeight} ${e.getAttribute("aria-label") ?? e.id}`),
  }));
  expect(found, page.url()).toEqual({ over: 0, small: [], cut: [] });
}

const GROUPS = [
  ["/today", "/week", "/month", "/year", "/inbox", "/due", "/done"],
  ["/lists", "/notes", "/tags", "/goals", "/countdowns", "/timetable", "/search?q=a", "/settings?part=areas", "/settings?part=your-data", "/trash", "/review"],
];

for (const paths of GROUPS) {
  signedIn(`no page is wider than a phone or zooms when a field is tapped: ${paths[0]} and on`, async ({ page, context, baseURL }) => {
    signedIn.slow();
    await context.addCookies([{ name: "axiis-e2e-account", value: "flows", url: baseURL }]);
    for (const path of paths) {
      await page.goto(path);
      await hydrated(page);
      await fits(page);
    }
  });
}

signedIn("the same on the sign-in page, in search and in an item's details", async ({ page, context, baseURL, browser }) => {
  const stranger = await browser.newContext({ baseURL, viewport: { width: 375, height: 740 }, hasTouch: true, isMobile: true });
  const login = await stranger.newPage();
  await login.goto("/login");
  await expect(login.getByLabel("Email address")).toBeVisible();
  await fits(login);
  await stranger.close();

  await context.addCookies([{ name: "axiis-e2e-account", value: "flows", url: baseURL }]);
  await page.goto("/lists");
  await hydrated(page);
  await page.getByRole("button", { name: "Search or go to" }).click();
  await expect(page.getByRole("combobox").first()).toBeVisible();
  await fits(page);
  await page.keyboard.press("Escape");

  const line = page.locator("#capture");
  await line.fill("Dentist tomorrow 9:00");
  await line.press("Enter");
  await page.goto("/search?q=Dentist");
  await hydrated(page);
  await page.getByRole("link", { name: /Dentist/ }).first().click();
  await expect(page.locator("textarea").first()).toBeVisible();
  await fits(page);
});
