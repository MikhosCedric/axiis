import AxeBuilder from "@axe-core/playwright";
import { expect, type APIRequestContext, type BrowserContext, type Page } from "@playwright/test";
import { hydrated, pinClock, SESSION_COOKIE, sessionSecret, signedIn } from "./session";

// The weekly review on its own in-memory account (`axiis-e2e-account=review`): a fixed week far from any real
// today (Monday 3 to Sunday 9 June 2030, in UTC), with today pinned to Sunday 9 June at 17:00, so nothing below
// depends on when the tests run. Each test starts from fresh fixtures.

const ACCOUNT = "review";

const reset = (request: APIRequestContext) =>
  request.post("/dev/e2e-session", { headers: { cookie: `${SESSION_COOKIE}=${sessionSecret()}; axiis-e2e-account=${ACCOUNT}` } });

async function axe(page: Page) {
  const { violations } = await new AxeBuilder({ page }).analyze();
  return violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(" ")}`);
}

async function prepare(context: BrowserContext, request: APIRequestContext, baseURL: string | undefined) {
  expect((await reset(request)).status()).toBe(204);
  await context.addCookies([{ name: "axiis-e2e-account", value: ACCOUNT, url: baseURL }]);
  await pinClock(context, "2030-06-09T17:00", baseURL!);
}

const stepHeading = (page: Page) => page.locator("#review-step");
const rowOf = (page: Page, title: string) => page.locator("li[data-quick]").filter({ hasText: title });

signedIn.describe("weekly review", () => {
  signedIn.describe.configure({ mode: "serial" });
  signedIn.use({ timezoneId: "UTC", viewport: { width: 1280, height: 1000 } });

  signedIn.beforeEach(async ({ context, request, baseURL }) => {
    await prepare(context, request, baseURL);
  });

  signedIn("walks every step with the keyboard, acting on rows along the way", async ({ page }) => {
    signedIn.setTimeout(90_000);
    await page.goto("/review");
    await hydrated(page);

    // 1. Done this week: by area, last week's left out.
    await expect(stepHeading(page)).toHaveText("Done this week");
    await expect(page.getByText("3 things were marked done this week.")).toBeVisible();
    await expect(page.getByText("Draft the report")).toBeVisible();
    await expect(page.getByText("Book the dentist")).toBeVisible();
    await expect(page.getByText("Last week's errand")).toHaveCount(0);
    await expect(page.getByRole("link", { name: /Done this week/ })).toHaveAttribute("aria-current", "step");

    // ] steps on, and the step is in the address.
    await page.keyboard.press("]");
    await expect(page).toHaveURL(/\/review\?step=leftover$/);
    await expect(stepHeading(page)).toHaveText("Left over");
    await expect(stepHeading(page)).toBeFocused();

    // 2. Left over: plan one for a day of the coming week, mark one done... then Undo it.
    await expect(page.getByText("2 items planned for earlier days are still open.")).toBeVisible();
    const gate = rowOf(page, "Fix the gate");
    await gate.getByRole("combobox", { name: "Day to plan Fix the gate for" }).selectOption("2030-06-12");
    await gate.getByRole("button", { name: "Plan Fix the gate" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Fix the gate is planned for Wednesday 12 June." })).toBeVisible();
    await expect(gate).toHaveCount(0);

    const sam = rowOf(page, "Reply to Sam");
    await sam.getByRole("button", { name: "Mark Reply to Sam done" }).click();
    await expect(sam).toHaveCount(0);
    // The page has drawn the saved state (Reply to Sam is gone from the server's list too) before Undo.
    await expect(page.getByText("Nothing is left over from earlier days.")).toBeVisible();
    await page.getByRole("button", { name: "Undo" }).click();
    await expect(rowOf(page, "Reply to Sam")).toBeVisible();

    // A refresh keeps the step.
    await page.reload();
    await hydrated(page);
    await expect(stepHeading(page)).toHaveText("Left over");
    await expect(page.getByText("1 item planned for an earlier day is still open.")).toBeVisible();
    await rowOf(page, "Reply to Sam").getByRole("button", { name: "Move to Inbox: Reply to Sam" }).click();
    await expect(page.getByText("Nothing is left over from earlier days.")).toBeVisible();

    // 3. Inbox: what just moved is there; plan one.
    await page.getByRole("link", { name: "Next: Inbox" }).click();
    await expect(page).toHaveURL(/step=inbox$/);
    await expect(rowOf(page, "Reply to Sam")).toBeVisible();
    const photos = rowOf(page, "Sort the photos");
    await photos.getByRole("button", { name: "Plan Sort the photos" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Sort the photos is planned for tomorrow." })).toBeVisible();
    await expect(photos).toHaveCount(0);

    // 4. Due soon: within fourteen days only; Confirm holds the row, Plan updates its line.
    await page.keyboard.press("]");
    await expect(stepHeading(page)).toHaveText("Due soon");
    await expect(rowOf(page, "Renew the insurance")).toContainText("Due Wednesday 12 June");
    await expect(rowOf(page, "Pay the council tax")).toBeVisible();
    await expect(page.getByText("Plan the autumn trip")).toHaveCount(0);
    const confirm = page.getByRole("button", { name: "Confirm Pay the council tax" });
    await confirm.click();
    await expect(confirm).toHaveAttribute("aria-pressed", "true");
    const insurance = rowOf(page, "Renew the insurance");
    await insurance.getByRole("combobox").selectOption("2030-06-11");
    await insurance.getByRole("button", { name: "Plan Renew the insurance" }).click();
    await expect(rowOf(page, "Renew the insurance")).toContainText("Planned Tuesday 11 June");

    // 5. Next week: what was planned along the way shows on its day.
    await page.keyboard.press("]");
    await expect(stepHeading(page)).toHaveText("Next week");
    const monday = page.locator("li").filter({ hasText: "Monday 10 June" });
    await expect(monday).toContainText("3 planned");
    for (const title of ["Team planning", "Call the plumber", "Sort the photos"]) await expect(monday).toContainText(title);
    await expect(page.locator("li").filter({ hasText: "Wednesday 12 June" })).toContainText("Fix the gate");

    // 6. Finish, and [ steps back.
    await page.keyboard.press("]");
    await expect(stepHeading(page)).toHaveText("Finish");
    await expect(page.getByRole("link", { name: "Go to the Week" })).toBeVisible();
    await page.keyboard.press("[");
    await expect(stepHeading(page)).toHaveText("Next week");

    // The browser's Back walks the steps too.
    await page.goBack();
    await expect(stepHeading(page)).toHaveText("Finish");
  });

  signedIn("Move all to Inbox takes every left over item, and Undo puts them back", async ({ page }) => {
    await page.goto("/review?step=leftover");
    await hydrated(page);
    await page.getByRole("button", { name: "Move all to Inbox" }).click();
    await expect(page.getByRole("status").filter({ hasText: "2 items are in the Inbox." })).toBeVisible();
    await expect(page.getByText("Nothing is left over from earlier days.")).toBeVisible();
    await page.getByRole("button", { name: "Undo" }).click();
    await expect(rowOf(page, "Fix the gate")).toBeVisible();
    await expect(rowOf(page, "Reply to Sam")).toBeVisible();
  });

  signedIn("Delete takes a left over row away with Undo", async ({ page }) => {
    await page.goto("/review?step=leftover");
    await hydrated(page);
    await rowOf(page, "Fix the gate").getByRole("button", { name: "Delete Fix the gate" }).click();
    await expect(rowOf(page, "Fix the gate")).toHaveCount(0);
    await page.getByRole("button", { name: "Undo" }).click();
    await expect(rowOf(page, "Fix the gate")).toBeVisible();
  });

  signedIn("is reached by G then R and from the Week (the palette entry is unit-tested)", async ({ page }) => {
    await page.goto("/week");
    await hydrated(page);
    await page.getByRole("link", { name: "Weekly review" }).click();
    await expect(page).toHaveURL(/\/review$/);
    await hydrated(page);
    await page.goto("/today");
    await hydrated(page);
    await page.keyboard.press("g");
    await page.keyboard.press("r");
    await expect(page).toHaveURL(/\/review$/);
    await expect(page.getByRole("heading", { level: 1, name: "Weekly review" })).toBeVisible();
  });

  signedIn("follows a Sunday week start: the week began today", async ({ page, context, baseURL }) => {
    await context.addCookies([{ name: "week-start", value: "sunday", url: baseURL }]);
    await page.goto("/review");
    await expect(page.getByText("Nothing was marked done this week.")).toBeVisible();
    await page.goto("/review?step=next");
    await expect(page.locator("li").filter({ hasText: "Sunday 16 June" })).toBeVisible();
  });
});

const VARIANTS = [
  { name: "light", colorScheme: "light", viewport: { width: 1280, height: 900 } },
  { name: "dark", colorScheme: "dark", viewport: { width: 1280, height: 900 } },
  { name: "375px", colorScheme: "light", viewport: { width: 375, height: 812 } },
] as const;

for (const variant of VARIANTS) {
  signedIn.describe(`weekly review axe, ${variant.name}`, () => {
    signedIn.describe.configure({ mode: "serial" });
    signedIn.use({ timezoneId: "UTC", colorScheme: variant.colorScheme, viewport: variant.viewport });

    // Reads only, and never resets: the tests above change this account in parallel, and a reset would pull it from under them.
    signedIn("every step is axe clean", async ({ page, context, baseURL }) => {
      // Six pages, each with a full axe pass.
      signedIn.setTimeout(90_000);
      await context.addCookies([{ name: "axiis-e2e-account", value: ACCOUNT, url: baseURL }]);
      await pinClock(context, "2030-06-09T17:00", baseURL!);
      for (const step of ["", "?step=leftover", "?step=inbox", "?step=due", "?step=next", "?step=finish"]) {
        await page.goto(`/review${step}`);
        await hydrated(page);
        await expect(stepHeading(page)).toBeVisible();
        expect(await axe(page), step || "done").toEqual([]);
        // Nothing runs off the side at phone width.
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      }
    });
  });
}
