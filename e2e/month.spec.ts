import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";
import { hydrated, signedIn } from "./session";

// The Month on the real signed-in route, as the in-memory account from src/lib/supabase/fake-account.ts.
// Its fixtures plan "Renew the lease" for 20 May 2099, due 1 June 2099, so these months never meet a real today.

const cell = (page: Page, name: RegExp) => page.getByRole("gridcell", { name });

/**
 * The grid is under the Month's loading boundary, which hydrates after the layout's `html[data-hydrated]`.
 * A key pressed on a day before then is lost when React cannot hydrate the boundary on the spot, so
 * wait for the grid's own mark (src/features/month/month-view.tsx).
 */
async function gridHydrated(page: Page) {
  await hydrated(page);
  await page.locator("[role=grid][data-hydrated]").waitFor({ state: "attached" });
}

async function axe(page: Page) {
  const { violations } = await new AxeBuilder({ page }).analyze();
  return violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(" ")}`);
}

signedIn.describe("the Month", () => {
  signedIn.use({ timezoneId: "UTC" });

  signedIn("draws the month's weeks with weekday heads, days around it, and a planned item and a due date", async ({ page }) => {
    await page.goto("/month/2099-05");
    await expect(page.getByRole("heading", { level: 1, name: "May 2099" })).toBeVisible();
    const grid = page.getByRole("grid", { name: "May 2099" });
    await expect(grid.getByRole("columnheader")).toHaveText(["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"], { useInnerText: true });
    await expect(grid.getByRole("columnheader").first()).toHaveAccessibleName("Monday");
    // 1 May 2099 is a Friday, so the grid opens on Monday 27 April and runs five weeks to Sunday 31 May.
    await expect(grid.getByRole("gridcell")).toHaveCount(35);
    await expect(grid.getByRole("gridcell").first()).toHaveAccessibleName("Monday 27 April, nothing planned");
    await expect(grid.getByRole("gridcell").last()).toHaveAccessibleName("Sunday 31 May, nothing planned");
    await page.goto("/month/2099-08");
    // 1 August 2099 is a Saturday: 31 days need a sixth week.
    await expect(page.getByRole("gridcell")).toHaveCount(42);
    await page.goto("/month/2099-05");
    await expect(cell(page, /^Wednesday 20 May, 1 item\b/)).toBeVisible();
    await expect(cell(page, /^Wednesday 20 May/).getByRole("button", { name: /^Renew the lease, any time/ })).toBeVisible();

    await page.goto("/month/2099-06");
    await expect(cell(page, /^Monday 1 June, 1 item\b/).getByRole("button", { name: /^Due, Renew the lease/ })).toBeVisible();
    // The line counts what the month holds; the title says which month.
    await expect(page.getByText(/^Nothing open · 1 due$/)).toBeVisible();
  });

  signedIn("changes month with Previous and Next, the bracket keys and T, and G then M goes to it", async ({ page }) => {
    await page.goto("/month/2099-05");
    await page.getByRole("link", { name: /^Next month, June 2099/ }).click();
    await expect(page).toHaveURL("/month/2099-06");
    await expect(page.getByRole("heading", { level: 1, name: "June 2099" })).toBeVisible();
    await page.keyboard.press("[");
    await expect(page).toHaveURL("/month/2099-05");
    await expect(page.getByRole("heading", { level: 1, name: "May 2099" })).toBeVisible();
    await page.keyboard.press("]");
    await expect(page).toHaveURL("/month/2099-06");
    await expect(page.getByRole("heading", { level: 1, name: "June 2099" })).toBeVisible();
    await page.keyboard.press("t");
    await expect(page).toHaveURL("/month");
    await page.goto("/today");
    await hydrated(page);
    await page.keyboard.press("g");
    await page.keyboard.press("m");
    await expect(page).toHaveURL("/month");
  });

  signedIn("the title opens a date jump: a small month whose arrows and Enter go, a typed date goes, Escape closes and returns focus", async ({ page }) => {
    await page.goto("/month/2099-05");
    await hydrated(page);
    const jump = page.getByRole("heading", { level: 1 }).getByRole("button", { name: "May 2099" });
    const picker = page.getByRole("dialog", { name: "Go to a date" });
    await jump.click();
    await expect(picker).toBeVisible();
    await expect(jump).toHaveAttribute("aria-expanded", "true");
    await expect(picker.getByRole("link", { name: /^Friday 1 May 2099/ })).toBeFocused();

    await page.keyboard.press("Escape");
    await expect(picker).toBeHidden();
    await expect(jump).toBeFocused();

    // A week down, then a month on with Page Down: the small month turns with the focus, and Enter goes to that day's month.
    await page.keyboard.press("Enter");
    // Wait for the reopened picker to put focus on the 1st, or the arrow can land before it does.
    await expect(picker.getByRole("link", { name: /^Friday 1 May 2099/ })).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(picker.getByRole("link", { name: /^Friday 8 May 2099/ })).toBeFocused();
    await page.keyboard.press("PageDown");
    await expect(picker.getByText("June 2099", { exact: true })).toBeVisible();
    await expect(picker.getByRole("link", { name: /^Monday 8 June 2099/ })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL("/month/2099-06");
    await expect(page.getByRole("heading", { level: 1, name: "June 2099" })).toBeVisible();
    await expect(picker).toBeHidden();

    // A date typed by hand goes on Enter, however far away it is.
    await page.getByRole("heading", { level: 1 }).getByRole("button").click();
    await picker.getByLabel("Go to date").fill("2100-11-20");
    await picker.getByLabel("Go to date").press("Enter");
    await expect(page).toHaveURL("/month/2100-11");
    await expect(picker).toBeHidden();
  });

  signedIn("the date jump marks today and the month in view, and on a phone fits on screen with a typed-date field", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto("/month");
    await hydrated(page);
    await page.getByRole("heading", { level: 1 }).getByRole("button").click();
    const picker = page.getByRole("dialog", { name: "Go to a date" });
    await expect(picker.getByRole("link", { name: /, today, in view$/ })).toHaveAttribute("aria-current", "date");
    await expect(picker.getByLabel("Go to date")).toBeVisible();
    const box = (await picker.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(16);
    expect(box.x + box.width).toBeLessThanOrEqual(375 - 16);
    expect(await axe(page)).toEqual([]);
  });

  signedIn("moves focus through the grid with the arrows, Home, End and the page keys, and Enter opens the day", async ({ page }) => {
    await page.goto("/month/2099-05");
    const first = cell(page, /^Friday 1 May/);
    await expect(first).toHaveAttribute("tabindex", "0");
    await expect(page.getByRole("gridcell").and(page.locator("[tabindex='0']"))).toHaveCount(1);
    await gridHydrated(page);
    await first.focus();
    await page.keyboard.press("ArrowRight");
    await expect(cell(page, /^Saturday 2 May/)).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(cell(page, /^Saturday 9 May/)).toBeFocused();
    await page.keyboard.press("Home");
    await expect(cell(page, /^Monday 4 May/)).toBeFocused();
    await page.keyboard.press("End");
    await expect(cell(page, /^Sunday 10 May/)).toBeFocused();
    await page.keyboard.press("ArrowUp");
    await expect(cell(page, /^Sunday 3 May/)).toBeFocused();
    await expect(cell(page, /^Sunday 3 May/)).toHaveAttribute("tabindex", "0");
    await expect(first).toHaveAttribute("tabindex", "-1");
    await page.keyboard.press("PageDown");
    await expect(page).toHaveURL("/month/2099-06");
    await expect(cell(page, /^Wednesday 3 June/)).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL("/day/2099-06-03");
  });

  signedIn("a mark's popup says when, moves it and opens from the keyboard with Space", async ({ page }) => {
    await page.goto("/month/2099-05");
    await hydrated(page);
    await expect(page.locator('[role="grid"][data-hydrated]')).toBeVisible();
    const mark = cell(page, /^Wednesday 20 May/).getByRole("button", { name: /^Renew the lease/ });
    await mark.focus();
    await page.keyboard.press("Space");
    const peek = page.getByRole("dialog", { name: "Renew the lease" });
    await expect(peek.locator("[data-peek-when]")).toContainText("Wednesday 20 May");
    await page.keyboard.press("Escape");
    await expect(peek).toHaveCount(0);
    await expect(mark).toBeFocused();

    await mark.click();
    const date = peek.getByLabel("Date", { exact: true });
    await date.fill("2099-05-21");
    await date.press("Enter");
    await expect(cell(page, /^Thursday 21 May/).getByRole("button", { name: /^Renew the lease/ })).toBeVisible();
    await expect(peek.locator("[data-peek-when]")).toContainText("Thursday 21 May");
  });

  signedIn("a click opens a day, and an item opens in the detail panel", async ({ page }) => {
    await page.goto("/month/2099-05");
    await cell(page, /^Wednesday 20 May/).getByRole("button", { name: /^Renew the lease/ }).click();
    await page.getByRole("dialog", { name: "Renew the lease" }).getByRole("button", { name: "Open details" }).click();
    await expect(page).toHaveURL(/\/month\/2099-05\?item=/);
    await expect(page.getByRole("complementary", { name: "Details" })).toBeVisible();
    await expect(page).toHaveURL(/\/month\/2099-05/);
    await cell(page, /^Thursday 14 May/).click();
    await expect(page).toHaveURL("/day/2099-05-14");
  });

  signedIn("captures onto the day in focus, and a drag moves the item to another day", async ({ page }) => {
    await page.goto("/month/2099-08");
    await gridHydrated(page);
    await cell(page, /^Saturday 1 August/).focus();
    await page.keyboard.press("ArrowRight");
    await expect(page.getByRole("textbox", { name: "Capture for Sunday 2 August" })).toBeVisible();
    await page.getByRole("textbox", { name: "Capture for Sunday 2 August" }).fill("Water the garden 7:30");
    await page.keyboard.press("Enter");
    await expect(page.getByText("Planned for Sunday 2 August 2099, 07:30.")).toBeVisible();
    const mark = cell(page, /^Sunday 2 August/).getByRole("button", { name: /^07:30, Water the garden/ });
    await expect(mark).toBeVisible();

    const target = cell(page, /^Wednesday 12 August/);
    const from = (await mark.boundingBox())!;
    const to = (await target.boundingBox())!;
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 12 });
    await page.mouse.up();
    await expect(page.getByText("Water the garden is on Wednesday 12 August.")).toBeVisible();
    await page.reload();
    await expect(cell(page, /^Wednesday 12 August, 1 item\b/).getByRole("button", { name: /^07:30, Water the garden/ })).toBeVisible();
    await expect(cell(page, /^Sunday 2 August, nothing planned$/)).toBeVisible();
  });

  for (const path of ["/month/2026-13", "/month/abc", "/month/1969-12", "/month/2201-01"]) {
    signedIn(`${path} answers 404 with the not-found page`, async ({ page }) => {
      const response = await page.goto(path);
      expect(response?.status()).toBe(404);
      await expect(page.getByRole("heading", { level: 1, name: "There is nothing at this address." })).toBeVisible();
    });
  }

  for (const colorScheme of ["light", "dark"] as const) {
    signedIn(`has no serious or critical axe violations at 1440 in ${colorScheme}, with an item open`, async ({ page }) => {
      await page.emulateMedia({ colorScheme });
      await page.setViewportSize({ width: 1440, height: 1000 });
      await page.goto("/month/2099-05");
      expect(await axe(page)).toEqual([]);
      await cell(page, /^Wednesday 20 May/).getByRole("button", { name: /^Renew the lease/ }).click();
    await page.getByRole("dialog", { name: "Renew the lease" }).getByRole("button", { name: "Open details" }).click();
      await expect(page.getByRole("complementary", { name: "Details" })).toBeVisible();
      // The panel shows before the ?item= navigation has put the page's title back, a few hundred ms without one.
      await expect(page).toHaveTitle("May 2099 · Axiis");
      expect(await axe(page)).toEqual([]);
    });
  }

  signedIn("adds to a day from its cell: the plus on hover, or the plus key, both land in the capture field for that day", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto("/month/2099-05");
    await gridHydrated(page);
    const day = page.locator('[role=gridcell][data-date="2099-05-22"]');
    const add = day.locator('button[title="Add to this day"]');
    await expect(add).toHaveCSS("opacity", "0");
    await day.hover();
    await expect(add).toHaveCSS("opacity", "1");
    await add.click();
    const capture = page.getByRole("textbox", { name: "Capture for Friday 22 May" });
    await expect(capture).toBeFocused();
    await expect(page).toHaveURL("/month/2099-05");

    await cell(page, /^Wednesday 20 May/).focus();
    await page.keyboard.press("+");
    await expect(page.getByRole("textbox", { name: "Capture for Wednesday 20 May" })).toBeFocused();
    await cell(page, /^Wednesday 20 May/).focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL("/day/2099-05-20");
  });

  signedIn("on a phone draws dots, lists the chosen day under the grid, and a second tap opens it", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto("/month/2099-05");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
    const day = cell(page, /^Wednesday 20 May/);
    const box = (await day.boundingBox())!;
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(box.height).toBeGreaterThanOrEqual(44);
    await expect(day.getByRole("button", { name: /^Renew the lease/ })).toBeHidden();

    await day.click();
    await expect(page).toHaveURL("/month/2099-05");
    const list = page.getByRole("region", { name: "Wednesday 20 May" });
    await expect(list.getByRole("button", { name: /^Renew the lease/ })).toBeVisible();
    await expect(list.getByRole("link", { name: "Open the day" })).toBeVisible();
    await expect(list.getByRole("button", { name: "Add to this day" })).toBeVisible();
    expect(await axe(page)).toEqual([]);
    await day.click();
    await expect(page).toHaveURL("/day/2099-05-20");
  });
});

// The Month fills a desktop window: its weeks share the height under the head, the page does not scroll, and each day
// draws as many items as its cell has room for. The busy account plans about ten items on today.
signedIn.describe("the Month fitted to the window", () => {
  signedIn.beforeEach(async ({ page, baseURL }) => {
    await page.context().addCookies([{ name: "axiis-e2e-account", value: "busy", url: baseURL }]);
  });

  /** Items drawn in today's cell, and whether the page scrolls, once the grid has measured itself. */
  async function today(page: Page) {
    await page.goto("/month");
    await gridHydrated(page);
    await expect(page.locator("[role=grid][data-fit]")).toBeAttached();
    return page.evaluate(() => {
      const cell = document.querySelector<HTMLElement>("[role=gridcell][aria-current=date]")!;
      const box = cell.getBoundingClientRect();
      const all = [...cell.querySelectorAll<HTMLElement>("li [data-item]")];
      const more = [...cell.querySelectorAll<HTMLElement>("a")].find((a) => /^\+\d+ more$/.test(a.textContent ?? ""));
      return {
        drawn: all.length,
        inside: all.filter((m) => m.getBoundingClientRect().bottom <= box.bottom + 0.5).length,
        moreInside: more ? more.getBoundingClientRect().bottom <= box.bottom + 0.5 : true,
        scrollsDown: document.documentElement.scrollHeight > window.innerHeight + 1,
      };
    });
  }

  signedIn("a very large window shows more of a day than a laptop does, with no page scroll", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const laptop = await today(page);
    expect(laptop.scrollsDown).toBe(false);
    // A laptop keeps at least the three items a day showed before the grid was fitted (today holds about ten).
    expect(laptop.drawn).toBeGreaterThanOrEqual(3);
    // Every drawn item fits inside its cell, and so does "+N more".
    expect(laptop.inside).toBe(laptop.drawn);
    expect(laptop.moreInside).toBe(true);

    await page.setViewportSize({ width: 2560, height: 1300 });
    const large = await today(page);
    expect(large.scrollsDown).toBe(false);
    expect(large.inside).toBe(large.drawn);
    expect(large.moreInside).toBe(true);
    expect(large.drawn).toBeGreaterThan(laptop.drawn);
    // The composition is capped at the Week's width and centred, not stretched across the screen.
    const box = (await page.locator("[data-month-page]").boundingBox())!;
    expect(box.width).toBeLessThanOrEqual(1600);
  });

  signedIn("+N more opens the day", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await today(page);
    const more = page.locator("[role=gridcell][aria-current=date]").getByRole("link", { name: /^\+\d+ more$/ });
    await more.click();
    await expect(page).toHaveURL(/\/today/);
  });
});

signedIn.describe("the Month on a phone", () => {
  signedIn.use({ viewport: { width: 375, height: 812 } });

  signedIn("the More sheet leaves out the small month, which would repeat the page", async ({ page }) => {
    for (const [path, count] of [["/week", 1], ["/month", 0]] as const) {
      await page.goto(path);
      await hydrated(page);
      await page.getByRole("navigation", { name: "Primary" }).getByRole("button", { name: "More" }).click();
      const sheet = page.getByRole("dialog", { name: "More" });
      await expect(sheet).toBeVisible();
      await expect(sheet.getByRole("link", { name: /, today/ }), path).toHaveCount(count);
      await page.keyboard.press("Escape");
      await expect(sheet).toBeHidden();
    }
  });
});
