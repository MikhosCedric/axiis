import AxeBuilder from "@axe-core/playwright";
import { expect, type APIRequestContext, type Page } from "@playwright/test";
import { hydrated, pinClock, SESSION_COOKIE, sessionSecret, signedIn } from "./session";

// Archive, on its own in-memory account (`axiis-e2e-account=archive`): Work holds "Draft the budget"
// (20 May 2099) and "Sort the receipts" (no day); Home holds "Water the ferns"; "Winter coats" is a
// checklist with one line, "Wool scarf".

const reset = (request: APIRequestContext) =>
  request.post("/dev/e2e-session", { headers: { cookie: `${SESSION_COOKIE}=${sessionSecret()}; axiis-e2e-account=archive` } });

async function axe(page: Page) {
  const { violations } = await new AxeBuilder({ page }).analyze();
  return violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(" ")}`);
}

const main = (page: Page) => page.getByRole("main");

signedIn.describe("archive", () => {
  signedIn.describe.configure({ mode: "serial" });
  signedIn.use({ timezoneId: "Europe/Lisbon" });

  signedIn.beforeEach(async ({ context, request, baseURL }) => {
    expect((await reset(request)).status()).toBe(204);
    await context.addCookies([{ name: "axiis-e2e-account", value: "archive", url: baseURL }]);
    await pinClock(context, "10:00", baseURL!);
  });

  signedIn("a checklist archived from its More menu leaves Lists for Archived, and Unarchive brings it back", async ({ page }) => {
    await page.goto("/lists");
    await hydrated(page);
    const title = main(page).getByRole("button", { name: /^Winter coats/ });
    await title.focus();
    await page.keyboard.press(".");
    const menu = page.getByRole("menu", { name: "Actions for Winter coats" });
    await expect(menu).toBeVisible();
    expect(await axe(page)).toEqual([]);
    await menu.getByRole("menuitem", { name: "Archive" }).click();
    await expect(title).toHaveCount(0);
    await expect(page.getByText("Archived Winter coats.", { exact: false }).first()).toBeVisible();

    // The Archived section is folded shut at the foot of the page.
    const archived = page.getByRole("region", { name: /^Archived/ });
    await expect(archived).toBeVisible();
    const unarchive = archived.getByRole("button", { name: "Unarchive Winter coats" });
    await expect(unarchive).toBeHidden();
    await archived.getByText(/^Archived/).first().click();
    await expect(unarchive).toBeVisible();
    await expect(archived.getByText("Its one line is done").or(archived.getByText("0 of 1 done"))).toBeVisible();
    expect(await axe(page)).toEqual([]);

    // Search still finds it, marked.
    await page.goto("/search?q=coats");
    const hit = main(page).getByRole("listitem").filter({ hasText: "Winter coats" });
    await expect(hit.getByText("Archived", { exact: true })).toBeVisible();

    await page.goto("/lists");
    await hydrated(page);
    await page.getByRole("region", { name: /^Archived/ }).getByText(/^Archived/).first().click();
    await page.getByRole("button", { name: "Unarchive Winter coats" }).click();
    await expect(main(page).getByRole("button", { name: /^Winter coats/ })).toBeVisible();
    await expect(page.getByRole("region", { name: /^Archived/ })).toHaveCount(0);
  });

  signedIn("an archived area leaves the side panel and its items leave the views; Search and Archived still have them", async ({ page }) => {
    await page.goto("/inbox");
    await expect(main(page).getByText("Sort the receipts")).toBeVisible();

    await page.goto("/settings");
    await hydrated(page);
    const areas = page.getByRole("region", { name: "Areas" });
    await areas.getByRole("button", { name: "Archive Work" }).click();
    await expect(areas.getByRole("textbox", { name: "Rename Work" })).toHaveCount(0);
    await expect(areas.getByRole("button", { name: "Unarchive Work" })).toBeVisible();
    expect(await axe(page)).toEqual([]);

    // Gone from the side panel and the views.
    await page.goto("/today");
    await expect(page.getByRole("navigation", { name: "Primary" }).getByText("Work", { exact: true })).toHaveCount(0);
    await expect(main(page).getByText("Sort the receipts")).toHaveCount(0);
    await page.goto("/inbox");
    await expect(main(page).getByText("Sort the receipts")).toHaveCount(0);
    await page.goto("/day/2099-05-20");
    await expect(main(page).getByText("Draft the budget")).toHaveCount(0);
    await expect(main(page).getByText("Water the ferns").first()).toBeVisible();

    // Search finds it, marked as archived.
    await page.goto("/search?q=receipts");
    const hit = main(page).getByRole("listitem").filter({ hasText: "Sort the receipts" });
    await expect(hit.getByText("Archived", { exact: true })).toBeVisible();

    // The Archived page lists the area with what it holds.
    await page.goto("/settings/archived");
    await hydrated(page);
    await expect(page.getByRole("heading", { level: 1, name: "Archived" })).toBeVisible();
    const work = page.getByRole("region", { name: "Work" });
    await expect(work.getByText("Sort the receipts")).toBeVisible();
    await expect(work.getByText("Draft the budget")).toBeVisible();
    expect(await axe(page)).toEqual([]);

    // Unarchive puts everything back.
    await work.getByRole("button", { name: "Unarchive Work" }).click();
    await expect(page.getByText("Work is back, with its items.")).toBeVisible();
    await page.goto("/inbox");
    await expect(main(page).getByText("Sort the receipts")).toBeVisible();
  });

  signedIn("the archive pages pass axe in dark and at 375px", async ({ page, request }) => {
    await page.goto("/settings");
    await hydrated(page);
    await page.getByRole("region", { name: "Areas" }).getByRole("button", { name: "Archive Home" }).click();
    await expect(page.getByRole("button", { name: "Unarchive Home" })).toBeVisible();
    expect((await request.get("/settings/archived")).status()).toBe(200);
    for (const scheme of ["dark", "light"] as const) {
      await page.emulateMedia({ colorScheme: scheme });
      await page.setViewportSize({ width: 375, height: 800 });
      for (const path of ["/settings/archived", "/settings?part=areas", "/lists"]) {
        await page.goto(path);
        await hydrated(page);
        expect(await axe(page), `${path} in ${scheme} at 375px`).toEqual([]);
      }
    }
  });
});
