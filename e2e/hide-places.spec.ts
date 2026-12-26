import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";
import { hydrated, signedIn } from "./session";

// Leaving pages out of the menus. The choice is a cookie of this browser, so the shared account is only read.

const box = (page: Page, name: string) => page.getByRole("list", { name: "Pages in the menu" }).getByRole("checkbox", { name });
const said = (page: Page, text: string) => expect(page.getByRole("status").filter({ hasText: text })).toBeVisible();

async function openDisplay(page: Page) {
  await page.goto("/settings");
  await hydrated(page);
  const list = page.getByRole("list", { name: "Pages in the menu" });
  if (!(await list.isVisible())) await page.getByRole("link", { name: "Display" }).click();
  await expect(list).toBeVisible();
}

signedIn.describe("on a computer", () => {
  signedIn.use({ viewport: { width: 1280, height: 900 } });

  signedIn("an unticked page leaves the side panel, still opens, and is named there while it is open", async ({ page }) => {
    await openDisplay(page);
    const nav = page.getByRole("navigation", { name: "Primary" });
    await expect(nav.getByRole("link", { name: "Goals" })).toBeVisible();
    // The side panel never lists the review or the countdowns, so there is nothing to choose.
    await expect(page.getByRole("list", { name: "Pages in the menu" }).getByRole("checkbox")).toHaveCount(5);

    await box(page, "Goals").focus();
    await page.keyboard.press("Space");
    await said(page, "Goals is hidden on this device.");
    await expect(nav.getByRole("link", { name: "Goals" })).toHaveCount(0);
    await expect(nav.getByRole("link", { name: "Lists" })).toBeVisible();
    const { violations } = await new AxeBuilder({ page }).include("#main").analyze();
    expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(" ")}`)).toEqual([]);

    await page.reload();
    await hydrated(page);
    await expect(nav.getByRole("link", { name: "Goals" })).toHaveCount(0);

    await page.keyboard.press("g");
    await page.keyboard.press("o");
    await expect(page).toHaveURL(/\/goals$/);
    await expect(nav.getByRole("link", { name: "Goals" })).toHaveAttribute("aria-current", "page");
    await nav.getByRole("link", { name: "Notes" }).click();
    await expect(page).toHaveURL(/\/notes$/);
    await expect(nav.getByRole("link", { name: "Goals" })).toHaveCount(0);

    await openDisplay(page);
    await expect(box(page, "Goals")).not.toBeChecked();
    await box(page, "Goals").focus();
    await page.keyboard.press("Space");
    await said(page, "Goals is shown on this device.");
    await expect(nav.getByRole("link", { name: "Goals" })).toBeVisible();
  });
});

signedIn.describe("on a phone", () => {
  signedIn.use({ viewport: { width: 375, height: 760 }, hasTouch: true });

  signedIn("an unticked page leaves More, and the tabs, Search and Settings stay", async ({ page }) => {
    await openDisplay(page);
    await expect(page.getByRole("list", { name: "Pages in the menu" }).getByRole("checkbox")).toHaveCount(7);
    // Two quick choices on a part opened by a tap used to load the whole document again (src/lib/use-refresh.ts).
    const documents: string[] = [];
    page.on("request", (r) => r.isNavigationRequest() && documents.push(r.url()));
    for (const name of ["Timetable", "Weekly review"]) {
      await page.getByRole("list", { name: "Pages in the menu" }).getByText(name, { exact: true }).tap();
      await said(page, `${name} is hidden on this device.`);
    }
    await page.getByRole("button", { name: "More", exact: true }).tap();
    const pages = page.getByRole("list", { name: "Pages", exact: true });
    await expect(pages.getByRole("link")).toHaveText(["Lists", "Goals", "Countdowns", "Done", "Tags", "Search", "Settings"]);
    expect(documents).toEqual([]);
  });
});
