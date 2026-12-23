import { expect, test, type Page } from "@playwright/test";
import { hydrated, signedIn } from "./session";

// How the time grid fits its window. A desktop window: the Day is one comfortable column beside a side column (not
// a bar the width of the window), the page does not scroll and the grid is its one scroll area, drawn over the
// hours that matter (07:00 to 22:00 unless something is planned outside) with Earlier and Later hours at its ends.
// The Week fills the width. A phone: the page scrolls as one, with the day heads sticky.

const HOUR_PX = 52;
const DAY_COLUMN_MAX = 720;

/** The hour labels as drawn, and how the columns sit in the grid's own scroller. */
async function fit(page: Page) {
  return page.evaluate(() => {
    const frame = document.querySelector<HTMLElement>("[data-calendar-grid]")!;
    const hours = [...frame.querySelectorAll<HTMLElement>("[data-hour]")];
    const nums = hours.map((t) => Number(t.dataset.hour));
    const tops = hours.map((t) => t.getBoundingClientRect().top);
    const cols = [...frame.querySelectorAll<HTMLElement>("[data-day-col]")].map((c) => c.getBoundingClientRect());
    const edge = frame.getBoundingClientRect().left + frame.clientWidth;
    const box = frame.getBoundingClientRect();
    return {
      first: nums[0],
      last: nums[nums.length - 1],
      count: nums.length,
      step: tops.length > 1 ? tops[1] - tops[0] : 0,
      columns: cols.length,
      columnWidth: cols[0].width,
      frameWidth: box.width,
      frameBottom: box.bottom,
      gap: edge - cols[cols.length - 1].right,
      scrollsSideways: frame.scrollWidth > frame.clientWidth,
      pageScrolls: document.documentElement.scrollWidth > window.innerWidth,
      pageScrollsDown: document.documentElement.scrollHeight > window.innerHeight + 1,
      innerHeight: window.innerHeight,
    };
  });
}

async function open(page: Page, query = "?at=12:00", path = "/dev/day") {
  await page.goto(`${path}${query}`);
  await expect(page.locator("[data-calendar-grid]")).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  // The grid measures the window in a layout effect and settles a frame later.
  await expect.poll(async () => (await fit(page)).step).toBeGreaterThan(0);
}

/** The columns reach the grid's right edge (to the pixel) and nothing scrolls sideways. */
const isFilled = (a: Awaited<ReturnType<typeof fit>>) => !a.scrollsSideways && !a.pageScrolls && Math.abs(a.gap) < 1.5;

test.describe("on a desktop window, 1440 by 900", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test("the Day column is capped and the page has a single vertical scroll area", async ({ page }) => {
    await open(page);
    await expect.poll(async () => (await fit(page)).pageScrollsDown).toBe(false);
    const a = await fit(page);
    expect(a.columns).toBe(1);
    expect(a.frameWidth).toBeLessThanOrEqual(DAY_COLUMN_MAX);
    expect(a.columnWidth).toBeLessThanOrEqual(DAY_COLUMN_MAX);
    expect(a.scrollsSideways).toBe(false);
    // The grid reaches the bottom of the window, and the page itself stays put.
    expect(a.frameBottom).toBeLessThanOrEqual(a.innerHeight);
    expect(a.frameBottom).toBeGreaterThan(a.innerHeight - 40);
    // The side column holds the Inbox, beside the grid rather than under it.
    const rail = await page.evaluate(() => {
      const grid = document.querySelector<HTMLElement>("[data-calendar-grid]")!.getBoundingClientRect();
      const tray = document.querySelector<HTMLElement>("[data-drop='tray']")!.getBoundingClientRect();
      return { gridRight: grid.right, trayLeft: tray.left };
    });
    expect(rail.trayLeft).toBeGreaterThanOrEqual(rail.gridRight);
  });

  test("the head is two rows: Today, the title with its summary and the controls, then capture under them", async ({ page }) => {
    await open(page);
    const row = await page.evaluate(() => {
      const box = (el: Element | null) => el!.getBoundingClientRect();
      const header = document.querySelector("header")!;
      return {
        today: box(header.querySelector("nav a")),
        title: box(document.querySelector("#day-title")),
        summary: box(header.querySelector("[data-glance]")),
        capture: box(document.querySelector("#capture")),
        header: box(header),
        grid: box(document.querySelector("[data-calendar-grid]")),
      };
    });
    // Today shares the title's row; capture has a row of its own under it, inside the head.
    expect(Math.abs(row.today.top + row.today.height / 2 - (row.title.top + row.summary.bottom) / 2)).toBeLessThan(24);
    expect(row.summary.top).toBeGreaterThan(row.title.top);
    expect(row.capture.top).toBeGreaterThanOrEqual(row.summary.bottom);
    expect(row.capture.bottom).toBeLessThanOrEqual(row.header.bottom);
    expect(row.grid.top - row.header.bottom).toBeLessThan(40);
    // The capture field has room for its whole placeholder.
    const field = await page.evaluate(() => {
      const input = document.querySelector<HTMLInputElement>("#capture")!;
      const probe = document.createElement("span");
      const css = getComputedStyle(input);
      probe.style.cssText = `position:absolute;visibility:hidden;white-space:nowrap;font:${css.font}`;
      probe.textContent = input.placeholder;
      document.body.append(probe);
      const need = probe.getBoundingClientRect().width;
      probe.remove();
      return { room: input.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight), need };
    });
    expect(field.room).toBeGreaterThanOrEqual(field.need);
  });

  test("the grid draws 07:00 to 22:00 by default, with Earlier and Later hours to open the rest", async ({ page }) => {
    await open(page, "?at=12:00&tray=empty");
    const a = await fit(page);
    // Labels run from 08:00 to 21:00 inside the range (its edges are not labelled), an hour apart, at least 44px each.
    expect(a.first).toBeLessThanOrEqual(8);
    expect(a.step).toBeGreaterThanOrEqual(44);
    const earlier = page.locator("[data-expand='earlier']");
    const later = page.locator("[data-expand='later']");
    if (a.first > 1) {
      await expect(earlier).toHaveText("Earlier hours");
      await earlier.click();
      await expect(earlier).toHaveText("Hide earlier hours");
      expect((await fit(page)).first).toBe(1);
      await earlier.click();
    }
    if (a.last < 23) {
      await expect(later).toHaveText("Later hours");
      await later.click();
      await expect(later).toHaveText("Hide later hours");
      expect((await fit(page)).last).toBe(23);
    }
  });

  test("the Week fills the width", async ({ page }) => {
    await open(page, "?date=2026-03-11&tz=UTC", "/dev/calendar");
    const a = await fit(page);
    expect(a.columns).toBe(7);
    expect(isFilled(a)).toBe(true);
    // The grid is fitted to the window under the head, with the Inbox tray below it (the harness adds its own padding).
    expect(a.frameBottom).toBeLessThan(a.innerHeight);
  });
});

for (const width of [1920, 1280]) {
  test.describe(`at ${width} wide`, () => {
    test.use({ viewport: { width, height: 900 } });

    test("the Day column stays at its width when the detail panel opens and closes", async ({ page }) => {
      await open(page);
      const closed = await fit(page);
      expect(closed.frameWidth).toBeLessThanOrEqual(DAY_COLUMN_MAX);
      expect(closed.scrollsSideways || closed.pageScrolls).toBe(false);

      const block = page.locator("[data-calendar-grid]").getByRole("button", { name: /^Design sync/ });
      await block.focus();
      await page.keyboard.press("Enter");
      const details = page.getByRole("complementary", { name: "Details" });
      await expect(details.getByRole("heading", { name: "Design sync" })).toBeVisible();
      await expect.poll(async () => (await fit(page)).pageScrolls).toBe(false);
      expect((await fit(page)).scrollsSideways).toBe(false);

      await page.keyboard.press("Escape");
      await expect(details).toHaveCount(0);
      await expect.poll(async () => (await fit(page)).frameWidth).toBeLessThanOrEqual(DAY_COLUMN_MAX);
    });
  });
}

test.describe("on a phone", () => {
  test.use({ viewport: { width: 375, height: 812 } });

  test("the day is one column that fills the width, and the hours keep their usual height", async ({ page }) => {
    await open(page);
    const a = await fit(page);
    expect(a.columns).toBe(1);
    expect(a.step).toBe(HOUR_PX);
    expect(isFilled(a)).toBe(true);
  });

  test("the page opens scrolled so now, or the first item, is in view under the sticky head", async ({ page }) => {
    await open(page, "?at=15:10");
    const seen = () =>
      page.evaluate(() => {
        const head = document.querySelector<HTMLElement>("[data-head]")!.getBoundingClientRect();
        const now = document.querySelector<HTMLElement>("[data-now]")!.getBoundingClientRect();
        return { scrolled: window.scrollY, headBottom: head.bottom, now: now.top, height: window.innerHeight };
      });
    // Poll the whole outcome: the page scrolls in steps, so "scrolled a bit" is not "settled with now in view".
    await expect
      .poll(async () => {
        const a = await seen();
        return a.scrolled > 100 && a.now > a.headBottom && a.now < a.height - 60;
      })
      .toBe(true);
  });

  test("the page scrolls as one: the grid has no scroll of its own and its day head sticks", async ({ page }) => {
    await open(page, "?at=10:30");
    const own = await page.evaluate(() => {
      const frame = document.querySelector<HTMLElement>("[data-calendar-grid]")!;
      return { overflow: getComputedStyle(frame).overflowY, taller: frame.scrollHeight > frame.clientHeight + 1 };
    });
    expect(own.overflow).toBe("visible");
    expect(own.taller).toBe(false);
    await page.evaluate(() => window.scrollBy(0, 500));
    // Right under the calendar's own bar, which stays too.
    const under = () =>
      page.evaluate(() => {
        const [head, bar] = ["[data-head]", "[data-phone-bar]"].map((pick) => document.querySelector(pick)!.getBoundingClientRect());
        return bar.top > 0 && Math.abs(head.top - bar.bottom) <= 1;
      });
    await expect.poll(under).toBe(true);
  });

  test("Next up is one line that opens the card", async ({ page }) => {
    await open(page, "?at=10:30");
    const strip = page.getByRole("button", { name: /^Next up: Now: / });
    await expect(strip).toHaveAttribute("aria-expanded", "false");
    await expect(page.getByRole("heading", { name: "Next up" })).toBeHidden();
    await strip.focus();
    await page.keyboard.press("Enter");
    await expect(strip).toHaveAttribute("aria-expanded", "true");
    await expect(page.getByRole("heading", { name: "Next up" })).toBeVisible();
  });

  test("the any-time row takes three rows and folds the rest under a + more button", async ({ page }) => {
    await open(page, "?at=10:30");
    const row = page.locator("[data-anytime] ul").first();
    await expect(row.locator("li[data-item]:visible")).toHaveCount(2);
    const more = row.locator("button[aria-expanded]");
    await expect(more).toHaveText(/^\+\d+ more$/);
    await more.click();
    await expect(more).toHaveText("Show fewer");
    expect(await row.locator("li[data-item]:visible").count()).toBeGreaterThan(2);
  });
});

// A wide window: the Day's grid and side column are one composition, centred in the page, with the head on the same
// edges; an empty day draws a short range with one quiet line, not a field of blank hours.
test.describe("on a wide window, 1819 by 1030", () => {
  test.use({ viewport: { width: 1819, height: 1030 } });

  test("the Day's grid and side column sit centred, and the head shares their edges", async ({ page }) => {
    await open(page);
    // The side column and the head draw with the page, not with the grid; measure only once all three are there.
    await expect(page.locator("[data-drop='tray']")).toBeVisible();
    await expect(page.locator("header").first()).toBeVisible();
    const m = await page.evaluate(() => {
      const main = { left: 0, right: window.innerWidth };
      const grid = document.querySelector<HTMLElement>("[data-calendar-grid]")!.getBoundingClientRect();
      const tray = document.querySelector<HTMLElement>("[data-drop='tray']")!.getBoundingClientRect();
      const head = document.querySelector("header")!.getBoundingClientRect();
      return { left: grid.left - main.left, right: main.right - tray.right, headLeft: head.left, gridLeft: grid.left, headRight: head.right, trayRight: tray.right };
    });
    // Free width is split to either side of the composition.
    expect(Math.abs(m.left - m.right)).toBeLessThan(40);
    expect(m.left).toBeGreaterThan(100);
    expect(Math.abs(m.headLeft - m.gridLeft)).toBeLessThan(2);
    expect(m.headRight).toBeGreaterThanOrEqual(m.trayRight - 2);
  });
});

signedIn.describe("an empty day, 1819 by 1030", () => {
  signedIn.use({ viewport: { width: 1819, height: 1030 } });

  signedIn("draws about nine hours and says nothing is planned", async ({ page }) => {
    await page.goto("/day/2027-03-03");
    await expect(page.locator("[data-calendar-grid]")).toBeVisible();
    await expect(page.locator("[data-empty-day]")).toHaveText("Nothing planned. Click a time to add something, or drag from the Inbox.");
    await expect.poll(async () => (await fit(page)).count).toBeLessThanOrEqual(10);
    await expect(page.locator("[data-expand='earlier']")).toBeVisible();
    await expect(page.locator("[data-expand='later']")).toBeVisible();
  });
});

// A full day on a laptop: the side column holds Next up, the Inbox, what is left over and the due dates, and still the
// page does not scroll. The side column fits the grid's height like the grid fits the window; its longer lists cap and
// link to their page. The busy account seeds its week around the server's today in the server's zone.
for (const [width, height] of [[1440, 900], [1280, 800]] as const) {
  signedIn.describe(`a busy Today, ${width} by ${height}`, () => {
    signedIn.use({ viewport: { width, height }, timezoneId: Intl.DateTimeFormat().resolvedOptions().timeZone });

    signedIn("the page does not scroll and the side column ends inside the window", async ({ page, baseURL }) => {
      await page.context().addCookies([
        { name: "axiis-e2e-account", value: "busy", url: baseURL },
        { name: "tour", value: "done", url: baseURL },
      ]);
      await page.goto("/today");
      await hydrated(page);
      await expect(page.getByRole("region", { name: "Next up" })).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      await expect.poll(async () => (await fit(page)).step).toBeGreaterThan(0);
      await expect.poll(async () => (await fit(page)).pageScrollsDown).toBe(false);
      const side = await page.evaluate(() => {
        const box = document.querySelector<HTMLElement>("[data-day-layout]")!.firstElementChild!.getBoundingClientRect();
        return { bottom: box.bottom, left: box.left, innerHeight: window.innerHeight };
      });
      expect(side.bottom).toBeLessThanOrEqual(side.innerHeight);
      expect(side.left).toBeGreaterThan(0);
    });
  });
}

/**
 * The widest empty space between the page's content edges and the Day: left of the grid, or right of the side column
 * when it sits beside the grid, else right of the grid.
 */
function blankBeside(page: Page) {
  return page.evaluate(() => {
    const layout = document.querySelector<HTMLElement>("[data-day-layout]")!;
    let box: HTMLElement | null = layout.parentElement;
    while (box && getComputedStyle(box).containerName !== "page") box = box.parentElement;
    const css = getComputedStyle(box!);
    const page = box!.getBoundingClientRect();
    const left = page.left + parseFloat(css.paddingLeft);
    const right = page.right - parseFloat(css.paddingRight);
    const grid = document.querySelector<HTMLElement>("[data-calendar-grid]")!.getBoundingClientRect();
    const side = layout.firstElementChild!.getBoundingClientRect();
    const beside = side.width > 0 && side.left >= grid.right - 1;
    return Math.round(Math.max(grid.left - left, right - (beside ? side.right : grid.right)));
  });
}

// A window that is not maximised (900 to 1300 wide) with the real shell around the page: the side panel takes 216px, so
// the page holds well under 1100px. The day is still one comfortable column there, never a bar the width of what is left,
// it is centred in what is left rather than leaving a blank strip beside it, and nothing on the page scrolls sideways.
for (const width of [900, 1100, 1180, 1280, 1440, 1600]) {
  signedIn.describe(`a middling window, ${width} by 760`, () => {
    signedIn.use({ viewport: { width, height: 760 } });

    signedIn("the Day column is at most 720px wide and nothing overflows sideways", async ({ page }) => {
      await page.goto("/today");
      await expect(page.locator("[data-calendar-grid]")).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      await expect.poll(async () => (await fit(page)).step).toBeGreaterThan(0);
      const a = await fit(page);
      expect(a.columns).toBe(1);
      expect(a.frameWidth).toBeLessThanOrEqual(720);
      expect(a.columnWidth).toBeLessThanOrEqual(720);
      expect(a.scrollsSideways).toBe(false);
      expect(a.pageScrolls).toBe(false);
    });

    signedIn("no blank strip wider than 120px sits beside the Day", async ({ page }) => {
      await page.goto("/today");
      await hydrated(page);
      await expect(page.locator("[data-calendar-grid]")).toBeVisible();
      await expect.poll(() => blankBeside(page)).toBeLessThanOrEqual(120);
      if (width >= 1100) {
        // The head keeps the page's width, so the date title stays on one line.
        const lines = await page.evaluate(() => {
          const range = document.createRange();
          range.selectNodeContents(document.querySelector("#day-title")!);
          // A second line starts below where the first line's boxes end.
          const rects = [...range.getClientRects()].filter((r) => r.width > 0);
          const firstBottom = Math.min(...rects.map((r) => r.bottom));
          return rects.some((r) => r.top >= firstBottom - 1) ? 2 : 1;
        });
        expect(lines).toBe(1);
      }
    });

    signedIn("the Week and the Month fit the window without scrolling sideways", async ({ page }) => {
      for (const path of ["/week", "/month"]) {
        await page.goto(path);
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
        await page.evaluate(() => document.fonts.ready);
        const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        expect(over, path).toBeLessThanOrEqual(0);
      }
    });
  });
}
