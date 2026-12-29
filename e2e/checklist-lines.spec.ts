import { expect, test } from "@playwright/test";
import { hydrated } from "./session";

const PACK = "/dev/lists?item=f3000000-0000-4000-8000-000000000001";

test("an open checklist's row says what is left on it, and a done one does not", async ({ page }) => {
  await page.goto("/dev/lists");
  await hydrated(page);
  const rows = page.getByRole("list").first().getByRole("listitem");
  await expect(rows.filter({ hasText: "Pack for the coast" })).toContainText("Sunscreen, Walking boots");
  await expect(rows.filter({ hasText: "Move the flat" })).not.toContainText("Boxes");
});

test("a checklist opens on its lines, before its type, area and dates", async ({ page }) => {
  await page.goto(PACK);
  await hydrated(page);
  const panel = page.getByRole("complementary", { name: "Details" });
  const lines = panel.getByRole("region", { name: "Lines" });
  await expect(lines.getByRole("textbox", { name: "Add a line" })).toBeVisible();
  const order = await panel.evaluate((el) => {
    const at = (s: string) => [...el.querySelectorAll("*")].indexOf(el.querySelector(s)!);
    return at('section input[type="checkbox"]') < at('[role="group"][aria-label="When"]');
  });
  expect(order).toBe(true);
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });

  test("a line is one row, and its actions wait behind its More button", async ({ page }) => {
    await page.goto(PACK);
    await hydrated(page);
    const panel = page.getByRole("complementary", { name: "Details" });
    const lines = panel.getByRole("region", { name: "Lines" });
    const first = lines.getByRole("listitem").first();
    await expect(first).toBeVisible();
    expect((await first.boundingBox())!.height).toBeLessThan(56);
    await expect(first.getByRole("button", { name: "Delete Sunscreen" })).toBeHidden();

    const more = first.getByRole("button", { name: "More for Sunscreen" });
    await more.tap();
    await expect(more).toHaveAttribute("aria-expanded", "true");
    await first.getByRole("button", { name: "Move Sunscreen down" }).tap();
    await expect(lines.getByRole("checkbox").nth(1)).toHaveAccessibleName("Sunscreen");
  });
});
