import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";
import { pick } from "./pick";
import { hydrated, pinClock, SESSION_COOKIE, sessionSecret, signedIn } from "./session";

// Planning sessions on an in-memory account kept for this file (`axiis-e2e-account=sessions`): Wednesday 12 June 2030
// at 09:00 in UTC, with an event from 09:00 to 10:00 and a task from 14:00 to 15:30.

const ACCOUNT = "sessions";
const READ = "e2e00000-0000-4000-8000-000000000403";

async function axe(page: Page) {
  const { violations } = await new AxeBuilder({ page }).analyze();
  return violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(" ")}`);
}

const panel = (page: Page) => page.getByRole("complementary", { name: "Details" }).first();
const times = (page: Page) => panel(page).getByRole("list", { name: "Free times found" }).getByRole("listitem");

/** Opens "Read the proposal", gives it a due date and opens Plan sessions. */
async function openPlan(page: Page) {
  await page.goto(`/day/2030-06-12?item=${READ}`);
  await hydrated(page);
  await expect(panel(page).getByRole("button", { name: "Plan sessions" })).toHaveCount(0);
  await panel(page).getByRole("button", { name: "Add due date" }).click();
  const due = panel(page).getByLabel("Due by");
  await due.fill("2030-06-15");
  await due.press("Enter");
  await panel(page).getByRole("button", { name: "Plan sessions" }).click();
  await expect(times(page)).toHaveCount(2);
}

signedIn.describe("planning sessions", () => {
  signedIn.describe.configure({ mode: "serial" });
  signedIn.use({ timezoneId: "UTC", viewport: { width: 1280, height: 1000 } });

  signedIn.beforeEach(async ({ context, request, baseURL }) => {
    const reset = await request.post("/dev/e2e-session", { headers: { cookie: `${SESSION_COOKIE}=${sessionSecret()}; axiis-e2e-account=${ACCOUNT}` } });
    expect(reset.status()).toBe(204);
    await context.addCookies([{ name: "axiis-e2e-account", value: ACCOUNT, url: baseURL }]);
    await pinClock(context, "2030-06-12T09:00", baseURL!);
  });

  signedIn("a task with a due date gets sessions in free time, and Undo takes them away", async ({ page }) => {
    await openPlan(page);
    await expect(times(page)).toHaveText([/Wed 12 Jun.*13:00 to 14:00/, /Thu 13 Jun.*13:00 to 14:00/]);

    await pick(page, "Time in all", "4h in all");
    await expect(times(page)).toHaveText([/Wed 12 Jun.*13:00 to 14:00/, /Wed 12 Jun.*15:30 to 16:30/, /Thu 13 Jun.*13:00 to 14:00/, /Fri 14 Jun.*13:00 to 14:00/]);
    expect(await axe(page)).toEqual([]);

    await panel(page).getByRole("button", { name: "Add 4 sessions" }).click();
    await expect(page.getByText("4 sessions planned for Read the proposal.")).toBeVisible();
    await expect(panel(page).getByRole("button", { name: "Plan sessions" })).toBeFocused();
    await expect(panel(page).getByText("Wed 12 Jun, 13:00")).toBeVisible();
    await expect(page.getByRole("main").getByText("Read the proposal, session 1").first()).toBeVisible();

    await page.getByRole("button", { name: "Undo" }).click();
    await expect(page.getByText("The sessions for Read the proposal are gone.")).toBeVisible();
    await expect(page.getByText("Read the proposal, session 1")).toHaveCount(0);
  });

  signedIn("Escape puts the plan away and leaves the panel open", async ({ page }) => {
    await openPlan(page);
    await page.keyboard.press("Escape");
    await expect(times(page)).toHaveCount(0);
    await expect(panel(page).getByRole("button", { name: "Plan sessions" })).toBeFocused();
  });

  for (const scheme of ["light", "dark"] as const) {
    signedIn(`fits a phone in ${scheme}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await page.setViewportSize({ width: 375, height: 812 });
      await openPlan(page);
      await pick(page, "Each session", "30m each");
      await expect(times(page)).toHaveCount(4);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      expect(await axe(page)).toEqual([]);
      await panel(page).getByRole("button", { name: "Add 4 sessions" }).scrollIntoViewIfNeeded();
      await page.screenshot({ path: `test-results/sessions-phone-${scheme}.png` });
    });
  }
});
