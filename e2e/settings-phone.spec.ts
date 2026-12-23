import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";
import { hydrated, signedIn } from "./session";

// Settings on a phone: a short list, and each part on its own page (src/features/account/settings-frame.tsx).

signedIn.use({ timezoneId: "UTC", viewport: { width: 375, height: 740 }, hasTouch: true, isMobile: true });

signedIn.beforeEach(({ context, baseURL }) => context.addCookies([{ name: "axiis-e2e-account", value: "settings", url: baseURL }]));

const list = (page: Page) => page.getByRole("navigation", { name: "Settings", exact: true });
const title = (page: Page) => page.getByRole("heading", { level: 1 });
const toList = (page: Page) => page.getByRole("link", { name: "Settings", exact: true });

signedIn("a part opens from the list without asking the server, and every way back returns to the list", async ({ page }) => {
  await page.goto("/inbox");
  await page.goto("/settings");
  await hydrated(page);
  await expect(title(page)).toHaveText("Settings", { useInnerText: true });
  await expect(page.getByRole("region", { name: "Areas" })).toBeHidden();

  const asked: string[] = [];
  page.on("request", (r) => r.url().includes("/settings") && asked.push(r.url()));
  await list(page).getByRole("link", { name: "Display" }).click();
  await expect(title(page)).toHaveText("Display", { useInnerText: true });
  await expect(title(page)).toBeFocused();
  await expect(page).toHaveURL(/\/settings\?part=display$/);
  await expect(page.getByRole("group", { name: "Theme" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Areas" })).toBeHidden();
  await expect(list(page)).toHaveCount(0);

  await toList(page).click();
  await expect(list(page).getByRole("link", { name: "Display" })).toBeFocused();
  await list(page).getByRole("link", { name: /^Areas/ }).click();
  await expect(page.getByRole("region", { name: "Areas" })).toBeVisible();
  await page.goBack();
  await expect(title(page)).toHaveText("Settings", { useInnerText: true });
  expect(asked).toEqual([]);

  // Going in and out left nothing behind: Back leaves Settings.
  await page.getByRole("link", { name: "Back" }).click();
  await expect(page).toHaveURL(/\/inbox$/);
});

signedIn("a link to a part, or to a line inside one, opens it, and it stays open on a reload", async ({ page }) => {
  await page.goto("/settings#export");
  await expect(title(page)).toHaveText("Your data and help", { useInnerText: true });
  await expect(page.getByRole("link", { name: "Export your data" })).toBeVisible();
  await page.reload();
  await expect(title(page)).toHaveText("Your data and help", { useInnerText: true });
  await hydrated(page);
  await toList(page).click();
  await expect(list(page)).toBeVisible();
  await expect(page).toHaveURL(/\/settings$/);
});

// One test a part: a full scan is slow on a busy runner, and eight in one test outlast its time.
for (const scheme of ["light", "dark"] as const) {
  for (const part of ["", "areas", "tags", "templates", "display", "reminders", "calendar-feed", "your-data"]) {
    signedIn(`${part || "the list"} reads well in ${scheme}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await page.goto(part ? `/settings?part=${part}` : "/settings");
      await hydrated(page);
      const { violations } = await new AxeBuilder({ page }).analyze();
      expect(violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(" ")}`)).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
    });
  }
}
