import AxeBuilder from "@axe-core/playwright";
import { expect, request as playwrightRequest, type APIRequestContext, type Page } from "@playwright/test";
import { hydrated, SESSION_COOKIE, sessionSecret, signedIn } from "./session";

// The Calendar feed section of Settings, on its own in-memory account (`axiis-e2e-account=feed`: one timed item two
// days from the real today, since the feed's window is always around now, and a note the feed must leave out).
// The link is followed with the same fake session, which stands in for calendar_feed_items (tests/db covers that).

const reset = (request: APIRequestContext) =>
  request.post("/dev/e2e-session", { headers: { cookie: `${SESSION_COOKIE}=${sessionSecret()}; axiis-e2e-account=feed` } });

async function axe(page: Page) {
  const { violations } = await new AxeBuilder({ page }).analyze();
  return violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(" ")}`);
}

const LINK = /^https?:\/\/[^/]+\/feed\/[A-Za-z0-9_-]{43}\.ics$/;

signedIn.describe("calendar feed", () => {
  signedIn.describe.configure({ mode: "serial" });

  signedIn.beforeEach(async ({ context, request, baseURL }) => {
    expect((await reset(request)).status()).toBe(204);
    await context.addCookies([{ name: "axiis-e2e-account", value: "feed", url: baseURL }]);
  });

  signedIn("creates a link shown once, copies it, replaces it and turns it off", async ({ page, context, baseURL }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: baseURL });
    await page.goto("/settings");
    await hydrated(page);
    const feed = page.getByRole("region", { name: "Calendar feed" });
    await expect(feed.getByText("It is read-only. Anyone with the link can see the titles, so keep it to yourself.")).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Settings sections" }).getByRole("link", { name: "Calendar feed" }).first()).toBeAttached();

    await feed.getByRole("button", { name: "Create link" }).click();
    const field = feed.getByRole("textbox", { name: "Your link" });
    await expect(field).toHaveValue(LINK);
    await expect(field).toBeFocused();
    const first = await field.inputValue();
    expect(await axe(page)).toEqual([]);

    await feed.getByRole("button", { name: "Copy" }).click();
    await expect(feed.getByRole("status")).toHaveText("Copied.");
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(first);

    // What a calendar app reads.
    const ics = await page.request.get(first);
    expect(ics.status()).toBe(200);
    expect(ics.headers()["content-type"]).toBe("text/calendar; charset=utf-8");
    expect(ics.headers()["cache-control"]).toBe("private, max-age=900");
    const body = await ics.text();
    expect(body.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
    expect(body).toContain("SUMMARY:Feed check\\, timed");
    expect(body).not.toContain("Private note");

    // Shown once: after a reload the page says a link is on, and does not show it.
    await page.reload();
    await hydrated(page);
    await expect(feed.getByText(/^A link is on, made \d{1,2} [A-Z][a-z]+ \d{4}\./)).toBeVisible();
    await expect(field).toHaveCount(0);

    // Make a new link, by keyboard: the question lands on No, Escape keeps the old link.
    await feed.getByRole("button", { name: "Make a new link" }).focus();
    await page.keyboard.press("Enter");
    const ask = feed.getByRole("group", { name: "Make a new link? The old one stops working in any calendar using it." });
    await expect(ask.getByRole("button", { name: "No" })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(ask).toHaveCount(0);
    await feed.getByRole("button", { name: "Make a new link" }).click();
    await ask.getByRole("button", { name: "Yes" }).click();
    await expect(feed.getByRole("status")).toHaveText("A new link is ready. The old one no longer works.");
    await expect(field).toHaveValue(LINK);
    const second = await field.inputValue();
    expect(second).not.toBe(first);
    expect((await page.request.get(first)).status()).toBe(404);
    expect((await page.request.get(second)).status()).toBe(200);

    await feed.getByRole("button", { name: "Turn off" }).click();
    await feed.getByRole("group", { name: "Turn off the feed? Calendars using the link stop updating." }).getByRole("button", { name: "Yes" }).click();
    await expect(feed.getByRole("status")).toHaveText("The feed is off. Calendars using the link stop updating.");
    await expect(feed.getByRole("button", { name: "Create link" })).toBeVisible();
    await expect(field).toHaveCount(0);
    expect((await page.request.get(second)).status()).toBe(404);
  });

  signedIn("reads well at 375px and in dark", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.emulateMedia({ colorScheme: "dark" });
    await page.goto("/settings?part=calendar-feed");
    await hydrated(page);
    const feed = page.getByRole("region", { name: "Calendar feed" });
    await feed.getByRole("button", { name: "Create link" }).click();
    await expect(feed.getByRole("textbox", { name: "Your link" })).toHaveValue(LINK);
    expect(await axe(page)).toEqual([]);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });

  signedIn("the feed path skips sign-in and the page policy, and a malformed link is not found", async ({ baseURL }) => {
    const stranger = await playwrightRequest.newContext({ baseURL });
    const response = await stranger.get("/feed/not-a-token.ics", { maxRedirects: 0 });
    expect(response.status()).toBe(404);
    expect(response.headers()["content-security-policy"]).toBeUndefined();
    // The settings page itself still needs a session.
    expect((await stranger.get("/settings", { maxRedirects: 0 })).status()).toBe(307);
    await stranger.dispose();
  });
});
