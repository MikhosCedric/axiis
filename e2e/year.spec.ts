import AxeBuilder from "@axe-core/playwright";
import { expect, type APIRequestContext, type Page } from "@playwright/test";
import { hydrated, SESSION_COOKIE, sessionSecret, signedIn } from "./session";

// The Year, on an in-memory account kept for this file (`axiis-e2e-account=year`), seeded in this year in the
// machine's own zone (which the browser takes too): three items on 10 March (one done), six on 11 March, one done
// on 12 March, a task due today (pinned as a countdown by the test), a goal's target on 30 September, and a term from 11 January to 16 July with a
// half term from 15 to 19 February. Next year holds nothing.

const ACCOUNT = "year";
const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
const today = new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
const Y = Number(today.slice(0, 4));
const EXAM = "e2e00000-0000-4000-8000-000000000630";

const reset = (request: APIRequestContext) =>
  request.post("/dev/e2e-session", { headers: { cookie: `${SESSION_COOKIE}=${sessionSecret()}; axiis-e2e-account=${ACCOUNT}` } });

async function axe(page: Page) {
  const { violations } = await new AxeBuilder({ page }).analyze();
  return violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(" ")}`);
}

const day = (page: Page, date: string) => page.locator(`[data-year-grid] a[data-date="${date}"]`);

signedIn.describe("year", () => {
  signedIn.describe.configure({ mode: "serial" });
  signedIn.use({ timezoneId: zone, viewport: { width: 1280, height: 900 } });

  signedIn.beforeEach(async ({ context, request, baseURL }) => {
    expect((await reset(request)).status()).toBe(204);
    await context.addCookies([{ name: "axiis-e2e-account", value: ACCOUNT, url: baseURL }]);
  });

  signedIn("is a calendar place in the side panel, reached by Y from another span, and steps by year", async ({ page }) => {
    await page.goto("/month");
    await hydrated(page);
    await page.getByRole("navigation", { name: "Primary" }).getByRole("link", { name: "Year" }).click();
    await expect(page).toHaveURL(/\/year$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(String(Y));

    await page.goto("/week");
    await hydrated(page);
    // The Week's bar answers the span keys from an effect, and it streams in and hydrates on its own after the page,
    // so a press can land before it listens. Press again until the Year opens.
    await expect(page.locator('[data-calendar-bar="week"]')).toBeVisible();
    await expect(async () => {
      if (!/\/year$/.test(page.url())) await page.keyboard.press("y");
      await expect(page).toHaveURL(/\/year$/, { timeout: 1000 });
    }).toPass({ timeout: 10_000 });
    // A move inside the app keeps the page hydrated, so wait for the Year's own bar (its title and its year links)
    // before pressing a key it answers, or the Week's bar, still up for a moment, takes it.
    await expect(page.locator('[data-calendar-bar="year"]')).toBeVisible();
    await expect(page.locator("[data-year-grid]")).toBeVisible();
    await page.keyboard.press("]");
    await expect(page).toHaveURL(new RegExp(`/year\\?y=${Y + 1}$`));
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(String(Y + 1));
    await page.keyboard.press("[");
    await expect(page).toHaveURL(/\/year$/);
  });

  signedIn("shades days by how full they are, draws an all-done day hollow, and marks the term, countdowns and goals", async ({ page }) => {
    // Pin the exam as a countdown the way a person does, from its details.
    await page.goto(`/today?item=${EXAM}`);
    await hydrated(page);
    const details = page.getByRole("complementary", { name: "Details" });
    // The in-memory pin store can outlive the account's reset (it is held per module), so a second run finds it pinned.
    const pin = details.getByRole("button", { name: "Pin as a countdown" });
    const pinned = details.getByRole("button", { name: /Counting down/ });
    await expect(pin.or(pinned)).toBeVisible();
    if (await pin.isVisible()) await pin.click();
    await expect(pinned).toBeVisible();

    await page.goto("/year");
    await hydrated(page);
    await expect(page.getByText(/open · \d+ done/).first()).toBeVisible();

    await expect(day(page, `${Y}-03-10`)).toHaveAttribute("data-density", "2");
    await expect(day(page, `${Y}-03-10`)).toHaveAttribute("aria-label", /3 items, 1 done/);
    await expect(day(page, `${Y}-03-11`)).toHaveAttribute("data-density", "4");
    await expect(day(page, `${Y}-03-12`)).toHaveAttribute("data-done", "true");
    await expect(day(page, `${Y}-03-12`)).toHaveAttribute("aria-label", /1 item, done/);
    await expect(day(page, `${Y}-03-13`)).toHaveAttribute("data-density", "0");

    await expect(day(page, `${Y}-01-11`)).toHaveAttribute("aria-label", /in term/);
    await expect(day(page, `${Y}-02-16`)).toHaveAttribute("aria-label", /term break/);
    await expect(day(page, `${Y}-07-17`)).not.toHaveAttribute("aria-label", /term/);
    await expect(day(page, today)).toHaveAttribute("aria-label", /countdown: Chemistry exam/);
    await expect(day(page, `${Y}-09-30`)).toHaveAttribute("aria-label", /goal target: Finish the thesis/);

    await expect(day(page, today)).toHaveAttribute("aria-current", "date");
    await expect(page.getByText("Countdown", { exact: true })).toBeVisible();
    await expect(page.getByText("Goal target", { exact: true })).toBeVisible();
  });

  signedIn("moves between days by keyboard, opens a day with Enter and a month by its name", async ({ page }) => {
    await page.goto(`/year?y=${Y + 1}`);
    await hydrated(page);
    // Next year is empty: it says so plainly, and its first day takes Tab.
    await expect(page.getByText(`Nothing planned in ${Y + 1} yet.`)).toBeVisible();
    const first = day(page, `${Y + 1}-01-01`);
    await expect(first).toHaveAttribute("tabindex", "0");
    await first.focus();
    await page.keyboard.press("ArrowRight");
    await expect(day(page, `${Y + 1}-01-02`)).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(day(page, `${Y + 1}-01-09`)).toBeFocused();
    await page.keyboard.press("PageDown");
    await expect(day(page, `${Y + 1}-02-09`)).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(new RegExp(`/day/${Y + 1}-02-09$`));

    await page.goto(`/year?y=${Y + 1}`);
    await hydrated(page);
    await page.getByRole("link", { name: "March", exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/month/${Y + 1}-03$`));
  });

  signedIn("reaches the day grid in two Tab stops: the focused day's month name, then the day", async ({ page }) => {
    await page.goto("/year");
    await hydrated(page);
    const monthOf = (date: string) => new Intl.DateTimeFormat("en-GB", { month: "long", timeZone: "UTC" }).format(new Date(`${date}T12:00:00Z`));
    // Start from the Guide button, the last control of the page's header, just before the months.
    await page.getByRole("button", { name: /Guide/ }).focus();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("link", { name: monthOf(today), exact: true })).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(day(page, today)).toBeFocused();
    // Every other month name stays reachable: move into the next (or, in December, the last) month, and its name is the stop before the day.
    // The year streams in after the page reports hydrated: wait for React to own the day before pressing its keys.
    await expect.poll(() => day(page, today).evaluate((el) => Object.keys(el).some((k) => k.startsWith("__reactProps")))).toBe(true);
    await page.keyboard.press(today.slice(5, 7) === "12" ? "PageUp" : "PageDown");
    await expect(day(page, today)).not.toBeFocused();
    const next = await page.evaluate(() => (document.activeElement as HTMLElement).dataset.date!);
    await page.keyboard.press("Shift+Tab");
    await expect(page.getByRole("link", { name: monthOf(next), exact: true })).toBeFocused();
    // The other month names are left out of Tab, so the grid is not thirteen stops away.
    await expect(page.locator('[data-year-grid] h2 a[tabindex="0"]')).toHaveCount(1);
  });

  for (const scheme of ["light", "dark"] as const) {
    signedIn(`marks today with a Verdigris disc, apart from the focus ring, ${scheme}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await page.goto("/year");
      await hydrated(page);
      const cell = day(page, today);
      // The year streams in after the page reports hydrated: wait for React to own the day before pressing keys.
      await expect.poll(() => cell.evaluate((el) => Object.keys(el).some((k) => k.startsWith("__reactProps")))).toBe(true);
      await cell.focus();
      // Step away and back by keyboard, so focus is keyboard focus (`:focus-visible`), waiting for each move to land.
      const [away, back] = today.endsWith("-12-31") ? ["ArrowLeft", "ArrowRight"] : ["ArrowRight", "ArrowLeft"];
      await page.keyboard.press(away);
      await expect(cell).not.toBeFocused();
      await page.keyboard.press(back);
      await expect(cell).toBeFocused();
      const look = await cell.evaluate((a) => {
        const accent = getComputedStyle(document.body).getPropertyValue("--accent").trim();
        const probe = document.createElement("span");
        probe.style.color = accent;
        document.body.append(probe);
        const accentRgb = getComputedStyle(probe).color;
        probe.remove();
        const disc = a.querySelector<HTMLElement>("[data-today]");
        const cs = getComputedStyle(a);
        return { accentRgb, disc: disc ? getComputedStyle(disc).backgroundColor : null, ring: cs.boxShadow, outline: cs.outlineStyle, outlineColor: cs.outlineColor };
      });
      // Today: a filled disc behind the number. Focus: the app's outline outside the day. No Verdigris ring of today's own.
      expect(look.disc).toBe(look.accentRgb);
      expect(look.ring).not.toContain(look.accentRgb);
      expect(look.outline).toBe("solid");
      expect(look.outlineColor).toBe(look.accentRgb);
    });

    signedIn(`has no serious axe findings, ${scheme}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await page.goto("/year");
      await hydrated(page);
      expect(await axe(page)).toEqual([]);
    });
  }

  signedIn("opens on this month on a phone, below the header, and another year opens at its start", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto("/week");
    await hydrated(page);
    await page.getByRole("navigation", { name: "Calendar view" }).getByRole("link", { name: "Year" }).click();
    const now = page.locator("[data-year-grid] [aria-current='date']");
    await expect(now).toBeInViewport();
    await page.goto(`/year?y=${Y - 1}`);
    await hydrated(page);
    await expect(page.getByRole("link", { name: "January", exact: true })).toBeInViewport();
  });

  signedIn("stacks the months into one column at 375px and stays clear of axe findings", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto("/year");
    await hydrated(page);
    // February sits under January, not beside it. Both are measured at one moment: the page scrolls itself down to
    // this month once it is awake, and measured either side of that, February came out above.
    const tops = await page.locator("[data-month]").evaluateAll((all) => all.slice(0, 2).map((m) => m.getBoundingClientRect()).map(({ x, y }) => ({ x, y })));
    expect(tops[1].y).toBeGreaterThan(tops[0].y);
    expect(Math.abs(tops[1].x - tops[0].x)).toBeLessThan(2);
    expect((await day(page, `${Y}-01-15`).boundingBox())!.width).toBeGreaterThanOrEqual(24);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    expect(await axe(page)).toEqual([]);
  });
});
