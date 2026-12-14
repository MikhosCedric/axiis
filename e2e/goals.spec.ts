import AxeBuilder from "@axe-core/playwright";
import { expect, type APIRequestContext, type Page } from "@playwright/test";
import { hydrated, pinClock, SESSION_COOKIE, sessionSecret, signedIn } from "./session";

// Goals, on their own in-memory account (`axiis-e2e-account=goals`): the fixtures, among them the open task
// "Renew passport" with no day.

const reset = (request: APIRequestContext) =>
  request.post("/dev/e2e-session", { headers: { cookie: `${SESSION_COOKIE}=${sessionSecret()}; axiis-e2e-account=goals` } });

async function axe(page: Page) {
  const { violations } = await new AxeBuilder({ page }).analyze();
  return violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(" ")}`);
}

const main = (page: Page) => page.getByRole("main");

signedIn.describe("goals", () => {
  signedIn.describe.configure({ mode: "serial" });
  signedIn.use({ timezoneId: "Europe/Lisbon" });

  signedIn.beforeEach(async ({ context, request, baseURL }) => {
    expect((await reset(request)).status()).toBe(204);
    await context.addCookies([{ name: "axiis-e2e-account", value: "goals", url: baseURL }]);
    await pinClock(context, "10:00", baseURL!);
  });

  signedIn("make a goal, add a step, link an item from its details, tick, complete, archive and restore", async ({ page }) => {
    // The whole life of a goal and three axe runs, first in its CI shard: 18 to 30 s there with every step passing.
    signedIn.slow();
    // Empty state, in plain words, with the way to start.
    await page.goto("/goals");
    await hydrated(page);
    await expect(main(page).getByRole("heading", { name: "Goals", level: 1 })).toBeVisible();
    await expect(main(page).getByText("A goal is something bigger than a task")).toBeVisible();
    expect(await axe(page)).toEqual([]);

    await main(page).getByRole("textbox", { name: "New goal" }).fill("Finish thesis");
    await main(page).getByLabel(/^Aiming for/).fill("2027-01-31");
    await main(page).getByRole("button", { name: "Add goal" }).click();
    const row = main(page).getByRole("listitem").filter({ hasText: "Finish thesis" });
    await expect(row.getByText("Nothing linked yet")).toBeVisible();
    await expect(row.getByText(/Aiming for .*31/)).toBeVisible();
    expect(await axe(page)).toEqual([]);

    // The goal's page: add the next step, which lands in the goal.
    await row.getByRole("link", { name: "Finish thesis" }).click();
    await expect(main(page).getByText("Nothing is linked yet.")).toBeVisible();
    await main(page).getByLabel("Next step").fill("Draft chapter 2");
    await main(page).getByRole("button", { name: "Add", exact: true }).click();
    const open = main(page).getByRole("region", { name: "Open items" });
    await expect(open.getByRole("button", { name: /^Draft chapter 2/ })).toBeVisible();
    await expect(main(page).getByText("0 of 1 done")).toBeVisible();

    // Link an existing item from its details.
    await page.goto("/inbox");
    await hydrated(page);
    await main(page).getByRole("button", { name: /^Renew passport/ }).click();
    const chip = page.getByRole("button", { name: /^Goal: No goal/ });
    await chip.click();
    await page.getByRole("menuitemradio", { name: "Finish thesis" }).click();
    await expect(page.getByRole("button", { name: /^Goal: Finish thesis/ })).toBeVisible();

    // Both items are in the goal; ticking one moves it to Done and updates the line.
    await page.goto("/goals");
    await hydrated(page);
    await expect(main(page).getByText("0 of 2 done")).toBeVisible();
    await main(page).getByRole("link", { name: "Finish thesis" }).click();
    await main(page).locator("label").filter({ has: page.getByRole("checkbox", { name: "Done: Draft chapter 2" }) }).click();
    const done = main(page).getByRole("region", { name: "Done items" });
    await expect(done.getByRole("button", { name: /^Draft chapter 2/ })).toBeVisible();
    await expect(main(page).getByText("1 of 2 done")).toBeVisible();
    expect(await axe(page)).toEqual([]);

    // Taking an item out leaves the item alone.
    await main(page).getByRole("button", { name: "Take out Renew passport" }).click();
    await expect(main(page).getByText("1 of 1 done").or(main(page).getByText("The one item is done"))).toBeVisible();

    // Complete, then archive, then restore: the links stay.
    await main(page).getByRole("button", { name: "Mark completed" }).click();
    await expect(main(page).getByRole("button", { name: "Open again" })).toBeVisible();
    await main(page).getByRole("button", { name: "Archive", exact: true }).click();
    await expect(main(page).getByRole("button", { name: "Restore", exact: true })).toBeVisible();
    await page.goto("/goals");
    await hydrated(page);
    await expect(main(page).getByRole("listitem").filter({ hasText: "Finish thesis" })).toHaveCount(0);
    await page.getByRole("region", { name: /^Archived/ }).getByText(/^Archived/).first().click();
    await page.getByRole("button", { name: "Restore Finish thesis" }).click();
    await expect(main(page).getByRole("listitem").filter({ hasText: "Finish thesis" }).getByText(/Completed/)).toBeVisible();
  });

  signedIn("a row's menu puts an item in a goal from the keyboard, with Undo, and offers nothing while there are no goals", async ({ page }) => {
    const passport = () => main(page).getByRole("button", { name: /^Renew passport/ });
    // No goals yet: the menu has no Add to goal.
    await page.goto("/inbox");
    await hydrated(page);
    await passport().click({ button: "right" });
    const menu = page.getByRole("menu", { name: "Actions for Renew passport" });
    await expect(menu.getByRole("menuitem", { name: "Duplicate" })).toBeVisible();
    await expect(menu.getByRole("menuitem", { name: "Add to goal…" })).toHaveCount(0);
    await page.keyboard.press("Escape");

    await page.goto("/goals");
    await hydrated(page);
    await main(page).getByRole("textbox", { name: "New goal" }).fill("Finish thesis");
    await main(page).getByRole("button", { name: "Add goal" }).click();
    await expect(main(page).getByRole("listitem").filter({ hasText: "Finish thesis" })).toBeVisible();

    await page.goto("/inbox");
    await hydrated(page);
    await passport().focus();
    await page.keyboard.press(".");
    await page.getByRole("menuitem", { name: "Add to goal…" }).focus();
    await page.keyboard.press("Enter");
    const goals = page.getByRole("menu", { name: "Goal for Renew passport" });
    await expect(goals.getByRole("menuitemradio")).toHaveText(["No goal", "Finish thesis"]);
    await expect(goals.getByRole("menuitemradio", { name: "No goal" })).toHaveAttribute("aria-checked", "true");
    await expect(goals.getByRole("menuitemradio", { name: "No goal" })).toBeFocused();
    expect(await axe(page)).toEqual([]);
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    await expect(page.getByRole("status").filter({ hasText: "Renew passport is part of Finish thesis now." })).toBeVisible();

    // Opened again, it shows the goal it is in.
    await passport().click({ button: "right" });
    await page.getByRole("menuitem", { name: "Add to goal…" }).click();
    await expect(goals.getByRole("menuitemradio", { name: "Finish thesis" })).toHaveAttribute("aria-checked", "true");
    await page.keyboard.press("Escape");

    // Undo takes it back out.
    await page.getByRole("button", { name: "Undo" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Renew passport is back as it was." })).toBeVisible();
    await page.goto("/goals");
    await hydrated(page);
    await expect(main(page).getByRole("listitem").filter({ hasText: "Finish thesis" }).getByText("Nothing linked yet")).toBeVisible();
  });

  signedIn("delete a goal from its page: it says the items stay, goes back to Goals, and Undo brings goal and links back", async ({ page }) => {
    await page.goto("/goals");
    await hydrated(page);
    await main(page).getByRole("textbox", { name: "New goal" }).fill("Finish thesis");
    await main(page).getByRole("button", { name: "Add goal" }).click();
    await main(page).getByRole("link", { name: "Finish thesis" }).click();
    await main(page).getByLabel("Next step").fill("Draft chapter 2");
    await main(page).getByRole("button", { name: "Add", exact: true }).click();
    await expect(main(page).getByText("0 of 1 done")).toBeVisible();

    // Asking first, with No focused so a stray Enter keeps it.
    await main(page).getByRole("button", { name: "Delete goal" }).click();
    const ask = main(page).getByRole("group", { name: /^Delete this goal\?/ });
    await expect(ask).toContainText("Its items stay in your lists; only the goal goes.");
    await expect(ask.getByRole("button", { name: "No" })).toBeFocused();
    expect(await axe(page)).toEqual([]);
    await page.keyboard.press("Escape");
    await expect(main(page).getByRole("button", { name: "Delete goal" })).toBeFocused();

    await main(page).getByRole("button", { name: "Delete goal" }).click();
    await main(page).getByRole("button", { name: "Yes" }).click();
    await expect(page).toHaveURL(/\/goals$/);
    await expect(page.getByRole("status").filter({ hasText: "Finish thesis is deleted. Its items stay in your lists." })).toBeVisible();
    await expect(main(page).getByRole("listitem").filter({ hasText: "Finish thesis" })).toHaveCount(0);

    // Undo: the goal is back with its link, so its progress reads as before.
    await page.getByRole("button", { name: "Undo" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Finish thesis is back." })).toBeVisible();
    const row = main(page).getByRole("listitem").filter({ hasText: "Finish thesis" });
    await expect(row.getByText("0 of 1 done")).toBeVisible();
  });

  signedIn("the Goals page and a goal fit a phone and read without exclamation or guilt", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 760 });
    await page.goto("/goals");
    await hydrated(page);
    await main(page).getByRole("textbox", { name: "New goal" }).fill("Run a 10k");
    await main(page).getByRole("button", { name: "Add goal" }).click();
    await expect(main(page).getByText("Nothing linked yet")).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
    expect(overflow).toBe(false);
    expect(await axe(page)).toEqual([]);
    const text = await main(page).innerText();
    expect(text).not.toMatch(/!|overdue|behind|streak|missed/i);
  });
});
