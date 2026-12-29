import { expect, test } from "@playwright/test";

test("the landing page shows the pitch, the sample day and a way in", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "Your tasks and your time, on one page." })).toBeVisible();
  await expect(page.getByRole("figure", { name: /A sample day/ })).toBeVisible();
  await expect(page.getByRole("link", { name: "Sign in" }).first()).toHaveAttribute("href", "/login");

  const hero = page.getByRole("region", { name: "Your tasks and your time, on one page." });
  const start = hero.getByRole("link", { name: "Start with today" });
  await expect(start).toHaveAttribute("href", "/login");
  const terms = hero.getByText("Free. Email link or Google. No password.");
  await expect(terms).toBeVisible();
  expect((await terms.boundingBox())!.y).toBeGreaterThan((await start.boundingBox())!.y);
  await expect(page.getByRole("link", { name: "Start with today" })).toHaveCount(2);
  await expect(page.getByText(/!/)).toHaveCount(0);
});

test("the landing page lists shipped features as shipped, and nothing as coming", async ({ page }) => {
  await page.goto("/");
  const today = page.getByRole("region", { name: "What it does today" }).getByRole("listitem");
  for (const shipped of [
    /Repeating tasks/,
    /Inbox/,
    /Checklists/,
    /command palette/,
    /Due dates/,
    /earlier days/,
    /compact density/,
    /12-hour or 24-hour/,
    /colours for areas and tags/,
    /Goals/,
    /Countdowns/,
  ]) {
    await expect(today.filter({ hasText: shipped })).toHaveCount(1);
  }
  // The phone and the computer have a part of their own.
  const phone = page.getByRole("region", { name: "The same day, in your pocket" });
  await expect(phone.getByText(/Home Screen/)).toBeVisible();
  await expect(phone.getByRole("link", { name: "Get Axiis for Windows" })).toBeVisible();
  await expect(phone.getByText(/On a Mac, open Axiis in Safari/)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Coming" })).toHaveCount(0);
  await expect(page.getByText(/come next/)).toHaveCount(0);
});

for (const path of ["/today", "/day/2026-10-08", "/week", "/inbox", "/settings", "/notes", "/tags", "/tags/Deep%20work", "/trash"]) {
  test(`${path} sends a stranger to sign in`, async ({ page }) => {
    await page.goto(path);
    await expect(page).toHaveURL(`/login?next=${encodeURIComponent(path)}`);
    await expect(page.getByRole("heading", { name: "Sign in to Axiis" })).toBeVisible();
  });
}

test("the study demo spreads the hours asked for before the exam, from the keyboard too", async ({ page }) => {
  await page.goto("/");
  const term = page.getByRole("region", { name: "Room to study, found for you" });
  await expect(term.getByRole("status")).toHaveText(/^4 sessions of an hour before Friday: Mon /);
  await term.getByRole("radio", { name: "6 hours" }).check();
  await expect(term.getByRole("status")).toHaveText(/^6 sessions/);
  await expect(term.getByText("Study", { exact: true })).toHaveCount(6);
  await term.getByRole("radio", { name: "Afternoons" }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(term.getByRole("radio", { name: "Evenings" })).toBeChecked();
  await expect(term.getByRole("status")).toHaveText(/Mon (17:00|5:00\sPM)/);
});

test("the questions open in place and say the limits plainly", async ({ page }) => {
  await page.goto("/");
  const ask = page.getByRole("region", { name: "Before you start" });
  await expect(ask.getByText("It is not in the App Store.", { exact: false })).toBeHidden();
  await ask.getByText("Does it work on an iPhone?").click();
  await expect(ask.getByText("It is not in the App Store.", { exact: false })).toBeVisible();
  await ask.getByText("Can I take my data and leave?").click();
  await expect(ask.getByText(/waits 14 days/)).toBeVisible();
});

test("the export route answers a stranger with a redirect, not data", async ({ request }) => {
  const response = await request.get("/settings/export", { maxRedirects: 0 });
  expect(response.status()).toBe(307);
  expect(response.headers()["location"]).toBe("/login?next=%2Fsettings%2Fexport");
  expect(response.headers()["content-disposition"]).toBeUndefined();
});

test("sign in carries the brand back home and tells a newcomer the link makes the account", async ({ page }) => {
  await page.goto("/login");
  await expect(page.getByText("New here? The same link makes your account.")).toBeVisible();
  await page.getByRole("link", { name: "Axiis" }).click();
  await expect(page).toHaveURL("/");
  await expect(page.getByRole("heading", { level: 1, name: "Your tasks and your time, on one page." })).toBeVisible();
});

test("sign in rejects an address that is not an email, accessibly", async ({ page }) => {
  await page.goto("/login");
  const email = page.getByLabel("Email address");
  await expect(email).toBeVisible();
  await email.fill("not-an-email");
  await page.getByRole("button", { name: "Email me a sign-in link" }).click();

  const error = page.getByRole("alert").filter({ hasText: "Enter an email address like name@example.com." });
  await expect(error).toBeVisible();
  await expect(email).toHaveAttribute("aria-invalid", "true");
  await expect(email).toHaveAccessibleDescription("Enter an email address like name@example.com.");
  await expect(email).toHaveValue("not-an-email");
});

for (const [path, title] of [
  ["/privacy", "Privacy"],
  ["/terms", "Terms"],
] as const) {
  test(`${path} says who runs Axiis, how to reach them and since when, with no draft left`, async ({ page }) => {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1, name: new RegExp(title) })).toBeVisible();
    await expect(page.getByText(/^Effective \d{1,2} \w+ \d{4}$/)).toBeVisible();
    await expect(page.getByRole("link", { name: "axiisplanner@gmail.com" }).first()).toHaveAttribute("href", "mailto:axiisplanner@gmail.com");
    await expect(page.locator("mark")).toHaveCount(0);
    await expect(page.getByText(/draft/i)).toHaveCount(0);
    await expect(page.getByText(/Mikhos Cedric Gumapos/)).toBeVisible();
  });
}

test.describe("on a wide screen", () => {
  test.use({ viewport: { width: 2560, height: 1440 } });

  for (const path of ["/privacy", "/terms"]) {
    test(`${path} runs its header and footer the width of the window and keeps its prose to a reading measure`, async ({ page }) => {
      await page.goto(path);
      for (const landmark of ["banner", "contentinfo"] as const) {
        expect((await page.getByRole(landmark).boundingBox())!.width, landmark).toBeGreaterThanOrEqual(2560 * 0.9);
      }
      const prose = (await page.locator("article p").nth(1).boundingBox())!;
      expect(prose.width).toBeLessThanOrEqual(800);
      expect(prose.x).toBeGreaterThan(2560 * 0.25);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
    });
  }
});

test("an unknown address shows the not-found page", async ({ page }) => {
  // Signed out, an unknown app path is sent to sign in first; /dev is public in the browser-test build, so it reaches not-found.
  const response = await page.goto("/dev/no-such-page");
  expect(response?.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1, name: "There is nothing at this address." })).toBeVisible();
  await expect(page.getByRole("link", { name: "Back to Axiis" })).toHaveAttribute("href", "/");
});

test("robots.txt keeps crawlers out of the app and points at the sitemap", async ({ request }) => {
  const response = await request.get("/robots.txt");
  expect(response.status()).toBe(200);
  const body = await response.text();
  expect(body).toContain("Disallow: /today");
  expect(body).toContain("Disallow: /settings");
  expect(body).toMatch(/Sitemap: \S+\/sitemap\.xml/);
});

test("sitemap.xml lists only the public pages", async ({ request }) => {
  const response = await request.get("/sitemap.xml");
  expect(response.status()).toBe(200);
  const locs = [...(await response.text()).matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname);
  expect(locs.sort()).toEqual(["/", "/changelog", "/help", "/privacy", "/terms"]);
});

test("an iPhone's opening screens are linked, drawn at the phone's own size, and open to everyone", async ({ page, request }) => {
  await page.goto("/login");
  const links = page.locator('link[rel="apple-touch-startup-image"]');
  const phone = page.locator('link[rel="apple-touch-startup-image"][media*="light"][media*="device-width: 393px"]');
  expect(await links.count()).toBeGreaterThan(20);
  await expect(page.locator('meta[name="apple-mobile-web-app-capable"]')).toHaveAttribute("content", "yes");
  const image = await request.get((await phone.getAttribute("href"))!);
  expect(image.headers()["content-type"]).toBe("image/png");
  // A PNG says its size in the bytes after its first header.
  const bytes = await image.body();
  expect([bytes.readUInt32BE(16), bytes.readUInt32BE(20)]).toEqual([1179, 2556]);
  expect((await request.get("/pwa-icon/launch/1x1-light")).status()).toBe(404);
});

test("the web manifest names the app and starts on today", async ({ request }) => {
  const response = await request.get("/manifest.webmanifest");
  expect(response.status()).toBe(200);
  const manifest = await response.json();
  expect(manifest).toMatchObject({ short_name: "Axiis", start_url: "/?app=1", display: "standalone" });
  expect(manifest.icons.length).toBeGreaterThan(0);
});

test("a dynamic route whose path ends like a file still carries the CSP", async ({ request }) => {
  // The proxy once skipped any path ending in .png or .txt, so such a route got no nonce policy.
  for (const path of ["/tags/x.png", "/nope.txt", "/nope.mp4"]) {
    const response = await request.get(path, { maxRedirects: 0 });
    expect(response.headers()["content-security-policy"], path).toMatch(/script-src 'self' 'nonce-[A-Za-z0-9+/=]+'/);
  }
});

test("pages carry the security headers", async ({ request }) => {
  const response = await request.get("/login");
  expect(response.status()).toBe(200);
  const headers = response.headers();
  expect(headers["x-frame-options"]).toBe("DENY");
  expect(headers["x-content-type-options"]).toBe("nosniff");
  expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
  expect(headers["cross-origin-opener-policy"]).toBe("same-origin");
  expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
  const policies = response.headersArray().filter((h) => h.name.toLowerCase() === "content-security-policy");
  expect(policies).toHaveLength(1);
  expect(headers["x-powered-by"]).toBeUndefined();
  expect(headers["strict-transport-security"]).toBe("max-age=63072000; includeSubDomains");
});

for (const path of ["/dev/inbox", "/dev/detail", "/dev/notes", "/dev/settings"]) {
  test(`${path} is reachable in the browser-test build`, async ({ page }) => {
    const response = await page.goto(path);
    expect(response?.status()).toBe(200);
    await expect(page).toHaveURL(path);
  });
}

test("every page carries a nonce policy, and the page runs under it without a violation", async ({ page }) => {
  const violations: string[] = [];
  page.on("console", (m) => {
    if (/Content Security Policy|Refused to/i.test(m.text())) violations.push(m.text());
  });
  for (const path of ["/", "/login", "/privacy", "/terms"]) {
    const response = await page.goto(path);
    const policy = response?.headers()["content-security-policy"] ?? "";
    expect(policy, path).toMatch(/script-src 'self' 'nonce-[A-Za-z0-9+/=]+' 'strict-dynamic'/);
    expect(policy, path).toContain("frame-ancestors 'none'");
    // A run with Firefox and WebKit serves plain http with the upgrade off (E2E_PLAIN_HTTP in playwright.config.ts).
    if (!process.env.E2E_ENGINES) expect(policy, path).toContain("upgrade-insecure-requests");
    expect(policy, path).not.toContain("unsafe-eval");
  }
  // Hydration needs the framework's nonced scripts: the theme switch only works once it has run.
  await page.goto("/");
  const html = page.locator("html");
  await page.getByRole("button", { name: "Switch between light and dark" }).click();
  await expect(html).toHaveAttribute("data-theme", /light|dark/);
  expect(violations).toEqual([]);
});

test("the day and night switch draws the sun by day and the crescent by night, for the device and for a chosen theme", async ({ page }) => {
  await page.goto("/");
  const button = page.getByRole("button", { name: "Switch between light and dark" });
  await expect(button).toBeVisible();
  const inked = () =>
    button.evaluate((b) => {
      const ink = (sel: string) => getComputedStyle(b.querySelector(sel)!).stroke !== "rgba(0, 0, 0, 0)";
      return { sun: ink(".day-night-sun"), moon: ink(".day-night-moon") };
    });
  const theme = (value: "light" | "dark" | null) =>
    page.evaluate((v) => (v ? (document.documentElement.dataset.theme = v) : delete document.documentElement.dataset.theme), value);
  const day = { sun: true, moon: false };
  const night = { sun: false, moon: true };
  for (const [device, chosen, want] of [
    ["light", null, day],
    ["dark", null, night],
    ["dark", "light", day],
    ["light", "dark", night],
  ] as const) {
    await page.emulateMedia({ colorScheme: device });
    await theme(chosen);
    await expect.poll(inked, { message: `${device} device, ${chosen ?? "system"} theme` }).toEqual(want);
  }
});

test("Help is public and covers capture words, keys, offline, the desktop app and export", async ({ page }) => {
  await page.goto("/help");
  await expect(page).toHaveURL("/help");
  await expect(page.getByRole("heading", { level: 1, name: "Help" })).toBeVisible();
  for (const name of ["Capture words", "Views", "On a phone", "Keys", "Printing", "Offline", "Desktop app", "Install and share", "Export and delete"]) {
    await expect(page.getByRole("heading", { level: 2, name })).toBeVisible();
  }
  // The key list is the app's own table, not a copy: its Go-to chords are there.
  await expect(page.getByText("Go to Done")).toBeVisible();
  await expect(page.getByText(/!/)).toHaveCount(0);
  // Views are switched in the side panel (ADR-0004), and nothing promises what PRODUCT.md rules out.
  await expect(page.getByText(/The side panel switches between them/)).toBeVisible();
  await expect(page.getByText("Add an item to that day")).toBeVisible();
  await expect(page.locator("main")).not.toContainText(/overdue|streak|each day on its own page/i);
  // A link to a part stops with its heading clear of the header.
  await page.getByRole("navigation", { name: "On this page" }).getByRole("link", { name: "On a phone" }).click();
  const header = (await page.getByRole("banner").boundingBox())!;
  await expect
    .poll(async () => (await page.getByRole("heading", { level: 2, name: "On a phone" }).boundingBox())!.y)
    .toBeGreaterThanOrEqual(header.height);
  await expect(page.getByRole("heading", { level: 2, name: "On a phone" })).toBeInViewport();
  await expect(page.getByRole("contentinfo").getByRole("link", { name: "Help" })).toHaveAttribute("href", "/help");
});

test("the changelog is public, newest first, and linked from the footer", async ({ page }) => {
  await page.goto("/changelog");
  await expect(page.getByRole("heading", { level: 1, name: "Changelog" })).toBeVisible();
  const dates = await page.locator("main time").evaluateAll((els) => els.map((e) => e.getAttribute("datetime")!));
  expect(dates.length).toBeGreaterThan(5);
  expect(dates).toEqual([...dates].sort().reverse());
  await expect(page.getByRole("heading", { level: 2, name: "A time grid and a side panel" })).toBeVisible();
  await expect(page.getByRole("contentinfo").getByRole("link", { name: "Changelog" })).toHaveAttribute("href", "/changelog");
});

test("sign-in draws the time grid beside the form, not the retired Score", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/login");
  const stage = page.locator("main > [aria-hidden='true']").first();
  await expect(stage.getByText("Any time")).toBeVisible();
  await expect(stage.getByText("Walk to the park")).toBeVisible();
  await expect(stage.getByText("Health")).toHaveCount(0);
});

test("the sitemap lists Help and the changelog, and the manifest offers shortcuts and a share target", async ({ request }) => {
  const sitemap = await (await request.get("/sitemap.xml")).text();
  expect(sitemap).toContain("/help");
  expect(sitemap).toContain("/changelog");
  const manifest = await (await request.get("/manifest.webmanifest")).json();
  expect(manifest.shortcuts.map((s: { name: string }) => s.name)).toEqual(["Capture", "Today", "Inbox"]);
  expect(manifest.share_target).toMatchObject({ action: "/capture", method: "GET", params: { title: "title", text: "text", url: "url" } });
});

test("/capture sends a stranger to sign in", async ({ page }) => {
  await page.goto("/capture?text=hello");
  await expect(page).toHaveURL(/\/login\?next=%2Fcapture/);
});

test("an installed app that is signed out opens on sign-in, not the landing page", async ({ request }) => {
  const response = await request.get("/?app=1", { maxRedirects: 0 });
  expect(response.status()).toBe(307);
  expect(response.headers().location).toContain("/login");
});
