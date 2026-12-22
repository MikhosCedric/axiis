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
    // Both in one reading: today scrolls itself to the hour soon after it opens.
    const [title, steps] = await page.evaluate(
      (picks) => picks.map((pick) => document.querySelector(pick)!.getBoundingClientRect().toJSON() as DOMRect),
      ["h1", "[data-calendar-bar]"],
    );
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

/** A finger drawn `dx` across from (x, y), slowly, then lifted unless told to hold. */
async function swipe(page: Page, dx: number, { x = 190, y = 560, dy = 0, hold = 0 } = {}) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
  if (hold) await page.waitForTimeout(hold);
  for (let i = 1; i <= 8; i++) {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x + (dx * i) / 8, y: y + (dy * i) / 8 }] });
    await page.waitForTimeout(16);
  }
  await page.waitForTimeout(120);
  return { lift: () => cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }) };
}

signedIn("a swipe goes to the next day and back, and a short one stays", async ({ page }) => {
  await page.goto("/day/2026-11-10");
  await hydrated(page);
  const sheet = page.locator("[data-day-sheet]");
  const x = async () => Math.round((await sheet.boundingBox())!.x);
  const rest = await x();
  await page.waitForTimeout(1100);

  const short = await swipe(page, -60);
  expect(await x()).toBe(rest - 60);
  await short.lift();
  await expect.poll(x).toBe(rest);
  await expect(page).toHaveURL(/2026-11-10$/);

  await (await swipe(page, -160)).lift();
  await expect(page).toHaveURL(/2026-11-11$/);
  await expect(page.locator('[data-day-col="2026-11-11"]')).toBeVisible();
  await expect.poll(x).toBe(rest);
  await (await swipe(page, 160)).lift();
  await expect(page).toHaveURL(/2026-11-10$/);
  await expect(page.locator('[data-day-col="2026-11-10"]')).toBeVisible();
  await expect.poll(x).toBe(rest);
  // No swipe opened anything where the finger was.
  await expect(page.locator("[popover]:popover-open")).toHaveCount(0);
});

signedIn("a scroll, a swipe from the screen's edge and a held block do not change the day", async ({ page }) => {
  await page.goto("/day/2026-11-10");
  await hydrated(page);
  await page.waitForTimeout(1100);
  const url = page.url();
  // Held first, the finger is drawing a time on the grid.
  await (await swipe(page, -120, { hold: 500 })).lift();
  await expect(page.locator("[popover]:popover-open")).toHaveCount(1);
  await page.keyboard.press("Escape");
  await (await swipe(page, -60, { dy: -160 })).lift();
  await (await swipe(page, 200, { x: 8 })).lift();
  await page.waitForTimeout(500);
  expect(page.url()).toBe(url);
});

signedIn("a swipe on the Week moves three days, and the List swipes beside its rows", async ({ page }) => {
  await page.goto("/week/2026-11-10");
  await hydrated(page);
  await page.waitForTimeout(1100);
  await (await swipe(page, -160)).lift();
  await expect(page.locator("[data-day-col]").first()).toHaveAttribute("data-day-col", "2026-11-13");

  await page.goto("/day/2026-11-10?view=list");
  await hydrated(page);
  await page.waitForTimeout(1100);
  // On the List's first line, above its rows, which keep their own swipe. A fixed point lands on a row once other tests add tasks.
  const list = (await page.locator("[data-day-sheet]").boundingBox())!;
  await (await swipe(page, -160, { y: list.y + 14 })).lift();
  await expect(page).toHaveURL(/2026-11-11\?view=list$/);
});

signedIn("a swipe on the Month goes to the next month and back, without opening a day", async ({ page }) => {
  await page.goto("/month/2026-03");
  await hydrated(page);
  await page.waitForTimeout(1100);
  const grid = (await page.locator("[data-day-sheet]").boundingBox())!;
  const y = grid.y + grid.height / 2;
  await (await swipe(page, -160, { y })).lift();
  await expect(page).toHaveURL(/\/month\/2026-04$/);
  await expect(page.locator("#month-h")).toHaveText(/April 2026/);
  await page.waitForTimeout(1100);
  await (await swipe(page, 160, { y })).lift();
  await expect(page).toHaveURL(/\/month\/2026-03$/);
  await expect(page.locator("[popover]:popover-open")).toHaveCount(0);
});

signedIn("the tabs are ready before they are tapped, and again after a change", async ({ page, context }) => {
  await page.goto("/inbox");
  await hydrated(page);
  await page.waitForLoadState("networkidle");
  const nav = page.getByRole("navigation", { name: "Primary" });
  // With no connection, only a page already here can show.
  await context.setOffline(true);
  await nav.getByRole("link", { name: "Due" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Due" })).toBeVisible();
  await expect(page.locator("main .animate-breathe")).toHaveCount(0);
  await nav.getByRole("link", { name: "Inbox" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Inbox" })).toBeVisible();

  await context.setOffline(false);
  const title = `Ready tab ${Date.now()}`;
  await page.locator("#capture").fill(`${title} due friday`);
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: new RegExp(title) }).first()).toBeVisible();
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(1500);
  await context.setOffline(true);
  await nav.getByRole("link", { name: "Due" }).click();
  await expect(page.getByText(title).first()).toBeVisible();
  await context.setOffline(false);
});

signedIn("a row's done box is a round tick a thumb can hit, and its buttons are true pills", async ({ page }) => {
  await page.goto("/inbox");
  await hydrated(page);
  const row = page.locator("main li").filter({ has: page.getByRole("checkbox") }).first();
  const tick = await row.locator("label").first().evaluate((el) => {
    const ring = el.querySelector("[aria-hidden]")!.getBoundingClientRect();
    const reach = getComputedStyle(el, "::after");
    return { w: ring.width, h: ring.height, reach: el.getBoundingClientRect().height - 2 * parseFloat(reach.top) };
  });
  expect([tick.w, tick.h]).toEqual([22, 22]);
  expect(tick.reach).toBeGreaterThanOrEqual(44);
  const plan = row.getByRole("button", { name: /^Plan/ });
  expect(await plan.evaluate((el) => [getComputedStyle(el).borderTopWidth, getComputedStyle(el, "::before").borderTopLeftRadius])).toEqual(["0px", "9999px"]);
});

signedIn("the dock's thumb is under the tab of the page on screen, going back too", async ({ page }) => {
  await page.goto("/inbox");
  await hydrated(page);
  const nav = page.getByRole("navigation", { name: "Primary" });
  /** How far the thumb's middle is from the middle of a tab. */
  const off = async (name: string) => {
    const [thumb, tab] = [(await nav.locator(".dock-thumb").boundingBox())!, (await nav.getByRole("link", { name }).boundingBox())!];
    return Math.abs(thumb.x + thumb.width / 2 - (tab.x + tab.width / 2));
  };
  await expect.poll(() => off("Inbox")).toBeLessThan(2);
  await nav.getByRole("link", { name: "Due" }).click();
  await expect(page).toHaveURL(/due$/);
  await expect.poll(() => off("Due")).toBeLessThan(2);
  await page.goBack();
  await expect(page).toHaveURL(/inbox$/);
  await expect.poll(() => off("Inbox")).toBeLessThan(2);
});

signedIn("a task added on a day that was fetched ahead shows there", async ({ page }) => {
  await page.goto("/day/2026-11-20");
  await hydrated(page);
  await page.waitForTimeout(1100);
  await (await swipe(page, -160)).lift();
  await expect(page).toHaveURL(/2026-11-21$/);
  await page.waitForLoadState("networkidle");
  const title = `Swiped in ${Date.now()}`;
  await page.locator("#capture").fill(`${title} 21 nov 2026 10:00`);
  await page.keyboard.press("Enter");
  await expect(page.locator("main").getByRole("button", { name: new RegExp(title) }).first()).toBeVisible();
});

signedIn("the day's grid reaches the screen's edges, and its List keeps the page's margin", async ({ page }) => {
  await page.goto("/today");
  await hydrated(page);
  const sheet = page.locator("[data-day-sheet]");
  expect(await sheet.boundingBox()).toMatchObject({ x: 0, width: 375 });
  await page.goto("/today?view=list");
  await hydrated(page);
  await expect.poll(async () => (await sheet.boundingBox())?.x).toBe(16);
});

signedIn("the Week is drawn for a phone from its first byte: three days, not seven that then close up", async ({ browser, page, baseURL }) => {
  const plain = await browser.newContext({
    baseURL,
    javaScriptEnabled: false,
    viewport: { width: 375, height: 740 },
    userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
  });
  await plain.addCookies(await page.context().cookies());
  const still = await plain.newPage();
  await still.goto("/week");
  await expect(still.locator("[data-calendar-grid] h3")).toHaveCount(3);
  await plain.close();
});
