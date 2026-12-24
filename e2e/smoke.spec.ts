import { expect, test } from "@playwright/test";
import { hydrated, signedIn } from "./session";

// The main flows in a few steps, tagged @smoke so the Firefox and WebKit projects (playwright.config.ts) run only
// these, while Chrome or Edge runs them with the rest of the suite. Titles carry the browser's name and a stamp, so
// every engine can run this file at once against the one in-memory account without reading another's rows.

test("@smoke the sign-in page loads and takes an address", async ({ page }) => {
  await page.goto("/login");
  await hydrated(page);
  await expect(page.getByText("New here? The same link makes your account.")).toBeVisible();
  const email = page.getByLabel("Email address");
  await email.fill("someone@example.com");
  await expect(email).toHaveValue("someone@example.com");
  await expect(page.getByRole("button", { name: "Email me a sign-in link" })).toBeEnabled();
});

signedIn("@smoke capture an item, open it in the panel and mark it done", async ({ page, browserName }) => {
  // Three page loads: 13 to 26 of the usual 30 seconds in CI's WebKit on a good day. Each step keeps its own limit.
  signedIn.slow();
  const title = `Smoke ${browserName} ${Date.now()}`;
  await page.goto("/today");
  await hydrated(page);
  const field = page.getByLabel("Capture anything");
  await field.fill(title);
  await field.press("Enter");
  await expect(field).toHaveValue("");
  await expect(page.getByText(title).first()).toBeVisible();

  await page.goto("/inbox");
  await hydrated(page);
  const list = page.getByRole("region", { name: "Items with no day", exact: true });
  await list.getByText(title, { exact: true }).click();
  await expect(page).toHaveURL(/[?&]item=[0-9a-f-]{36}/);
  const details = page.getByRole("complementary", { name: "Details" }).first();
  await expect(details.getByRole("textbox", { name: "Title" })).toHaveValue(title);

  // The box is drawn by a glyph over a visually hidden input, so it is ticked from the keyboard.
  const tick = details.getByRole("checkbox", { name: `Done: ${title}` });
  await tick.focus();
  await page.keyboard.press("Space");
  await expect(tick).toBeChecked();
  await page.reload();
  await expect(page.getByRole("complementary", { name: "Details" }).first().getByRole("checkbox", { name: `Done: ${title}` })).toBeChecked();
});

// Firefox has no `field-sizing: content`, so the title field there is grown by script (src/lib/use-fit-height.ts);
// without it a long title is cut to its first line.
signedIn("@smoke a long title shows whole in the panel", async ({ page, browserName }) => {
  signedIn.slow();
  const title = `Smoke ${browserName} ${Date.now()} book the ferry, the hotel near the harbour and a quiet table by the window for the whole family`;
  await page.goto("/today");
  await hydrated(page);
  const field = page.getByLabel("Capture anything");
  await field.fill(title);
  // The field empties before the save has answered. Leaving then cuts the request off, and the outbox sends the line
  // again on the next page, whose refresh can land on top of the click that opens the panel.
  const saved = page.waitForResponse((r) => r.request().method() === "POST" && "next-action" in r.request().headers());
  await field.press("Enter");
  await (await saved).finished();
  await expect(field).toHaveValue("");
  await page.goto("/inbox");
  await hydrated(page);
  await page.getByRole("region", { name: "Items with no day", exact: true }).getByText(title, { exact: true }).click();
  const box = page.getByRole("complementary", { name: "Details" }).first().getByRole("textbox", { name: "Title" });
  await expect(box).toHaveValue(title);
  await expect
    .poll(() => box.evaluate((el) => ({ clipped: el.scrollHeight > el.clientHeight + 1, lines: el.clientHeight > 40 })))
    .toEqual({ clipped: false, lines: true });
});

for (const [path, name] of [
  ["/today", /./],
  ["/day/2026-03-11", /11 March/],
  ["/week", /./],
  ["/month", /./],
] as const) {
  signedIn(`@smoke ${path} draws its page`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(path);
    await hydrated(page);
    await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
    expect(errors).toEqual([]);
  });
}
