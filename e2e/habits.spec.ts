import AxeBuilder from "@axe-core/playwright";
import { expect, type APIRequestContext, type Page } from "@playwright/test";
import { hydrated, pinClock, SESSION_COOKIE, sessionSecret, signedIn } from "./session";

// Lately in a repeating task's detail panel, on an in-memory account kept for this file (`axiis-e2e-account=habits`):
// "Stretch" every day for the last 20 days, done 1 to 3 and 6 to 12 days ago, skipped 4 days ago. Lately counts back
// from today, so the account is seeded around the real today in UTC; the zone is UTC and the clock is pinned at noon,
// so nothing depends on the hour the tests run at.

const ACCOUNT = "habits";
const SERIES = "e2e00000-0000-4000-8000-000000000501";
const today = () => new Date().toISOString().slice(0, 10);

const reset = (request: APIRequestContext) =>
  request.post("/dev/e2e-session", { headers: { cookie: `${SESSION_COOKIE}=${sessionSecret()}; axiis-e2e-account=${ACCOUNT}` } });

async function axe(page: Page) {
  const { violations } = await new AxeBuilder({ page }).analyze();
  return violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(" ")}`);
}

const details = (page: Page) => page.getByRole("complementary", { name: "Details" });
const lately = (page: Page) => details(page).getByRole("region", { name: "Lately" });

async function openToday(page: Page) {
  await page.goto(`/today?item=${encodeURIComponent(`${SERIES}~${today()}`)}`);
  await expect(lately(page)).toBeVisible();
  await hydrated(page);
}

signedIn.describe("habits: Lately", () => {
  signedIn.describe.configure({ mode: "serial" });
  signedIn.use({ timezoneId: "UTC", viewport: { width: 1280, height: 900 } });

  signedIn.beforeEach(async ({ context, request, baseURL }) => {
    expect((await reset(request)).status()).toBe(204);
    await context.addCookies([{ name: "axiis-e2e-account", value: ACCOUNT, url: baseURL }]);
    await pinClock(context, "12:00", baseURL!);
  });

  signedIn("shows the last fourteen times, the run and the share as plain facts", async ({ page }) => {
    await openToday(page);
    const dots = lately(page).getByRole("listitem");
    await expect(dots).toHaveCount(14);
    // 14 to 1 days ago, oldest first; today is still to come and is not drawn.
    const states = await dots.evaluateAll((els) => els.map((el) => el.getAttribute("data-state")));
    expect(states).toEqual([
      "missed",
      "missed",
      ...Array<string>(7).fill("done"),
      "missed",
      "skipped",
      "done",
      "done",
      "done",
    ]);
    await expect(dots.last()).toContainText(/, done$/);
    // Line forms as elsewhere: done is a hollow ring, skipped a dashed ring, not done a small filled dot.
    const drawn = await dots.evaluateAll((els) =>
      els.map((el) => {
        const c = el.querySelector("circle")!;
        return `${c.getAttribute("fill")} ${c.getAttribute("r")} ${c.getAttribute("stroke-dasharray") ?? "-"}`;
      }),
    );
    expect(drawn.at(-1)).toBe("none 4.25 -");
    expect(drawn.at(-4)).toBe("none 4.25 2.2 2.2");
    expect(drawn.at(-5)).toBe("currentColor 2.5 -");
    await expect(lately(page)).toContainText("Done 3 times in a row.");
    // 20 times, one skipped: 10 of 19.
    await expect(lately(page)).toContainText("10 of 19 in the last 30 days.");
    await expect(lately(page)).not.toContainText("!");
  });

  signedIn("ticking today done adds it to the run and the share", async ({ page }) => {
    await openToday(page);
    // From the keyboard: the tick is a real checkbox under its drawn glyph.
    const tick = details(page).getByRole("checkbox", { name: "Done: Stretch" });
    // The panel sits under a streamed boundary that can hydrate after the page's own marker, and a key pressed
    // before then is lost (docs/e2e-session.md, Waiting for the page). Press again only while it is still unticked.
    await expect(async () => {
      if (!(await tick.isChecked())) {
        await tick.focus();
        await page.keyboard.press("Space");
      }
      await expect(tick).toBeChecked({ timeout: 1000 });
    }).toPass({ timeout: 10_000 });
    await expect(lately(page)).toContainText("Done 4 times in a row.");
    await expect(lately(page)).toContainText("11 of 20 in the last 30 days.");
    await expect(lately(page).getByRole("listitem").last()).toHaveAttribute("data-state", "done");
  });

  for (const { name, colorScheme, viewport } of [
    { name: "light", colorScheme: "light", viewport: { width: 1280, height: 900 } },
    { name: "dark", colorScheme: "dark", viewport: { width: 1280, height: 900 } },
    { name: "375px", colorScheme: "light", viewport: { width: 375, height: 812 } },
  ] as const) {
    signedIn(`has no serious axe violations, ${name}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme });
      await page.setViewportSize(viewport);
      await page.goto(`/today?item=${encodeURIComponent(`${SERIES}~${today()}`)}`);
      const section = page.getByRole("region", { name: "Lately" });
      await expect(section).toBeVisible();
      await hydrated(page);
      await expect.poll(() => axe(page)).toEqual([]);
    });
  }
});
