import AxeBuilder from "@axe-core/playwright";
import { expect, type APIRequestContext, type Page } from "@playwright/test";
import { hydrated, SESSION_COOKIE, sessionSecret, signedIn } from "./session";

// The busy account seeds its week around the server's real today in the server's own zone; the browser takes that zone too.
const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;

const reset = (request: APIRequestContext) =>
  request.post("/dev/e2e-session", { headers: { cookie: `${SESSION_COOKIE}=${sessionSecret()}; axiis-e2e-account=actions` } });

// One in-memory account is shared by every worker, and these tests change it, so they run one at a time.
signedIn.describe.configure({ mode: "serial" });
signedIn.use({ timezoneId: zone });

signedIn.beforeEach(async ({ page, request, baseURL }) => {
  expect((await reset(request)).status()).toBe(204);
  await page.context().addCookies([{ name: "axiis-e2e-account", value: "actions", url: baseURL }]);
});

/** Today's List; Next up above it can hold the same items, depending on the hour. */
const list = (page: Page) => page.getByRole("region", { name: "List", exact: true });
/** The time grid, and a block or chip on it by its title. */
const grid = (page: Page) => page.locator("[data-calendar-grid]");
const blockOf = (page: Page, title: string) => grid(page).locator("[data-quick]").filter({ hasText: title }).first();
const row = (page: Page, title: string) => list(page).locator("[data-quick]").filter({ has: page.getByRole("button", { name: title, exact: false }) }).first();
const note = (page: Page) => page.getByRole("status").filter({ hasText: /\S/ }).last();

async function openList(page: Page) {
  await page.goto("/today?view=list");
  await hydrated(page);
}

signedIn.describe("quick actions on a row", () => {
  signedIn("show under the pointer and on focus, in room the row already has", async ({ page }) => {
    await openList(page);
    const plumber = row(page, "Call the plumber");
    const rename = plumber.locator("[data-quick-cluster]");
    await page.mouse.move(0, 0);
    await expect(rename).toHaveCSS("opacity", "0");
    await plumber.scrollIntoViewIfNeeded();
    const size = async () => {
      const box = (await plumber.boundingBox())!;
      return [box.width, box.height];
    };
    const before = await size();
    await plumber.getByRole("button", { name: /^Call the plumber/ }).hover();
    await expect(rename).toHaveCSS("opacity", "1");
    expect(await size()).toEqual(before);

    await page.mouse.move(0, 0);
    await expect(rename).toHaveCSS("opacity", "0");
    await plumber.getByRole("button", { name: /^Call the plumber/ }).focus();
    await expect(rename).toHaveCSS("opacity", "1");
  });

  signedIn("First free time puts a task in the day's first gap, says when, and Undo takes it out again", async ({ page }) => {
    await openList(page);
    const plumber = row(page, "Call the plumber");
    const focus = () => plumber.getByRole("button", { name: /^Call the plumber/ }).focus();
    // Tomorrow, so the hour the test runs at does not matter.
    await focus();
    await page.keyboard.press("p");
    await page.getByRole("button", { name: "Tomorrow", exact: true }).click();
    await expect(note(page)).toHaveText(/^Call the plumber is planned for/);
    const now = new Date();
    const tomorrow = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate() + 1)).toISOString().slice(0, 10);
    await page.goto(`/day/${tomorrow}?view=list`);
    await hydrated(page);
    await expect(plumber).toContainText("18:00 to 18:15");

    await focus();
    await page.keyboard.press("p");
    const free = page.getByRole("button", { name: "First free time" });
    await expect(free).toBeVisible();
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => v.id)).toEqual([]);
    await free.click();
    await expect(note(page)).toHaveText(/^Call the plumber is at .+ now\./);
    const at = (await note(page).innerText()).match(/is at (.+?) now/)![1];
    expect(at < "18:00").toBe(true);
    await expect(plumber).toContainText(`${at} to `);
    await page.getByRole("button", { name: "Undo" }).click();
    await expect(plumber).toContainText("18:00 to 18:15");
  });

  signedIn("rename in place with E: Enter saves, Escape keeps the old title, empty keeps it", async ({ page }) => {
    await openList(page);
    const title = list(page).getByRole("button", { name: /^Call the plumber/ });
    await title.focus();
    await page.keyboard.press("e");
    const field = page.getByRole("textbox", { name: "Rename Call the plumber" });
    await expect(field).toBeFocused();
    await field.fill("Ring the plumber");
    await page.keyboard.press("Escape");
    await expect(title).toBeFocused();

    await page.keyboard.press("e");
    await field.fill("   ");
    await page.keyboard.press("Enter");
    await expect(title).toBeFocused();

    await page.keyboard.press("e");
    await field.fill("Ring the plumber");
    // The new name shows before it is saved, and a reload would cut the save off.
    const saved = page.waitForResponse((r) => r.request().method() === "POST");
    await page.keyboard.press("Enter");
    const renamed = list(page).getByRole("button", { name: /^Ring the plumber/ });
    await expect(renamed).toBeVisible();
    await expect(renamed).toBeFocused();
    await (await saved).finished();
    await page.reload();
    await expect(list(page).getByRole("button", { name: /^Ring the plumber/ })).toBeVisible();
  });

  signedIn("D ticks it, and Delete takes it away with Undo, Ctrl Z too", async ({ page }) => {
    await openList(page);
    const title = list(page).getByRole("button", { name: /^Call the plumber/ });
    await title.focus();
    await page.keyboard.press("d");
    await expect(list(page).getByRole("checkbox", { name: "Done: Call the plumber" })).toBeChecked();
    await page.keyboard.press("d");
    await expect(list(page).getByRole("checkbox", { name: "Done: Call the plumber" })).not.toBeChecked();

    await title.focus();
    await page.keyboard.press("Delete");
    await expect(title).toHaveCount(0);
    await expect(note(page)).toHaveText("Call the plumber is deleted.");
    await page.keyboard.press("Control+z");
    await expect(note(page)).toHaveText("Call the plumber is back.");
    await expect(list(page).getByRole("button", { name: /^Call the plumber/ })).toBeFocused();

    await list(page).getByRole("button", { name: /^Call the plumber/ }).hover();
    await list(page).getByRole("button", { name: "Delete Call the plumber" }).click();
    await expect(list(page).getByRole("button", { name: /^Call the plumber/ })).toHaveCount(0);
    await page.getByRole("button", { name: "Undo" }).click();
    await expect(list(page).getByRole("button", { name: /^Call the plumber/ })).toBeVisible();
  });

  signedIn("a right-click opens every action as a menu; arrows move, Escape closes it and focus comes back", async ({ page }) => {
    await openList(page);
    const title = list(page).getByRole("button", { name: /^Call the plumber/ });
    await title.click({ button: "right" });
    const menu = page.getByRole("menu", { name: "Actions for Call the plumber" });
    await expect(menu).toBeVisible();
    await expect(menu.getByRole("menuitem")).toHaveText([
      /^Done/,
      /^Rename/,
      /^Plan…/,
      /^Area and tags…/,
      /^Delete/,
      "Duplicate",
      "Copy as text",
      "Due…",
      "Pin as countdown",
      "Make it an event",
      "Move to the Inbox",
      "Add a note",
      "Open details",
      /^Choose/,
    ]);
    await expect(menu.getByRole("menuitem").first()).toBeFocused();
    await page.keyboard.press("ArrowUp");
    await expect(menu.getByRole("menuitem", { name: /^Choose/ })).toBeFocused();
    await page.keyboard.press("ArrowUp");
    await expect(menu.getByRole("menuitem", { name: "Open details" })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(menu).toBeHidden();
    await expect(title).toBeFocused();
    await expect(page).toHaveURL(/view=list$/);

    await page.keyboard.press(".");
    await expect(page.getByRole("menu")).toBeVisible();
    await page.getByRole("menuitem", { name: "Duplicate" }).click();
    await expect(note(page)).toHaveText("Call the plumber is copied.");
    await expect(list(page).getByRole("button", { name: /^Call the plumber/ })).toHaveCount(2);
  });

  signedIn("More copies a checklist as Markdown text, with its lines", async ({ page }) => {
    await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
    await openList(page);
    const title = list(page).getByRole("button", { name: /^Groceries/ });
    await title.focus();
    await page.keyboard.press(".");
    const menu = page.getByRole("menu", { name: "Actions for Groceries" });
    await expect(menu).toBeVisible();
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    await menu.getByRole("menuitem", { name: "Copy as text" }).click();
    await expect(note(page)).toHaveText("Groceries is copied as text.");
    // Windows hands plain text back with CRLF line ends.
    expect((await page.evaluate(() => navigator.clipboard.readText())).replace(/\r\n/g, "\n")).toBe("- [ ] Groceries\n  - [x] Milk\n  - [ ] Eggs\n  - [ ] Coffee");
    await expect(title).toBeFocused();
  });

  signedIn("More sets a due date, with Undo, a picked day and No due date", async ({ page }) => {
    await openList(page);
    const title = list(page).getByRole("button", { name: /^Call the plumber/ });
    await title.focus();
    await page.keyboard.press(".");
    await page.getByRole("menu", { name: "Actions for Call the plumber" }).getByRole("menuitem", { name: "Due…" }).click();
    const due = page.getByRole("dialog", { name: "Due date for Call the plumber" });
    await expect(due.getByRole("button", { name: "Today" })).toBeFocused();
    expect((await new AxeBuilder({ page }).include("[role=dialog]").analyze()).violations).toEqual([]);
    await due.getByRole("button", { name: "Tomorrow" }).click();
    await expect(due).toBeHidden();
    await expect(note(page)).toHaveText("Call the plumber is due tomorrow.");
    await page.getByRole("button", { name: "Undo" }).click();
    await expect(note(page)).toHaveText("Call the plumber is back as it was.");

    // The right-click menu offers the same panel; a picked day is a date the field takes.
    await list(page).getByRole("button", { name: /^Call the plumber/ }).click({ button: "right" });
    await page.getByRole("menu", { name: "Actions for Call the plumber" }).getByRole("menuitem", { name: "Due…" }).click();
    await due.getByLabel("Pick a day").fill("2030-03-14");
    await due.getByRole("button", { name: "Set" }).click();
    await expect(note(page)).toHaveText(/^Call the plumber is due .*14 March 2030\.$/);
    await page.goto("/due");
    await expect(page.getByRole("button", { name: /^Call the plumber/ })).toBeVisible();

    await page.goto("/today?view=list");
    await hydrated(page);
    await list(page).getByRole("button", { name: /^Call the plumber/ }).click({ button: "right" });
    await page.getByRole("menuitem", { name: "Due…" }).click();
    await due.getByRole("button", { name: "No due date" }).click();
    await expect(note(page)).toHaveText("Call the plumber has no due date now.");
    await page.goto("/due");
    await expect(page.getByRole("heading", { level: 1, name: "Due" })).toBeVisible();
    await expect(page.getByRole("button", { name: /^Call the plumber/ })).toHaveCount(0);
  });

  signedIn("plan from the cluster, with Undo", async ({ page }) => {
    await page.goto("/inbox");
    await hydrated(page);
    const title = page.getByRole("button", { name: /^Read the lease/ });
    // The Inbox row has its own Plan for button, so the cluster leaves its Plan icon out; P opens the same panel.
    await title.focus();
    await page.keyboard.press("p");
    const plan = page.getByRole("dialog", { name: "Plan Read the lease" });
    await expect(plan.getByRole("button", { name: "Today" })).toBeFocused();
    await plan.getByRole("button", { name: "Tomorrow" }).click();
    await expect(title).toHaveCount(0);
    await expect(note(page)).toHaveText("Read the lease is planned for tomorrow.");
    await page.getByRole("button", { name: "Undo" }).click();
    await expect(page.getByRole("button", { name: /^Read the lease/ })).toBeVisible();
  });

  signedIn("area and tags from the cluster", async ({ page }) => {
    await page.goto("/inbox");
    await hydrated(page);
    await page.getByRole("button", { name: /^Read the lease/ }).hover();
    await page.getByRole("button", { name: "Area and tags Read the lease" }).click();
    const labels = page.getByRole("dialog", { name: "Area and tags for Read the lease" });
    await expect(labels.getByRole("radio", { name: "Home" })).toBeFocused();
    await labels.getByRole("radio", { name: "Work" }).click();
    await expect(labels.getByRole("radio", { name: "Work" })).toBeChecked();
    await labels.getByRole("combobox").fill("paperwork");
    await page.keyboard.press("Enter");
    await expect(labels.getByText("#paperwork")).toBeVisible();
    // The first Escape closes the field's suggestions, the next the popover.
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
    await expect(labels).toBeHidden();
    await expect(page.locator("[data-quick]").filter({ hasText: "Read the lease" })).toContainText("Work");
  });

  signedIn("one time a series happens asks before it goes: skip this day, with Undo", async ({ page }) => {
    await openList(page);
    const standup = list(page).getByRole("button", { name: /^Standup/ });
    await standup.focus();
    await page.keyboard.press("Delete");
    const ask = page.getByRole("dialog", { name: "Delete Standup" });
    await expect(ask.getByRole("button", { name: "Skip this day" })).toBeFocused();
    await ask.getByRole("button", { name: "Delete every time…" }).click();
    await expect(page.getByRole("dialog", { name: "Delete every time it repeats?" }).getByRole("button", { name: "Keep it" })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(standup).toBeFocused();

    await page.keyboard.press("Delete");
    await page.getByRole("button", { name: "Skip this day" }).click();
    await expect(standup).toHaveCount(0);
    await expect(note(page)).toHaveText("Standup is skipped on this day.");
    await page.getByRole("button", { name: "Undo" }).click();
    await expect(list(page).getByRole("button", { name: /^Standup/ })).toBeVisible();
  });
});

signedIn.describe("delete and skip from the detail panel", () => {
  const details = (page: Page) => page.getByRole("complementary", { name: "Details" });

  signedIn("Delete closes the panel and says so with Undo, as a row's delete does", async ({ page }) => {
    await openList(page);
    await list(page).getByRole("button", { name: /^Call the plumber/ }).press("Enter");
    await details(page).getByRole("button", { name: "Delete this task" }).click();
    await details(page).getByRole("button", { name: "Yes" }).click();
    await expect(details(page)).toHaveCount(0);
    await expect(list(page).getByRole("button", { name: /^Call the plumber/ })).toHaveCount(0);
    await expect(note(page)).toHaveText("Call the plumber is deleted.");
    await page.getByRole("button", { name: "Undo" }).click();
    await expect(note(page)).toHaveText("Call the plumber is back.");
    await expect(list(page).getByRole("button", { name: /^Call the plumber/ })).toBeVisible();
  });

  signedIn("Skip this one says so with Undo, which puts it back on its day", async ({ page }) => {
    await openList(page);
    await list(page).getByRole("button", { name: /^Standup/ }).press("Enter");
    await details(page).getByRole("button", { name: "Skip this one" }).click();
    await details(page).getByRole("button", { name: "Yes" }).click();
    await expect(details(page)).toHaveCount(0);
    await expect(list(page).getByRole("button", { name: /^Standup/ })).toHaveCount(0);
    await expect(note(page)).toHaveText("Standup is skipped on this day.");
    await page.getByRole("button", { name: "Undo" }).click();
    await expect(note(page)).toHaveText("Standup is back on its day.");
    await expect(list(page).getByRole("button", { name: /^Standup/ })).toBeVisible();
  });
});

signedIn.describe("the Left over strip", () => {
  signedIn("moving a row to today keeps focus: on the next row, then on the item where it now sits", async ({ page }) => {
    await openList(page);
    const strip = page.getByRole("region", { name: /earlier days? (are|is) still open$/ });
    await strip.getByRole("button", { name: "Move to today: Return the library books" }).click();
    await expect(strip.getByRole("button", { name: "Move to today: File the expense report" })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(strip).toHaveCount(0);
    await expect(page.locator(":focus")).toHaveAccessibleName(/^File the expense report/);
  });
});

signedIn.describe("quick actions on the grid", () => {
  signedIn("a block shows its actions in brief, and still drags and answers its keys", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto("/today");
    await hydrated(page);
    const block = blockOf(page, "Call the plumber");
    await block.scrollIntoViewIfNeeded();
    // A click shows the block in brief, with what is done to it most.
    // The account's Focus block sits around the real time, so in the early evening it lies over this one's middle.
    // Press on the title, which stays clear.
    const onTitle = 60;
    await block.click({ position: { x: onTitle, y: 8 } });
    const peek = page.getByRole("dialog", { name: "Call the plumber" });
    await expect(peek).toBeVisible();
    await expect(peek.getByRole("button", { name: "Open details" })).toBeVisible();
    await expect(peek.getByRole("button", { name: "Delete" })).toBeVisible();
    await expect(peek.getByRole("button", { name: "Mark done" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(peek).toBeHidden();

    // The move keys keep their meaning on the grid: Alt with Down moves a block a quarter hour.
    const before = await block.getAttribute("aria-label");
    // Focus and press again until the key takes, as a slow run can press before the row's key handler is live.
    await expect(async () => {
      await blockOf(page, "Call the plumber").focus();
      await page.keyboard.press("Alt+ArrowDown");
      await expect(blockOf(page, "Call the plumber")).not.toHaveAttribute("aria-label", before!, { timeout: 1500 });
    }).toPass();

    // Dragging the block moves it too. Press where it has come to rest, then drag toward the side with room.
    const moved = blockOf(page, "Call the plumber");
    const label = await moved.getAttribute("aria-label");
    // The move's status note sits at the foot of the window. Early in the day the grid opens on the morning, so the
    // evening block rests at the foot too, under the note, and the press would land on the note. Bring it to the middle.
    await moved.evaluate((el) => el.scrollIntoView({ block: "center" }));
    let box = (await moved.boundingBox())!;
    await expect(async () => {
      const again = (await moved.boundingBox())!;
      const still = JSON.stringify(again) === JSON.stringify(box);
      box = again;
      expect(still).toBe(true);
    }).toPass({ intervals: [150, 150, 250, 500] });
    const frame = (await grid(page).boundingBox())!;
    const dy = box.y + box.height + 60 < frame.y + frame.height ? 52 : -52;
    await page.mouse.move(box.x + onTitle, box.y + Math.min(box.height / 2, 10));
    await page.mouse.down();
    await page.mouse.move(box.x + onTitle, box.y + Math.min(box.height / 2, 10) + dy, { steps: 10 });
    await page.mouse.up();
    await expect(blockOf(page, "Call the plumber")).not.toHaveAttribute("aria-label", label!);
  });

  signedIn("rename a block in a popover", async ({ page }) => {
    await page.goto("/today");
    await hydrated(page);
    const block = blockOf(page, "Call the plumber");
    await block.focus();
    await page.keyboard.press("e");
    const field = page.getByRole("dialog", { name: "Rename Call the plumber" }).getByRole("textbox");
    await expect(field).toBeFocused();
    await field.fill("Ring the plumber");
    await page.keyboard.press("Enter");
    await expect(blockOf(page, "Ring the plumber")).toBeVisible();
  });
});

signedIn.describe("quick actions have no axe violations", () => {
  for (const { width, colorScheme } of [
    { width: 1440, colorScheme: "light" as const },
    { width: 1440, colorScheme: "dark" as const },
    { width: 375, colorScheme: "light" as const },
  ]) {
    signedIn(`at ${width} in ${colorScheme}, with a row's actions showing and its menu open`, async ({ page }) => {
      await page.setViewportSize({ width, height: 812 });
      await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
      await openList(page);
      const title = list(page).getByRole("button", { name: /^Call the plumber/ });
      await title.focus();
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
      await page.keyboard.press(".");
      await expect(page.getByRole("menu")).toBeVisible();
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
      await page.keyboard.press("Escape");
      await page.keyboard.press("p");
      await expect(page.getByRole("dialog", { name: "Plan Call the plumber" })).toBeVisible();
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    });
  }
});

signedIn.describe("the popovers and menus", () => {
  signedIn("a click outside closes one and leaves focus where the click put it", async ({ page }) => {
    await openList(page);
    const title = list(page).getByRole("button", { name: /^Call the plumber/ });
    await title.focus();
    await page.keyboard.press("p");
    const plan = page.getByRole("dialog", { name: "Plan Call the plumber" });
    await expect(plan).toBeVisible();
    const create = page.getByRole("navigation", { name: "Primary" }).getByRole("button", { name: /^Create/ });
    await create.click();
    await expect(plan).toBeHidden();
    // Create hands focus on to the card's field.
    await expect(page.getByRole("textbox", { name: "Capture anything" })).toBeFocused();
  });

  signedIn("Tab past the last control closes it and goes back to the row; arrows move between its choices", async ({ page }) => {
    await openList(page);
    const title = list(page).getByRole("button", { name: /^Call the plumber/ });
    await title.focus();
    await page.keyboard.press("p");
    const plan = page.getByRole("dialog", { name: "Plan Call the plumber" });
    await expect(plan.getByRole("button", { name: "Today" })).toBeFocused();
    await page.keyboard.press("ArrowRight");
    await expect(plan.getByRole("button", { name: "Tomorrow" })).toBeFocused();
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("ArrowLeft");
    await expect(plan.getByRole("button", { name: "Next week" })).toBeFocused();
    await plan.getByRole("button", { name: "First free time" }).focus();
    await page.keyboard.press("Tab");
    await expect(plan).toBeHidden();
    await expect(title).toBeFocused();
  });

  signedIn("a trigger says when its layer is open, and a menu hands over to Plan in the same place", async ({ page }) => {
    await openList(page);
    const title = list(page).getByRole("button", { name: /^Call the plumber/ });
    await title.hover();
    const more = list(page).getByRole("button", { name: "More Call the plumber" });
    await expect(more).toHaveAttribute("aria-expanded", "false");
    await more.click();
    await expect(more).toHaveAttribute("aria-expanded", "true");
    await expect(page.getByRole("menu", { name: "Actions for Call the plumber" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(more).toHaveAttribute("aria-expanded", "false");

    await title.click({ button: "right" });
    await page.getByRole("menuitem", { name: "Plan…" }).click();
    const plan = page.getByRole("dialog", { name: "Plan Call the plumber" });
    await expect(plan.getByRole("button", { name: "Today" })).toBeFocused();
    await expect(plan.getByRole("button", { name: "Today" })).toHaveAttribute("aria-pressed", "true");
    await plan.getByRole("textbox", { name: "At" }).fill("7pm");
    await page.keyboard.press("Enter");
    await expect(note(page)).toHaveText(/^Call the plumber is at 19:00 now\.$/);
    await expect(title).toBeFocused();
  });
});

signedIn.describe("quick actions under a coarse pointer", () => {
  signedIn.use({ isMobile: true, hasTouch: true, viewport: { width: 375, height: 812 } });

  signedIn("draw no buttons on a row: a held press opens the menu with every action, and a screen reader keeps More", async ({ page }) => {
    await openList(page);
    await page.locator("html[data-gestures]").waitFor({ state: "attached" });
    const plumber = row(page, "Call the plumber");
    await expect(plumber.getByRole("button", { name: "Rename Call the plumber" })).toBeHidden();
    const more = plumber.getByRole("button", { name: "More Call the plumber" });
    // Named for assistive tech, but it takes no room.
    await expect(more).toHaveCount(1);
    expect((await plumber.locator("[data-quick-cluster]").boundingBox())!.width).toBeLessThanOrEqual(1);
    const title = (await plumber.getByRole("button", { name: /^Call the plumber/ }).boundingBox())!;
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: title.x + 20, y: title.y + title.height / 2 }] });
    await page.waitForTimeout(700);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    const menu = page.getByRole("menu", { name: "Actions for Call the plumber" });
    await expect(menu.getByRole("menuitem", { name: /^Rename/ })).toBeVisible();
    await menu.getByRole("menuitem", { name: /^Delete/ }).click();
    await expect(list(page).getByRole("button", { name: /^Call the plumber/ })).toHaveCount(0);
    await page.getByRole("button", { name: "Undo" }).click();
    await expect(list(page).getByRole("button", { name: /^Call the plumber/ })).toBeVisible();
  });
});
