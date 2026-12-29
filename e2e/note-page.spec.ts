import { expect, test } from "@playwright/test";
import { hydrated } from "./session";

const NOTE = "/dev/notes/00000000-0000-4000-8000-000000000020";

test("a note with nothing linking to it says nothing about that, and its area is the app's own picker", async ({ page }) => {
  await page.goto("/dev/notes");
  await hydrated(page);
  await page.getByRole("button", { name: "New note" }).click();
  const title = page.getByRole("textbox", { name: "Title", exact: true });
  await expect(title).toBeFocused();
  // The caret marks where typing goes; a box round an empty title read as an error.
  await expect(title).toHaveCSS("outline-style", "none");
  const about = page.getByRole("complementary", { name: "About this note" });
  await expect(about.getByRole("button", { name: "Link a task or note" })).toBeVisible();
  await expect(about.getByRole("region", { name: "Linked from" })).toHaveCount(0);

  await about.getByRole("button", { name: "Area: No area" }).click();
  const choice = about.getByRole("menuitemradio").nth(1);
  const name = (await choice.innerText()).trim();
  await choice.click();
  await expect(about.getByRole("button", { name: `Area: ${name}` })).toBeVisible();
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });

  test("every writing tool is on screen without scrolling the toolbar", async ({ page }) => {
    await page.goto(NOTE);
    await hydrated(page);
    const bar = page.getByRole("group", { name: "Formatting" });
    await expect(bar.getByRole("button", { name: "Checklist" })).toBeInViewport({ ratio: 1 });
    expect(await bar.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
  });
});
