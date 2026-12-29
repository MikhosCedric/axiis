import AxeBuilder from "@axe-core/playwright";
import { expect, type APIRequestContext, type Page } from "@playwright/test";
import { hydrated, SESSION_COOKIE, sessionSecret, signedIn } from "./session";

// The timetable account starts with no items, no term and no classes. These tests change it, so it is kept apart.
const reset = (request: APIRequestContext) =>
  request.post("/dev/e2e-session", { headers: { cookie: `${SESSION_COOKIE}=${sessionSecret()}; axiis-e2e-account=timetable` } });

signedIn.describe.configure({ mode: "serial" });
signedIn.use({ timezoneId: "Europe/London" });

signedIn.beforeEach(async ({ page, request, baseURL }) => {
  expect((await reset(request)).status()).toBe(204);
  await page.context().addCookies([{ name: "axiis-e2e-account", value: "timetable", url: baseURL }]);
});

// 2030-03-04 is a Monday. The term is four weeks; the break takes the second one.
const TERM = { start: "2030-03-04", end: "2030-03-29" };
const day = (date: string) => `/day/${date}`;

async function axe(page: Page) {
  const { violations } = await new AxeBuilder({ page }).analyze();
  const bad = violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  expect(bad.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(", ")}`)).toEqual([]);
}

async function setTerm(page: Page) {
  await page.goto("/timetable");
  await hydrated(page);
  await expect(page.getByText("Set your term once and your classes fill every week of it.")).toBeVisible();
  await page.getByLabel("First day").fill(TERM.start);
  await page.getByLabel("Last day").fill(TERM.end);
  await page.getByRole("button", { name: "Set term" }).click();
  await expect(page.getByRole("heading", { name: "Classes" })).toBeVisible();
}

async function addMaths(page: Page) {
  await page.getByRole("button", { name: "Add a class" }).click();
  const form = page.getByRole("form", { name: "New class" });
  await form.getByLabel("Class", { exact: true }).fill("Maths");
  await form.getByLabel("Room (optional)").fill("B12");
  await form.getByRole("button", { name: "Monday" }).click();
  await form.getByRole("button", { name: "Wednesday" }).click();
  await form.getByLabel("Starts").fill("09:00");
  await form.getByLabel("Ends").fill("10:00");
  await form.getByRole("button", { name: "Add class" }).click();
  await expect(page.getByRole("button", { name: "Edit Maths" })).toBeVisible();
}

const classOn = (page: Page, date: string) => page.goto(day(date)).then(() => hydrated(page)).then(() => page.locator("main").getByText(/Maths|Algebra/).first());

signedIn.describe("timetable", () => {
  signedIn("starts empty with one next step, and is clean for axe", async ({ page }) => {
    await page.goto("/timetable");
    await hydrated(page);
    await expect(page.getByRole("heading", { name: "Timetable", level: 1 })).toBeVisible();
    await expect(page.getByRole("button", { name: "Set term" })).toBeVisible();
    await axe(page);
  });

  signedIn("a class fills every week of the term, skips a break and stops at the term's end", async ({ page }) => {
    await setTerm(page);
    await expect(page.getByText("No classes yet. Add the first and it appears on every week of the term.")).toBeVisible();
    await addMaths(page);

    await page.getByLabel("Name (optional)").fill("Half term");
    await page.getByLabel("From", { exact: true }).fill("2030-03-11");
    await page.getByLabel("To (blank for one day)").fill("2030-03-15");
    await page.getByRole("button", { name: "Add break" }).click();
    await expect(page.getByText("Half term", { exact: true })).toBeVisible();
    await axe(page);

    // A Monday and a Wednesday in the term show it; the break's days and the week after the term do not.
    await expect(await classOn(page, "2030-03-04")).toBeVisible();
    await expect(await classOn(page, "2030-03-06")).toBeVisible();
    await expect(await classOn(page, "2030-03-18")).toBeVisible();
    await expect(await classOn(page, "2030-03-27")).toBeVisible();
    for (const off of ["2030-03-11", "2030-03-13", "2030-04-01", "2030-04-03"]) {
      await page.goto(day(off));
      await hydrated(page);
      await expect(page.locator("main").getByText(/Maths/)).toHaveCount(0);
    }
  });

  signedIn("the classes are drawn as a week, each a link to its page, and the term moves below them", async ({ page }) => {
    await setTerm(page);
    await addMaths(page);
    const week = page.getByRole("region", { name: "Your week" });
    await expect(week.getByRole("heading")).toHaveText([/Monday/, /Tuesday/, /Wednesday/, /Thursday/, /Friday/]);
    const maths = week.getByRole("link", { name: /^Maths/ });
    await expect(maths).toHaveCount(2);
    await expect(maths.first()).toHaveAccessibleName(/Maths\s+B12\s*, (09:00|9:00 AM) to (10:00|10:00 AM)/);
    const [weekBox, termBox] = await Promise.all([week.boundingBox(), page.getByRole("heading", { name: "Term" }).boundingBox()]);
    expect(weekBox!.y).toBeLessThan(termBox!.y);
    await axe(page);
    await maths.first().click();
    await expect(page.getByRole("heading", { name: "Maths", level: 1 })).toBeVisible();
  });

  signedIn("editing a class changes every day, and removing a break brings its days back", async ({ page }) => {
    await setTerm(page);
    await addMaths(page);
    await page.getByLabel("From", { exact: true }).fill("2030-03-11");
    await page.getByLabel("To (blank for one day)").fill("2030-03-15");
    await page.getByRole("button", { name: "Add break" }).click();
    await expect(page.getByRole("button", { name: /^Remove the break/ })).toBeVisible();

    await page.getByRole("button", { name: "Edit Maths" }).click();
    const form = page.getByRole("form", { name: "Edit Maths" });
    await form.getByLabel("Class", { exact: true }).fill("Algebra");
    await form.getByRole("button", { name: "Save class" }).click();
    await expect(page.getByRole("button", { name: "Edit Algebra" })).toBeVisible();
    await expect(await classOn(page, "2030-03-06")).toContainText("Algebra");
    await expect(await classOn(page, "2030-03-27")).toContainText("Algebra");

    await page.goto("/timetable");
    await hydrated(page);
    await page.getByRole("button", { name: /^Remove the break/ }).click();
    await page.getByRole("button", { name: "Yes" }).click();
    await expect(page.getByText("No breaks yet.")).toBeVisible();
    await expect(await classOn(page, "2030-03-11")).toContainText("Algebra");
  });
});

signedIn.describe("on a phone", () => {
  signedIn.use({ viewport: { width: 375, height: 740 }, hasTouch: true, isMobile: true });

  signedIn("a class's row carries only Edit, and its form is where it is taken away", async ({ page }) => {
    await setTerm(page);
    await addMaths(page);
    await expect(page.getByRole("button", { name: "Remove Maths" })).toHaveCount(0);
    await page.getByRole("button", { name: "Edit Maths" }).tap();
    const form = page.getByRole("form", { name: "Edit Maths" });
    // The seven days share one row.
    const tops = await form.getByRole("group", { name: "Days" }).getByRole("button").evaluateAll((all) => all.map((b) => Math.round(b.getBoundingClientRect().top)));
    expect(new Set(tops).size).toBe(1);
    await form.getByRole("button", { name: "Remove Maths" }).tap();
    await form.getByRole("button", { name: "Yes" }).tap();
    await expect(page.getByText("No classes yet.")).toBeVisible();
  });
});
