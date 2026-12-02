import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";
import { hydrated, pinClock, signedIn } from "./session";

// Backlinks on the real signed-in routes (the in-memory account, docs/e2e-session.md): a note links a task with
// the editor's [[ autocomplete, and the task's details list the note under "Linked from".

const PASSPORT = "e2e00000-0000-4000-8000-000000000001";
const taskDetails = `/today?item=${PASSPORT}`;

signedIn.use({ timezoneId: "Europe/Lisbon" });

async function blockingAxe(page: Page) {
  const { violations } = await new AxeBuilder({ page }).analyze();
  return violations
    .filter((v) => v.impact === "serious" || v.impact === "critical")
    .map((v) => ({ rule: v.id, help: v.help, targets: v.nodes.map((n) => n.target.join(" ")) }));
}

/** A fresh note with a unique title, so runs and other specs sharing the account do not collide. */
async function newNote(page: Page, title: string): Promise<string> {
  await page.goto("/notes?q=zzz-none");
  await hydrated(page);
  await page.getByRole("button", { name: "New note" }).click();
  await expect(page).toHaveURL(/\/notes\/[0-9a-f-]{36}$/);
  await hydrated(page);
  await page.getByRole("textbox", { name: "Title", exact: true }).fill(title);
  return page.url();
}

signedIn.beforeEach(async ({ context, baseURL }) => {
  await pinClock(context, "10:00", baseURL!);
});

signedIn("a note links a task with [[, and the task lists it under Linked from, which opens the note", async ({ page }) => {
  const title = `Passport notes ${Date.now()}`;
  const noteUrl = await newNote(page, title);
  const editor = page.locator('[contenteditable="true"]');
  await editor.click();
  await page.keyboard.type("Bring photos for [[Renew pass");
  // The task, not the notes from other runs whose text names it.
  const option = page.getByRole("option", { name: /^Renew passport\s*Task/ });
  await expect(option).toBeVisible();
  const optionId = await option.getAttribute("id");
  // Arrow keys stay in the editor and move the active option; the editor names it.
  for (let i = 0; i < 12 && (await option.getAttribute("aria-selected")) !== "true"; i++) await page.keyboard.press("ArrowDown");
  await expect(option).toHaveAttribute("aria-selected", "true");
  await expect(editor).toHaveAttribute("aria-activedescendant", optionId!);
  expect(await blockingAxe(page)).toEqual([]);
  await page.keyboard.press("Enter");
  await expect(editor.locator(`a[href="/today?item=${PASSPORT}"]`)).toHaveText("Renew passport");
  await expect(page.getByRole("listbox", { name: "Link to" })).toHaveCount(0);
  // The pick links at once: Connected lists the task.
  await expect(page.getByRole("region", { name: "Connected" }).getByRole("link", { name: /Renew passport/ })).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "Saved" })).toBeVisible();

  await page.goto(taskDetails);
  await hydrated(page);
  const details = page.getByRole("complementary", { name: "Details" });
  const linkedFrom = details.getByRole("region", { name: "Linked from" });
  await expect(linkedFrom.getByRole("link", { name: new RegExp(title) })).toBeVisible();
  expect(await blockingAxe(page)).toEqual([]);

  await linkedFrom.getByRole("link", { name: new RegExp(title) }).click();
  await expect(page).toHaveURL(noteUrl);
  await expect(page.getByRole("textbox", { name: "Title", exact: true })).toHaveValue(title);
});

signedIn("Linked from leaves out a deleted note and shows it again once restored", async ({ page }) => {
  const title = `Short-lived ${Date.now()}`;
  await newNote(page, title);
  await page.getByRole("region", { name: "Connected" }).getByRole("button", { name: "Link a task or note" }).click();
  await page.getByRole("combobox", { name: "Find a task or note to link" }).fill("Renew passport");
  await page.getByRole("option", { name: /Renew passport/ }).click();
  await expect(page.getByRole("region", { name: "Connected" }).getByRole("link", { name: /Renew passport/ })).toBeVisible();

  await page.getByRole("button", { name: "Delete this note" }).click();
  await page.getByRole("group", { name: "Delete this note?" }).getByRole("button", { name: "Yes" }).click();
  await expect(page).toHaveURL(/\/notes\?deleted=/);
  const listUrl = page.url();

  await page.goto(taskDetails);
  await hydrated(page);
  const details = page.getByRole("complementary", { name: "Details" });
  await expect(details.getByRole("region", { name: "Notes" })).toBeVisible();
  await expect(details.getByRole("link", { name: new RegExp(title) })).toHaveCount(0);

  await page.goto(listUrl);
  await hydrated(page);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByText("Note is back.")).toBeVisible();

  await page.goto(taskDetails);
  await hydrated(page);
  await expect(details.getByRole("region", { name: "Linked from" }).getByRole("link", { name: new RegExp(title) })).toBeVisible();
});

signedIn("[[ offers Create note for a title nothing has, and links the new note", async ({ page }) => {
  const fresh = `Seed list ${Date.now()}`;
  await newNote(page, `Planting ${Date.now()}`);
  const editor = page.locator('[contenteditable="true"]');
  await editor.click();
  await page.keyboard.type(`See [[${fresh}`);
  const create = page.getByRole("option", { name: new RegExp(`Create note “${fresh}”`) });
  await expect(create).toBeVisible();
  await create.click();
  await expect(editor.locator('a[href^="/notes/"]')).toHaveText(fresh);
  await expect(page.getByRole("region", { name: "Connected" }).getByRole("link", { name: new RegExp(fresh) })).toBeVisible();
});

for (const variant of [
  { name: "dark", colorScheme: "dark" as const, viewport: { width: 1280, height: 800 } },
  { name: "375px", colorScheme: "light" as const, viewport: { width: 375, height: 812 } },
]) {
  signedIn.describe(variant.name, () => {
    signedIn.use({ colorScheme: variant.colorScheme, viewport: variant.viewport });

    signedIn(`Linked from has no serious or critical axe violations (${variant.name})`, async ({ page }) => {
      const title = `Axe check ${Date.now()}`;
      await newNote(page, title);
      await page.getByRole("region", { name: "Connected" }).getByRole("button", { name: "Link a task or note" }).click();
      await page.getByRole("combobox", { name: "Find a task or note to link" }).fill("Renew passport");
      await page.getByRole("option", { name: /Renew passport/ }).click();
      await expect(page.getByRole("region", { name: "Connected" }).getByRole("link", { name: /Renew passport/ })).toBeVisible();
      expect(await blockingAxe(page)).toEqual([]);

      await page.goto(taskDetails);
      await hydrated(page);
      const linkedFrom = page.getByRole("region", { name: "Linked from" });
      await expect(linkedFrom.getByRole("link", { name: new RegExp(title) })).toBeVisible();
      await linkedFrom.getByRole("link", { name: new RegExp(title) }).focus();
      await expect(linkedFrom.getByRole("link", { name: new RegExp(title) })).toBeFocused();
      expect(await blockingAxe(page)).toEqual([]);
    });
  });
}
