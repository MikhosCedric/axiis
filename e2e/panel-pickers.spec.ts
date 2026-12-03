import AxeBuilder from "@axe-core/playwright";
import { expect, type APIRequestContext, type Locator, type Page } from "@playwright/test";
import { pick, picker } from "./pick";
import { hydrated, SESSION_COOKIE, sessionSecret, signedIn } from "./session";

// The detail panel's pickers (src/components/picker.tsx) and the area colours, on the in-memory account
// `axiis-e2e-account=pickers` (src/lib/supabase/fake-account.ts): Work in Slate, Home in Ochre, Health with no colour;
// "Draft the budget" in Work at 10:00 on 20 May 2099, "Water the ferns" in Home that day at any time.

const DAY = "/day/2099-05-20";
const BUDGET = "e2e00000-0000-4000-8000-000000000021";
const ACCOUNT = "pickers";

const reset = (request: APIRequestContext) =>
  request.post("/dev/e2e-session", { headers: { cookie: `${SESSION_COOKIE}=${sessionSecret()}; axiis-e2e-account=${ACCOUNT}` } });

const details = (page: Page) => page.getByRole("complementary", { name: "Details" }).first();
const status = (page: Page, text: string) => details(page).getByRole("status").filter({ hasText: text });
const dotOf = (scope: Locator) => scope.locator("[data-area-color]");
const tile = (page: Page, title: string) => page.locator("[data-calendar-grid] [data-item]").filter({ hasText: title }).first();

async function openBudget(page: Page) {
  await page.goto(`${DAY}?item=${BUDGET}`);
  await hydrated(page);
  await expect(details(page).getByRole("textbox", { name: "Title" })).toHaveValue("Draft the budget");
}

async function axe(page: Page) {
  const { violations } = await new AxeBuilder({ page }).analyze();
  return violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(" ")}`);
}

signedIn.describe("panel pickers", () => {
  signedIn.describe.configure({ mode: "serial" });
  signedIn.use({ timezoneId: "UTC" });

  signedIn.beforeEach(async ({ context, request, baseURL }) => {
    expect((await reset(request)).status()).toBe(204);
    await context.addCookies([{ name: "axiis-e2e-account", value: ACCOUNT, url: baseURL }]);
  });

  signedIn("Type and Area are designed menus, picked with the mouse, with a check by the current choice", async ({ page }) => {
    await openBudget(page);
    const panel = details(page);
    await expect(panel.locator("select")).toHaveCount(0);

    const area = picker(panel, "Area");
    await expect(area).toHaveAccessibleName("Area: Work");
    await expect(area).toHaveAttribute("aria-haspopup", "menu");
    await area.click();
    const menu = panel.getByRole("menu", { name: "Area", exact: true });
    await expect(menu.getByRole("menuitemradio")).toHaveText(["No area", "Work", "Home", "Health"]);
    await expect(menu.getByRole("menuitemradio", { name: "Work" })).toHaveAttribute("aria-checked", "true");
    await expect(menu.getByRole("menuitemradio", { name: "Work" })).toBeFocused();
    await expect(menu.getByRole("menuitem")).toHaveText(["New area…", "Change colour", "Manage areas"]);
    // Each area shows its colour; one with none shows the dashed None ring.
    await expect(dotOf(menu.getByRole("menuitemradio", { name: "Home" }))).toHaveAttribute("data-area-color", "ochre");
    await expect(dotOf(menu.getByRole("menuitemradio", { name: "Health" }))).toHaveCount(0);
    await menu.getByRole("menuitemradio", { name: "Home" }).click();
    await expect(menu).toBeHidden();
    await expect(area).toHaveAccessibleName("Area: Home");
    await expect(area).toBeFocused();
    await expect(dotOf(area)).toHaveAttribute("data-area-color", "ochre");

    await pick(panel, "Type", "Event");
    await expect(picker(panel, "Type")).toHaveAttribute("data-value", "event");
    // The choice is saved: it reads back after a reload.
    await expect(async () => {
      await page.reload();
      await hydrated(page);
      await expect(picker(details(page), "Area")).toHaveAccessibleName("Area: Home", { timeout: 1000 });
    }).toPass();
    await expect(picker(details(page), "Type")).toHaveAccessibleName("Type: Event");
  });

  signedIn("the keyboard opens, walks, searches and picks, and Escape and Tab go back to the chip", async ({ page }) => {
    await openBudget(page);
    const panel = details(page);
    const area = picker(panel, "Area");
    const menu = panel.getByRole("menu", { name: "Area", exact: true });

    await area.focus();
    await page.keyboard.press("ArrowDown");
    await expect(menu.getByRole("menuitemradio", { name: "Work" })).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(menu.getByRole("menuitemradio", { name: "Home" })).toBeFocused();
    await page.keyboard.press("End");
    await expect(menu.getByRole("menuitem", { name: "Manage areas" })).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(menu.getByRole("menuitemradio", { name: "No area" })).toBeFocused();
    await page.keyboard.press("ArrowUp");
    await expect(menu.getByRole("menuitem", { name: "Manage areas" })).toBeFocused();
    await page.keyboard.press("Home");
    await expect(menu.getByRole("menuitemradio", { name: "No area" })).toBeFocused();
    // Typing: H goes to Home, then "he" stays on the first entry it matches, Health.
    await page.keyboard.press("h");
    await expect(menu.getByRole("menuitemradio", { name: "Home" })).toBeFocused();
    await page.keyboard.type("e");
    await expect(menu.getByRole("menuitemradio", { name: "Health" })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(menu).toBeHidden();
    await expect(area).toBeFocused();
    await expect(area).toHaveAccessibleName("Area: Work");

    await page.keyboard.press("Enter");
    await expect(menu.getByRole("menuitemradio", { name: "Work" })).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(menu).toBeHidden();
    await expect(area).toBeFocused();

    await page.keyboard.press("Space");
    await page.keyboard.press("ArrowUp");
    await expect(menu.getByRole("menuitemradio", { name: "No area" })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(menu).toBeHidden();
    await expect(area).toHaveAccessibleName("Area: No area");
    await expect(area).toBeFocused();
    // The details panel stays open: Escape in the menu belonged to the menu.
    await expect(panel).toBeVisible();
  });

  signedIn("a new area is made inline with the next free colour, the item goes in it, and its colour can change", async ({ page }) => {
    await openBudget(page);
    const panel = details(page);
    await pick(panel, "Area", "New area…");
    const form = panel.getByRole("dialog", { name: "New area" });
    const name = form.getByRole("textbox", { name: "New area" });
    await expect(name).toBeFocused();
    // Slate and Ochre are worn, so the first free colour, Clay, is offered.
    await expect(form.getByRole("radio", { name: "Clay" })).toBeChecked();
    await name.fill("Studio");
    await form.getByRole("radio", { name: "Indigo" }).check();
    await name.press("Enter");
    await expect(status(page, "Studio added, and this is in it.")).toBeVisible();
    const area = picker(panel, "Area");
    await expect(area).toHaveAccessibleName("Area: Studio");
    await expect(dotOf(area)).toHaveAttribute("data-area-color", "indigo");
    await expect(tile(page, "Draft the budget")).toHaveAttribute("style", /--tint: ?var\(--area-indigo\)/);

    await pick(panel, "Area", "Change colour");
    const palette = panel.getByRole("dialog", { name: "Change colour" });
    await expect(palette.getByRole("radio", { name: "Indigo" })).toBeFocused();
    await palette.getByRole("radio", { name: "Rose" }).check();
    await expect(status(page, "Studio is Rose now.")).toBeVisible();
    await palette.getByRole("button", { name: "Done" }).click();
    await expect(palette).toBeHidden();
    await expect(area).toBeFocused();
    await expect(dotOf(area)).toHaveAttribute("data-area-color", "rose");
    await expect(tile(page, "Draft the budget")).toHaveAttribute("style", /--tint: ?var\(--area-rose\)/);

    // Escape leaves the new-area form without adding anything.
    await pick(panel, "Area", "New area…");
    await panel.getByRole("textbox", { name: "New area" }).fill("Never");
    await page.keyboard.press("Escape");
    await expect(panel.getByRole("dialog", { name: "New area" })).toBeHidden();
    await expect(area).toBeFocused();
    await area.click();
    await expect(panel.getByRole("menuitemradio", { name: "Never" })).toHaveCount(0);
  });

  signedIn("the Day and the Week fill each block with its area's colour, and say the area in words", async ({ page }) => {
    for (const path of [DAY, "/week/2099-05-18"]) {
      await page.goto(path);
      await hydrated(page);
      const budget = tile(page, "Draft the budget");
      await expect(budget).toHaveAttribute("style", /--tint: ?var\(--area-slate\)/);
      await expect(budget.getByRole("button").first()).toHaveAccessibleName(/Work/);
      const ferns = tile(page, "Water the ferns");
      await expect(ferns).toHaveAttribute("style", /--tint: ?var\(--area-ochre\)/);
      // The fill is the colour, clearly apart from the plain sheet under it.
      const fill = await budget.evaluate((el) => getComputedStyle(el).backgroundColor);
      const sheet = await page.evaluate(() => {
        const probe = document.createElement("div");
        probe.style.background = "var(--sheet)";
        document.body.append(probe);
        const value = getComputedStyle(probe).backgroundColor;
        probe.remove();
        return value;
      });
      expect(fill).not.toBe(sheet);
    }
  });

  signedIn("capture shows the area's colour in its preview, and the new block wears it at once", async ({ page }) => {
    await page.goto(DAY);
    await hydrated(page);
    const field = page.getByLabel("Capture anything");
    await field.fill("Call the plumber 15:00 @home");
    await expect(dotOf(page.locator("#capture-preview"))).toHaveAttribute("data-area-color", "ochre");
    await field.press("Enter");
    await expect(field).toHaveValue("");
    await expect(tile(page, "Call the plumber")).toHaveAttribute("style", /--tint: ?var\(--area-ochre\)/);
  });

  for (const variant of [
    { name: "light", use: { colorScheme: "light" as const } },
    { name: "dark", use: { colorScheme: "dark" as const } },
    { name: "375px", use: { viewport: { width: 375, height: 812 }, hasTouch: true } },
  ]) {
    signedIn.describe(variant.name, () => {
      signedIn.use(variant.use);
      signedIn(`axe finds nothing serious with the Area menu and the new-area form open, ${variant.name}`, async ({ page }) => {
        await openBudget(page);
        const panel = details(page);
        await picker(panel, "Area").click();
        const menu = panel.getByRole("menu", { name: "Area", exact: true });
        await expect(menu).toBeVisible();
        const box = await menu.boundingBox();
        expect(box!.x).toBeGreaterThanOrEqual(0);
        expect(box!.x + box!.width).toBeLessThanOrEqual(page.viewportSize()!.width);
        expect(await axe(page)).toEqual([]);
        await menu.getByRole("menuitem", { name: "New area…" }).click();
        await expect(panel.getByRole("dialog", { name: "New area" })).toBeVisible();
        expect(await axe(page)).toEqual([]);
      });
    });
  }
});
