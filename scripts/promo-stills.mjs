// The app's own pages as pictures for the promo film, with the places on them the camera goes to. Everything comes
// from the made-up student account (src/lib/supabase/showcase.ts), in a browser-test build.
import { NOTED, TYPED } from "./promo-score.mjs";

const NOW = "2027-02-10T10:40";
const id = (n) => `e2e00000-0000-4000-8000-${String(700 + n).padStart(12, "0")}`;

/** Answers `shots` (name to data URL) and `spots` (name to { x, y, w, h }, each a share of the page's window). */
export async function stills(browser, { base, secret, tall }) {
  const cookies = { "axiis-e2e-session": secret, "axiis-e2e-account": "showcase", "axiis-e2e-at": NOW, tour: "done", clock: "12", "color-hint": "off" };
  const reset = () => fetch(`${base}/dev/e2e-session`, { method: "POST", headers: { cookie: `axiis-e2e-session=${secret}; axiis-e2e-account=showcase` } });
  const PHONE = { viewport: { width: 390, height: 780 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true };
  const DESK = { viewport: { width: 1440, height: 810 }, deviceScaleFactor: 2 };
  const shape = tall ? PHONE : DESK;
  // The camera goes far enough into these that the usual size would be stretched, and blur.
  const CLOSE = { week: { sharp: tall ? 7 : 5 }, year: { sharp: 4 }, list: { sharp: 3 } };
  const shots = {};
  const spots = {};
  const open = async (path, { dark = false, as = shape, sharp = as.deviceScaleFactor } = {}) => {
    const context = await browser.newContext({ ...as, deviceScaleFactor: sharp, colorScheme: dark ? "dark" : "light" });
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    await context.addCookies(Object.entries({ ...cookies, tz: encodeURIComponent(zone) }).map(([name, value]) => ({ name, value, url: base })));
    const page = await context.newPage();
    await page.clock.setFixedTime(new Date(NOW));
    await page.goto(base + path);
    await page.locator("html[data-hydrated]").waitFor({ state: "attached" });
    await page.evaluate(() => document.documentElement.setAttribute("spellcheck", "false"));
    await page.waitForTimeout(900);
    return page;
  };
  const snap = async (page, name, clip) => void (shots[name] = `data:image/jpeg;base64,${(await page.screenshot({ type: "jpeg", quality: 94, clip })).toString("base64")}`);
  /** The box round everything the selectors match, kept to the window. */
  const box = (page, selector) =>
    page.evaluate((pick) => {
      const all = [...document.querySelectorAll(pick)].map((e) => e.getBoundingClientRect()).filter((r) => r.width > 0 && r.bottom > 0 && r.top < innerHeight);
      if (!all.length) throw new Error(`Nothing drawn for ${pick}`);
      const [l, t, r, b] = [Math.min(...all.map((x) => x.left)), Math.min(...all.map((x) => x.top)), Math.max(...all.map((x) => x.right)), Math.max(...all.map((x) => x.bottom))];
      return { x: Math.max(0, l), y: Math.max(0, t), width: Math.min(innerWidth, r) - Math.max(0, l), height: Math.min(innerHeight, b) - Math.max(0, t) };
    }, selector);
  const share = (page, b) => {
    const { width, height } = page.viewportSize();
    return { x: b.x / width, y: b.y / height, w: b.width / width, h: b.height / height };
  };
  const mark = async (page, name, selector) => void (spots[name] = share(page, await box(page, selector)));
  const still = async (name, path, options, then) => {
    const page = await open(path, options);
    await snap(page, name);
    await then?.(page);
    await page.context().close();
  };
  await reset();

  await Promise.all([
    still("day", "/today", {}, async (page) => {
      const label = await page.getByText("10:40", { exact: true }).first().boundingBox();
      spots.now = share(page, { x: label.x + label.width + 6, y: label.y, width: 12, height: label.height });
    }),
    still("week0", "/week", CLOSE.week),
    still("timetable", "/timetable"),
    still("month", "/month", {}, (page) => mark(page, "monthWeek", '[data-date="2027-02-08"], [data-date="2027-02-14"]')),
    still("year", "/year", CLOSE.year, (page) => mark(page, "yearMonth", '[data-month="2027-02"]')),
    still("night", "/today", { dark: true }),
    ...(tall ? [] : [still("phoneDay", "/today", { as: PHONE }), still("phoneWeek", "/week", { as: PHONE }), still("phoneDue", "/due", { as: PHONE })]),
  ]);

  // The capture, letter by letter: the page once, then only its card, so the close-up is sharp and the film light.
  const day = await open("/today", { sharp: 3 });
  if (tall) await day.getByRole("button", { name: /^Create/ }).last().click();
  else await day.keyboard.press("c");
  await day.waitForTimeout(700);
  await snap(day, "typePage");
  const card = await box(day, ".composer-card");
  const room = { x: card.x - 12, y: Math.max(0, card.y - 6), width: card.width + 24, height: card.height + 60 };
  spots.room = share(day, room);
  spots.card = share(day, card);
  for (let i = 0; i <= TYPED.length; i++) {
    if (i) await day.keyboard.type(TYPED[i - 1]);
    await day.waitForTimeout(60);
    await snap(day, `type${i}`, room);
  }
  await day.keyboard.press("Enter");
  await day.waitForTimeout(1200);
  await day.context().close();
  await still("week1", "/week", CLOSE.week, async (page) => {
    const made = page.locator("[data-calendar-grid] [data-item]").filter({ hasText: "chemistry revision" }).first();
    spots.landed = share(page, await made.boundingBox());
    await mark(page, "weekDay", '[data-calendar-grid] [data-day="2027-02-10"]');
  });

  if (!tall) {
    const due = await open(`/due?item=${id(41)}`);
    const row = due.getByRole("button", { name: /^Plan sessions/ });
    await row.scrollIntoViewIfNeeded();
    await row.click();
    await due.waitForTimeout(900);
    const add = due.getByRole("button", { name: /^Add \d sessions/ });
    await add.scrollIntoViewIfNeeded();
    await due.waitForTimeout(300);
    await snap(due, "plan");
    await mark(due, "panel", 'aside[aria-label="Details"]');
    await add.click();
    await due.waitForTimeout(1200);
    await due.context().close();
    await still("week2", "/week", CLOSE.week, async (page) => {
      const sessions = page.locator("[data-calendar-grid] [data-item]").filter({ hasText: /^\s*Essay: first draft/ });
      spots.sessions = await Promise.all((await sessions.all()).map(async (s) => share(page, await s.boundingBox())));
    });
  }

  // A checklist, ticked line by line; a note, with one more question typed at its foot; a goal, one step nearer.
  const list = await open(`/lists?item=${id(50)}`, CLOSE.list);
  await mark(list, "lines", 'aside[aria-label="Details"]');
  await snap(list, "list0");
  for (const [n, line] of ["Field notebook", "Sunscreen"].entries()) {
    const box = list.getByRole("checkbox", { name: line });
    spots[`tick${n + 1}`] = share(list, await box.boundingBox());
    await box.focus();
    await list.keyboard.press("Space");
    await list.evaluate(() => document.activeElement?.blur());
    await list.waitForTimeout(900);
    await snap(list, `list${n + 1}`);
  }
  await list.context().close();

  const note = await open(`/notes/${id(60)}`);
  const body = note.getByRole("textbox", { name: "Cell respiration" });
  const asked = body.getByText("What happens without oxygen?", { exact: true });
  // A press past the last word puts the caret at its end, on a phone too, where End does not.
  await asked.click({ position: { x: (await asked.boundingBox()).width - 3, y: 12 } });
  await note.waitForTimeout(300);
  await note.keyboard.press("Enter");
  await note.waitForTimeout(200);
  await snap(note, "notePage");
  const line = await asked.boundingBox();
  const foot = { x: line.x - 34, y: line.y + line.height, width: Math.min(line.width + 40, 330), height: 40 };
  spots.noted = share(note, foot);
  const text = await body.boundingBox();
  spots.note = share(note, { x: Math.max(0, text.x - 24), y: Math.max(0, text.y - (tall ? 178 : 160)), width: tall ? 390 : 640, height: tall ? 600 : 520 });
  for (let i = 0; i <= NOTED.length; i++) {
    if (i) await note.keyboard.type(NOTED[i - 1]);
    await note.waitForTimeout(40);
    await snap(note, `note${i}`, foot);
  }
  await note.context().close();

  if (!tall) {
    const goals = await open("/goals");
    await goals.getByRole("link", { name: /^Finish the term/ }).click();
    const step = goals.getByRole("checkbox", { name: /Problem set 5/ });
    await step.waitFor({ state: "attached" });
    await goals.mouse.move(2, 2);
    await goals.waitForTimeout(900);
    await snap(goals, "goal0");
    await step.focus();
    await goals.keyboard.press("Space");
    await goals.evaluate(() => document.activeElement?.blur());
    await goals.waitForTimeout(1200);
    await snap(goals, "goal1");
    await goals.context().close();
  }
  await reset();
  return { shots, spots };
}
