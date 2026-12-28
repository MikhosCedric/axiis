import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";
import { hydrated, SESSION_COOKIE, sessionSecret, signedIn } from "./session";

// Restoring an exported file on an in-memory account kept for this file (`axiis-e2e-account=restore`), which starts
// with no items and the areas Work, Home and Health.

const ACCOUNT = "restore";
const uid = (n: number) => `1b6e1c5d-2f3a-4e8b-8c7d-${String(n).padStart(12, "0")}`;
const at = "2026-12-01T09:00:00.000Z";

const item = (n: number, title: string, over: object = {}) => ({
  id: uid(n), type: "task", title, body: null, status: "open", areaId: null, parentId: null, position: n, startAt: null, endAt: null, scheduledOn: null,
  dueOn: null, rrule: null, seriesId: null, originalOn: null, estimateMinutes: null, completedAt: null, createdAt: at, updatedAt: at, deletedAt: null, ...over,
});

/** An export of another account: a class, three items in it, one of them deleted, and a tag. */
const FILE = {
  version: 1,
  exportedAt: at,
  user: { id: "0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d", email: "ana@example.com", createdAt: at },
  areas: [{ id: uid(90), name: "Biology", position: 1, color: "moss", createdAt: at, updatedAt: at, deletedAt: null, archivedAt: null }],
  items: [item(1, "Read chapter four", { areaId: uid(90) }), item(2, "Label the diagram", { parentId: uid(1) }), item(3, "Old errand", { deletedAt: at })],
  links: [],
  tags: [{ id: uid(80), name: "exam", color: "plum", createdAt: at, updatedAt: at }],
  itemTags: [{ itemId: uid(1), tagId: uid(80), createdAt: at, updatedAt: at }],
};

const chosen = (text: string) => ({ name: "axiis-export-2026-12-01.json", mimeType: "application/json", buffer: Buffer.from(text) });
const row = (page: Page) => page.locator("#restore");

async function choose(page: Page, text: string) {
  const picker = page.waitForEvent("filechooser");
  await row(page).getByRole("button", { name: "Restore from a file" }).click();
  await (await picker).setFiles(chosen(text));
}

async function openData(page: Page) {
  await page.goto("/settings");
  await hydrated(page);
  const part = page.getByRole("link", { name: "Your data and help" });
  if (!(await row(page).isVisible())) await part.click();
  await expect(row(page)).toBeVisible();
}

// One at a time across the whole file: every group empties the same account, so two side by side wipe each other's work.
signedIn.describe.configure({ mode: "serial" });

for (const [name, viewport] of [
  ["a computer", { width: 1280, height: 900 }],
  ["a phone", { width: 375, height: 760 }],
] as const) {
  signedIn.describe(`restoring a file on ${name}`, () => {
    signedIn.use({ viewport });

    signedIn.beforeEach(async ({ context, request, baseURL }) => {
      const reset = await request.post("/dev/e2e-session", { headers: { cookie: `${SESSION_COOKIE}=${sessionSecret()}; axiis-e2e-account=${ACCOUNT}` } });
      expect(reset.status()).toBe(204);
      await context.addCookies([{ name: "axiis-e2e-account", value: ACCOUNT, url: baseURL }]);
    });

    signedIn("says what the file adds, adds it, and a second time adds nothing", async ({ page }) => {
      await openData(page);
      await choose(page, JSON.stringify(FILE));
      await expect(row(page).getByRole("status")).toHaveText("This adds 2 items, 1 area and 1 tag.");
      await expect(row(page).getByRole("button", { name: "Restore", exact: true })).toBeFocused();
      const { violations } = await new AxeBuilder({ page }).include("#restore").analyze();
      expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(" ")}`)).toEqual([]);

      await page.keyboard.press("Enter");
      await expect(row(page).getByRole("status")).toHaveText("Restored: 2 items, 1 area and 1 tag.");
      await expect(row(page).getByRole("button", { name: "Restore from a file" })).toBeFocused();

      await choose(page, JSON.stringify(FILE));
      await expect(row(page).getByRole("status")).toHaveText("Nothing to put back. 2 items are already here.");

      await page.goto("/inbox");
      await expect(page.getByRole("main").getByText("Read chapter four")).toBeVisible();
      await expect(page.getByText("Old errand")).toHaveCount(0);
    });

    signedIn("changes nothing on Cancel, or for a file that is not an export", async ({ page }) => {
      await openData(page);
      await choose(page, JSON.stringify(FILE));
      await row(page).getByRole("button", { name: "Cancel" }).click();
      await expect(row(page).getByRole("status")).toHaveText("Nothing was changed.");
      await choose(page, "{}");
      await expect(row(page).getByRole("alert")).toContainText("This is not a file Axiis exported.");
      await page.goto("/inbox");
      await hydrated(page);
      await expect(page.getByText("Read chapter four")).toHaveCount(0);
    });
  });
}
