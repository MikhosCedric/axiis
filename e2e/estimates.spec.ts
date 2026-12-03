import AxeBuilder from "@axe-core/playwright";
import { expect, type APIRequestContext, type Page } from "@playwright/test";
import { hydrated, pinClock, SESSION_COOKIE, sessionSecret, signedIn } from "./session";

// Estimates and the day's load line on an in-memory account kept for this file (`axiis-e2e-account=estimates`):
// Wednesday 12 June 2030 in UTC, far from any real today, with a 1h event, a 1h 30m timed task and an untimed task.

const ACCOUNT = "estimates";
const DAY = "2030-06-12";
const READ = "e2e00000-0000-4000-8000-000000000403";

const reset = (request: APIRequestContext) =>
  request.post("/dev/e2e-session", { headers: { cookie: `${SESSION_COOKIE}=${sessionSecret()}; axiis-e2e-account=${ACCOUNT}` } });

async function axe(page: Page) {
  const { violations } = await new AxeBuilder({ page }).analyze();
  return violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(" ")}`);
}

const loadLine = (page: Page) => page.locator("[data-load]").first();

signedIn.describe("estimates and the load line", () => {
  signedIn.describe.configure({ mode: "serial" });
  signedIn.use({ timezoneId: "UTC", viewport: { width: 1280, height: 1000 } });

  signedIn.beforeEach(async ({ context, request, baseURL }) => {
    expect((await reset(request)).status()).toBe(204);
    await context.addCookies([{ name: "axiis-e2e-account", value: ACCOUNT, url: baseURL }]);
    await pinClock(context, "09:00", baseURL!);
  });

  signedIn("the Day says what is planned, and an estimate set in the detail panel adds to it", async ({ page }) => {
    await page.goto(`/day/${DAY}?item=${READ}`);
    await hydrated(page);
    // 1h and 1h 30m timed, inside 07:00 to 22:00.
    await expect(loadLine(page)).toHaveText("2h 30m planned · 12h 30m free");

    const estimate = page.getByRole("combobox", { name: /Estimate/ });
    await estimate.focus();
    await estimate.selectOption({ label: "1h" });
    await expect(page.getByText("About 1h.")).toBeVisible();
    await expect(loadLine(page)).toHaveText("3h 30m planned · 12h 30m free");

    // Survives a reload, and the row says it.
    await expect(async () => {
      await page.reload();
      await hydrated(page);
      await expect(loadLine(page)).toHaveText("3h 30m planned · 12h 30m free");
    }).toPass({ timeout: 10_000 });
    await expect(page.locator(`[data-item="${READ}"]`)).toContainText("~1h");
    expect(await axe(page)).toEqual([]);
  });

  signedIn("a capture with ~13h says plainly that the day does not hold it", async ({ page }) => {
    await page.goto(`/day/${DAY}`);
    await hydrated(page);
    const capture = page.locator("#capture");
    await capture.fill(`Plan the offsite ${DAY} ~13h`);
    await expect(page.getByText(/~13h/).first()).toBeVisible();
    await capture.press("Enter");
    await expect(loadLine(page)).toContainText("15h 30m planned · 12h 30m free");
    await expect(loadLine(page)).toContainText("About 30m more than the day holds.");
  });

  signedIn("each Week column says how full its day is", async ({ page }) => {
    await page.goto(`/week/${DAY}`);
    await hydrated(page);
    const column = page.locator(`[data-load="${DAY}"]`);
    await expect(column).toHaveText(/2h 30m planned\s*12h 30m free/);
    expect(await axe(page)).toEqual([]);
  });

  for (const scheme of ["dark", "light"] as const) {
    signedIn(`the load line is axe clean at 375px in ${scheme}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await page.setViewportSize({ width: 375, height: 800 });
      await page.goto(`/day/${DAY}`);
      await hydrated(page);
      await expect(loadLine(page)).toBeVisible();
      expect(await axe(page)).toEqual([]);
    });
  }
});
