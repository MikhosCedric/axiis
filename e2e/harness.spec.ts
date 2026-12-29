import { expect, test, type Locator, type Page } from "@playwright/test";
import { hydrated, inSampleWeek } from "./session";

async function dragTo(page: Page, from: Locator, to: { x: number; y: number }, { escape = false } = {}) {
  const box = await from.boundingBox();
  if (!box) throw new Error("drag source is not on screen");
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 12 });
  if (escape) await page.keyboard.press("Escape");
  await page.mouse.up();
}

const clockToMinutes = (clock: string) => Number(clock.slice(0, 2)) * 60 + Number(clock.slice(3));
const minutesToClock = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

const grid = (page: Page) => page.locator("[data-calendar-grid]");
const tray = (page: Page) => page.getByRole("region", { name: "Inbox", exact: true });

/** A point inside the day's column, a good way down the grid as it is scrolled. */
async function inColumn(page: Page, down = 250) {
  const frame = (await grid(page).boundingBox())!;
  const col = (await page.locator("[data-day-col]").first().boundingBox())!;
  return { x: col.x + col.width / 2, y: frame.y + down };
}

test.describe("day grid", () => {
  test.use({ viewport: { width: 1280, height: 1200 } });

  test.beforeEach(async ({ page }) => {
    await page.goto("/dev/day");
    // Drags aim at measured positions; a webfont landing later would move them.
    await page.evaluate(() => document.fonts.ready);
    // A short grid keeps the Inbox tray under it on screen, so a drag from the tray needs no autoscroll.
    await page.addStyleTag({ content: "[data-calendar-grid]{max-height:520px !important}" });
  });

  test("dragging a waiting item from the Inbox onto the grid gives it a time there", async ({ page }) => {
    const chip = tray(page).getByRole("button", { name: /^Book the dentist, in the Inbox/ });
    await chip.scrollIntoViewIfNeeded();
    const to = await inColumn(page);

    await dragTo(page, chip, to);

    await expect(grid(page).getByRole("button", { name: /^Book the dentist[ ,]+\d\d:\d\d.*Health/ })).toBeVisible();
    await expect(chip).toHaveCount(0);
  });

  test("Escape during a drag puts the item back and opens nothing", async ({ page }) => {
    const chip = tray(page).getByRole("button", { name: /^Book the dentist, in the Inbox/ });
    await chip.scrollIntoViewIfNeeded();
    const to = await inColumn(page);

    await dragTo(page, chip, to, { escape: true });

    await expect(chip).toBeVisible();
    await expect(grid(page).getByRole("button", { name: /^Book the dentist[ ,]+\d\d:\d\d/ })).toHaveCount(0);
    await expect(page.locator("html")).not.toHaveAttribute("data-score-dragging");
    await expect(page.getByRole("complementary", { name: "Details" })).toHaveCount(0);
  });

  test("Alt with the arrow keys moves a focused block a quarter hour", async ({ page }) => {
    const block = grid(page).getByRole("button", { name: /^Design sync[ ,]+\d\d:\d\d[ ,]+to \d\d:\d\d/ });
    const [, start, end] = (await block.getAttribute("aria-label"))!.match(/(\d\d:\d\d)[ ,]+to (\d\d:\d\d)/)!;
    const later = (clock: string) => minutesToClock(clockToMinutes(clock) + 15);

    await block.focus();
    await page.keyboard.press("Alt+ArrowDown");

    const moved = grid(page).getByRole("button", { name: new RegExp(`^Design sync[ ,]+${later(start)}[ ,]+to ${later(end)}`) });
    await expect(moved).toBeVisible();
    await expect(moved).toBeFocused();
    await expect(page.getByRole("status").filter({ hasText: /^Design sync/ })).toBeVisible();
    await expect(page.getByRole("button", { name: /^Same time/ })).toHaveCount(0);
  });

  test("timing one day of a repeating item offers the same time every day", async ({ page }) => {
    await grid(page).getByRole("button", { name: /^Take vitamins, any time/ }).focus();
    await page.keyboard.press("Alt+ArrowDown");

    const status = page.getByRole("status").filter({ hasText: /^Take vitamins/ }).filter({ hasText: /\d\d:\d\d/ });
    await expect(status).toBeVisible();
    const clock = (await status.textContent())!.match(/(\d\d:\d\d)/)![1];
    await status.getByRole("button", { name: "Same time every day" }).click();

    await expect(page.getByRole("status").filter({ hasText: `Take vitamins is at ${clock} every day.` })).toBeVisible();
    await expect(page.getByRole("button", { name: /^Same time/ })).toHaveCount(0);
  });

  test("when the same time for every day does not save, it says so", async ({ page }) => {
    await grid(page).getByRole("button", { name: /^Take vitamins, any time/ }).focus();
    await page.keyboard.press("Alt+ArrowDown");
    const offer = page.getByRole("button", { name: "Same time every day" });
    await expect(offer).toBeVisible();

    await page.getByLabel("Make saves fail").check();
    await offer.click();

    await expect(page.getByRole("status").filter({ hasText: "That change did not save. Try again." })).toBeVisible();
  });

  test("dragging a repeating item from Any time into the grid offers it too", async ({ page }) => {
    await page.goto("/dev/day?at=14:00");
    await page.evaluate(() => document.fonts.ready);
    await page.addStyleTag({ content: "[data-calendar-grid]{max-height:520px !important}" });
    const chip = grid(page).getByRole("button", { name: /^Take vitamins, any time/ });
    const to = await inColumn(page);

    await dragTo(page, chip, to);

    await expect(grid(page).getByRole("button", { name: /^Take vitamins[ ,]+\d\d:\d\d.*repeats/ })).toBeVisible();
    await expect(page.getByRole("button", { name: "Same time every day" })).toBeVisible();
  });
});

for (const view of ["", "&view=list"]) {
  test(`day${view}: an empty tray does not claim everything has a time while some are at any time`, async ({ page }) => {
    await page.goto(`/dev/day?tray=empty${view}`);
    await expect(page.getByText(/Take vitamins/).first()).toBeVisible();
    await expect(page.getByText(view ? "The Inbox is empty. What you capture lands here first." : "Empty.", { exact: true })).toBeVisible();
    await expect(page.getByText(/Everything has a/)).toHaveCount(0);
  });
}

/**
 * The detail panel's schedule as a line: the date the row shows (a series or "All of them" shows its First day
 * as written in the field), then the start and end when the item has a time.
 */
const whenOf = async (page: Page) => {
  const panel = page.getByRole("complementary", { name: "Details" });
  const planned = panel.getByRole("button", { name: /^Planned for/ });
  const first = panel.getByLabel("First day");
  const start = panel.getByLabel("Starts at");
  // Nothing here waits: while the next item loads, the panel may show neither, and the caller polls. A row can also
  // be swapped between counting it and reading it; that read counts as "not there yet", so the poll goes round again.
  try {
    const day = (await planned.count()) ? await planned.textContent({ timeout: 1000 }) : (await first.count()) ? await first.inputValue({ timeout: 1000 }) : "";
    const times = (await start.count()) ? `, ${await start.inputValue({ timeout: 1000 })} to ${await panel.getByLabel("Ends at").inputValue({ timeout: 1000 })}` : "";
    return `${day}${times}`;
  } catch {
    return "(panel changing)";
  }
};

test.beforeEach(async ({ page }, { title }) => {
  if (title.startsWith("detail: ")) await inSampleWeek(page);
});

test("detail: a time set for all of them moves the series and leaves other changed days alone", async ({ page }) => {
  await page.goto("/dev/detail?item=00000000-0000-4000-8000-000000000061");
  // The baseline is read once, so wait for the panel to show Wednesday first; read at once it can be ", 06:30 to 07:15".
  await expect(page.getByRole("complementary", { name: "Details" }).getByRole("button", { name: /^Planned for/ })).toBeVisible();
  const wednesday = await whenOf(page);

  await page.getByRole("link", { name: "Repeating: Friday's run, not touched yet" }).click();
  await expect(page.getByText("Repeats. This is the one for Friday 9 October.")).toBeVisible();
  await page.getByText("All of them").click();
  const time = page.getByRole("group", { name: "Time" });
  await time.getByLabel("Starts at").fill("08:00");
  await time.getByLabel("Ends at").fill("08:30");
  await time.getByLabel("Ends at").press("Enter");
  await expect(page.getByRole("status").filter({ hasText: "All of them are at 08:00 now." })).toBeVisible();
  await expect.poll(() => whenOf(page)).toBe("2026-10-05, 08:00 to 08:30");

  await page.getByRole("link", { name: "Repeating: the run series itself" }).click();
  await expect.poll(() => whenOf(page)).toBe("2026-10-05, 08:00 to 08:30");
  await page.getByRole("link", { name: "Repeating: Wednesday's run, renamed and done" }).click();
  await expect.poll(() => whenOf(page)).toBe(wednesday);
});

test("detail: all of them can go back to any time and start on another day", async ({ page }) => {
  await page.goto("/dev/detail?item=00000000-0000-4000-8000-000000000061");
  // The baseline is read once, so wait for the panel to show Wednesday first; read at once it can be ", 06:30 to 07:15".
  await expect(page.getByRole("complementary", { name: "Details" }).getByRole("button", { name: /^Planned for/ })).toBeVisible();
  const wednesday = await whenOf(page);
  await page.getByRole("link", { name: "Repeating: Friday's run, not touched yet" }).click();
  await expect(page.getByText("Repeats. This is the one for Friday 9 October.")).toBeVisible();
  await expect(page.getByLabel("First day")).toHaveCount(0);

  await page.getByText("All of them").click();
  await page.getByRole("switch", { name: "Any time" }).click();
  await expect(page.getByRole("status").filter({ hasText: "All of them are at any time of day now." })).toBeVisible();
  await expect(page.getByLabel("Starts at")).toHaveCount(0);

  const first = page.getByLabel("First day");
  await expect(first).toHaveValue("2026-10-05");
  await first.fill("2026-10-07");
  await first.press("Enter");
  await expect(page.getByRole("status").filter({ hasText: "It starts on Wednesday 7 October now." })).toBeVisible();

  await page.getByRole("link", { name: "Repeating: the run series itself" }).click();
  await expect.poll(() => whenOf(page)).toBe("2026-10-07");
  await page.getByRole("link", { name: "Repeating: Wednesday's run, renamed and done" }).click();
  await expect.poll(() => whenOf(page)).toBe(wednesday);
});

test("detail: the series itself has a Time and a First day row", async ({ page }) => {
  await page.goto("/dev/detail?item=00000000-0000-4000-8000-000000000060");
  await expect(page.getByText("This one")).toHaveCount(0);
  const time = page.getByRole("group", { name: "Time" });
  await expect(time.getByLabel("Starts at")).toHaveValue("06:30");
  await time.getByLabel("Starts at").fill("0700");
  await time.getByLabel("Starts at").press("Enter");
  await expect(page.getByRole("status").filter({ hasText: "All of them are at 07:00 now." })).toBeVisible();
  // Only the start was changed, so the series keeps its 45 minutes.
  await expect.poll(() => whenOf(page)).toBe("2026-10-05, 07:00 to 07:45");

  const first = page.getByLabel("First day");
  await expect(first).toHaveValue("2026-10-05");
  await first.fill("2026-10-07");
  await first.press("Enter");
  await expect.poll(() => whenOf(page)).toBe("2026-10-07, 07:00 to 07:45");

  await page.getByRole("switch", { name: "Any time" }).click();
  await expect.poll(() => whenOf(page)).toBe("2026-10-07");
});

test("detail: a skipped day is listed on the series and on each time it happens, and can be restored", async ({ page }) => {
  const skipped = page.getByRole("region", { name: "Skipped dates", exact: true });
  const others = page.getByRole("region", { name: "Other skipped dates", exact: true });
  await page.goto("/dev/detail?item=00000000-0000-4000-8000-000000000060~2026-10-09");
  await expect(page.getByText("Repeats. This is the one for Friday 9 October.")).toBeVisible();
  await expect(skipped).toHaveCount(0);
  // An occurrence lists the series' skipped dates too, so they come back without opening the series.
  await expect(others.getByRole("listitem")).toHaveText(["Friday 16 OctoberRestore", "Monday 4 January 2027Restore"]);

  await page.getByRole("link", { name: "Repeating: the run series itself" }).click();
  await expect(others).toHaveCount(0);
  await expect(skipped.getByRole("listitem")).toHaveText(["Friday 16 OctoberRestore", "Monday 4 January 2027Restore"]);
  await skipped.getByRole("button", { name: "Restore Friday 16 October" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Friday 16 October is back." })).toBeVisible();
  await expect(skipped.getByRole("listitem")).toHaveText(["Monday 4 January 2027Restore"]);

  await page.getByRole("link", { name: "Repeating: a skipped run in January" }).click();
  await expect(page.getByText("Repeats. This is the one for Monday 4 January 2027, skipped.")).toBeVisible();
  // Its own date is restored by "Restore this one", so the list leaves it out, and nothing else is skipped.
  await expect(others).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Skip this one" })).toHaveCount(0);
  await page.getByRole("button", { name: "Restore this one" }).click();
  await expect(page.getByText("Repeats. This is the one for Monday 4 January 2027.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Skip this one" })).toBeVisible();

  await page.getByRole("link", { name: "Repeating: the run series itself" }).click();
  await expect(page.getByText("Every week on Mon, Wed, Fri")).toBeVisible();
  await expect(skipped).toHaveCount(0);
});

test("detail: times are typed either way and shown on the 24-hour clock, and an unreadable one is not saved", async ({ page }) => {
  await page.goto("/dev/detail?item=00000000-0000-4000-8000-000000000070~2026-10-11");
  const time = page.getByRole("group", { name: "Time" });
  const start = time.getByLabel("Starts at");
  const end = time.getByLabel("Ends at");

  // This one has no time yet, so its fields are folded behind the Any time switch.
  await time.getByRole("switch", { name: "Any time" }).click();
  await expect(start).toBeFocused();
  await start.fill("1430");
  await end.fill("15.15");
  await end.press("Enter");
  await expect(start).toHaveValue("14:30");
  await expect(end).toHaveValue("15:15");
  await expect.poll(() => whenOf(page)).toBe("Sun 11 Oct, 14:30 to 15:15");
  await start.fill("930");
  await start.press("Enter");
  await expect(start).toHaveValue("09:30");
  await expect.poll(() => whenOf(page)).toBe("Sun 11 Oct, 09:30 to 15:15");

  await end.fill("3pm");
  await end.press("Enter");
  await expect(end).toHaveValue("15:00");
  await expect.poll(() => whenOf(page)).toBe("Sun 11 Oct, 09:30 to 15:00");

  await end.fill("3 xm");
  await end.press("Enter");
  await expect(end).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByText("That time could not be read. 24-hour clock, like 14:30 or 1430. 2:30pm works too.")).toBeVisible();
  // What was typed stays to be mended; the last saved end is the one the day shows.
  await expect(end).toHaveValue("3 xm");
});

test("detail: a new subtask can be renamed in place", async ({ page }) => {
  await page.goto("/dev/detail?item=00000000-0000-4000-8000-000000000050");
  const subtasks = page.getByRole("region", { name: "Subtasks" });

  await subtasks.getByLabel("Add a subtask").fill("Buy stamps");
  await subtasks.getByLabel("Add a subtask").press("Enter");
  const added = subtasks.getByRole("textbox", { name: "Subtask: Buy stamps", exact: true });
  await expect(added).toHaveValue("Buy stamps");

  await added.fill("Buy stamps and envelopes");
  await added.press("Enter");
  await expect(subtasks.getByRole("textbox", { name: "Subtask: Buy stamps and envelopes", exact: true })).toHaveValue(
    "Buy stamps and envelopes",
  );
});

test("notes: at 1920px the notes lists start at the same left edge as the Inbox, and a note sits centred in its room", async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  const leftOf = async (path: string, heading = page.locator("h1").first()) => {
    await page.goto(path);
    return (await heading.boundingBox())!.x;
  };
  const inbox = await leftOf("/dev/inbox");
  expect(await leftOf("/dev/notes")).toBe(inbox);
  expect(await leftOf("/dev/notes/search?q=bulbs")).toBe(inbox);
  // A note has a side column of its own, so it is wider; it is centred in the room, as the lists are.
  await page.goto("/dev/notes/00000000-0000-4000-8000-000000000020");
  const room = { x: 0, width: page.viewportSize()!.width };
  const note = (await page.locator("article").first().boundingBox())!;
  expect(Math.abs(note.x - room.x - (room.x + room.width - note.x - note.width))).toBeLessThanOrEqual(2);
});

test("notes: the toolbar keeps to the text measure, in named groups, every tool reached by Tab", async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto("/dev/notes/00000000-0000-4000-8000-000000000020");
  const bar = page.getByRole("group", { name: "Formatting" });
  const body = page.getByRole("textbox", { name: "Garden through the winter" });
  const barBox = (await bar.boundingBox())!;
  const bodyBox = (await body.boundingBox())!;
  expect(barBox.x + barBox.width).toBeLessThanOrEqual(bodyBox.x + bodyBox.width + 1);
  expect(barBox.width).toBeLessThan(640);

  const groups = { Type: ["Heading", "Subheading", "Quote", "Code"], Style: ["Bold", "Italic", "Link"], Lists: ["Bulleted list", "Numbered list", "Checklist"] };
  for (const [name, tools] of Object.entries(groups)) {
    const group = bar.getByRole("group", { name, exact: true });
    for (const tool of tools) await expect(group.getByRole("button", { name: tool, exact: true })).toBeVisible();
  }

  await page.getByRole("textbox", { name: "Title" }).focus();
  const reached: string[] = [];
  for (let i = 0; i < 10; i++) {
    await page.keyboard.press("Tab");
    reached.push((await page.evaluate(() => document.activeElement?.getAttribute("aria-label"))) ?? "");
  }
  expect(reached).toEqual(Object.values(groups).flat());
});

test("notes: opening the list never rewrites the address; typing a search does", async ({ page }) => {
  await page.goto("/dev/notes?q=garden&from=link");
  await expect(page.getByRole("searchbox", { name: "Search notes" })).toHaveValue("garden");
  await page.waitForTimeout(1000);
  await expect(page).toHaveURL(/\/dev\/notes\?q=garden&from=link$/);

  await page.getByRole("searchbox", { name: "Search notes" }).fill("bulbs");
  await expect(page).toHaveURL(/\/dev\/notes\?q=bulbs$/);
});

test("notes: typing in the editor saves", async ({ page }) => {
  await page.goto("/dev/notes/00000000-0000-4000-8000-000000000020");
  const body = page.getByRole("textbox", { name: "Garden through the winter" });
  await body.getByText("Lift the dahlias").click();
  await page.keyboard.press("End");
  await page.keyboard.type(" before November");

  await expect(body).toContainText("Lift the dahlias before November");
  await expect(page.getByRole("status").filter({ hasText: /^Saved$/ })).toBeVisible();
});

test("notes: tabbing into the body shows a focus rule beside it", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/dev/notes/00000000-0000-4000-8000-000000000020");
  const body = page.getByRole("textbox", { name: "Garden through the winter" });
  const rule = () =>
    body.evaluate((el) => {
      const s = getComputedStyle(el);
      return { width: s.borderLeftWidth, color: s.borderLeftColor, left: el.getBoundingClientRect().left };
    });
  const resting = await rule();
  expect(resting.color).toBe("rgba(0, 0, 0, 0)");

  await page.getByRole("textbox", { name: "Title" }).focus();
  for (let i = 0; i < 12 && !(await body.evaluate((el) => el === document.activeElement)); i++) {
    await page.keyboard.press("Tab");
  }
  await expect(body).toBeFocused();
  const focused = await rule();
  expect(focused.width).toBe("2px");
  expect(focused.color).not.toBe(resting.color);
  expect(focused.left).toBeGreaterThanOrEqual(0);
});

test("settings: an area can be added and renamed", async ({ page }) => {
  await page.goto("/dev/settings");
  const areas = page.getByRole("region", { name: "Areas" });

  await areas.getByLabel("New area name").fill("Studio");
  await areas.getByRole("button", { name: "Add area" }).click();
  const studio = areas.getByRole("textbox", { name: "Rename Studio", exact: true });
  await expect(studio).toHaveValue("Studio");

  await studio.fill("Garden");
  await studio.press("Enter");
  await expect(areas.getByRole("textbox", { name: "Rename Garden", exact: true })).toHaveValue("Garden");
  await expect(areas.getByRole("listitem")).toHaveCount(5);
});

test.describe("settings layout", () => {
  for (const width of [1280, 1920]) {
    test(`at ${width}px a sticky index sits beside the sections`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/dev/settings");
      const index = page.getByRole("navigation", { name: "Settings sections" });
      await expect(index.getByRole("link")).toHaveText(["Areas", "Tags", "Display", "Calendar feed", "Your data and help"]);

      const nav = (await index.boundingBox())!;
      const areas = (await page.getByRole("region", { name: "Areas" }).boundingBox())!;
      expect(nav.x + nav.width).toBeLessThan(areas.x);
      expect(Math.abs(nav.y - areas.y)).toBeLessThan(4);

      await index.getByRole("link", { name: "Your data and help" }).click();
      await expect(page).toHaveURL(/#your-data$/);
      await expect(page.getByRole("link", { name: "Export your data" })).toBeInViewport();
      await expect(index).toBeInViewport();
      // The section jumped to is the one marked, not the one above whose tail is still on screen.
      await expect(index.locator("[aria-current]")).toHaveText("Your data and help");
      await page.evaluate(() => window.scrollTo(0, 0));
      await expect(index.locator("[aria-current]")).toHaveText("Areas");
    });
  }

  test("at 375px it is a list of its parts, with no sideways scroll", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto("/dev/settings");
    await expect(page.getByRole("navigation", { name: "Settings sections" })).toBeHidden();
    const list = page.getByRole("navigation", { name: "Settings", exact: true });
    await expect(list.getByRole("link")).toHaveText([/^Areas/, /^Tags/, "Display", "Calendar feed", "Your data and help"]);
    await expect(page.getByRole("region", { name: "Display" })).toBeHidden();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  });
});

test("settings: Theme sits beside Density under Display, is kept on reload, and follows the rail's toggle", async ({ page }) => {
  await page.goto("/dev/settings");
  const display = page.getByRole("region", { name: "Display" });
  const theme = display.getByRole("group", { name: "Theme" });
  await expect(display.getByRole("group", { name: "Density" })).toBeVisible();
  await expect(theme.getByRole("button", { name: "System" })).toHaveAttribute("aria-pressed", "true");

  await theme.getByRole("button", { name: "Dark" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(theme.getByRole("button", { name: "Dark" })).toHaveAttribute("aria-pressed", "true");

  // The rail's toggle writes the same attribute; Settings follows it without a reload.
  await page.evaluate(() => (document.documentElement.dataset.theme = "light"));
  await expect(theme.getByRole("button", { name: "Light" })).toHaveAttribute("aria-pressed", "true");

  await theme.getByRole("button", { name: "System" }).click();
  await expect(page.locator("html")).not.toHaveAttribute("data-theme");
  await page.reload();
  await expect(page.locator("html")).not.toHaveAttribute("data-theme");
  await expect(theme.getByRole("button", { name: "System" })).toHaveAttribute("aria-pressed", "true");
});

test("settings: a long area name that does not fit ends in an ellipsis and keeps the whole name as its title", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/dev/settings?part=areas");
  const name = "A longer area name that runs to forty";
  const field = page.getByRole("region", { name: "Areas" }).getByRole("textbox", { name: `Rename ${name}`, exact: true });

  await expect(field).toHaveAttribute("title", name);
  const drawn = await field.evaluate((el) => ({ cut: el.scrollWidth > el.clientWidth, overflow: getComputedStyle(el).textOverflow }));
  expect(drawn).toEqual({ cut: true, overflow: "ellipsis" });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});

test.describe("tags", () => {
  test("the index lists tags with open counts and opens a tag's page", async ({ page }) => {
    await page.goto("/dev/tags");
    await expect(page.getByRole("heading", { level: 1, name: "Tags" })).toBeVisible();
    await expect(page.getByRole("link", { name: /^Deep work\s*1 open$/ })).toBeVisible();

    await page.getByRole("link", { name: /^errands/ }).click();
    await expect(page).toHaveURL(/\/dev\/tags\/errands$/);
    await expect(page.getByRole("heading", { level: 1, name: "errands" })).toBeVisible();
    await expect(page.getByText("3 open, 1 done, 1 note.")).toBeVisible();
  });

  test("a tag whose name has a space opens from its link", async ({ page }) => {
    await page.goto("/dev/tags");
    await page.getByRole("link", { name: /^Deep work/ }).click();
    await expect(page).toHaveURL(/\/dev\/tags\/Deep%20work$/);
    await expect(page.getByRole("heading", { level: 1, name: "Deep work" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Write the launch brief" })).toBeVisible();
  });

  test("a row opens the item beside the list, and removing the tag there takes it off the page", async ({ page }) => {
    await page.goto("/dev/tags/errands");
    await page.getByRole("button", { name: "Renew passport" }).click();
    const details = page.getByRole("complementary", { name: "Details" });
    await expect(details.getByRole("textbox", { name: "Title" })).toHaveValue("Renew passport");

    await details.getByRole("button", { name: "Remove tag errands" }).click();
    await expect(page.getByRole("button", { name: "Renew passport" })).toHaveCount(0);
    await expect(page.getByText("2 open, 1 done, 1 note.")).toBeVisible();
  });

  test("a name that is no tag says so", async ({ page }) => {
    await page.goto("/dev/tags/nothing-here");
    await expect(page.getByText("No tag is called nothing-here.")).toBeVisible();
  });
});

test("settings: a tag can be renamed, and deleted after a yes", async ({ page }) => {
  await page.goto("/dev/settings");
  const tags = page.getByRole("region", { name: "Tags" });
  const travel = tags.getByRole("textbox", { name: "Rename #travel", exact: true });
  await expect(travel).toHaveValue("travel");

  await travel.fill("#trips");
  await travel.press("Enter");
  const trips = tags.getByRole("textbox", { name: "Rename #trips", exact: true });
  await expect(trips).toHaveValue("trips");

  await tags.getByRole("button", { name: "Delete #trips" }).click();
  await tags.getByRole("group", { name: /^Delete #trips\?/ }).getByRole("button", { name: "Yes" }).click();
  await expect(trips).toHaveCount(0);
  await expect(tags.getByRole("listitem")).toHaveCount(4);
});

test.describe("inbox", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/dev/inbox");
  });

  test("an item can be planned for a picked day, and leaves the inbox", async ({ page }) => {
    const list = page.getByRole("region", { name: "Items with no day" });
    const later = new Date(Date.now() + 10 * 86_400_000).toISOString().slice(0, 10);

    await list.getByRole("button", { name: "Plan for: Return the library books" }).click();
    const choices = list.getByRole("group", { name: "Plan Return the library books for" });
    await expect(choices.getByRole("button", { name: "Today" })).toBeFocused();
    await choices.getByLabel("Another day").fill(later);
    await choices.getByRole("button", { name: "Plan", exact: true }).click();

    await expect(
      page.getByRole("status").filter({ hasText: /^Return the library books is planned for \w+day \d+ \w+( \d{4})?\.$/ }),
    ).toBeVisible();
    await expect(list.getByRole("button", { name: "Return the library books" })).toHaveCount(0);
    await expect(page.getByText("4 to plan")).toBeVisible();
  });

  test("Escape closes the day choices and returns to the button", async ({ page }) => {
    const list = page.getByRole("region", { name: "Items with no day" });
    const plan = list.getByRole("button", { name: "Plan for: Book the dentist" });

    await plan.click();
    await expect(list.getByRole("group", { name: "Plan Book the dentist for" })).toBeVisible();
    await page.keyboard.press("Escape");

    await expect(list.getByRole("group")).toHaveCount(0);
    await expect(plan).toBeFocused();
    await expect(plan).toHaveAttribute("aria-expanded", "false");
  });

  test("a tick marks an item done in place, and can be undone", async ({ page }) => {
    const done = page.getByRole("checkbox", { name: "Done: Book the dentist" });

    await done.focus();
    await page.keyboard.press("Space");
    await expect(page.getByRole("status").filter({ hasText: "Book the dentist is done." })).toBeVisible();
    await expect(done).toBeChecked();
    await expect(page.getByText("4 to plan")).toBeVisible();

    await done.focus();
    await page.keyboard.press("Space");
    await expect(page.getByRole("status").filter({ hasText: "Book the dentist is open again." })).toBeVisible();
    await expect(page.getByRole("button", { name: "Plan for: Book the dentist" })).toBeVisible();
  });

  test("a failed plan puts the item back and says so", async ({ page }) => {
    await page.getByLabel("Make saves fail").check();
    await page.getByRole("button", { name: "Plan for: Book the dentist" }).click();
    await page.getByRole("button", { name: "Tomorrow" }).click();

    await expect(page.getByRole("status").filter({ hasText: "That move did not save, so it is back where it was. Try again." })).toBeVisible();
    await expect(page.getByRole("button", { name: "Plan for: Book the dentist" })).toBeFocused();
  });

  test("a title opens the item beside the list", async ({ page }) => {
    await page.getByRole("button", { name: /^Pack for the coast/ }).click();
    await expect(page).toHaveURL(/\?item=f2000000-0000-4000-8000-000000000003$/);
    await expect(
      page.getByRole("complementary", { name: "Details" }).getByRole("heading", { name: "Pack for the coast" }),
    ).toBeVisible();
  });

  test("an empty inbox says so", async ({ page }) => {
    await page.goto("/dev/inbox?empty");
    await expect(page.getByText("Nothing here now")).toBeVisible();
    await expect(page.getByText("Anything you capture without a day lands here, safe until you plan it.")).toBeVisible();

    await page.getByLabel("Capture anything").fill("Fix the gate");
    await page.getByLabel("Capture anything").press("Enter");
    await expect(page.getByRole("button", { name: "Plan for: Fix the gate" })).toBeVisible();
    await expect(page.getByText("1 to plan")).toBeVisible();
  });
});

test.describe("lists", () => {
  test("checklists show open first with their progress, a repeating one once", async ({ page }) => {
    await page.goto("/dev/lists");
    await expect(page.getByRole("heading", { level: 1, name: "Lists" })).toBeVisible();
    await expect(page.getByText("4 open · 1 done")).toBeVisible();
    await expect(page.getByRole("list").first().locator("button:not([data-reorder-handle])")).toHaveText([
      "Ideas for the garden",
      "Pack for the coast",
      "Launch day",
      /^Weekly reset\s*, repeats$/,
      "Move the flat, done",
    ]);
    await expect(page.getByRole("button", { name: "Pack for the coast", exact: true })).toHaveAccessibleDescription("1 of 3 done Home");
    await expect(page.getByRole("button", { name: /^Weekly reset/ })).toHaveAccessibleDescription(
      "Repeats every week on Sunday",
    );
    await expect(page.getByRole("button", { name: "Ideas for the garden", exact: true })).toHaveAccessibleDescription("No lines yet");
  });

  test("a row opens the checklist beside the list, and ticking a line there moves its progress", async ({ page }) => {
    await page.goto("/dev/lists");
    const row = page.getByRole("button", { name: "Pack for the coast", exact: true });
    await row.click();
    await expect(page).toHaveURL(/\?item=f3000000-0000-4000-8000-000000000001$/);
    const details = page.getByRole("complementary", { name: "Details" });
    await expect(details.getByRole("textbox", { name: "Title" })).toHaveValue("Pack for the coast");

    // The box is drawn by a glyph over a visually hidden input, so it is ticked from the keyboard.
    await details.getByRole("checkbox", { name: "Sunscreen" }).focus();
    await page.keyboard.press("Space");
    await expect(row).toHaveAccessibleDescription("2 of 3 done Home");
  });

  test("a new checklist opens at once, ready for its lines", async ({ page }) => {
    await page.goto("/dev/lists?empty");
    await expect(page.getByText("No checklists", { exact: true })).toBeVisible();
    await expect(page.getByText(/^No checklists here yet/)).toBeVisible();

    await page.getByRole("button", { name: "New checklist" }).click();
    const field = page.getByRole("textbox", { name: "New checklist" });
    await expect(field).toBeFocused();
    await field.fill("Groceries for Sunday");
    await field.press("Enter");
    const details = page.getByRole("complementary", { name: "Details" });
    await expect(details.getByRole("textbox", { name: "Title" })).toHaveValue("Groceries for Sunday");
    await expect(page.getByText("1 open", { exact: true })).toBeVisible();

    await details.getByRole("textbox", { name: "Add a line" }).fill("Bread");
    await details.getByRole("textbox", { name: "Add a line" }).press("Enter");
    await expect(page.getByRole("button", { name: "Groceries for Sunday" })).toHaveAccessibleDescription("0 of 1 done");
  });

  test("a failed capture keeps the words and says so", async ({ page }) => {
    await page.goto("/dev/lists");
    await page.getByLabel("Make every save fail").check();
    const field = page.getByRole("textbox", { name: "New checklist" });
    await field.fill("Car service");
    await field.press("Enter");
    await expect(page.getByText("That did not save. Your words are still here, so try again.")).toBeVisible();
    await expect(field).toHaveValue("Car service");
    await expect(page.getByRole("complementary", { name: "Details" })).toHaveCount(0);
  });
});

const SWITCHES = [
  { path: "/dev/day", from: "Book the dentist", to: "Take vitamins", grid: true },
  { path: "/dev/calendar", from: "Renew passport", to: "Book the dentist", grid: true },
  { path: "/dev/inbox", from: "Pack for the coast", to: "Return the library books" },
];

for (const { path, from, to, grid } of SWITCHES) {
  test(`${path}: while the next item opens, the one still showing cannot be used`, async ({ page }) => {
    await page.goto(path);
    const details = page.getByRole("complementary", { name: "Details" });
    const insideInert = () => details.locator("h2").evaluate((h) => h.closest("[inert]") !== null);
    // A click on a grid block shows it in brief; a double-click opens the panel.
    const open = async (title: string) => {
      const target = page.getByRole("button", { name: new RegExp(`^${title}(?:[ ,]|$)`) }).first();
      if (grid) await target.dblclick();
      else await target.click();
    };
    await open(from);
    await expect(details.getByRole("heading", { name: from })).toBeVisible();
    await expect(details).toHaveAttribute("aria-busy", "false");

    // Holds the server's answer for the next item, so the switch stays part way for as long as the test needs.
    let release!: () => void;
    const held = new Promise<void>((resolve) => (release = resolve));
    await page.route(
      (url) => url.searchParams.has("_rsc"),
      async (route) => {
        await held;
        await route.continue();
      },
    );
    await open(to);

    await expect(details).toHaveAttribute("aria-busy", "true");
    await expect(details.getByRole("heading", { name: from })).toBeVisible();
    expect(await insideInert()).toBe(true);

    release();
    await expect(details.getByRole("heading", { name: to })).toBeVisible();
    await expect(details).toHaveAttribute("aria-busy", "false");
    expect(await insideInert()).toBe(false);
  });
}

test.describe("on a phone", () => {
  test.use({ viewport: { width: 375, height: 812 } });

  test("a row opens its details in view with focus there, and Close returns focus to the row", async ({ page }) => {
    await page.goto("/dev/lists");
    const row = page.getByRole("button", { name: "Launch day", exact: true });
    await row.click();
    const details = page.getByRole("complementary", { name: "Details" });
    await expect(details.getByRole("textbox", { name: "Title" })).toHaveValue("Launch day");

    await expect(details.first()).toBeFocused();
    await expect(details.getByRole("link", { name: "Close details" })).toBeInViewport();
    await expect(details.getByRole("textbox", { name: "Title" })).toBeInViewport();

    await details.getByRole("link", { name: "Close details" }).click();
    await expect(details).toHaveCount(0);
    await expect(row).toBeFocused();
    await expect(row).toBeInViewport();
  });

  test("a block opens its details in view with focus there", async ({ page }) => {
    await page.goto("/dev/day");
    await hydrated(page);
    await page.getByRole("button", { name: /^Design sync[ ,]/ }).dblclick();
    const details = page.getByRole("complementary", { name: "Details" });
    await expect(details.getByRole("heading", { name: "Design sync" })).toBeInViewport();
    await expect(details.first()).toBeFocused();
  });
});

test("with a mouse, the grid's help lives in the Guide and shows no press-and-hold hint", async ({ page }) => {
  await page.goto("/dev/day");
  // Only a description: clipped to a pixel, so nothing prints beside the grid.
  expect((await page.getByText(/^Arrow keys move between items/).boundingBox())!.width).toBeLessThanOrEqual(1);
  await expect(page.getByRole("button", { name: /^Design sync[ ,]/ })).toHaveAccessibleDescription(/D marks it done/);
  await page.keyboard.press("?");
  const guide = page.getByRole("dialog", { name: "Guide" });
  await expect(guide.getByRole("heading", { name: "The time grid" })).toBeVisible();
  await expect(guide.getByRole("heading", { name: "Keyboard shortcuts" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(guide).toBeHidden();
  // The Inbox tray's how-to is a description only: clipped to a pixel, never printed beside the chips.
  expect((await page.getByText(/^No day yet\. Drag one onto the grid/).boundingBox())!.width).toBeLessThanOrEqual(1);
  await expect(page.getByRole("region", { name: "Inbox", exact: true })).toHaveAccessibleDescription(/Drag one onto the grid/);
});

test.describe("on a touch phone", () => {
  test.use({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true });

  test("the grid says to press and hold before dragging, and keeps the key help for screen readers", async ({
    page,
  }) => {
    await page.goto("/dev/day");
    await hydrated(page);
    await expect(page.getByRole("region", { name: "Inbox", exact: true })).toHaveAccessibleDescription(/press and hold one first/);
    await expect(page.locator("kbd", { hasText: /^C$/ })).toBeHidden();

    expect((await page.getByText(/^Arrow keys move between items/).boundingBox())!.width).toBeLessThanOrEqual(1);
    await expect(page.getByRole("button", { name: /^Design sync[ ,]/ })).toHaveAccessibleDescription(/D marks it done/);
    // A phone's Guide opens from the More sheet (shell.spec.ts), which this page has no dock for; the key opens it too.
    await page.keyboard.press("?");
    const guide = page.getByRole("dialog", { name: "Guide" });
    // The capture words above it are long; the dialog scrolls, so the grid topic is reached by scrolling.
    await guide.getByRole("heading", { name: "The time grid" }).scrollIntoViewIfNeeded();
    await expect(guide.getByRole("heading", { name: "The time grid" })).toBeInViewport();
    const edges = await guide.evaluate((el) => {
      const r = el.getBoundingClientRect();
      return { left: r.left, right: r.right, width: window.innerWidth };
    });
    expect(edges.left).toBeGreaterThanOrEqual(0);
    expect(edges.right).toBeLessThanOrEqual(edges.width);
    await guide.getByRole("button", { name: "Close" }).tap();
    await expect(guide).toBeHidden();
  });

  test("the detail panel's icon buttons are 44px touch targets, and a tag's remove button at least 24px", async ({
    page,
  }) => {
    await page.goto("/dev/detail?item=00000000-0000-4000-8000-000000000001");
    const details = page.getByRole("complementary", { name: "Details" });
    await details.getByRole("button", { name: /^More for / }).first().tap();
    await expect(details.getByRole("button", { name: /^Make .* a task$/ }).first()).toBeVisible();
    await expect(details.getByRole("button", { name: /^Remove tag / }).first()).toBeVisible();
    const small = await details.locator("button").evaluateAll((buttons: HTMLButtonElement[]) =>
      buttons
        .filter((b) => b.offsetParent && !b.textContent?.trim())
        .map((b) => ({ name: b.getAttribute("aria-label") ?? "", ...b.getBoundingClientRect().toJSON() }))
        .filter((r) => {
          const min = r.name.startsWith("Remove tag ") ? 24 : 44;
          return r.width < min || r.height < min;
        })
        .map((r) => `${r.name} ${r.width}x${r.height}`),
    );
    expect(small).toEqual([]);
  });
});
