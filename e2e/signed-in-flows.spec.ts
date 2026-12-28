import AxeBuilder from "@axe-core/playwright";
import { expect, type APIRequestContext, type Locator, type Page } from "@playwright/test";
import { hydrated, pinClock, SESSION_COOKIE, sessionSecret, signedIn } from "./session";

// The real signed-in routes, end to end, on an in-memory account kept for this file (`axiis-e2e-account=flows`):
// a fixed week far from any real today (Monday 11 to Sunday 17 March 2030, in UTC), so nothing below depends on
// the date or the hour the tests run at. Each test starts from fresh fixtures and checks its change survives a reload.

const ACCOUNT = "flows";
const id = (n: number) => `e2e00000-0000-4000-8000-${String(300 + n).padStart(12, "0")}`;
const PACK = id(4);
const NOTE = id(5);
const WED = "2030-03-13";
const TUE = "2030-03-12";
const THU = "2030-03-14";

const reset = (request: APIRequestContext) =>
  request.post("/dev/e2e-session", { headers: { cookie: `${SESSION_COOKIE}=${sessionSecret()}; axiis-e2e-account=${ACCOUNT}` } });

async function axe(page: Page) {
  const { violations } = await new AxeBuilder({ page }).analyze();
  return violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(" ")}`);
}

const grid = (page: Page) => page.locator("[data-calendar-grid]");
const block = (page: Page, name: RegExp) => grid(page).getByRole("button", { name });
const details = (page: Page) => page.getByRole("complementary", { name: "Details" });

/** Reloads until the page shows what was saved: a save is sent after the change shows, so the first reload can beat it. */
async function afterReload(page: Page, expectation: () => Promise<void>) {
  await expect(async () => {
    await page.reload();
    await hydrated(page);
    await expectation();
  }).toPass({ timeout: 10_000 });
}

/** Opens a calendar page and waits until positions on it hold still. */
async function openGrid(page: Page, url: string) {
  await page.goto(url);
  await expect(grid(page)).toBeVisible();
  await hydrated(page);
  await page.evaluate(() => document.fonts.ready);
}

/** A point in a day's column at a time of day, measured off the grid. */
async function at(page: Page, day: string, minutes: number) {
  const box = await page.locator(`[data-day-col="${day}"]`).boundingBox();
  if (!box) throw new Error(`no column for ${day}`);
  const s = await grid(page).evaluate((el) => ({ from: Number((el as HTMLElement).dataset.from), hour: parseFloat(getComputedStyle(el).getPropertyValue("--hour")) }));
  return { x: box.x + box.width / 2, y: box.y + ((minutes - s.from) * s.hour) / 60 };
}

async function middle(locator: Locator) {
  const box = await locator.boundingBox();
  if (!box) throw new Error("not on screen");
  return { x: box.x + box.width / 2, y: box.y + Math.min(box.height / 2, 8) };
}

async function drag(page: Page, from: { x: number; y: number }, to: { x: number; y: number }) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 12 });
  await page.mouse.up();
}

signedIn.describe("signed-in flows", () => {
  signedIn.describe.configure({ mode: "serial" });
  // Tall enough that 07:00 to 20:00 is on screen without scrolling the grid.
  signedIn.use({ timezoneId: "UTC", viewport: { width: 1280, height: 1100 } });

  signedIn.beforeEach(async ({ context, request, baseURL }) => {
    expect((await reset(request)).status()).toBe(204);
    await context.addCookies([{ name: "axiis-e2e-account", value: ACCOUNT, url: baseURL }]);
    await pinClock(context, "09:00", baseURL!);
  });

  signedIn.describe("the Day calendar", () => {
    signedIn("a block dragged an hour later is still there after a reload", async ({ page }) => {
      await openGrid(page, `/day/${WED}`);
      const review = block(page, /^Review the draft 10:00 to 11:00, Wednesday 13 March/);
      const from = await middle(review);
      const to = await at(page, WED, 11 * 60);
      await drag(page, from, { x: from.x, y: to.y + (from.y - (await at(page, WED, 10 * 60)).y) });
      const moved = block(page, /^Review the draft 11:00 to 12:00, Wednesday 13 March/);
      await expect(moved).toBeVisible();
      await afterReload(page, () => expect(moved).toBeVisible({ timeout: 2000 }));
      await expect(review).toHaveCount(0);
    });

    signedIn("an Inbox item dragged onto the grid gets that day and time, and keeps them after a reload", async ({ page }) => {
      await openGrid(page, `/day/${WED}`);
      const chip = page.getByRole("region", { name: "Inbox" }).getByRole("button", { name: /^Pack for the trip, in the Inbox/ });
      await drag(page, await middle(chip), await at(page, WED, 15 * 60 + 5));
      const placed = block(page, /^Pack for the trip 15:00\b.*Wednesday 13 March/);
      await expect(placed).toBeVisible();
      await afterReload(page, () => expect(placed).toBeVisible({ timeout: 2000 }));
      await expect(page.getByRole("region", { name: "Inbox" }).getByRole("button", { name: /^Pack for the trip/ })).toHaveCount(0);
    });

    signedIn("keyboard only: Alt Down moves a block a quarter hour and Shift Down lengthens it, kept after a reload", async ({ page }) => {
      await openGrid(page, `/day/${WED}`);
      // Saves go one at a time, so the second is only sent once the first is answered: a reload before that drops it for good.
      let saves = 0;
      page.on("requestfinished", (r) => {
        if (r.method() === "POST") saves += 1;
      });
      await block(page, /^Review the draft 10:00 to 11:00/).focus();
      await page.keyboard.press("Alt+ArrowDown");
      await expect(block(page, /^Review the draft 10:15 to 11:15/)).toBeFocused();
      await page.keyboard.press("Shift+ArrowDown");
      const moved = block(page, /^Review the draft 10:15 to 11:30, Wednesday 13 March/);
      await expect(moved).toBeFocused();
      await expect.poll(() => saves).toBe(2);
      await afterReload(page, () => expect(moved).toBeVisible({ timeout: 2000 }));
    });
  });

  signedIn("closing or reloading the page asks first while a move is still being saved, and not once it has", async ({ page }) => {
    const asked: string[] = [];
    page.on("dialog", (d) => {
      asked.push(d.type());
      void d.dismiss();
    });
    let release = () => {};
    const held = new Promise<void>((done) => (release = done));
    await openGrid(page, `/day/${WED}`);
    await page.route("**/day/**", async (route) => {
      if (route.request().method() === "POST") await held;
      await route.continue();
    });
    await block(page, /^Review the draft 10:00 to 11:00/).focus();
    await page.keyboard.press("Alt+ArrowDown");
    await expect(block(page, /^Review the draft 10:15 to 11:15/)).toBeFocused();
    await page.keyboard.press("Shift+ArrowDown");
    const moved = block(page, /^Review the draft 10:15 to 11:30, Wednesday 13 March/);
    await expect(moved).toBeFocused();

    // Staying keeps the page as it is, and both saves go out.
    let saves = 0;
    page.on("requestfinished", (r) => {
      if (r.method() === "POST") saves += 1;
    });
    await page.evaluate(() => window.setTimeout(() => window.location.reload(), 0));
    await expect.poll(() => asked).toEqual(["beforeunload"]);
    release();
    await expect.poll(() => saves).toBe(2);
    await expect(moved).toBeVisible();

    // Saved: a reload goes ahead with no question, and shows the move. The answer reaches the page a moment after the
    // request ends, so wait until the page would let go.
    await expect
      .poll(() => page.evaluate(() => window.dispatchEvent(new Event("beforeunload", { cancelable: true }))))
      .toBe(true);
    await page.reload();
    await hydrated(page);
    await expect(moved).toBeVisible();
    expect(asked).toEqual(["beforeunload"]);
  });

  signedIn.describe("the Week calendar", () => {
    signedIn("a block dragged to another day and hour is still there after a reload", async ({ page }) => {
      await openGrid(page, `/week/${WED}`);
      const call = block(page, /^Call the bank 14:00\b.*Tuesday 12 March/);
      const from = await middle(call);
      const offset = from.y - (await at(page, TUE, 14 * 60)).y;
      const to = await at(page, THU, 15 * 60);
      await drag(page, from, { x: to.x, y: to.y + offset });
      const moved = block(page, /^Call the bank 15:00\b.*Thursday 14 March/);
      await expect(moved).toBeVisible();
      await afterReload(page, () => expect(moved).toBeVisible({ timeout: 2000 }));
      await expect(call).toHaveCount(0);
    });

    signedIn("keyboard only: Alt Right moves a block a day, kept after a reload", async ({ page }) => {
      await openGrid(page, `/week/${WED}`);
      await block(page, /^Water the roses 09:00\b.*Thursday 14 March/).focus();
      await page.keyboard.press("Alt+ArrowRight");
      const moved = block(page, /^Water the roses 09:00\b.*Friday 15 March/);
      await expect(moved).toBeFocused();
      await afterReload(page, () => expect(moved).toBeVisible({ timeout: 2000 }));
    });
  });

  signedIn("the detail panel, keyboard only: rename, plan, due, subtasks, then Escape; all of it kept", async ({ page }) => {
    await page.goto("/inbox");
    await hydrated(page);
    const row = page.getByRole("region", { name: "Items with no day" }).getByRole("button", { name: /^Pack for the trip/ });
    await row.focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(new RegExp(`item=${PACK}`));
    const panel = details(page);

    const title = panel.getByRole("textbox", { name: "Title" });
    await expect(title).toHaveValue("Pack for the trip");
    await title.focus();
    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.type("Pack for Lisbon");
    await page.keyboard.press("Enter");
    await expect(title).toHaveValue("Pack for Lisbon");

    // Plan it for a day in the fixed week, from the date field.
    await panel.getByRole("button", { name: /^Planned for/ }).focus();
    await page.keyboard.press("Enter");
    const another = panel.getByLabel("Another day");
    await another.focus();
    await another.fill(THU);
    await panel.getByRole("button", { name: "Plan", exact: true }).focus();
    await page.keyboard.press("Enter");
    await expect(panel.getByRole("status").filter({ hasText: /^Planned for Thursday 14 March/ })).toBeVisible();

    await panel.getByRole("button", { name: "Add due date" }).focus();
    await page.keyboard.press("Enter");
    const due = panel.getByLabel("Due by", { exact: true });
    await expect(due).toBeFocused();
    await due.fill("2030-03-15");
    await page.keyboard.press("Enter");
    await expect(panel.getByRole("status").filter({ hasText: /^Due Friday 15 March/ })).toBeVisible();

    const add = panel.getByRole("textbox", { name: "Add a subtask" });
    await add.focus();
    for (const line of ["Passport", "Charger"]) {
      await page.keyboard.type(line);
      await page.keyboard.press("Enter");
      await expect(panel.getByRole("textbox", { name: `Subtask: ${line}` })).toBeVisible();
    }
    const tick = panel.getByRole("region", { name: "Subtasks" }).getByRole("checkbox", { name: /Passport/ });
    await tick.focus();
    await page.keyboard.press("Space");
    await expect(tick).toBeChecked();

    // A state the axe suites do not reach: the real panel with a due date and subtasks, one of them done.
    expect(await axe(page)).toEqual([]);

    // Escape from a control in the panel (not a text field) closes it and hands focus back to where it was opened.
    await tick.focus();
    await page.keyboard.press("Escape");
    await expect(panel).toHaveCount(0);
    await expect(page).not.toHaveURL(/item=/);

    // Planned for Thursday, it has left the Inbox; its day shows everything that was set.
    await expect(page.getByRole("main").getByText("Pack for Lisbon")).toHaveCount(0);
    await page.goto(`/day/${THU}?item=${PACK}`);
    await hydrated(page);
    await expect(details(page).getByRole("textbox", { name: "Title" })).toHaveValue("Pack for Lisbon");
    await expect(details(page).getByRole("button", { name: /^Planned for/ })).toContainText("14 Mar");
    await expect(details(page).getByLabel("Due by", { exact: true })).toHaveValue("2030-03-15");
    const subtasks = details(page).getByRole("region", { name: "Subtasks" });
    await expect(subtasks.getByRole("checkbox", { name: /Passport/ })).toBeChecked();
    await expect(subtasks.getByRole("checkbox", { name: /Charger/ })).not.toBeChecked();
  });

  signedIn("a note's typed words autosave, and are there after leaving through the nav rail and coming back", async ({ page }) => {
    await page.goto(`/notes/${NOTE}`);
    await hydrated(page);
    const editor = page.getByRole("textbox", { name: "Trip ideas" });
    await editor.click();
    await page.keyboard.press("ControlOrMeta+End");
    await page.keyboard.press("Enter");
    await page.keyboard.type("Book the train to Sintra.");
    await expect(page.getByRole("status").filter({ hasText: "Saved" })).toBeVisible();
    expect(await axe(page)).toEqual([]);

    await page.getByRole("navigation", { name: "Primary" }).getByRole("link", { name: "Inbox", exact: true }).click();
    await expect(page).toHaveURL(/\/inbox$/);
    await page.goto(`/notes/${NOTE}`);
    await hydrated(page);
    await expect(page.getByRole("textbox", { name: "Trip ideas" })).toContainText("Book the train to Sintra.");
  });

  signedIn("keyboard only: words typed into a note go out even when the page is left at once with G I", async ({ page }) => {
    await page.goto(`/notes/${NOTE}`);
    await hydrated(page);
    const editor = page.getByRole("textbox", { name: "Trip ideas" });
    await editor.focus();
    await page.keyboard.press("ControlOrMeta+End");
    await page.keyboard.press("Enter");
    await page.keyboard.type("Pack the walking boots.");
    // Leave before the autosave's delay is up: Shift Tab out of the editor (Ctrl K there adds a link), then G I.
    await page.keyboard.press("Shift+Tab");
    await expect(editor).not.toBeFocused();
    await page.keyboard.press("g");
    await page.keyboard.press("i");
    await expect(page).toHaveURL(/\/inbox$/);

    await page.goto(`/notes/${NOTE}`);
    await expect(page.getByRole("textbox", { name: "Trip ideas" })).toContainText("Pack the walking boots.");
  });

  signedIn("keyboard only: a tag is renamed and then deleted in Settings, and the item's details follow", async ({ page }) => {
    await page.goto("/settings");
    await hydrated(page);
    const tags = page.getByRole("region", { name: "Tags" });
    await tags.getByRole("textbox", { name: "Rename #errands" }).focus();
    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.type("travel");
    // The name on screen changes before the save is done, and leaving the page first would lose it.
    const save = () => page.waitForResponse((r) => r.request().method() === "POST" && "next-action" in r.request().headers());
    const renaming = save();
    await page.keyboard.press("Enter");
    await renaming;
    const renamed = tags.getByRole("textbox", { name: "Rename #travel" });
    await expect(renamed).toHaveValue("travel");

    await page.goto(`/inbox?item=${PACK}`);
    await hydrated(page);
    await expect(details(page).getByRole("link", { name: "#travel" })).toBeVisible();
    await expect(details(page).getByRole("link", { name: "#errands" })).toHaveCount(0);

    await page.goto("/settings");
    await hydrated(page);
    await tags.getByRole("button", { name: "Delete #travel" }).focus();
    await page.keyboard.press("Enter");
    const confirm = tags.getByRole("group", { name: /^Delete #travel\?/ });
    await expect(confirm).toBeVisible();
    // The question in its open state, which the axe suites never reach.
    expect(await axe(page)).toEqual([]);
    await confirm.getByRole("button", { name: "Yes" }).focus();
    const deleting = save();
    await page.keyboard.press("Enter");
    await deleting;
    await expect(tags.getByRole("textbox", { name: "Rename #travel" })).toHaveCount(0);

    await page.goto(`/inbox?item=${PACK}`);
    await hydrated(page);
    await expect(details(page).getByRole("link", { name: /^#/ })).toHaveCount(0);
    await page.goto("/tags/travel");
    await expect(page.getByRole("heading", { level: 1, name: "No such tag" })).toBeVisible();
  });

  signedIn("keyboard only: account deletion is scheduled and undone, then done at once with the typed phrase", async ({ page }) => {
    await page.goto("/settings");
    await hydrated(page);
    const banner = page.getByRole("region", { name: "Account deletion" });
    await page.getByRole("button", { name: "Delete my account in 14 days" }).focus();
    await page.keyboard.press("Enter");
    await expect(banner).toBeVisible();
    await banner.getByRole("button", { name: "Undo" }).focus();
    await page.keyboard.press("Enter");
    await expect(banner).toHaveCount(0);

    const form = page.getByRole("form", { name: "Delete now" });
    await form.getByLabel("To confirm, type delete my account").focus();
    await page.keyboard.type("delete my account");
    // The next stop is the button, now armed.
    await page.keyboard.press("Tab");
    const deleteNow = form.getByRole("button", { name: "Delete now" });
    await expect(deleteNow).toBeFocused();
    await expect(deleteNow).not.toHaveAttribute("aria-disabled", "true");
    expect(await axe(page)).toEqual([]);
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/login\?deleted=1$/);
    await expect(page.getByRole("status").filter({ hasText: "Your account" })).toContainText("Your account and its data are gone.");
    expect(await axe(page)).toEqual([]);

    // The session ended with the account.
    await page.goto("/today");
    await expect(page).toHaveURL(/\/login/);
  });
});
