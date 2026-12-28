// Pictures of Axiis with the made-up student account (src/lib/supabase/showcase.ts), for the Store, the README and
// checking a change by eye. It needs the browser-test build running, and that run's secret:
//
//   E2E_FAKE_SESSION_SECRET=... node scripts/showcase.mjs store out/store-screens [http://localhost:3917]
//
// Sets: `store` (the Store listing), `readme` (docs/images), `pages` (every page, computer and phone).
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "@playwright/test";

const [set = "store", out = "out/showcase", base = "http://localhost:3917"] = process.argv.slice(2);
const secret = process.env.E2E_FAKE_SESSION_SECRET;
if (!secret) throw new Error("Set E2E_FAKE_SESSION_SECRET to the running browser-test build's secret");
mkdirSync(out, { recursive: true });

const NOW = "2027-02-10T10:40";
const ZONE = Intl.DateTimeFormat().resolvedOptions().timeZone;
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
const id = (n) => `e2e00000-0000-4000-8000-${String(700 + n).padStart(12, "0")}`;

const WIDE = { viewport: { width: 1440, height: 810 }, deviceScaleFactor: 2 };
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, userAgent: IPHONE, isMobile: true, hasTouch: true };

const write = (words) => async (page) => {
  await page.keyboard.press("c");
  await page.waitForTimeout(500);
  await page.keyboard.type(words, { delay: 12 });
};
const planSessions = async (page) => {
  const row = page.getByRole("button", { name: /^Plan sessions/ });
  await row.scrollIntoViewIfNeeded();
  await row.click();
};

/** Each picture: a name, a path, and what to do on the page before it is taken. */
const SETS = {
  store: [
    { name: "1-day", path: "/today" },
    { name: "2-week", path: "/week" },
    { name: "3-create", path: "/today", act: write("chemistry revision friday 2pm to 4pm #exam") },
    { name: "4-sessions", path: `/due?item=${id(41)}`, act: planSessions },
    { name: "5-timetable", path: "/timetable" },
    { name: "6-month", path: "/month" },
    { name: "7-notes", path: `/notes/${id(60)}` },
    { name: "8-night", path: "/today", dark: true },
  ],
  readme: [
    { name: "day", path: "/today" },
    { name: "week", path: "/week" },
    { name: "day-dark", path: "/today", dark: true },
    { name: "phone-day", path: "/today", phone: true },
    { name: "phone-week", path: "/week", phone: true },
    { name: "phone-due", path: "/due", phone: true },
  ],
  pages: ["today", "today?view=list", "week", "month", "year", "inbox", "due", "done", "lists", "goals", "notes", "tags", "timetable", "countdowns", "search?q=biology", "settings", `today?item=${id(3)}`, `notes/${id(60)}`, `timetable/${id(80)}`, `lists?item=${id(50)}`, "review"].flatMap((path) =>
    [false, true].map((phone) => ({ name: `${phone ? "p" : "d"}-${path.replace(/\W+/g, "-").slice(0, 18)}`, path: `/${path}`, phone, plain: true })),
  ),
};
if (!SETS[set]) throw new Error(`No set called ${set}: ${Object.keys(SETS).join(", ")}`);

const browser = await chromium.launch({ channel: process.env.E2E_CHANNEL ?? "msedge" });
const queue = [...SETS[set]];

async function take({ name, path, act, dark, phone, plain }) {
  const context = await browser.newContext({ ...(phone ? PHONE : WIDE), ...(plain ? { deviceScaleFactor: phone ? 1.5 : 1 } : {}), colorScheme: dark ? "dark" : "light", timezoneId: ZONE });
  const cookies = { "axiis-e2e-session": secret, "axiis-e2e-account": "showcase", "axiis-e2e-at": NOW, tz: encodeURIComponent(ZONE), tour: "done", clock: "12", "color-hint": "off" };
  await context.addCookies(Object.entries(cookies).map(([key, value]) => ({ name: key, value, url: base })));
  const page = await context.newPage();
  await page.clock.setFixedTime(new Date(NOW));
  try {
    await page.goto(base + path);
    await page.locator("html[data-hydrated]").waitFor({ state: "attached" });
    await page.waitForTimeout(900);
    if (act) {
      await act(page);
      await page.waitForTimeout(900);
    }
    await page.screenshot({ path: join(out, `${name}.png`) });
  } catch (error) {
    process.exitCode = 1;
    console.error(name, String(error).split("\n")[0]);
  } finally {
    await context.close();
  }
}

await Promise.all(Array.from({ length: 4 }, async () => { for (let shot; (shot = queue.shift()); ) await take(shot); }));
await browser.close();
console.log(`${SETS[set].length} pictures in ${out}`);
