import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { hydrated } from "./session";

// The landing is the one page that moves for its own sake, so its specs run with motion on; the reduced form has its own describe below.
test.use({ reducedMotion: "no-preference" });

/** Console errors and page errors seen while a test runs; each test asserts there were none. */
function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  page.on("pageerror", (e) => errors.push(e.message));
  return errors;
}

/** Scrolls the page through once, so every section has been revealed, then waits for motion to settle. */
async function settle(page: Page) {
  await hydrated(page);
  await page.evaluate(async () => {
    for (let y = 0; y < document.documentElement.scrollHeight; y += innerHeight / 2) {
      scrollTo(0, y);
      await new Promise((r) => setTimeout(r, 60));
    }
    scrollTo(0, 0);
  });
  await page.waitForFunction(() =>
    document
      .getAnimations()
      .every((a) => a.playState !== "running" || a.timeline !== document.timeline || a.effect?.getTiming().iterations === Infinity),
  );
}

/** How strongly a part of the day's name is drawn in the run, 0 to 1: its opacity times its parents', rounded. */
function shown(run: Locator, name: string): Promise<number> {
  return run.getByText(name, { exact: true }).evaluate((el) => {
    let o = 1;
    for (let n: Element | null = el; n && n.getAttribute("role") !== "group"; n = n.parentElement) o *= Number(getComputedStyle(n).opacity);
    return Math.round(o * 10) / 10;
  });
}

test.describe("the live score", () => {
  test.use({ timezoneId: "UTC" });

  test("is laid around the visitor's own time, on the clock they pick", async ({ page }) => {
    const errors = watchErrors(page);
    await page.clock.install({ time: new Date("2026-03-04T15:42:10Z") });
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1, name: "Your tasks and your time, on one page." })).toBeVisible();
    const figure = page.getByRole("figure", { name: /A sample day/ });
    await expect(figure).toBeVisible();

    // The beam that is on now, and its neighbours, read in the visitor's hours.
    const today = figure.getByRole("list", { name: "Today", exact: true });
    await expect(today.getByRole("listitem").filter({ hasText: "Review Ana's draft" })).toHaveText(
      "Review Ana's draft, 14:30 to 16:15, Work, happening now, 2 of 3 subtasks done",
    );
    await expect(today.getByRole("listitem").filter({ hasText: "Write the quarterly summary" })).toContainText("done");
    await expect(today.getByRole("listitem").filter({ hasText: "Plan next week" })).toContainText("17:15 to 18:45, Work, planned");
    // The other days are planned, and the day's Any time row is listed with them.
    await expect(figure.getByRole("list", { name: "Tomorrow" }).getByRole("listitem").filter({ hasText: "Order the cake" })).toHaveText(
      "Order the cake, any time, Home, planned",
    );

    await figure.getByRole("button", { name: "12-hour" }).click();
    await expect(figure.getByRole("button", { name: "12-hour" })).toHaveAttribute("aria-pressed", "true");
    await expect(today.getByRole("listitem").filter({ hasText: "Review Ana's draft" })).toContainText("2:30 PM to 4:15 PM");
    expect(errors).toEqual([]);
  });
});

test("every demo works from the keyboard", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("/");
  await hydrated(page);

  // Capture: the app's parser reads the line, and Enter says where it lands.
  const line = page.getByLabel("Type a line");
  await line.focus();
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.type("call Sam friday 14:00 for 30m #home");
  await expect(line).toHaveAccessibleDescription("Reads Friday, 14:00 to 14:30, #home");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("status").filter({ hasText: "“call Sam” lands Friday at 14:00." })).toBeVisible();
  // A repeat lands on its days, and the sample week marks Tuesday.
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.type("every tuesday 7:30 to 9 gym");
  await expect(line).toHaveAccessibleDescription("Reads Every Tuesday, 07:30 to 09:00");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("status").filter({ hasText: "“gym” repeats every Tuesday at 07:30." })).toBeVisible();
  await expect(page.getByText("Tuesdays", { exact: true })).toBeVisible();
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.type("buy milk");
  await expect(line).toHaveAccessibleDescription("No day or time: it waits in the Inbox.");

  // Drag: Alt and an arrow move a quarter hour, Shift and an arrow move the end.
  const beam = page.getByRole("button", { name: /^Plan next week/ });
  await beam.focus();
  await page.keyboard.press("Alt+ArrowDown");
  await expect(beam).toHaveAccessibleName("Plan next week, 14:15 to 15:45, Work, planned");
  await page.keyboard.press("Shift+ArrowDown");
  await expect(beam).toHaveAccessibleName("Plan next week, 14:15 to 16:00, Work, planned");
  await expect(page.getByRole("status").filter({ hasText: "Plan next week, 14:15 to 16:00." })).toBeVisible();

  // Done: the glyph is the done box.
  const tick = page.getByRole("checkbox", { name: "Done: Review Ana's draft" });
  await tick.focus();
  await page.keyboard.press("Space");
  await expect(tick).toBeChecked();
  await expect(page.getByRole("status").filter({ hasText: "Review Ana's draft is done." })).toBeVisible();

  // Focus: the day dims to what is happening, and Next up lists that and the next three.
  const focus = page.getByRole("button", { name: "Focus", exact: true });
  const nextUp = page.locator("ol").filter({ hasText: "Call the landlord" });
  await expect(nextUp).toHaveCount(0);
  await focus.focus();
  await page.keyboard.press("Enter");
  await expect(focus).toHaveAttribute("aria-pressed", "true");
  await expect(nextUp.getByRole("listitem")).toHaveCount(4);
  await expect(page.getByText("Dimmed on the day: 2 more planned · 2 done")).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(focus).toHaveAttribute("aria-pressed", "false");
  await expect(nextUp).toHaveCount(0);

  // Month: the grid's keys move a day or a week, and the day is listed beside it.
  const grid = page.getByRole("grid");
  const start = grid.locator('[role="gridcell"][tabindex="0"]');
  await start.focus();
  const before = await page.getByRole("region", { name: "The day shown" }).getByRole("heading").innerText();
  await page.keyboard.press("ArrowDown");
  const after = await page.getByRole("region", { name: "The day shown" }).getByRole("heading").innerText();
  expect(after).not.toBe(before);
  await expect(page.locator(":focus")).toHaveAttribute("role", "gridcell");
  await expect(page.locator(":focus")).toContainText(after);

  // Phone: a day in its week goes to that day, and its rows tick.
  const phone = page.getByRole("group", { name: "A sample week on a phone" });
  const friday = phone.getByRole("button", { name: /^Friday/ });
  await friday.focus();
  await page.keyboard.press("Enter");
  await expect(friday).toHaveAttribute("aria-pressed", "true");
  await expect(phone.locator("[aria-pressed='true']")).toHaveCount(1);
  const dentist = phone.getByRole("checkbox", { name: "Done: Dentist" });
  await dentist.focus();
  await page.keyboard.press("Space");
  await expect(dentist).toBeChecked();
  expect(errors).toEqual([]);
});

test.describe("with reduced motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("the page is a complete, still composition", async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto("/");
    await hydrated(page);
    await page.evaluate(async () => {
      scrollTo(0, document.documentElement.scrollHeight);
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    });
    const motion = await page.evaluate(() => ({
      running: document
        .getAnimations()
        .filter((a) => a.playState === "running")
        .map((a) => (a instanceof CSSAnimation ? a.animationName : a instanceof CSSTransition ? a.transitionProperty : "script")),
      held: document.querySelectorAll('[data-reveal="wait"]').length,
      faint: [...document.querySelectorAll("main *")].filter((el) => Number(getComputedStyle(el).opacity) < 1 && el.closest("[aria-hidden=true]") === null).length,
    }));
    expect(motion).toEqual({ running: [], held: 0, faint: 0 });
    expect(errors).toEqual([]);
  });

  test("an in-page link jumps straight there, with nothing played on arrival", async ({ page }) => {
    await page.goto("/");
    await hydrated(page);
    await page.getByRole("link", { name: "See it work" }).click();
    await expect(page.getByRole("heading", { level: 2, name: "How it works" })).toBeFocused();
    const top = await page.locator("#how").evaluate((el) => Math.round(el.getBoundingClientRect().top));
    expect(top).toBeLessThan(120);
    expect(await page.locator("[data-arrive]").count()).toBe(0);
    expect(await page.evaluate(() => document.getAnimations().filter((a) => a.playState === "running").length)).toBe(0);
  });

  test("the run is one still moment, not a stretch of page to scroll through", async ({ page }) => {
    await page.goto("/");
    const run = page.getByRole("group", { name: "A day, as it goes." });
    const height = (await run.boundingBox())!.height;
    expect(height).toBeLessThan(page.viewportSize()!.height);
    await expect.poll(() => shown(run, "Afternoon")).toBe(1);
    await expect.poll(() => shown(run, "Morning")).toBe(0);
  });
});

test.describe("the run through the day", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test("carries now from morning to evening as the reader scrolls, and back", async ({ page }) => {
    await page.goto("/");
    const run = page.getByRole("group", { name: "A day, as it goes." });
    const at = async (share: number) => {
      await run.evaluate((el, share) => {
        const top = el.getBoundingClientRect().top + scrollY;
        scrollTo(0, top + share * (el.getBoundingClientRect().height - innerHeight));
      }, share);
    };
    // The stage is held while the run scrolls past: three screens or so of scroll, never a jump.
    expect((await run.boundingBox())!.height).toBeGreaterThan(2 * 900);
    await at(0.02);
    await expect.poll(() => shown(run, "Morning")).toBe(1);
    await expect.poll(() => shown(run, "Evening")).toBe(0);
    await at(0.98);
    await expect.poll(() => shown(run, "Evening")).toBe(1);
    await expect.poll(() => shown(run, "Morning")).toBe(0);
    await at(0.02);
    await expect.poll(() => shown(run, "Morning")).toBe(1);
  });
});

/** The widest each type role may be drawn, in px: the ceilings of the public type scale in globals.css. */
const CEILING = { display: 128, h2: 52, h3: 33, lead: 21, body: 17 };

for (const size of [
  { width: 1920, height: 1080 },
  { width: 2560, height: 1440 },
  { width: 3440, height: 1440 },
]) {
  test.describe(`at ${size.width}px`, () => {
    test.use({ viewport: size });

    test("the column spans the window up to its measure, and the sample day spans the column", async ({ page }) => {
      await page.goto("/");
      // `--gutter` and `--content-max` from globals.css, worked out for this width.
      const gutter = Math.min(96, Math.max(16, 0.04 * size.width));
      const column = Math.min(size.width - 2 * gutter, Math.max(1760, Math.min(0.6 * size.width, 2160)));
      const sheet = (await page.getByRole("figure", { name: /A sample day/ }).locator("xpath=..").boundingBox())!;
      expect(sheet.width).toBeGreaterThanOrEqual(column * 0.95);
      expect(Math.abs(sheet.x + sheet.width / 2 - size.width / 2)).toBeLessThan(24);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
    });

    test("no text grows past its role's ceiling, and prose keeps a readable measure", async ({ page }) => {
      await page.goto("/");
      const drawn = await page.evaluate(() => {
        const px = (sel: string) => Math.max(...[...document.querySelectorAll(sel)].map((el) => parseFloat(getComputedStyle(el).fontSize)));
        const prose = [...document.querySelectorAll("main p, main li")]
          .filter((el) => (el.textContent ?? "").length > 90)
          .map((el) => el.getBoundingClientRect().width / parseFloat(getComputedStyle(el).fontSize));
        return {
          display: px("h1"),
          h2: px("main h2"),
          h3: px("main h3"),
          lead: px("main section:first-of-type p"),
          body: px("main article p, main li"),
          widestMeasure: Math.max(...prose),
        };
      });
      for (const [role, max] of Object.entries(CEILING)) expect(drawn[role as keyof typeof CEILING], role).toBeLessThanOrEqual(max + 0.5);
      // About 75 characters a line at most: Hanken Grotesk sets near 2 characters an em.
      expect(drawn.widestMeasure).toBeLessThanOrEqual(42);
    });
  });
}

for (const size of [
  { width: 1440, height: 900 },
  { width: 1920, height: 1080 },
  { width: 2560, height: 1440 },
]) {
  test.describe(`scrolled screen by screen at ${size.width}px`, () => {
    test.use({ viewport: size });

    test("every screen holds words: no stretch of half a screen is empty", async ({ page }) => {
      await page.goto("/");
      await hydrated(page);
      const total = await page.evaluate(() => document.documentElement.scrollHeight);
      for (let y = 0; y < total - size.height / 2; y += size.height / 2) {
        await page.evaluate((y) => scrollTo({ top: y, behavior: "instant" }), y);
        // The tallest stretch of this screen, top to bottom, that no line of text crosses.
        const empty = await page.evaluate(() => {
          const lines: [number, number][] = [];
          const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
          for (let n = walker.nextNode(); n; n = walker.nextNode()) {
            if (!n.textContent?.trim()) continue;
            const range = document.createRange();
            range.selectNodeContents(n);
            for (const r of range.getClientRects()) if (r.height > 0 && r.bottom > 0 && r.top < innerHeight) lines.push([r.top, r.bottom]);
          }
          lines.sort((a, b) => a[0] - b[0]);
          let reach = 0;
          let gap = 0;
          for (const [top, bottom] of lines) {
            gap = Math.max(gap, top - reach);
            reach = Math.max(reach, bottom);
          }
          return Math.max(gap, innerHeight - reach);
        });
        expect(empty, `at ${y}px`).toBeLessThan(size.height * 0.45);
      }
    });
  });
}

test.describe("in-page links", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test("a part's link glides to it, puts it in the address, focuses its heading and marks the link", async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto("/");
    await hydrated(page);
    const parts = page.getByRole("banner").getByRole("navigation", { name: "On this page" });
    await expect(parts.locator("[aria-current]")).toHaveCount(0);

    await parts.getByRole("link", { name: "Done" }).click();
    await expect(page).toHaveURL(/#done$/);
    await expect(page.getByRole("heading", { level: 3, name: "Tick it, and it stays put." })).toBeFocused();
    // It lands under the header, once the glide is over, and the tab has moved to Done.
    await expect
      .poll(() => page.locator("#done").evaluate((el) => Math.round(el.getBoundingClientRect().top)))
      .toBeGreaterThanOrEqual(60);
    await expect.poll(() => page.locator("#done").evaluate((el) => Math.round(el.getBoundingClientRect().top))).toBeLessThan(140);
    await expect(parts.getByRole("link", { name: "Done" })).toHaveAttribute("aria-current", "");
    await expect(parts.locator("[aria-current]")).toHaveCount(1);
    await expect.poll(() => parts.evaluate((nav) => getComputedStyle(nav).getPropertyValue("--at").trim())).toBe("2");

    await parts.getByRole("link", { name: "Capture" }).click();
    await expect(page).toHaveURL(/#capture$/);
    await expect(parts.getByRole("link", { name: "Capture" })).toHaveAttribute("aria-current", "");
    await expect(page.getByRole("heading", { level: 3, name: "Write it the way you would say it." })).toBeFocused();
    expect(errors).toEqual([]);
  });

  test("See it work goes to How it works from the keyboard and puts focus on its heading", async ({ page }) => {
    await page.goto("/");
    await hydrated(page);
    const before = await page.evaluate(() => performance.getEntriesByType("navigation").length);
    await page.getByRole("link", { name: "See it work" }).focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/#how$/);
    await expect(page.getByRole("heading", { level: 2, name: "How it works" })).toBeFocused();
    await expect.poll(() => page.locator("#how").evaluate((el) => Math.round(el.getBoundingClientRect().top))).toBeLessThan(120);
    expect(await page.evaluate(() => performance.getEntriesByType("navigation").length)).toBe(before);
  });
});

// Each day of the sample week has titles of its own, and the page opens on today's.
test("no day of the sample phone is wider than the narrowest phone", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto("/");
  await settle(page);
  const days = page.getByRole("group", { name: "A sample week on a phone" }).getByRole("button");
  await expect(days).toHaveCount(7);
  for (let i = 0; i < 7; i++) {
    await days.nth(i).click();
    await expect(days.nth(i)).toHaveAttribute("aria-pressed", "true");
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, `day ${i + 1}`).toBe(0);
  }
});

test("no width from a small phone to an ultrawide scrolls sideways", async ({ page }) => {
  for (const [width, height] of [
    [320, 700],
    [375, 812],
    [768, 1024],
    [1024, 768],
    [1440, 900],
    [3440, 1440],
  ]) {
    await page.setViewportSize({ width, height });
    await page.goto("/");
    await settle(page);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, `${width}px`).toBe(0);
  }
});

test("sign in opens with a view transition and the brand mark carried over", async ({ page }) => {
  const errors = watchErrors(page);
  // Each view transition React starts, by the names it gave the old page's elements to carry over.
  await page.addInitScript(() => {
    const start = document.startViewTransition?.bind(document);
    if (!start) return;
    const seen: string[][] = [];
    (window as unknown as { transitions: string[][] }).transitions = seen;
    document.startViewTransition = ((arg: Parameters<typeof start>[0]) => {
      seen.push([...document.querySelectorAll<HTMLElement>("*")].map((el) => el.style.viewTransitionName).filter(Boolean));
      return start(arg);
    }) as typeof document.startViewTransition;
  });
  await page.goto("/");
  await page.getByRole("banner").getByRole("link", { name: "Sign in" }).click();
  await expect(page).toHaveURL("/login");
  await expect(page.getByRole("heading", { name: "Sign in to Axiis" })).toBeVisible();
  const transitions = await page.evaluate(() => (window as unknown as { transitions: string[][] }).transitions);
  expect(transitions.length).toBeGreaterThan(0);
  expect(transitions.flat()).toContain("brand-mark");

  await page.getByRole("link", { name: "Axiis" }).click();
  await expect(page).toHaveURL("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  expect(errors).toEqual([]);
});

test("the day and night switch re-tints the page without a reload", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/");
  const paper = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  const day = await paper();
  await page.getByRole("button", { name: "Switch between light and dark" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect.poll(paper).not.toBe(day);
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
});

for (const variant of [
  { name: "light", colorScheme: "light", viewport: { width: 1280, height: 800 } },
  { name: "dark", colorScheme: "dark", viewport: { width: 1280, height: 800 } },
  { name: "phone", colorScheme: "light", viewport: { width: 375, height: 812 } },
  { name: "phone at night", colorScheme: "dark", viewport: { width: 375, height: 812 } },
  { name: "wide at night", colorScheme: "dark", viewport: { width: 2560, height: 1440 } },
] as const) {
  // Both motion modes: the reduced form has failed axe on its own (a demo block's name did not hold its visible words).
  for (const motion of ["no-preference", "reduce"] as const) {
    test.describe(`${variant.name}, ${motion === "reduce" ? "reduced motion" : "motion"}`, () => {
      test.use({ colorScheme: variant.colorScheme, viewport: variant.viewport, reducedMotion: motion });

      test("the landing has no axe violations and no sideways scroll", async ({ page }) => {
        await page.goto("/");
        await settle(page);
        const { violations } = await new AxeBuilder({ page }).analyze();
        expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
        expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
      });
    });
  }
}
