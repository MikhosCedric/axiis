import AxeBuilder from "@axe-core/playwright";
import { expect, type APIRequestContext, type Page } from "@playwright/test";
import { hydrated, SESSION_COOKIE, sessionSecret, signedIn } from "./session";

// The larger palette, tag colours, and colour as navigation, on an in-memory account of its own whose items sit in areas
// (`axiis-e2e-account=filters`, src/lib/supabase/fake-account.ts), so no other spec resets it mid-test: "Draft the budget" in Work at 10:00 on 20 May 2099,
// "Water the ferns" in Home that day at any time, "Sort the receipts" in Work with no day. The last two carry #errands.

const DAY = "/day/2099-05-20";
const WORK = "00000000-0000-4000-a000-000000000001";
const HOME = "00000000-0000-4000-a000-000000000002";

const reset = (request: APIRequestContext) =>
  request.post("/dev/e2e-session", { headers: { cookie: `${SESSION_COOKIE}=${sessionSecret()}; axiis-e2e-account=filters` } });

// A colour save refreshes the page, and for a moment the refresh leaves it without a title; axe reads that as a fault.
async function axe(page: Page) {
  await expect(page).toHaveTitle(/./);
  const { violations } = await new AxeBuilder({ page }).analyze();
  return violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(" ")}`);
}

const rail = (page: Page) => page.getByRole("navigation", { name: "Primary" }).first();
const areaTick = (page: Page, name: string) => rail(page).getByRole("region", { name: "Areas" }).getByRole("checkbox", { name: new RegExp(`^${name}`) });
const areaRow = (page: Page, name: string) => rail(page).getByRole("region", { name: "Areas" }).locator("label").filter({ hasText: name });
const ferns = (page: Page) => page.getByRole("button", { name: /^Water the ferns/ });
const chips = (page: Page) => page.getByRole("group", { name: "Filter" });
// The grid has no lane per area: an area is on the day when one of its items has a block there (the seed's Work item
// is "Draft the budget", its Home item "Water the ferns").
const TITLE_OF: Record<string, string> = { Work: "Draft the budget", Home: "Water the ferns" };
const staffLabel = (page: Page, area: string) => page.locator("[data-calendar-grid] [data-item]").filter({ hasText: TITLE_OF[area] });

/** Opens the tag's picker, once the page answers clicks. */
async function openTagPicker(page: Page, tag: string) {
  const group = page.getByRole("group", { name: `Colour for #${tag}` });
  await hydrated(page);
  await page.getByRole("button", { name: new RegExp(`^Colour for #${tag}: `) }).click();
  await expect(group).toBeVisible();
  return group;
}

// One account for the whole file, so its tests run one at a time: each starts by resetting it.
signedIn.describe.configure({ mode: "serial" });

signedIn.describe("colours and filters", () => {
  signedIn.describe.configure({ mode: "serial" });
  signedIn.use({ timezoneId: "UTC", viewport: { width: 1440, height: 900 } });

  signedIn.beforeEach(async ({ context, request, baseURL }) => {
    expect((await reset(request)).status()).toBe(204);
    await context.addCookies([{ name: "axiis-e2e-account", value: "filters", url: baseURL }]);
  });

  signedIn("an address with an area narrows the day, and the steps and the side panel's day, week and month keep it", async ({ page }) => {
    await page.goto(DAY);
    await expect(chips(page)).toHaveCount(0);
    await page.goto(`${DAY}?area=${WORK}`);
    await expect(chips(page)).toContainText(/Showing only *Work/);
    await expect(staffLabel(page, "Work")).toBeVisible();
    await expect(staffLabel(page, "Home")).toHaveCount(0);
    await expect(page.getByText("Water the ferns")).toHaveCount(0);
    await expect(page.locator("[data-glance]")).toContainText("done in Work");

    await page.getByRole("navigation", { name: "Day" }).getByRole("link", { name: /Next day/ }).click();
    await expect(page).toHaveURL(new RegExp(`/day/2099-05-21\\?area=${WORK}$`));
    await expect(chips(page)).toContainText("Work");

    await rail(page).getByRole("link", { name: "Week", exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/week/2099-05-18\\?area=${WORK}$`));
    await page.getByRole("navigation", { name: "Week" }).getByRole("link", { name: /Previous week/ }).click();
    await page.getByRole("navigation", { name: "Week" }).getByRole("link", { name: /Next week/ }).click();
    await expect(page).toHaveURL(new RegExp(`/week/2099-05-18\\?area=${WORK}$`));
    await expect(page.getByRole("button", { name: /^Draft the budget/ })).toBeVisible();
    await expect(page.getByRole("button", { name: /^Water the ferns/ })).toHaveCount(0);
    await expect(page.locator(".page-summary").first()).toContainText("open in Work");

    // A place in the rail keeps the filter where the place can show it.
    for (const place of ["Inbox", "Due", "Lists", "Month"]) {
      await rail(page).getByRole("link", { name: place, exact: true }).click();
      await expect(page).toHaveURL(new RegExp(`area=${WORK}`));
      await expect(chips(page)).toContainText("Work");
    }
    await rail(page).getByRole("link", { name: "Inbox", exact: true }).click();
    await expect(page.getByText("Sort the receipts")).toBeVisible();
    await expect(page.locator(".page-summary")).toContainText("In Work:");
  });

  signedIn("unticking an area in the side panel hides it in every view on this device, and an address that names it still shows it", async ({ page }) => {
    await page.goto(DAY);
    await hydrated(page);
    await expect(areaTick(page, "Work")).toBeChecked();
    await expect(ferns(page)).toBeVisible();

    await areaRow(page, "Home").click();
    await expect(areaTick(page, "Home")).not.toBeChecked();
    await expect(ferns(page)).toHaveCount(0);
    await expect(staffLabel(page, "Home")).toHaveCount(0);
    await expect(staffLabel(page, "Work")).toBeVisible();
    // No chip and no address change: this is a display choice, not a filter in the address.
    await expect(chips(page)).toHaveCount(0);
    await expect(page).toHaveURL(new RegExp(`${DAY}$`));

    // Kept on a reload and on the other views.
    await page.goto("/week/2099-05-18");
    await expect(areaTick(page, "Home")).not.toBeChecked();
    await expect(page.getByRole("button", { name: /^Draft the budget/ })).toBeVisible();
    await expect(page.getByRole("button", { name: /^Water the ferns/ })).toHaveCount(0);
    await page.goto("/month/2099-05");
    await expect(page.getByRole("grid", { name: "May 2099" }).getByText("Water the ferns")).toHaveCount(0);

    // A link that names the hidden area still shows it, alone.
    await page.goto(`${DAY}?area=${HOME}`);
    await expect(ferns(page)).toBeVisible();
    await expect(chips(page)).toContainText("Home");

    await page.goto(DAY);
    await hydrated(page);
    await areaRow(page, "Home").click();
    await expect(areaTick(page, "Home")).toBeChecked();
    await expect(ferns(page)).toBeVisible();
    expect(await axe(page)).toEqual([]);
  });

  signedIn("a page says nothing about hidden areas, and the side panel's tick brings them back", async ({ page }) => {
    await page.goto(DAY);
    await hydrated(page);
    await areaRow(page, "Home").click();
    await expect(ferns(page)).toHaveCount(0);
    for (const path of ["/week/2099-05-18", "/month/2099-05", "/inbox", "/due", DAY]) {
      await page.goto(path);
      await expect(areaTick(page, "Home")).not.toBeChecked();
      await expect(page.getByText(/areas? hidden/)).toHaveCount(0);
    }
    await hydrated(page);
    await areaRow(page, "Home").click();
    await expect(ferns(page)).toBeVisible();
  });

  signedIn("an area's menu recolours it at once, by mouse, right-click and keyboard", async ({ page }) => {
    await page.goto("/week/2099-05-18");
    await hydrated(page);
    const areas = rail(page).getByRole("region", { name: "Areas" });
    const swatch = areaRow(page, "Work").locator("[data-area-color], span[aria-hidden]").first();
    const block = page.locator("[data-calendar-grid] [data-item]").filter({ hasText: "Draft the budget" });
    const tint = () => block.evaluate((el) => (el as HTMLElement).style.getPropertyValue("--tint"));

    await areaRow(page, "Work").hover();
    await areas.getByRole("button", { name: "More for Work" }).click();
    const menu = page.getByRole("dialog", { name: "Options for Work" });
    await menu.locator("label[title='Plum']").click();
    await expect(menu.getByRole("status")).toHaveText("Work is Plum now.");
    await expect(swatch).toHaveAttribute("data-area-color", "plum");
    await expect.poll(tint).toBe("var(--area-plum)");
    expect(await axe(page)).toEqual([]);
    await page.keyboard.press("Escape");
    await expect(menu).toHaveCount(0);
    await expect(areas.getByRole("button", { name: "More for Work" })).toBeFocused();

    // From the keyboard: Enter opens it on the chosen swatch, and an arrow picks the next.
    await page.keyboard.press("Enter");
    await expect(menu.getByRole("radio", { name: "Plum" })).toBeFocused();
    await page.keyboard.press("ArrowRight");
    await expect.poll(tint).not.toBe("var(--area-plum)");
    await page.keyboard.press("Escape");

    await areaRow(page, "Home").click({ button: "right" });
    await expect(page.getByRole("dialog", { name: "Options for Home" })).toBeVisible();
  });

  signedIn("an area's menu opened again the moment it closes starts afresh, on the chosen swatch", async ({ page }) => {
    await page.goto("/week/2099-05-18");
    await hydrated(page);
    await areaRow(page, "Work").hover();
    await rail(page).getByRole("button", { name: "More for Work" }).click();
    const menu = page.getByRole("dialog", { name: "Options for Work" });
    await menu.locator("label[title='Plum']").click();
    await expect(menu.getByRole("status")).toHaveText("Work is Plum now.");
    // The browser hides the layer at once and tells the page a moment later. Opened again in between, as a quick
    // Escape then Enter can.
    await menu.evaluate((el) => {
      const layer = el.closest<HTMLElement>("[popover]")!;
      layer.hidePopover();
      document.querySelector<HTMLElement>("[aria-label='More for Work']")!.click();
    });
    await expect(menu.getByRole("radio", { name: "Plum" })).toBeFocused();
    await expect(menu.getByRole("status")).toHaveText("");
  });

  signedIn("an area's menu renames it in its row and shows only it", async ({ page }) => {
    await page.goto(DAY);
    await hydrated(page);
    const areas = rail(page).getByRole("region", { name: "Areas" });
    await areas.getByRole("button", { name: "More for Work" }).focus();
    await page.keyboard.press("Enter");
    await page.getByRole("dialog", { name: "Options for Work" }).getByRole("button", { name: "Show only this" }).click();
    await expect(areaTick(page, "Home")).not.toBeChecked();
    await expect(ferns(page)).toHaveCount(0);
    await areas.getByRole("button", { name: "More for Work" }).click();
    await page.getByRole("dialog", { name: "Options for Work" }).getByRole("button", { name: "Show all areas" }).click();
    await expect(areaTick(page, "Home")).toBeChecked();

    await areas.getByRole("button", { name: "More for Work" }).click();
    await page.getByRole("dialog", { name: "Options for Work" }).getByRole("button", { name: "Rename" }).click();
    const field = areas.getByRole("textbox", { name: "New name for Work" });
    await field.fill("Studio");
    await field.press("Enter");
    await expect(areaTick(page, "Studio")).toBeVisible();
    await expect(areas.getByRole("button", { name: "More for Studio" })).toBeFocused();
  });

  signedIn("a Month mark's popup moves it to another day and gives it another area", async ({ page }) => {
    await page.goto("/month/2099-05");
    await hydrated(page);
    await page.locator('[role="grid"][data-hydrated]').waitFor();
    const on = (day: RegExp) => page.getByRole("gridcell", { name: day }).getByRole("button", { name: /^10:00, Draft the budget/ });
    await on(/^Wednesday 20 May/).click();
    const peek = page.getByRole("dialog", { name: "Draft the budget" });
    await expect(peek.locator("[data-peek-when]")).toContainText("Wednesday 20 May, 10:00");
    const date = peek.getByLabel("Date", { exact: true });
    await date.fill("2099-05-21");
    await date.press("Enter");
    await expect(on(/^Thursday 21 May/)).toBeVisible();
    await expect(peek.locator("[data-peek-when]")).toContainText("Thursday 21 May");
    await peek.getByRole("button", { name: "Area: Work" }).click();
    await page.getByRole("menuitem", { name: "New area…" }).click();
    const form = page.getByRole("dialog", { name: "New area" });
    await form.getByRole("textbox").fill("Studio");
    await form.getByRole("button", { name: "Add area" }).click();
    await expect(peek.getByRole("button", { name: "Area: Studio" })).toBeVisible();
    expect(await axe(page)).toEqual([]);
  });

  signedIn("[ ] T and the span keys work with a block of the grid focused", async ({ page }) => {
    await page.goto("/week/2099-05-18");
    await hydrated(page);
    const block = () => page.getByRole("button", { name: /^Draft the budget/ });
    const weekTitle = (name: string) => expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
    await block().focus();
    await page.keyboard.press("]");
    await expect(page).toHaveURL("/week/2099-05-25");
    await weekTitle("25 to 31 May");
    await page.keyboard.press("[");
    await expect(page).toHaveURL("/week/2099-05-18");
    await weekTitle("18 to 24 May");
    await block().focus();
    await page.keyboard.press("m");
    await expect(page).toHaveURL("/month/2099-05");

    await page.goto("/week/2099-05-18");
    await hydrated(page);
    await block().focus();
    await page.keyboard.press("t");
    await expect(page).toHaveURL("/week");
    await page.goto("/day/2099-05-20");
    await hydrated(page);
    await page.getByRole("button", { name: /^Draft the budget/ }).focus();
    await page.keyboard.press("w");
    await expect(page).toHaveURL("/week/2099-05-18");
  });

  signedIn("D on a focused item is that item's key, and switches to the day only when no item has it", async ({ page }) => {
    await page.goto("/week/2099-05-18");
    await hydrated(page);
    const item = page.getByRole("button", { name: /^Draft the budget/ });
    await item.focus();
    await page.keyboard.press("d");
    await expect(page.getByRole("button", { name: /^Draft the budget.*done/i })).toBeVisible();
    await expect(page).toHaveURL("/week/2099-05-18");
    await page.getByRole("heading", { level: 1 }).getByRole("button").focus();
    await page.keyboard.press("d");
    await expect(page).toHaveURL("/day/2099-05-18");
  });

  signedIn("the chip widens back to every area, and an unknown area is ignored", async ({ page }) => {
    await page.goto(`/week/2099-05-18?area=${WORK}`);
    await page.getByRole("link", { name: "Stop showing only Work" }).click();
    await expect(page).toHaveURL(/\/week\/2099-05-18$/);
    await expect(chips(page)).toHaveCount(0);
    await expect(page.getByRole("button", { name: /^Water the ferns/ })).toBeVisible();

    await page.goto(`${DAY}?area=${HOME}`);
    await expect(staffLabel(page, "Work")).toHaveCount(0);
    await page.getByRole("link", { name: "Stop showing only Home" }).click();
    await expect(page).toHaveURL(new RegExp(`${DAY}$`));
    await expect(staffLabel(page, "Work")).toBeVisible();

    for (const odd of ["00000000-0000-4000-a000-000000000999", "not-an-id", ""]) {
      await page.goto(`${DAY}?area=${odd}`);
      await expect(chips(page)).toHaveCount(0);
      await expect(staffLabel(page, "Home")).toBeVisible();
      await expect(staffLabel(page, "Work")).toBeVisible();
    }
  });

  signedIn("a tag narrows the day and the Inbox, and A then a digit or the palette choose an area", async ({ page }) => {
    await page.goto(`${DAY}?tag=errands`);
    await expect(chips(page)).toContainText("#errands");
    await expect(page.getByRole("button", { name: /^Water the ferns/ })).toBeVisible();
    await expect(page.locator(`[data-item="e2e00000-0000-4000-8000-000000000021"]`)).toHaveCount(0);
    await page.getByRole("link", { name: "Stop showing only #errands" }).click();
    await expect(page).toHaveURL(new RegExp(`${DAY}$`));

    await hydrated(page);
    await page.locator("body").press("a");
    await page.locator("body").press("2");
    await expect(page).toHaveURL(new RegExp(`${DAY}\\?area=${HOME}$`));
    await page.locator("body").press("a");
    await page.locator("body").press("0");
    await expect(page).toHaveURL(new RegExp(`${DAY}$`));

    await page.keyboard.press("Control+k");
    const palette = page.getByRole("dialog", { name: "Search and commands" });
    await palette.getByRole("combobox").fill("show only work");
    await expect(palette.getByRole("option", { name: /Show only Work/ })).toBeVisible();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(new RegExp(`${DAY}\\?area=${WORK}$`));
  });

  signedIn("G then a letter and the palette's places keep the filter, as the side panel's links do", async ({ page }) => {
    await page.goto(`${DAY}?tag=errands`);
    await hydrated(page);
    await page.locator("body").press("g");
    await page.locator("body").press("i");
    await expect(page).toHaveURL(/\/inbox\?tag=errands$/);
    await expect(chips(page)).toContainText("#errands");
    await hydrated(page);
    await page.locator("body").press("g");
    await page.locator("body").press("m");
    await expect(page).toHaveURL(/\/month\?tag=errands$/);
    // A place no filter narrows is reached without it.
    await page.locator("body").press("g");
    await page.locator("body").press("s");
    await expect(page).toHaveURL(/\/search$/);

    await page.goto(`/inbox?area=${WORK}`);
    await hydrated(page);
    await page.keyboard.press("Control+k");
    const palette = page.getByRole("dialog", { name: "Search and commands" });
    await palette.getByRole("combobox").fill("Month");
    await expect(palette.getByRole("option", { name: /^Month/ }).first()).toBeVisible();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(new RegExp(`/month\\?area=${WORK}$`));
  });

  signedIn("a tag's colour is picked in Settings, kept, and shown beside the tag", async ({ page }) => {
    await page.goto("/settings");
    const tags = page.getByRole("region", { name: "Tags" });
    await expect(tags.getByRole("button", { name: "Colour for #errands: None" })).toBeVisible();
    const group = await openTagPicker(page, "errands");
    await expect(group.getByRole("radio")).toHaveCount(13);
    await group.getByRole("radio", { name: "Indigo" }).check();
    await expect(tags.getByRole("button", { name: "Colour for #errands: Indigo" })).toBeVisible();
    await page.reload();
    await expect(page.getByRole("region", { name: "Tags" }).getByRole("button", { name: "Colour for #errands: Indigo" })).toBeVisible();

    await page.goto("/inbox");
    await expect(page.locator("main [data-area-color='indigo']").first()).toBeVisible();
    await page.goto("/tags/errands");
    await expect(page.getByRole("heading", { level: 1 }).locator("[data-area-color]")).toHaveAttribute("data-area-color", "indigo");
    await page.goto("/tags");
    await expect(page.getByRole("button", { name: "Colour for #errands: Indigo" })).toBeVisible();
  });

  signedIn("a tag is renamed and deleted from its own page, and the list has the same controls", async ({ page }) => {
    await page.goto("/tags/errands");
    await hydrated(page);
    const name = page.getByRole("textbox", { name: "Rename #errands" });
    await name.fill("chores");
    await name.press("Enter");
    await expect(page).toHaveURL(/\/tags\/chores$/);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("chores");

    await page.getByRole("link", { name: "All tags" }).click();
    await expect(page.getByRole("textbox", { name: "Rename #chores" })).toBeVisible();

    await page.goto("/tags/chores");
    await hydrated(page);
    await page.getByRole("button", { name: "Delete #chores" }).click();
    await page.getByRole("group", { name: /^Delete #chores\? It comes off \d+ open items?\. The items stay\.$/ }).getByRole("button", { name: "Yes" }).click();
    await expect(page).toHaveURL(/\/tags$/);
    await expect(page.getByRole("textbox", { name: "Rename #chores" })).toHaveCount(0);
  });

  signedIn("Settings suggests colours once, until Not now", async ({ page }) => {
    await page.goto("/settings");
    const hint = page.locator("[data-color-hint]");
    await expect(hint).toContainText("Give your areas a colour");
    await hydrated(page);
    await hint.getByRole("button", { name: "Not now" }).click();
    await expect(hint).toHaveCount(0);
    await page.reload();
    await expect(page.locator("[data-color-hint]")).toHaveCount(0);
  });

  for (const scheme of ["light", "dark"] as const) {
    signedIn(`a filtered day, the Settings pickers and the Guide's colour key pass axe in ${scheme}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await page.goto(`${DAY}?area=${WORK}`);
      await expect(chips(page)).toBeVisible();
      expect(await axe(page)).toEqual([]);
      await page.goto("/settings");
      await openTagPicker(page, "errands");
      expect(await axe(page)).toEqual([]);
      await page.keyboard.press("?");
      await expect(page.getByRole("list", { name: "What the colours mean" })).toBeVisible();
      expect(await axe(page)).toEqual([]);
    });
  }
});

signedIn.describe("colours and filters on a phone", () => {
  signedIn.use({ timezoneId: "UTC", viewport: { width: 375, height: 812 } });

  signedIn.beforeEach(async ({ context, request, baseURL }) => {
    expect((await reset(request)).status()).toBe(204);
    await context.addCookies([{ name: "axiis-e2e-account", value: "filters", url: baseURL }]);
  });

  for (const scheme of ["light", "dark"] as const) {
    signedIn(`an area's menu in the More sheet is a thumb tall and passes axe in ${scheme}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await page.goto(DAY);
      await hydrated(page);
      await page.getByRole("button", { name: "More", exact: true }).click();
      const sheet = page.getByRole("dialog", { name: "More" });
      const more = sheet.getByRole("button", { name: "More for Work" });
      await expect(more).toHaveCSS("opacity", "1");
      expect((await more.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      await more.click();
      const menu = page.getByRole("dialog", { name: "Options for Work" });
      await expect(menu).toBeVisible();
      await page.waitForTimeout(300);
      expect(await axe(page)).toEqual([]);
      await page.keyboard.press("Escape");
      await expect(menu).toHaveCount(0);
      await expect(sheet).toBeVisible();
    });
  }

  signedIn("More holds the areas as ticks a thumb tall, and unticking one hides it", async ({ page }) => {
    await page.goto(DAY);
    const sheet = page.getByRole("dialog", { name: "More" });
    await hydrated(page);
    await page.getByRole("button", { name: "More", exact: true }).click();
    await expect(sheet).toBeVisible();
    const home = sheet.locator("label").filter({ hasText: "Home" });
    await expect(home).toBeVisible();
    expect((await home.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    expect(await axe(page)).toEqual([]);
    await home.click();
    await expect(sheet.getByRole("checkbox", { name: /^Home/ })).not.toBeChecked();
    await page.keyboard.press("Escape");
    await expect(ferns(page)).toHaveCount(0);
    await expect(staffLabel(page, "Work")).toBeVisible();
    const width = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(width).toBeLessThanOrEqual(375);
  });
});
