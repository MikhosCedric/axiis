import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { pick } from "./pick";
import { hydrated, SESSION_COOKIE, sessionHeader, signedIn } from "./session";

// The real signed-in routes, as the in-memory account from src/lib/supabase/fake-account.ts. See docs/e2e-session.md.

/** Tomorrow's date in the zone the app plans in: the tz cookie `signedIn` sets, or UTC without one. */
async function tomorrowForApp(page: Page): Promise<string> {
  const cookie = (await page.context().cookies()).find((c) => c.name === "tz");
  const timeZone = cookie ? decodeURIComponent(cookie.value) : "UTC";
  const today = new Intl.DateTimeFormat("en-CA", { timeZone }).format(new Date());
  const next = new Date(`${today}T00:00:00Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  return next.toISOString().slice(0, 10);
}

test("a wrong session cookie is sent to sign in like any stranger", async ({ context, page, baseURL }) => {
  await context.addCookies([{ name: SESSION_COOKIE, value: "0".repeat(64), url: baseURL }]);
  await page.goto("/today");
  await expect(page).toHaveURL("/login?next=%2Ftoday");
});

signedIn.describe("signed in", () => {
  signedIn.use({ timezoneId: "UTC" });

  signedIn("G then a letter goes to a page, and a lone letter does not", async ({ page }) => {
    await page.goto("/today");
    await hydrated(page);
    await page.keyboard.press("i");
    await expect(page).toHaveURL("/today");
    await page.keyboard.press("g");
    await page.keyboard.press("i");
    await expect(page).toHaveURL("/inbox");
    await page.keyboard.press("g");
    await page.keyboard.press("l");
    await expect(page).toHaveURL("/lists");
    // Tags is a letter, H, so it works on keyboards where # needs AltGr; # still goes there where it is a plain key.
    await page.keyboard.press("g");
    await page.keyboard.press("h");
    await expect(page).toHaveURL("/tags");
    await page.keyboard.press("g");
    await page.keyboard.press("l");
    await expect(page).toHaveURL("/lists");
    await page.keyboard.press("g");
    await page.keyboard.press("#");
    await expect(page).toHaveURL("/tags");
    await page.keyboard.press("g");
    await page.keyboard.press("s");
    await expect(page).toHaveURL("/search");
  });

  for (const path of ["/day/2026-02-30", "/day/abc", "/day/1969-12-31"]) {
    signedIn(`${path} answers 404 with the not-found page`, async ({ page }) => {
      const response = await page.goto(path);
      expect(response?.status()).toBe(404);
      await expect(page.getByRole("heading", { level: 1, name: "There is nothing at this address." })).toBeVisible();
    });
  }

  for (const path of [
    "/tags/errands",
    "/tags/no-such-tag",
    "/notes/e2e00000-0000-4000-8000-000000000005",
    "/notes/e2e00000-0000-4000-8000-000000000999",
  ]) {
    signedIn(`${path} has one h1`, async ({ page }) => {
      await page.goto(path);
      await expect(page.locator("main")).toBeVisible();
      await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    });
  }

  for (const id of ["e2e00000-0000-4000-8000-000000000001", "e2e00000-0000-4000-8000-000000000999"]) {
    signedIn(`an open item (${id.slice(-3)}) sits in one Details landmark, not one inside another`, async ({ page }) => {
      await page.goto(`/tags/errands?item=${id}`);
      await expect(page.getByRole("complementary", { name: "Details" })).toBeVisible();
      await expect(page.getByRole("complementary")).toHaveCount(1);
    });
  }

  signedIn("a full day and week render with no React key or hydration errors", async ({ page }) => {
    const errors: string[] = [];
    page.on("console", (m) => {
      if (m.type() === "error" && /unique "key"|Hydration/.test(m.text())) errors.push(`${page.url()}: ${m.text()}`);
    });
    const field = page.getByLabel("Capture anything");
    await page.goto("/today");
    for (let i = 0; i < 12; i++) {
      await field.fill(`Crowd ${i}${["", " 9:00", " tomorrow"][i % 3]}`);
      await field.press("Enter");
      await expect(field).toHaveValue("");
    }
    for (const path of ["/week", "/today", "/week"]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await page.waitForLoadState("networkidle");
    }
    expect(errors).toEqual([]);
  });

  for (const path of ["/search?q=%00", "/notes?q=%00", "/search?q=a%00b"]) {
    signedIn(`${path} hydrates without errors`, async ({ page }) => {
      const errors: string[] = [];
      page.on("console", (m) => {
        if (m.type() === "error") errors.push(m.text());
      });
      page.on("pageerror", (e) => errors.push(e.message));
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await page.waitForLoadState("networkidle");
      expect(errors).toEqual([]);
    });
  }

  signedIn("the landing page and /login send the account to Today", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveURL("/today");
    await page.goto("/login");
    await expect(page).toHaveURL("/today");
  });

  for (const [label, path, heading] of [
    ["Day", "/today", null],
    ["Week", "/week", null],
    ["Inbox", "/inbox", "Inbox"],
    ["Due", "/due", "Due"],
    ["Lists", "/lists", "Lists"],
    ["Tags", "/tags", "Tags"],
    ["Notes", "/notes", "Notes"],
  ] as const) {
    signedIn(`the nav rail's ${label} link opens ${path}`, async ({ page }) => {
      await page.goto(path === "/inbox" ? "/lists" : "/inbox");
      const nav = page.getByRole("navigation", { name: "Primary" });
      await nav.getByRole("link", { name: label, exact: true }).click();
      await expect(page).toHaveURL(path);
      await expect(nav.getByRole("link", { name: label, exact: true })).toHaveAttribute("aria-current", "page");
      await expect(page.getByRole("heading", { level: 1, ...(heading && { name: heading }) })).toBeVisible();
    });
  }

  signedIn("the rail's account menu opens Settings and marks the row current there", async ({ page }) => {
    await page.goto("/inbox");
    // A click before hydration opens nothing, and the menu link never appears.
    await hydrated(page);
    const nav = page.getByRole("navigation", { name: "Primary" });
    await nav.getByRole("button", { name: "Account" }).click();
    await nav.getByRole("group", { name: "Account" }).getByRole("link", { name: "Settings" }).click();
    await expect(page).toHaveURL("/settings");
    await expect(page.getByRole("heading", { level: 1, name: "Settings" })).toBeVisible();
    await expect(nav.getByRole("group", { name: "Account" })).toBeHidden();
    await nav.getByRole("button", { name: "Account" }).click();
    await expect(nav.getByRole("link", { name: "Settings" })).toHaveAttribute("aria-current", "page");
  });

  signedIn("the Search page is one choice away from the rail's search field", async ({ page }) => {
    await page.goto("/inbox");
    await hydrated(page);
    await page.getByRole("navigation", { name: "Primary" }).getByRole("button", { name: /^Search or go to/ }).click();
    await expect(page.getByRole("dialog", { name: "Search and commands" })).toBeVisible();
    await page.getByRole("option", { name: "Search", exact: true }).click();
    await expect(page).toHaveURL("/search");
    await expect(page.getByRole("heading", { level: 1, name: "Search" })).toBeVisible();
  });

  signedIn("a task captured on Today waits in the Inbox, and planned for tomorrow it shows on that day", async ({ page }) => {
    const title = `Call the plumber ${Date.now()}`;
    await page.goto("/today");
    await page.getByLabel("Capture anything").fill(title);
    await page.getByLabel("Capture anything").press("Enter");
    await expect(page.getByText(title).first()).toBeVisible();

    await page.goto("/inbox");
    const list = page.getByRole("region", { name: "Items with no day", exact: true });
    await list.getByRole("button", { name: `Plan for: ${title}` }).click();
    await list.getByRole("group", { name: `Plan ${title} for` }).getByRole("button", { name: "Tomorrow" }).click();
    await expect(page.getByRole("status").filter({ hasText: `${title} is planned for tomorrow.` })).toBeVisible();
    await expect(list.getByRole("button", { name: `Plan for: ${title}` })).toHaveCount(0);

    await page.goto(`/day/${await tomorrowForApp(page)}`);
    await expect(page.getByText(title).first()).toBeVisible();
  });

  signedIn("on another day's page a bare time plans for that day, and today-relative words keep their meaning", async ({ page }) => {
    const stamp = Date.now();
    const field = page.getByLabel("Capture anything");
    const preview = page.locator("#capture-preview");
    await page.goto("/day/2031-06-16");
    await hydrated(page);

    const call = `Call Sam ${stamp}`;
    await field.fill(`${call} 13:30`);
    await expect(preview).toHaveText("Understood: Monday 16 June 2031, 13:30");
    await field.press("Enter");
    await expect(page.locator("#capture-status")).toContainText("Planned for Monday 16 June 2031, 13:30");
    await expect(page.getByRole("button", { name: new RegExp(`^${call} 13:30, to 14:00, Monday 16 June`) })).toBeVisible();

    // "tomorrow" is the real tomorrow, not the day after the page's.
    const dentist = `Dentist ${stamp}`;
    await field.fill(`${dentist} tomorrow 9:00`);
    await expect(preview).toHaveText("Understood: tomorrow, 09:00");
    await field.press("Enter");
    await expect(page.locator("#capture-status")).toContainText("Planned for tomorrow, 09:00");

    // With no time, a line still waits in the Inbox.
    await field.fill(`Buy milk ${stamp}`);
    await expect(preview).toBeHidden();
    await field.press("Enter");
    await expect(page.locator("#capture-status")).toContainText("It is in the Inbox");

    await page.goto(`/day/${await tomorrowForApp(page)}`);
    await expect(page.getByRole("button", { name: new RegExp(`^${dentist} 09:00, to 09:30`) })).toBeVisible();
  });

  signedIn("one day of a series opens in the panel from Today, the List view and the Week", async ({ page }) => {
    const title = `Stretch ${Date.now()}`;
    const details = page.getByRole("complementary", { name: "Details" }).first();
    const chip = page.getByRole("button", { name: new RegExp(`^${title}\\s*, `) });
    // A click on a block shows it in brief; Enter on it opens the panel.
    const openBlock = async (block: Locator) => {
      await block.focus();
      await page.keyboard.press("Enter");
    };
    const expectOccurrenceOpen = async () => {
      await expect(page).toHaveURL(/[?&]item=[0-9a-f-]{36}(~|%7E)\d{4}-\d{2}-\d{2}(&|$)/);
      await expect(details.getByRole("textbox", { name: "Title" })).toHaveValue(title);
      await expect(details.getByText("This one", { exact: true })).toBeVisible();
      await expect(details.getByRole("button", { name: "Skip this one" })).toBeVisible();
    };

    await page.goto("/today");
    await page.getByLabel("Capture anything").fill(`${title} today`);
    await page.getByLabel("Capture anything").press("Enter");
    await openBlock(chip);
    await details.getByRole("button", { name: /^Repeat:/ }).click();
    await pick(details, "How often", "Every day");
    await expect(details.getByRole("status").filter({ hasText: /^Repeats every day/ })).toBeVisible();

    await page.goto("/today");
    await openBlock(chip);
    await expectOccurrenceOpen();
    await page.reload();
    await expectOccurrenceOpen();

    await page.goto("/today?view=list");
    await chip.click();
    await expectOccurrenceOpen();

    await page.goto("/week");
    await openBlock(chip.last());
    await expectOccurrenceOpen();
  });

  signedIn.describe("in New York", () => {
    signedIn.use({ timezoneId: "America/New_York" });

    const details = (page: Page) => page.getByRole("complementary", { name: "Details" });
    // The start and end as the fields read them, "01:30 to 04:00".
    const range = async (page: Page) => {
      const time = details(page).getByRole("group", { name: "Time" });
      return `${await time.getByLabel("Starts at").inputValue()} to ${await time.getByLabel("Ends at").inputValue()}`;
    };

    async function timeOnDay(page: Page, day: string, title: string) {
      await page.goto("/today");
      await page.getByLabel("Capture anything").fill(`${title} ${day}`);
      await page.getByLabel("Capture anything").press("Enter");
      await expect(page.locator("#capture-status")).toContainText("Planned for");
      await page.goto(`/day/${day}`);
      await page.getByRole("button", { name: new RegExp(`^${title}[ ,]`) }).focus();
      await page.keyboard.press("Enter");
      return details(page).getByRole("group", { name: "Time" });
    }

    async function typeTime(page: Page, time: Locator, start: string, end: string) {
      // With no time the fields are folded behind the Any time switch.
      if ((await time.getByLabel("Starts at").count()) === 0) await time.getByRole("switch", { name: "Any time" }).click();
      await time.getByLabel("Starts at").fill(start);
      await time.getByLabel("Ends at").fill(end);
      await time.getByLabel("Ends at").press("Enter");
    }

    signedIn("a typed end reads back as typed on both days the clocks change", async ({ page }) => {
      for (const [day, start, end] of [
        ["2026-03-08", "01:30", "04:00"],
        ["2026-11-01", "00:00", "23:59"],
      ]) {
        const time = await timeOnDay(page, day, `Night shift ${day} ${Date.now()}`);
        await typeTime(page, time, start, end);
        await expect(details(page).getByRole("status").filter({ hasText: `At ${start} now.` })).toBeVisible();
        await expect.poll(() => range(page)).toBe(`${start} to ${end}`);
        await page.reload();
        await expect.poll(() => range(page)).toBe(`${start} to ${end}`);
      }
    });

    signedIn("a start the clocks skip is refused, naming the first time that happens", async ({ page }) => {
      const time = await timeOnDay(page, "2026-03-08", `Early train ${Date.now()}`);
      await typeTime(page, time, "02:30", "03:30");
      await expect(
        details(page).getByRole("status").filter({ hasText: "02:30 does not happen on Sunday 8 March, when the clocks go forward. Try 03:00." }),
      ).toBeVisible();
      await page.reload();
      await expect(details(page).getByRole("button", { name: /^Planned for/ })).toHaveText(/^Sun 8 Mar( 2026)?$/);
      await expect(details(page).getByRole("group", { name: "Time" }).getByLabel("Starts at")).toHaveCount(0);
    });
  });

  signedIn("Due groups dated items, and a tick marks one done", async ({ page }) => {
    await page.goto("/due");
    const past = page.getByRole("region", { name: "Past due" });
    await expect(page.getByRole("heading", { level: 2, name: "Past due" })).toHaveCSS("text-transform", "none");
    await expect(past.getByText("File the tax form")).toBeVisible();
    await expect(past.getByText("Was due Wednesday 15 January 2020")).toBeVisible();
    await expect(page.getByRole("region", { name: "Later" }).getByText("Renew the lease")).toBeVisible();
    await expect(page.getByText("Renew passport")).toHaveCount(0);

    // The box is drawn by a glyph over a visually hidden input, so it is ticked from the keyboard.
    await past.getByRole("checkbox", { name: "Done: File the tax form" }).focus();
    await page.keyboard.press("Space");
    await expect(page.getByRole("status").filter({ hasText: "File the tax form" })).toHaveText("File the tax form is done.");

    await page.reload();
    await expect(page.getByRole("checkbox", { name: "Done: File the tax form" })).toBeChecked();
    await expect(page.getByText("Due Wednesday 15 January 2020")).toBeVisible();
  });

  signedIn("Today names what is left over from earlier days, and one can be moved to today", async ({ page }) => {
    await page.goto("/today");
    const strip = page.getByRole("region", { name: /earlier days? (is|are) still open/ });
    const row = strip.getByRole("button", { name: "Return the library books", exact: true });
    await expect(row).toBeVisible();
    await expect(strip.getByText("Planned Monday 3 February 2020")).toBeVisible();
    // Beside the day it is a flat section of the side column, and the column is the card like the rest of Today:
    // a hairline all round, a filled sheet, the house corner radius. No card in a card.
    const box = (el: Element) => {
      const s = getComputedStyle(el);
      return { top: s.borderTopWidth, bottom: s.borderBottomWidth, left: s.borderLeftWidth, fill: s.backgroundColor, radius: s.borderTopLeftRadius };
    };
    expect(await strip.evaluate(box)).toMatchObject({ top: "0px", left: "0px", radius: "0px" });
    const panel = await strip.evaluate((el) => {
      const p = el.closest("[data-day-layout] > div")!;
      const s = getComputedStyle(p);
      return { top: s.borderTopWidth, bottom: s.borderBottomWidth, left: s.borderLeftWidth, fill: s.backgroundColor, radius: s.borderTopLeftRadius };
    });
    expect(panel).toMatchObject({ top: "1px", bottom: "1px", left: "1px", radius: "18px" });
    expect(panel.fill).not.toBe("rgba(0, 0, 0, 0)");
    await strip.getByRole("button", { name: /^Move to today\s*: Return the library books$/ }).click();
    await expect(page.getByRole("status").filter({ hasText: "Return the library books is on today." })).toBeVisible();
    await expect(row).toHaveCount(0);
  });

  signedIn("Lists and Tags show the account's checklist and tag", async ({ page }) => {
    const packing = page.getByRole("listitem").filter({ hasText: "Packing for Lisbon" });
    await page.goto("/lists");
    await expect(packing).toContainText("1 of 2 done");
    await page.reload();
    await expect(packing).toContainText("1 of 2 done");

    await page.goto("/tags");
    await page.getByRole("link", { name: /errands/ }).click();
    await expect(page).toHaveURL("/tags/errands");
    const passport = page.getByRole("checkbox", { name: "Done: Renew passport" });
    await expect(passport).not.toBeChecked();
    await page.reload();
    await expect(passport).not.toBeChecked();
  });

  signedIn("Density tightens the rows of a list, and is kept on reload", async ({ page }) => {
    const rowPadding = async () => {
      await page.goto("/lists");
      return page.getByRole("list").filter({ hasText: "Packing for Lisbon" }).getByRole("listitem").first().evaluate((el) => getComputedStyle(el).paddingTop);
    };
    expect(await rowPadding()).toBe("10px");

    await page.goto("/settings");
    await page.getByRole("button", { name: "Compact" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-density", "compact");
    expect(await rowPadding()).toBe("4px");
    await expect(page.locator("html")).toHaveAttribute("data-density", "compact");

    await page.goto("/settings");
    await page.getByRole("button", { name: "Spacious" }).click();
    await expect(page.locator("html")).not.toHaveAttribute("data-density", "compact");
    expect(await rowPadding()).toBe("10px");
  });

  signedIn("Settings names the account and exports its data", async ({ page, request }) => {
    await page.goto("/settings");
    await expect(page.getByText("Signed in as e2e@axiis.invalid")).toBeVisible();

    const exported = await request.get("/settings/export", { headers: sessionHeader() });
    expect(exported.status()).toBe(200);
    const body = await exported.json();
    expect(body.user.email).toBe("e2e@axiis.invalid");
    expect(body.areas.map((a: { name: string }) => a.name)).toEqual(["Work", "Home", "Health"]);
    expect(body.items.map((i: { title: string }) => i.title)).toContain("Packing for Lisbon");
  });

  signedIn("a deleted note can be undone from the list, and Back returns to where the note was opened", async ({ page }) => {
    await page.goto("/notes?q=zzz-none");
    await hydrated(page);
    await page.getByRole("button", { name: "New note" }).click();
    await expect(page).toHaveURL(/\/notes\/[0-9a-f-]{36}$/);
    await hydrated(page);
    const noteUrl = page.url();
    await page.getByRole("link", { name: "Back" }).click();
    await expect(page).toHaveURL(/\/notes\?q=zzz-none$/);

    await page.goto(noteUrl);
    await hydrated(page);
    await page.getByRole("button", { name: "Delete this note" }).click();
    await page.getByRole("group", { name: "Delete this note?" }).getByRole("button", { name: "Yes" }).click();
    await expect(page).toHaveURL(/\/notes\?deleted=/);
    await expect(page.getByRole("status").filter({ hasText: "Note deleted." })).toBeVisible();
    await page.getByRole("button", { name: "Undo" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Note is back." })).toBeVisible();
  });

  signedIn("numbered lists, checklists and links in a note survive a reload", async ({ page }) => {
    await page.goto("/notes?q=zzz-none");
    await hydrated(page);
    await page.getByRole("button", { name: "New note" }).click();
    await expect(page).toHaveURL(/\/notes\/[0-9a-f-]{36}$/);
    await hydrated(page);
    const noteUrl = page.url();
    const editor = page.locator('[contenteditable="true"]');
    const saved = page.getByRole("status").filter({ hasText: "Saved" });

    await editor.click();
    await page.getByRole("button", { name: "Numbered list" }).click();
    await page.keyboard.type("first step");
    await page.keyboard.press("Enter");
    await page.keyboard.type("second step");
    await page.keyboard.press("Enter");
    await page.keyboard.press("Enter");
    await page.getByRole("button", { name: "Checklist" }).click();
    await page.keyboard.type("buy milk");
    await page.keyboard.press("Enter");
    await page.keyboard.press("Enter");
    await page.keyboard.type("see https://example.com/page now");
    await expect(page.getByText("That did not save. Try again.")).toHaveCount(0);
    await expect(saved).toBeVisible();

    await page.goto(noteUrl);
    await hydrated(page);
    const again = page.locator('[contenteditable="true"]');
    await expect(again.locator("ol li")).toHaveText(["first step", "second step"]);
    await expect(again.locator("ul[data-type='taskList'] li")).toHaveText([/buy milk$/]);
    await expect(again.locator('a[href="https://example.com/page"]')).toBeVisible();
  });

  signedIn("a task's details link an existing note and unlink it again", async ({ page }) => {
    await page.goto("/day/2099-05-20?item=e2e00000-0000-4000-8000-000000000007");
    await hydrated(page);
    const details = page.getByRole("complementary", { name: "Details" });
    await details.getByRole("button", { name: "Add a note" }).click();
    await details.getByRole("combobox", { name: "Find a task or note to link" }).fill("Garden");
    await details.getByRole("option", { name: /Garden through the winter/ }).click();
    await expect(details.getByRole("link", { name: "Garden through the winter" })).toBeVisible();

    await details.getByRole("button", { name: "Unlink Garden through the winter" }).click();
    await expect(details.getByRole("link", { name: "Garden through the winter" })).toHaveCount(0);
  });

  signedIn("signing out returns to sign in and ends the session", async ({ page }) => {
    await page.goto("/today");
    await hydrated(page);
    await page.getByRole("button", { name: "Account" }).click();
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL("/login");
    await page.goto("/today");
    await expect(page).toHaveURL("/login?next=%2Ftoday");
  });

  signedIn("the Part of link switches to the parent the way any item switch does, busy until it arrives", async ({ page }) => {
    await page.goto("/day/2099-05-20?item=e2e00000-0000-4000-8000-000000000004");
    await hydrated(page);
    const details = page.getByRole("complementary", { name: "Details" });
    await expect(details.getByRole("textbox", { name: "Title", exact: true })).toHaveValue("Adapter plug");
    await expect(details).toHaveAttribute("aria-busy", "false");
    // The sheet is its own lazy chunk, hydrated after the page marks itself hydrated. A click in that gap is a plain
    // link's full page load, which never shows busy, so wait until React has attached the link's click handler.
    const partOf = details.getByRole("link", { name: "Part of Packing for Lisbon" });
    await expect.poll(() => partOf.evaluate((el) => Object.keys(el).some((k) => k.startsWith("__reactProps")))).toBe(true);

    let release!: () => void;
    const held = new Promise<void>((resolve) => (release = resolve));
    await page.route(
      (url) => url.searchParams.has("_rsc"),
      async (route) => {
        await held;
        await route.continue();
      },
    );
    await partOf.click();
    await expect(details).toHaveAttribute("aria-busy", "true");
    expect(await details.locator("h2").evaluate((h) => h.closest("[inert]") !== null)).toBe(true);

    release();
    await expect(details.getByRole("textbox", { name: "Title", exact: true })).toHaveValue("Packing for Lisbon");
    await expect(details).toHaveAttribute("aria-busy", "false");
    await expect(page).toHaveURL(/\/day\/2099-05-20\?item=e2e00000-0000-4000-8000-000000000002$/);
  });

  signedIn("a note's last words are saved before a side panel link opens the next page", async ({ page }) => {
    await page.goto("/notes?q=zzz-none");
    await hydrated(page);
    await page.getByRole("button", { name: "New note" }).click();
    await expect(page).toHaveURL(/\/notes\/[0-9a-f-]{36}$/);
    await hydrated(page);
    const title = `Typed then left ${Date.now()}`;
    await page.getByRole("textbox", { name: "Title", exact: true }).fill(title);
    // A click that does not move focus, as Safari's does on a link, so the title field's own blur save never runs.
    await page.getByRole("navigation", { name: "Primary" }).first().getByRole("link", { name: /^Notes/ }).dispatchEvent("click");
    await expect(page).toHaveURL(/\/notes$/);
    await expect(page.getByRole("link", { name: new RegExp(title) })).toBeVisible();
  });

  for (const width of [390, 1440]) {
    signedIn(`the notes list has what a note was just called, though it was fetched ahead, at ${width}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      await page.goto("/notes?q=zzz-none");
      await hydrated(page);
      await page.getByRole("button", { name: "New note" }).click();
      await expect(page).toHaveURL(/\/notes\/[0-9a-f-]{36}$/);
      await page.waitForLoadState("networkidle");
      const title = `Renamed at ${width} ${Date.now()}`;
      await page.getByRole("textbox", { name: "Title", exact: true }).fill(title);
      await expect(page.getByText("Saved", { exact: true })).toBeVisible();
      await page.getByRole("link", { name: /^Notes/ }).filter({ visible: true }).first().click();
      await expect(page).toHaveURL(/\/notes$/);
      const row = page.getByRole("link", { name: new RegExp(title) });
      await expect(row).toBeVisible();

      // Deleted, it is gone from the list fetched ahead as well.
      await row.click();
      await page.getByRole("button", { name: "Delete this note" }).click();
      await page.getByRole("group", { name: "Delete this note?" }).getByRole("button", { name: "Yes" }).click();
      await expect(page).toHaveURL(/\?deleted=/);
      await page.getByRole("link", { name: /^Inbox/ }).filter({ visible: true }).first().click();
      await expect(page).toHaveURL(/\/inbox$/);
      await page.getByRole("link", { name: /^Notes/ }).filter({ visible: true }).first().click();
      await expect(page).toHaveURL(/\/notes$/);
      await expect(page.getByRole("heading", { level: 1, name: "Notes" })).toBeVisible();
      await expect(row).toHaveCount(0);
    });
  }

  for (const path of ["/today", "/inbox", "/due", "/settings"]) {
    signedIn(`${path} has no serious or critical axe violations`, async ({ page }) => {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      const { violations } = await new AxeBuilder({ page }).analyze();
      const blocking = violations
        .filter((v) => v.impact === "serious" || v.impact === "critical")
        .map((v) => ({ rule: v.id, impact: v.impact, help: v.help, targets: v.nodes.map((n) => n.target.join(" ")) }));
      expect(blocking).toEqual([]);
    });
  }
});
