import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";
import { hydrated, SESSION_COOKIE, sessionSecret, signedIn } from "./session";

// A second account that has never stored an item, apart from the one the first-day tests share.
const COOKIE = `${SESSION_COOKIE}=${sessionSecret()}; axiis-e2e-account=welcome`;

signedIn.describe.configure({ mode: "serial" });
signedIn.use({ timezoneId: "UTC" });

signedIn.beforeEach(async ({ context, request, baseURL }) => {
  expect((await request.post("/dev/e2e-session", { headers: { cookie: COOKIE } })).status()).toBe(204);
  await context.addCookies([{ name: "axiis-e2e-account", value: "welcome", url: baseURL }]);
});

const step = (page: Page, name: string) => page.getByRole("dialog", { name });
const next = (page: Page) => page.getByRole("button", { name: "Continue" }).click();

/** Nothing serious from axe once the step has arrived, and nothing wider than the screen. */
async function sound(page: Page) {
  await page.waitForFunction(() => !document.getAnimations().some((a) => a.playState === "running" && a.effect?.getComputedTiming().iterations !== Infinity));
  expect((await new AxeBuilder({ page }).include("[data-welcome]").analyze()).violations.map((v) => v.id)).toEqual([]);
  expect(await page.locator("[data-welcome]").evaluate((d) => [d, ...d.querySelectorAll("*")].some((el) => el.getBoundingClientRect().right > innerWidth + 0.5))).toBe(false);
}

async function toTask(page: Page) {
  await page.goto("/today");
  await hydrated(page);
  await next(page);
  await expect(step(page, "Make it yours")).toBeVisible();
  await next(page);
  await expect(step(page, "Add your first task")).toBeVisible();
}

for (const size of [{ width: 375, height: 667 }, { width: 1440, height: 900 }]) {
  signedIn(`a new account is welcomed, makes it its own and puts a first task on its day, at ${size.width}`, async ({ page, baseURL }) => {
    signedIn.slow();
    await page.setViewportSize(size);
    await page.goto("/today");
    await hydrated(page);
    await expect(step(page, "Welcome to Axiis")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Welcome to Axiis" })).toBeFocused();
    await sound(page);

    await next(page);
    await expect(page.getByRole("heading", { name: "Make it yours" })).toBeFocused();
    await page.getByRole("button", { name: "Dark" }).click();
    await page.getByRole("radio", { name: "Cobalt" }).check();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await expect(page.locator("html")).toHaveAttribute("data-accent", "cobalt");
    const name = page.getByRole("textbox", { name: "Your areas" });
    await name.fill("Work");
    await name.press("Enter");
    await expect(page.locator("[data-welcome]").getByRole("status")).not.toHaveText("");
    await expect(name).toHaveValue("Work");
    await name.fill("Biology");
    await name.press("Enter");
    // The ones the account starts with, then its own: the same list as the side panel's.
    await expect(page.getByRole("list", { name: "Your areas" }).getByRole("listitem")).toHaveText(["Work", "Home", "Health", "Biology"]);
    await expect(name).toHaveValue("");
    await expect(name).toBeFocused();
    await sound(page);
    // A name still in the field goes with Continue.
    await name.fill("Art history");
    await next(page);

    await expect(step(page, "Add your first task")).toBeVisible();
    await page.getByRole("button", { name: "read chapter 4 today 4pm" }).click();
    const task = page.getByRole("textbox", { name: "Your first task" });
    await expect(task).toHaveValue("read chapter 4 today 4pm");
    await task.fill("read chapter 4 today 4pm @biology");
    await sound(page);
    await page.getByRole("button", { name: "Add", exact: true }).click();
    await expect(step(page, "That’s all there is to it")).toBeVisible();
    await expect(page.getByText(/^Read chapter 4 is today .*In Biology\.$/)).toBeVisible();
    await expect(page.locator('[data-landed="hours"]')).toContainText("read chapter 4");
    await expect(page.getByRole("button", { name: "Skip" })).toHaveCount(0);
    await sound(page);

    await page.getByRole("button", { name: "Open my day" }).click();
    await expect(page.locator("[data-welcome]")).toHaveCount(0);
    await expect(page.locator("[data-calendar-grid] [data-item]").filter({ hasText: "read chapter 4" })).toHaveCount(1);
    expect((await page.context().cookies(baseURL)).find((c) => c.name === "tour")?.value).toBe("done");
    await page.reload();
    await hydrated(page);
    await expect(page.locator("[data-welcome]")).toHaveCount(0);
    await page.goto("/settings");
    // A phone's Settings is a list of its parts.
    if (size.width < 760) await page.getByRole("main").getByRole("link", { name: /^Areas/ }).click();
    for (const area of ["Biology", "Art history"]) await expect(page.getByRole("textbox", { name: `Rename ${area}` })).toHaveValue(area);
  });
}

// Writes nothing, so Firefox and WebKit can run it at the same time on the one account.
signedIn("the server draws the welcome open, so the page behind is never seen first, and skipping keeps it away @smoke", async ({ page }) => {
  const html = await (await page.request.get("/today")).text();
  expect(html).toMatch(/<dialog(?=[^>]*\sopen=)(?=[^>]*data-welcome)/);

  await page.goto("/today");
  await hydrated(page);
  await expect(page.locator("[data-welcome]:modal")).toBeVisible();
  // Focus stays in it: a key of the page behind does nothing.
  await page.keyboard.press("c");
  await expect(page.locator("#capture")).not.toBeFocused();
  await next(page);
  await next(page);
  await expect(step(page, "Add your first task")).toBeVisible();
  await page.getByRole("button", { name: "Skip" }).click();
  await expect(page.locator("[data-welcome]")).toHaveCount(0);
  await expect(page.locator("[data-example]")).toHaveCount(3);
  await page.reload();
  await hydrated(page);
  await expect(page.locator("[data-welcome]")).toHaveCount(0);
});

signedIn("a first task with only a due date goes to the Inbox, and the welcome leads there", async ({ page }) => {
  await toTask(page);
  await page.getByRole("button", { name: "essay due friday" }).click();
  await page.getByRole("textbox", { name: "Your first task" }).press("Enter");
  await expect(page.locator('[data-landed="inbox"]')).toContainText("Due");
  await page.getByRole("link", { name: "See the Inbox" }).click();
  await expect(page).toHaveURL(/\/inbox$/);
  await expect(page.locator("[data-welcome]")).toHaveCount(0);
  await expect(page.getByRole("main").getByText("essay", { exact: true })).toBeVisible();
  // Today, fetched while the welcome was due, does not open it again.
  await page.getByRole("navigation", { name: "Primary" }).first().getByRole("link", { name: /^Day/ }).click();
  await expect(page.locator("[data-calendar-grid]")).toBeVisible();
  await page.waitForTimeout(1000);
  await expect(page.locator("[data-welcome]")).toHaveCount(0);
});

signedIn("with no connection an area says so and the first task is kept on the device", async ({ page, context }) => {
  await page.goto("/today");
  await hydrated(page);
  await next(page);
  await context.setOffline(true);
  await page.getByRole("textbox", { name: "Your areas" }).fill("Biology");
  await next(page);
  await expect(page.locator("[data-welcome]").getByRole("status")).toContainText(/connection|offline|reach/i);
  await page.getByRole("textbox", { name: "Your areas" }).fill("");
  await next(page);
  await page.getByRole("textbox", { name: "Your first task" }).fill("buy milk");
  await page.getByRole("textbox", { name: "Your first task" }).press("Enter");
  await expect(page.getByText("Saved on this device. It will be sent when you are back online.")).toBeVisible();
  await context.setOffline(false);
});
