import AxeBuilder from "@axe-core/playwright";
import { expect, type APIRequestContext, type Page } from "@playwright/test";
import { hydrated, SESSION_COOKIE, sessionSecret, signedIn } from "./session";

// The templates account is the fixtures again ("Packing for Lisbon" with two lines, no day), kept apart because these tests change it.
const reset = (request: APIRequestContext) =>
  request.post("/dev/e2e-session", { headers: { cookie: `${SESSION_COOKIE}=${sessionSecret()}; axiis-e2e-account=templates` } });

signedIn.describe.configure({ mode: "serial" });
signedIn.use({ timezoneId: "Europe/London" });

signedIn.beforeEach(async ({ page, request, baseURL }) => {
  expect((await reset(request)).status()).toBe(204);
  await page.context().addCookies([{ name: "axiis-e2e-account", value: "templates", url: baseURL }]);
});

const packingRows = (page: Page) => page.locator("main").getByRole("button", { name: /^Packing for Lisbon/ });

async function saveFromMenu(page: Page) {
  await page.goto("/lists");
  await hydrated(page);
  await packingRows(page).first().click({ button: "right" });
  const menu = page.getByRole("menu", { name: "Actions for Packing for Lisbon" });
  await menu.getByRole("menuitem", { name: "Save as template" }).click();
  await expect(page.getByText("“Packing for Lisbon” is saved as a template.")).toBeVisible();
}

async function axe(page: Page) {
  const { violations } = await new AxeBuilder({ page }).analyze();
  // Serious and critical, as e2e/a11y.spec.ts checks every page.
  const bad = violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  expect(bad.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(", ")}`)).toEqual([]);
}

signedIn.describe("templates", () => {
  signedIn("a checklist saved from its menu comes back as a fresh copy from the palette", async ({ page }) => {
    await saveFromMenu(page);
    await expect(packingRows(page)).toHaveCount(1);

    await page.keyboard.press("Control+k");
    const dialog = page.getByRole("dialog", { name: "Search and commands" });
    await dialog.getByRole("combobox").fill("template");
    await dialog.getByRole("option", { name: "New from template: Packing for Lisbon" }).click();
    await expect(dialog.getByRole("status")).toHaveText("“Packing for Lisbon” is added from its template with 2 lines, in the Inbox.");
    await page.keyboard.press("Escape");

    // The copy is a second checklist with both lines, open (the source has one done).
    await expect(packingRows(page)).toHaveCount(2);
    await expect(page.locator("main").getByText("0/2")).toBeVisible();
  });

  signedIn("capture takes /t and a name, the Lists page offers the template, and Settings renames and deletes it", async ({ page }) => {
    await saveFromMenu(page);

    await page.locator("#template-picker").selectOption({ label: "Packing for Lisbon" });
    await expect(packingRows(page)).toHaveCount(2);

    await page.goto("/inbox");
    await hydrated(page);
    const capture = page.getByRole("textbox", { name: /Capture/ });
    await capture.fill("/t lisbon");
    await expect(page.getByText("New from template “Packing for Lisbon”")).toBeVisible();
    await capture.press("Enter");
    await expect(page.getByRole("status").filter({ hasText: "is added from its template" })).toBeVisible();
    await expect(packingRows(page)).toHaveCount(3);

    await page.goto("/settings#templates");
    await hydrated(page);
    const name = page.getByRole("textbox", { name: "Rename the template Packing for Lisbon" });
    await name.fill("Trip");
    await name.press("Enter");
    await expect(page.getByRole("textbox", { name: "Rename the template Trip" })).toBeVisible();
    await axe(page);
    await page.getByRole("button", { name: "Delete the template Trip" }).click();
    await page.getByRole("group", { name: /Delete this template/ }).getByRole("button", { name: "Yes" }).click();
    await expect(page.getByText("No templates yet.")).toBeVisible();
  });

  signedIn("Save as template sits in the detail panel, and the page stays axe clean at 375px in dark", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.emulateMedia({ colorScheme: "dark" });
    await page.goto("/lists");
    await hydrated(page);
    await packingRows(page).first().click();
    await page.getByRole("button", { name: "Save as template" }).click();
    await expect(page.getByText("“Packing for Lisbon” is saved as a template.")).toBeVisible();
    await page.goto("/lists");
    await hydrated(page);
    await expect(page.locator("#template-picker")).toBeVisible();
    await axe(page);
  });
});
