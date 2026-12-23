import { expect, type Locator, type Page } from "@playwright/test";
import { hydrated, signedIn } from "./session";

// The phone's own layout and feel: the title in the top line, Create in reach of the thumb, and sheets a finger pulls down.

signedIn.use({ viewport: { width: 375, height: 740 }, hasTouch: true, isMobile: true });

signedIn.beforeEach(async ({ context, baseURL }) => {
  await context.addCookies([{ name: "axiis-e2e-account", value: "flows", url: baseURL! }]);
});

signedIn("Create opens the capture card over any page, takes a line, and gets out of the way", async ({ page }) => {
  for (const path of ["/today", "/due"]) {
    await page.goto(path);
    await hydrated(page);
    await page.waitForTimeout(1100);
    await page.evaluate(() => window.scrollTo(0, 300));
    const at = await page.evaluate(() => window.scrollY);
    const card = page.locator(".composer-card");
    await expect(card).toHaveCSS("opacity", "0");
    await page.getByRole("button", { name: "Create", exact: true }).click();
    await expect(page.locator("#capture")).toBeFocused();
    await expect(card).toHaveCSS("opacity", "1");
    // The page stays where it was read.
    expect(await page.evaluate(() => window.scrollY)).toBe(at);
    const title = `Carded ${Date.now()}`;
    await page.keyboard.type(`${title} due friday`);
    await page.getByRole("button", { name: "Add item", exact: true }).click();
    await expect(page.locator("#capture")).toHaveValue("");
    // The next thought can follow at once.
    await expect(page.locator("#capture")).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(card).toHaveCSS("opacity", "0");
    await page.goto("/due");
    await expect(page.getByText(title).first()).toBeVisible();
  }

  await page.goto("/settings");
  await hydrated(page);
  await expect(page.getByRole("button", { name: "Create", exact: true })).toHaveCount(0);
});

signedIn("a tap beside the capture card closes it, and does not press what is under it", async ({ page }) => {
  await page.goto("/inbox");
  await hydrated(page);
  await page.getByRole("button", { name: "Create", exact: true }).click();
  const card = page.locator(".composer-card");
  await expect(card).toHaveCSS("opacity", "1");
  await page.touchscreen.tap(190, 400);
  await expect(card).toHaveCSS("opacity", "0");
  await expect(page).toHaveURL(/inbox$/);
});

signedIn("the calendar's date and its switch stay in sight while the hours scroll", async ({ page }) => {
  await page.goto("/today");
  await hydrated(page);
  await page.waitForTimeout(1100);
  await page.evaluate(() => window.scrollTo(0, 600));
  const spans = page.getByRole("navigation", { name: "Calendar view" });
  await expect(spans.getByRole("link", { name: "Day" })).toBeInViewport();
  await expect(page.getByRole("heading", { level: 1 })).toBeInViewport();
  await expect(page.getByRole("group", { name: "Days of the week" })).toBeInViewport();
  // The grid's own head sits right under it, with no gap for the hours to show through.
  const [bar, head] = await page.evaluate(() =>
    ["[data-phone-bar]", "[data-head]"].map((pick) => document.querySelector(pick)!.getBoundingClientRect().toJSON() as DOMRect),
  );
  expect(Math.abs(bar.y + bar.height - head.y)).toBeLessThanOrEqual(1);
  await page.getByRole("button", { name: "Search or go to" }).click();
  await expect(page.getByRole("combobox").first()).toBeVisible();
});

signedIn("the header switches the span and keeps the day, and Calendar returns to the span last used", async ({ page }) => {
  await page.goto("/day/2026-11-10");
  await hydrated(page);
  const spans = page.getByRole("navigation", { name: "Calendar view" });
  await spans.getByRole("link", { name: "Month" }).click();
  await expect(page).toHaveURL(/\/month\/2026-11$/);
  await expect(spans.getByRole("link", { name: "Month" })).toHaveAttribute("aria-current", "page");
  const dock = page.getByRole("navigation", { name: "Primary" });
  await dock.getByRole("link", { name: "Inbox" }).click();
  await expect(page).toHaveURL(/inbox$/);
  await expect(spans).toHaveCount(0);
  await dock.getByRole("link", { name: "Calendar" }).click();
  await expect(page).toHaveURL(/\/month$/);
});

signedIn("the Day opens on now from another view as it does from a fresh load", async ({ page, context, baseURL }) => {
  await context.addCookies([{ name: "axiis-e2e-at", value: "15:00", url: baseURL! }]);
  await page.goto("/today");
  await hydrated(page);
  await page.waitForTimeout(1100);
  const fresh = await page.evaluate(() => window.scrollY);
  expect(fresh).toBeGreaterThan(100);
  await page.goto("/month");
  await hydrated(page);
  await page.getByRole("navigation", { name: "Calendar view" }).getByRole("link", { name: "Day" }).click();
  await expect(page).toHaveURL(/today$/);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(fresh);
});

signedIn("the Day's week goes to a day by a tap, and to another week by a swipe", async ({ page }) => {
  await page.goto("/day/2026-11-10");
  await hydrated(page);
  await page.waitForTimeout(1100);
  const strip = page.getByRole("group", { name: "Days of the week" });
  await strip.getByRole("link", { name: "Thursday 12 November" }).click();
  await expect(page).toHaveURL(/2026-11-12$/);
  await expect(strip.getByRole("link", { name: "Thursday 12 November" })).toHaveAttribute("aria-current", "date");
  await page.waitForTimeout(700);
  await strip.evaluate((el) => el.scrollTo({ left: el.clientWidth * 2, behavior: "smooth" }));
  await expect(page).toHaveURL(/2026-11-19$/);
  // Back on its middle week, ready for the next swipe.
  await expect.poll(() => strip.evaluate((el) => Math.round(el.scrollLeft / el.clientWidth))).toBe(1);
  await expect(strip.getByRole("link", { name: "Thursday 19 November" })).toBeInViewport();
});

for (const path of ["/week", "/month", "/year"]) {
  signedIn(`${path}: the steps share the title's row`, async ({ page }) => {
    await page.goto(path);
    await hydrated(page);
    // Both in one reading: a page can scroll itself soon after it opens.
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

  await page.goto("/settings?part=display");
  await hydrated(page);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 500));
  await expect(header).not.toHaveAttribute("data-clear");
  await expect(header.getByText("Display")).toHaveCSS("opacity", "1");
  // The words under it are not the page's: what sits in the clear line still answers.
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.getByRole("link", { name: "Settings", exact: true }).click();
  await page.getByRole("navigation", { name: "Settings", exact: true }).waitFor();
  await page.getByRole("link", { name: "Back" }).click();
  await expect(page).toHaveURL(/inbox/);
});

signedIn("a page opened by a tap starts on the header's line, as a loaded one does", async ({ page }) => {
  await page.goto("/inbox");
  await hydrated(page);
  const search = (await page.getByRole("button", { name: "Search or go to" }).boundingBox())!;
  const middle = search.y + search.height / 2;
  for (const [link, title] of [["Due", "Due"], ["Notes", "Notes"], ["Inbox", "Inbox"]] as const) {
    await page.getByRole("link", { name: new RegExp(`^${link}`) }).filter({ visible: true }).first().click();
    const heading = page.getByRole("heading", { level: 1, name: title });
    await expect(heading).toBeVisible();
    await expect.poll(async () => { const box = (await heading.boundingBox())!; return Math.abs(box.y + box.height / 2 - middle); }).toBeLessThan(4);
  }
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

  const short = await pull(page, sheet.getByRole("link", { name: "Goals" }), 60);
  expect((await sheet.boundingBox())!.y).toBeCloseTo(top + 60, 0);
  await short.lift();
  await expect.poll(async () => Math.round((await sheet.boundingBox())!.y)).toBe(Math.round(top));
  // The finger moved, so what it started on is not opened.
  await expect(page).toHaveURL(/inbox$/);

  await (await pull(page, sheet.getByRole("link", { name: "Goals" }), 260)).lift();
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
  await page.getByRole("navigation", { name: "Primary" }).getByRole("link", { name: "Calendar" }).click();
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
  await page.keyboard.press("Escape");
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
