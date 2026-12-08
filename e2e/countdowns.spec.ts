import AxeBuilder from "@axe-core/playwright";
import { expect, type APIRequestContext, type Page } from "@playwright/test";
import { hydrated, SESSION_COOKIE, sessionSecret, signedIn } from "./session";

// Countdowns, on an in-memory account kept for this file (`axiis-e2e-account=countdowns`): a task due 12 days from the
// real today, an event 3 days from it, a task with no date, and a note. Dates are seeded in the machine's own zone, which
// the browser takes too, so "12 days left" holds whenever this runs.

const ACCOUNT = "countdowns";
const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
const EXAM = "e2e00000-0000-4000-8000-000000000501";
const FLIGHT = "e2e00000-0000-4000-8000-000000000502";
const NO_DATE = "e2e00000-0000-4000-8000-000000000503";

const reset = (request: APIRequestContext) =>
  request.post("/dev/e2e-session", { headers: { cookie: `${SESSION_COOKIE}=${sessionSecret()}; axiis-e2e-account=${ACCOUNT}` } });

async function axe(page: Page) {
  const { violations } = await new AxeBuilder({ page }).analyze();
  return violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(" ")}`);
}

const strip = (page: Page) => page.getByRole("region", { name: "Countdowns" });
const details = (page: Page) => page.getByRole("complementary", { name: "Details" });
const note = (page: Page) => page.getByRole("status").filter({ hasText: /\S/ }).last();

async function pinFromDetails(page: Page, id: string, title: string) {
  await page.goto(`/today?item=${id}`);
  await hydrated(page);
  await expect(details(page).getByText(title).first()).toBeVisible();
  await details(page).getByRole("button", { name: "Pin as a countdown" }).click();
  await expect(note(page)).toContainText(`${title} is a countdown now.`);
}

signedIn.describe("countdowns", () => {
  signedIn.describe.configure({ mode: "serial" });
  signedIn.use({ timezoneId: zone, viewport: { width: 1280, height: 900 } });

  signedIn.beforeEach(async ({ context, request, baseURL }) => {
    expect((await reset(request)).status()).toBe(204);
    await context.addCookies([{ name: "axiis-e2e-account", value: ACCOUNT, url: baseURL }]);
  });

  signedIn("Today has no strip until something is pinned", async ({ page }) => {
    await page.goto("/today");
    await hydrated(page);
    await expect(page.getByRole("heading", { name: "Countdowns", level: 2 })).toHaveCount(0);
  });

  signedIn("pins from the detail panel and shows the nearest first on Today", async ({ page }) => {
    await pinFromDetails(page, EXAM, "Chemistry exam");
    await expect(details(page).getByRole("button", { name: /Counting down/ })).toBeVisible();
    await pinFromDetails(page, FLIGHT, "Flight to Cebu");

    await page.goto("/today");
    await hydrated(page);
    const rows = strip(page).getByRole("listitem");
    await expect(rows).toHaveCount(2);
    await expect(rows.nth(0)).toContainText("Flight to Cebu");
    await expect(rows.nth(0)).toContainText("3 days left");
    await expect(rows.nth(1)).toContainText("Chemistry exam");
    await expect(rows.nth(1)).toContainText("12 days left");
    expect(await axe(page)).toEqual([]);
    // Neither item has a coloured area, so no empty dot column pushes the titles in from the heading.
    const headingX = (await strip(page).getByRole("heading", { name: "Countdowns" }).boundingBox())!.x;
    const titleX = (await rows.nth(0).getByRole("button").boundingBox())!.x;
    expect(Math.abs(titleX - headingX)).toBeLessThanOrEqual(1);
    // The way to all of them closes the card, as "All due dates" closes Due soon's.
    const all = strip(page).getByRole("link", { name: "All countdowns", exact: true });
    await expect(all).toHaveText("All countdowns");
    const rowsBottom = (await rows.nth(1).boundingBox())!;
    expect((await all.boundingBox())!.y).toBeGreaterThanOrEqual(rowsBottom.y + rowsBottom.height - 1);

    // A row opens the item in the detail panel.
    await rows.nth(1).getByRole("button").click();
    await expect(page).toHaveURL(new RegExp(`item=${EXAM}`));
  });

  signedIn("offers no pin on an item with no date", async ({ page }) => {
    await page.goto(`/today?item=${NO_DATE}`);
    await hydrated(page);
    await expect(details(page).getByText("Read a paper").first()).toBeVisible();
    await expect(details(page).getByRole("button", { name: "Pin as a countdown" })).toHaveCount(0);
  });

  signedIn("lists every countdown, unpins with Undo, and the strip hides when none is left", async ({ page }) => {
    await pinFromDetails(page, EXAM, "Chemistry exam");
    await page.goto("/countdowns");
    await hydrated(page);
    await expect(page.getByRole("heading", { name: "Countdowns", level: 1 })).toBeVisible();
    await expect(page.getByText("1 countdown", { exact: true })).toBeVisible();
    await expect(page.getByRole("list", { name: "Countdowns" })).toContainText("12 days left");
    expect(await axe(page)).toEqual([]);

    await page.getByRole("button", { name: "Unpin Chemistry exam" }).click();
    await expect(note(page)).toContainText("Chemistry exam is no longer a countdown.");
    await expect(page.getByText("Nothing pinned yet.")).toBeVisible();

    await page.getByRole("button", { name: "Undo", exact: true }).click();
    await expect(page.getByRole("list", { name: "Countdowns" })).toContainText("Chemistry exam");

    await page.getByRole("button", { name: "Unpin Chemistry exam" }).click();
    await page.goto("/today");
    await hydrated(page);
    await expect(page.getByRole("heading", { name: "Countdowns", level: 2 })).toHaveCount(0);
  });

  signedIn("pins from a row's More menu", async ({ page }) => {
    await page.goto("/due");
    await hydrated(page);
    const row = page.getByRole("listitem").filter({ hasText: "Chemistry exam" });
    await row.hover();
    await row.getByRole("button", { name: /More/ }).click();
    await page.getByRole("menuitem", { name: "Pin as countdown" }).click();
    await expect(note(page)).toContainText("Chemistry exam is a countdown now.");
    await page.goto("/today");
    await hydrated(page);
    await expect(strip(page)).toContainText("12 days left");
  });

  signedIn.describe("on a phone", () => {
    signedIn.use({ viewport: { width: 375, height: 800 } });
    signedIn("the strip is one line per countdown and nothing scrolls sideways", async ({ page }) => {
      await pinFromDetails(page, EXAM, "Chemistry exam");
      await page.goto("/today");
      await hydrated(page);
      await expect(strip(page)).toBeVisible();
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
      expect(overflow).toBe(false);
      expect(await axe(page)).toEqual([]);
    });
  });
});
