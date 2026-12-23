import AxeBuilder from "@axe-core/playwright";
import { expect, type APIRequestContext, type Page } from "@playwright/test";
import { hydrated, SESSION_COOKIE, sessionSecret, signedIn } from "./session";

// A busy week of its own, so these resets never meet another spec's account.
const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
const reset = (request: APIRequestContext) =>
  request.post("/dev/e2e-session", { headers: { cookie: `${SESSION_COOKIE}=${sessionSecret()}; axiis-e2e-account=polish` } });

signedIn.describe.configure({ mode: "serial" });
signedIn.use({ timezoneId: zone });

signedIn.beforeEach(async ({ page, request, baseURL }) => {
  expect((await reset(request)).status()).toBe(204);
  await page.context().addCookies([
    { name: "axiis-e2e-account", value: "polish", url: baseURL },
    { name: "tour", value: "done", url: baseURL },
  ]);
});

const style = (page: Page, selector: string, prop: string) =>
  page.locator(selector).first().evaluate((el, p) => getComputedStyle(el).getPropertyValue(p), prop);

signedIn.describe("surfaces", () => {
  signedIn("Next up and the List sit on raised cards over the paper", async ({ page }) => {
    // Narrow, Next up stands alone and its list is its own raised card.
    await page.setViewportSize({ width: 800, height: 900 });
    await page.goto("/today?view=list");
    await hydrated(page);
    const list = page.getByRole("region", { name: "Next up" }).getByRole("list");
    expect(await list.evaluate((el) => getComputedStyle(el).boxShadow)).toMatch(/inset/);
    expect(await list.evaluate((el) => getComputedStyle(el).borderRadius)).toBe("18px");
    // Beside the day, the side column is the one raised card and Next up is a flat section of it: no card in a card.
    await page.setViewportSize({ width: 1280, height: 720 });
    const panel = page.locator("[data-day-layout] > div").filter({ has: page.getByRole("region", { name: "Next up" }) });
    await expect.poll(() => list.evaluate((el) => getComputedStyle(el).boxShadow)).toBe("none");
    expect(await panel.evaluate((el) => getComputedStyle(el).boxShadow)).toMatch(/inset/);
    expect(await panel.evaluate((el) => getComputedStyle(el).borderRadius)).toBe("18px");
  });

  signedIn("Next up is a small label over one compact row a thing, its title and time on one line", async ({ page }) => {
    for (const width of [800, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/today");
      await hydrated(page);
      const next = page.getByRole("region", { name: "Next up" });
      // The label matches the side column's other labels (Due soon, Left over), not a Title-size head.
      expect(await next.getByRole("heading", { name: "Next up" }).evaluate((el) => getComputedStyle(el).fontSize)).toBe("13px");
      const row = next.getByRole("listitem").first();
      const box = (await row.boundingBox())!;
      expect(box.height).toBeLessThanOrEqual(52);
      // The title and its time share the line.
      const [title, when] = await row.evaluate((li) => {
        const t = li.querySelector("button[data-quick-focus]")!.getBoundingClientRect();
        const w = li.querySelector(".tabular")!.getBoundingClientRect();
        return [t.top + t.height / 2, w.top + w.height / 2];
      });
      expect(Math.abs(title - when)).toBeLessThan(4);
    }
  });

  signedIn("on a phone the header and the tab bar stay put, blurring the page behind them", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto("/today?view=list");
    await hydrated(page);
    expect(await style(page, "header.glass", "position")).toBe("sticky");
    expect(await style(page, "nav.glass-dock", "backdrop-filter")).toMatch(/blur\(24px\)/);
    // The calendar's date stays with it, in glass of its own.
    expect(await style(page, "header.glass", "backdrop-filter")).toMatch(/blur\(10px\)/);
    expect(await style(page, "[data-phone-bar]", "backdrop-filter")).toMatch(/blur\(10px\)/);
    await page.evaluate((y) => window.scrollBy(0, y), 600);
    await expect(page.locator("header.glass")).toBeInViewport();
    await expect(page.locator("#day-title")).toBeInViewport();

    // On any other page it is clear while the page's title sits in it, and glass once the page is under it.
    await page.goto("/settings?part=display");
    await hydrated(page);
    await page.getByRole("heading", { level: 1 }).waitFor();
    expect(await style(page, "header.glass", "backdrop-filter")).toBe("none");
    await page.evaluate((y) => window.scrollBy(0, y), 600);
    await expect.poll(() => style(page, "header.glass", "backdrop-filter")).toMatch(/blur\(10px\)/);
  });
});

signedIn.describe("large titles", () => {
  for (const { path, width } of [
    { path: "/today?view=list", width: 1440 },
    { path: "/week", width: 1440 },
  ]) {
    signedIn(`${path} at ${width} folds its title into a glass bar once the heading scrolls away, and back`, async ({ page }) => {
      await page.setViewportSize({ width, height: 700 });
      await page.goto(path);
      await hydrated(page);
      const bar = page.locator(".title-bar");
      await expect(bar).not.toHaveAttribute("data-folded");
      await expect(bar.locator(".title-bar-text")).toHaveCSS("opacity", "0");
      await page.evaluate((y) => window.scrollBy(0, y), 700);
      await expect(bar).toHaveAttribute("data-folded");
      await expect(bar).toBeInViewport();
      expect(await style(page, ".title-bar", "backdrop-filter")).toMatch(/blur/);
      const heading = await page.getByRole("heading", { level: 1 }).innerText();
      await expect(bar).toHaveText(heading.replace(/\s+/g, " "));
      await page.evaluate((y) => window.scrollBy(0, y), -2000);
      await expect(bar).not.toHaveAttribute("data-folded");
    });
  }

  signedIn("the grid's day heads stay at the top of the grid while its hours scroll", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 700 });
    await page.goto("/today");
    await hydrated(page);
    const frame = page.locator("[data-calendar-grid]");
    const head = frame.locator("[data-head]");
    // The grid opens on now again once it has measured its height, which on a slow machine is after hydration and takes
    // back a scroll made before it (to the top, early in the day). So scroll until it holds from one frame to the next.
    await expect
      .poll(() =>
        frame.evaluate(async (el) => {
          const held = el.scrollTop;
          el.scrollTo(0, el.scrollHeight);
          await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
          return Math.min(held, el.scrollTop);
        }),
      )
      .toBeGreaterThan(100);
    const top = (await frame.boundingBox())!.y;
    expect(Math.abs((await head.boundingBox())!.y - top)).toBeLessThan(2);
  });
});

/**
 * Counts the thumb slides the page starts from now on. Asking whether one is running at some instant would
 * miss a slide that ends before a slow run gets to ask.
 */
const watchSlides = (page: Page) =>
  page.evaluate(() => {
    const w = window as unknown as { __slides: number };
    w.__slides = 0;
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (this: Element, ...args: Parameters<Element["animate"]>) {
      if (this.classList.contains("segment-thumb")) w.__slides++;
      return animate.apply(this, args);
    };
  });
const slides = (page: Page) => page.evaluate(() => (window as unknown as { __slides: number }).__slides);

signedIn.describe("segmented controls", () => {
  signedIn("there is no span switch at the top of a view: the side panel's Day, Week and Month switch, and keep the day on screen", async ({ page }) => {
    await page.goto("/day/2099-05-20");
    await hydrated(page);
    await expect(page.getByRole("group", { name: "Day, week or month" })).toHaveCount(0);
    const panel = page.getByRole("navigation", { name: "Primary" }).first();
    await expect(panel.getByRole("link", { name: "Day", exact: true })).toHaveAttribute("aria-current", "page");
    await panel.getByRole("link", { name: "Week", exact: true }).click();
    await expect(page).toHaveURL("/week/2099-05-18");
    await expect(panel.getByRole("link", { name: "Week", exact: true })).toHaveAttribute("aria-current", "page");
    await panel.getByRole("link", { name: "Month", exact: true }).click();
    await expect(page).toHaveURL("/month/2099-05");
    const title = (name: string) => expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
    // W, D and M do the same from the keyboard, once the view is up.
    await title("May 2099");
    await page.keyboard.press("w");
    await expect(page).toHaveURL("/week/2099-04-27");
    await title("27 April to 3 May");
    await page.keyboard.press("d");
    await expect(page).toHaveURL("/day/2099-04-27");
    await title("Monday 27 April");
    await page.keyboard.press("m");
    await expect(page).toHaveURL("/month/2099-04");
  });

  signedIn("Grid and List slide their thumb, and nothing slides under reduced motion", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.goto("/today");
    await hydrated(page);
    const view = page.getByRole("group", { name: "View" });
    await watchSlides(page);
    await view.getByRole("button", { name: "List" }).click();
    await expect.poll(() => slides(page)).toBeGreaterThan(0);
    await expect(view.getByRole("button", { name: "List" })).toHaveAttribute("aria-pressed", "true");
    await expect(page).toHaveURL(/view=list/);

    await page.emulateMedia({ reducedMotion: "reduce" });
    const slid = await slides(page);
    await view.getByRole("button", { name: "Grid" }).click();
    await expect(view.getByRole("button", { name: "Grid" })).toHaveAttribute("aria-pressed", "true");
    expect(await slides(page)).toBe(slid);
    await expect(view.getByRole("button", { name: "Grid" })).toHaveAttribute("aria-pressed", "true");
  });
});

/**
 * Counts the animations and transitions the page starts on rows other than a leaving one, from now on.
 * Asking what is running at one instant would miss a short one on a slow run.
 */
const watchMotion = (page: Page) =>
  page.evaluate(() => {
    const w = window as unknown as { __motion: number };
    w.__motion = 0;
    const count = (e: Event) => {
      if (!(e.target as Element).closest?.("[data-ghost]")) w.__motion++;
    };
    document.addEventListener("animationstart", count, true);
    document.addEventListener("transitionrun", count, true);
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (this: Element, ...args: Parameters<Element["animate"]>) {
      if (!this.closest("[data-ghost]")) w.__motion++;
      return animate.apply(this, args);
    };
  });
const motion = (page: Page) => page.evaluate(() => (window as unknown as { __motion: number }).__motion);

signedIn.describe("rows that move", () => {
  signedIn.use({ reducedMotion: "no-preference" });
  const list = (page: Page) => page.getByRole("region", { name: "List", exact: true });

  signedIn("a deleted row fades where it stood while the rows below close up, and comes back settling in", async ({ page }) => {
    await page.goto("/today?view=list");
    await hydrated(page);
    // The first open row of the day, so there are rows below it to close up.
    const first = list(page).locator("ul").first().locator(":scope > li[data-quick]").first();
    const key = (await first.getAttribute("data-quick"))!;
    await first.getByRole("button").first().focus();
    await watchMotion(page);
    // The ghost lives only as long as the fade, which a slow runner can outrun a poll, so watch for it instead of sampling.
    await page.evaluate(() => {
      const w = window as unknown as { __ghosts: number };
      w.__ghosts = 0;
      new MutationObserver(() => {
        if (document.querySelector("li[data-ghost]")) w.__ghosts++;
      }).observe(document.body, { childList: true, subtree: true, attributes: true });
    });
    await page.keyboard.press("Delete");
    await expect.poll(() => page.evaluate(() => (window as unknown as { __ghosts: number }).__ghosts)).toBeGreaterThan(0);
    await expect.poll(() => motion(page)).toBeGreaterThan(0);
    await expect(list(page).locator("li[data-ghost]")).toHaveCount(0);

    await page.getByRole("button", { name: "Undo" }).click();
    await expect(list(page).locator(`li[data-quick="${key}"]`)).toBeVisible();
  });

  signedIn("under reduced motion rows change at once", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/today?view=list");
    await hydrated(page);
    await list(page).getByRole("button", { name: /^Call the plumber/ }).focus();
    await page.keyboard.press("Delete");
    await expect(list(page).getByRole("button", { name: /^Call the plumber/ })).toHaveCount(0);
    await expect(list(page).locator("li[data-ghost]")).toHaveCount(0);
    expect(await list(page).evaluate((el) => el.getAnimations({ subtree: true }).length)).toBe(0);
  });

  signedIn("a capture on the Inbox settles in at the top", async ({ page }) => {
    await page.goto("/inbox");
    await hydrated(page);
    await page.locator("#capture").fill("Water the ferns");
    await page.keyboard.press("Enter");
    const row = page.locator("[data-quick]").filter({ has: page.getByRole("button", { name: /^Water the ferns/ }) });
    await expect(row).toBeVisible();
  });
});

signedIn.describe("comfort and access", () => {
  signedIn("asking for less transparency makes every bar solid, with nothing blurred", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-transparency", value: "reduce" }] });
    await page.goto("/today?view=list");
    await hydrated(page);
    // The page wakes on its skeleton, which is too short to scroll the title away.
    await expect(page.locator("#day-title")).toBeVisible();
    for (const selector of ["header.glass", "nav.glass-dock", "[data-phone-bar]", ".title-bar"]) {
      // The folded title is a bar only from 760px.
      if (selector === ".title-bar") {
        await page.setViewportSize({ width: 900, height: 500 });
        await page.evaluate(() => window.scrollBy(0, 700));
        await expect(page.locator(selector)).toHaveAttribute("data-folded");
      }
      await expect.poll(() => style(page, selector, "backdrop-filter"), { message: selector }).toBe("none");
      // Solid: no alpha, or an alpha of 1. A bar that has just folded is still fading its colour in, so wait for it.
      await expect
        .poll(() => style(page, selector, "background-color"), { message: selector })
        .toMatch(/^rgba?\(\d+, \d+, \d+(, 1)?\)$/);
    }
  });

  for (const colorScheme of ["light", "dark"] as const) {
    signedIn(`a segment in focus shows the Verdigris ring in ${colorScheme}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme });
      await page.goto("/today");
      await hydrated(page);
      const list = page.getByRole("group", { name: "View" }).getByRole("button", { name: "List" });
      await list.focus();
      await page.keyboard.press("Shift+Tab");
      await page.keyboard.press("Tab");
      await expect(list).toBeFocused();
      const accent = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--accent"));
      expect(accent).toBeTruthy();
      await expect(list).toHaveCSS("outline-style", "solid");
      await expect(list).toHaveCSS("outline-width", "2px");
    });
  }
});

signedIn.describe("no axe violations on the polished surfaces", () => {
  for (const { width, colorScheme } of [
    { width: 1440, colorScheme: "light" as const },
    { width: 1440, colorScheme: "dark" as const },
    { width: 375, colorScheme: "dark" as const },
    { width: 375, colorScheme: "light" as const },
  ]) {
    for (const path of ["/today?view=list", "/week", "/inbox", "/due", "/lists"]) {
      signedIn(`${path} at ${width} in ${colorScheme}`, async ({ page }) => {
        await page.setViewportSize({ width, height: 812 });
        await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
        await page.goto(path);
        await hydrated(page);
        // The page streams in under a loading boundary; axe reads it once its heading has arrived.
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
        expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
      });
    }
  }
});
