import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { hydrated, signedIn } from "./session";

// The not-found page, the error boundary, and a save that cannot reach the server.

async function axe(page: Page) {
  const { violations } = await new AxeBuilder({ page }).analyze();
  return violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(" ")}`);
}

function cspViolations(page: Page): string[] {
  const seen: string[] = [];
  page.on("console", (m) => {
    if (/Content Security Policy|Refused to/i.test(m.text())) seen.push(m.text());
  });
  return seen;
}

const NONCE_POLICY = /script-src 'self' 'nonce-[A-Za-z0-9+/=]+' 'strict-dynamic'/;

test("the not-found page carries the nonce policy, runs under it and passes axe", async ({ page }) => {
  const violations = cspViolations(page);
  const response = await page.goto("/dev/no-such-page");
  expect(response?.status()).toBe(404);
  expect(response?.headers()["content-security-policy"]).toMatch(NONCE_POLICY);
  await expect(page.getByRole("heading", { level: 1, name: "There is nothing at this address." })).toBeVisible();
  expect(await axe(page)).toEqual([]);
  expect(violations).toEqual([]);
});

test("a page that fails shows a calm message and Try again, never the error", async ({ page }) => {
  const violations = cspViolations(page);
  const response = await page.goto("/dev/fault");
  expect(response?.headers()["content-security-policy"]).toMatch(NONCE_POLICY);
  await expect(page.getByRole("heading", { level: 1, name: "This page did not load." })).toBeVisible();
  const retry = page.getByRole("button", { name: "Try again" });
  await expect(retry).toBeVisible();
  await expect(page.getByRole("link", { name: "Back to Axiis" })).toHaveAttribute("href", "/");
  // The digest Next gives a server error, which the "axiis-error" server log line carries too (src/instrumentation.ts).
  await expect(page.getByText(/^Error reference \S+$/)).toBeVisible();

  expect(await page.content()).not.toContain("secret-detail-4417");
  await retry.click();
  await expect(page.getByRole("heading", { level: 1, name: "This page did not load." })).toBeVisible();
  expect(await page.content()).not.toContain("secret-detail-4417");

  expect(await axe(page)).toEqual([]);
  expect(violations).toEqual([]);
});

signedIn("a save that cannot reach the server says so and keeps the page", async ({ page, context }) => {
  await page.goto("/settings");
  const areas = page.getByRole("region", { name: "Areas" });
  const field = areas.getByLabel("New area");
  await hydrated(page);

  await context.setOffline(true);
  await field.fill("Garden");
  await field.press("Enter");
  await expect(page.getByText("Could not reach Axiis. Check your connection and try again.")).toBeVisible();
  await expect(page.getByRole("heading", { level: 1, name: "Settings" })).toBeVisible();
  await context.setOffline(false);
});

signedIn("a capture that cannot reach the server is kept on the device and says so", async ({ page, context }) => {
  await page.goto("/today");
  const field = page.locator("#capture");
  await hydrated(page);

  await context.setOffline(true);
  await field.fill("call the bank about the card");
  await field.press("Enter");
  await expect(page.locator("#capture-status")).toHaveText("Saved on this device. It will be sent when you are back online.");
  await expect(field).toHaveValue("");
  await expect(page.getByRole("heading", { level: 1, name: "This page did not load." })).toHaveCount(0);
  // Drop the queued entry before the connection returns, so it is not sent into the account other tests share.
  await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("axiis-outbox:")).forEach((k) => localStorage.removeItem(k)));
  await context.setOffline(false);
});

signedIn("a capture queued by one account is never sent into the account signed in after it", async ({ page, context, baseURL }) => {
  // Account A (`empty`) queues a capture offline. Then, as if another tab signed A out and B (`settings`) in, the
  // session switches to B while A's page is still open. When the connection returns, A's stale page tries to send.
  await context.addCookies([
    { name: "axiis-e2e-account", value: "empty", url: baseURL! },
    { name: "tour", value: "done", url: baseURL! },
  ]);
  await page.goto("/today");
  const field = page.locator("#capture");
  await hydrated(page);

  await context.setOffline(true);
  await field.fill("cross-account capture 4417");
  await field.press("Enter");
  await expect(page.locator("#capture-status")).toHaveText("Saved on this device. It will be sent when you are back online.");
  await expect(page.getByRole("region", { name: "Captures waiting" })).toBeVisible();

  await context.addCookies([{ name: "axiis-e2e-account", value: "settings", url: baseURL! }]);
  await context.setOffline(false);

  // The server refuses it as not B's: the page reloads for B, the waiting note goes, and no error is listed.
  await expect(page.getByRole("region", { name: "Captures waiting" })).toHaveCount(0);
  await expect(page.getByText("This capture belongs to another account.")).toHaveCount(0);
  // A's entry is still on the device, kept for A, not marked as refused.
  const kept = await page.evaluate(() => JSON.parse(localStorage.getItem("axiis-outbox:fake-empty") ?? "[]"));
  expect(kept).toEqual([expect.objectContaining({ title: "cross-account capture 4417" })]);
  expect(kept[0].error).toBeUndefined();

  for (const path of ["/inbox", "/today"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByText("cross-account capture 4417")).toHaveCount(0);
  }
  await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("axiis-outbox:")).forEach((k) => localStorage.removeItem(k)));
});

signedIn("a done tick that cannot reach the server puts the item back and says so", async ({ page, context }) => {
  await page.goto("/tags/errands");
  const tick = page.getByRole("checkbox", { name: "Done: Renew passport" });
  await hydrated(page);

  await context.setOffline(true);
  await tick.focus();
  await page.keyboard.press("Space");
  await expect(page.getByRole("status").filter({ hasText: "Could not reach Axiis" })).toHaveText(
    "Could not reach Axiis. Check your connection and try again.",
  );
  await expect(tick).not.toBeChecked();
  await context.setOffline(false);
});

signedIn("a part of the page that fails to load offline waits for the connection and does not replace the page", async ({ page, context }) => {
  // The row actions load as a file of their own once the page has drawn. Hold that request, go offline, then fail it and
  // any retry while offline, as a slow machine does when it loses the connection before the file arrives.
  let release!: () => void;
  const held = new Promise<void>((resolve) => (release = resolve));
  let offline = false;
  let refused = 0;
  let first = true;
  await page.route("**/_next/static/chunks/*.js", async (route) => {
    const response = await route.fetch();
    if (!(await response.text()).includes('"ACTION_KEY"')) return route.fulfill({ response });
    if (first) {
      first = false;
      await held;
    }
    if (offline) {
      refused += 1;
      return route.abort("internetdisconnected");
    }
    return route.fulfill({ response });
  });
  await page.goto("/today");
  await hydrated(page);

  await context.setOffline(true);
  offline = true;
  release();
  await expect.poll(() => refused).toBeGreaterThan(0);
  await page.waitForTimeout(1000);
  await expect(page.getByRole("heading", { level: 1, name: "This page did not load." })).toHaveCount(0);

  offline = false;
  await context.setOffline(false);
  await page.waitForTimeout(500);
  await expect(page.getByRole("heading", { level: 1, name: "This page did not load." })).toHaveCount(0);
});
