import AxeBuilder from "@axe-core/playwright";
import { expect } from "@playwright/test";
import { hydrated, signedIn } from "./session";

// Read-only on the calendar, Settings and the public pages, so these tests share the account and run side by side.

signedIn("Help leads back into the app for someone signed in, and says nothing about signing in", async ({ page }) => {
  await page.goto("/help");
  await expect(page.getByRole("banner").getByRole("link", { name: "Open Axiis" })).toHaveAttribute("href", "/");
  await expect(page.getByRole("link", { name: "Sign in", exact: true })).toHaveCount(0);
});

signedIn.describe("a block in a narrow column", () => {
  signedIn.use({ viewport: { width: 375, height: 760 } });

  signedIn("shows when it starts whole, and still says when it ends", async ({ page, baseURL }) => {
    await page.context().addCookies([{ name: "axiis-e2e-account", value: "navigation", url: baseURL }]);
    await page.goto("/week");
    await hydrated(page);
    const block = page.getByRole("button", { name: /^Yoga .* to .*, / });
    const until = block.getByText(/^\s*to /);
    await expect(until).toHaveCount(1);
    await expect(until).toBeHidden();
    const { violations } = await new AxeBuilder({ page }).withRules(["label-content-name-mismatch"]).analyze();
    expect(violations.flatMap((v) => v.nodes.map((n) => n.html.slice(0, 200)))).toEqual([]);

    await page.setViewportSize({ width: 1440, height: 900 });
    await expect(until).toBeVisible();
  });
});

signedIn("an area's row keeps its buttons until the pointer or the keyboard is on it", async ({ page, isMobile, baseURL }) => {
  signedIn.skip(isMobile, "A touch screen has them under More");
  await page.context().addCookies([{ name: "axiis-e2e-account", value: "navigation", url: baseURL }]);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/settings");
  await hydrated(page);
  const areas = page.locator("#main").getByRole("region", { name: "Areas" });
  const row = areas.getByRole("listitem").first();
  const actions = row.locator("[id*='-manage-']");
  await page.mouse.move(0, 0);
  await expect(actions).toHaveCSS("opacity", "0");
  await row.hover();
  await expect(actions).toHaveCSS("opacity", "1");
  await page.mouse.move(0, 0);
  await expect(actions).toHaveCSS("opacity", "0");
  await row.getByRole("textbox").focus();
  await expect(actions).toHaveCSS("opacity", "1");
});
