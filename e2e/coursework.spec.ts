import AxeBuilder from "@axe-core/playwright";
import { expect, type APIRequestContext, type Page } from "@playwright/test";
import { hydrated, SESSION_COOKIE, sessionSecret, signedIn } from "./session";

// The coursework account starts with no items and no timetable. These tests change it, so it is kept apart.
const reset = (request: APIRequestContext) =>
  request.post("/dev/e2e-session", { headers: { cookie: `${SESSION_COOKIE}=${sessionSecret()}; axiis-e2e-account=coursework` } });

signedIn.describe.configure({ mode: "serial" });
signedIn.use({ timezoneId: "Europe/London" });

signedIn.beforeEach(async ({ page, request, baseURL }) => {
  expect((await reset(request)).status()).toBe(204);
  await page.context().addCookies([{ name: "axiis-e2e-account", value: "coursework", url: baseURL }]);
});

async function axe(page: Page) {
  const { violations } = await new AxeBuilder({ page }).analyze();
  const bad = violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  expect(bad.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(", ")}`)).toEqual([]);
}

/** A term that runs from this week for twelve weeks, so the class always has a next session. */
async function setUpMaths(page: Page, name = "Maths") {
  await page.goto("/timetable");
  await hydrated(page);
  // The page suggests a term starting on the next Monday; keep it.
  await page.getByRole("button", { name: "Set term" }).click();
  await page.getByRole("button", { name: "Add a class" }).click();
  const form = page.getByRole("form", { name: "New class" });
  await form.getByLabel("Class", { exact: true }).fill(name);
  await form.getByLabel("Room (optional)").fill("B12");
  await form.getByRole("button", { name: "Monday" }).click();
  await form.getByLabel("Starts").fill("09:00");
  await form.getByLabel("Ends").fill("10:00");
  await form.getByRole("button", { name: "Add class" }).click();
  await page.getByRole("link", { name, exact: true }).click();
  await expect(page.getByRole("heading", { name, level: 1 })).toBeVisible();
  await hydrated(page);
}

signedIn.describe("coursework", () => {
  signedIn("a class page starts empty with a next step, and the next step lands in it", async ({ page }) => {
    await setUpMaths(page);
    await expect(page.getByText(/^Next: /)).toBeVisible();
    await expect(page.getByText("Nothing is linked to Maths yet.", { exact: false })).toBeVisible();
    await axe(page);

    await page.getByLabel("Next step").fill("Problem set 1");
    await page.getByRole("button", { name: "Add", exact: true }).click();
    await expect(page.getByRole("status").filter({ hasText: "Problem set 1 is added to this class." })).toBeVisible();
    const open = page.getByRole("region", { name: "Open coursework" });
    await expect(open.getByRole("button", { name: "Problem set 1", exact: true })).toBeVisible();
  });

  signedIn("marking linked work as an exam pins it as a countdown, and unmarking takes the pin off", async ({ page }) => {
    await setUpMaths(page);
    await page.getByLabel("Next step").fill("Midterm friday");
    await page.getByRole("button", { name: "Add", exact: true }).click();
    const open = page.getByRole("region", { name: "Open coursework" });
    await open.getByRole("button", { name: "Midterm", exact: true }).click();

    const details = page.getByRole("complementary");
    const exam = details.getByRole("button", { name: "Exam", exact: true });
    await expect(details.getByRole("button", { name: /^Class: Maths/ })).toBeVisible();
    await exam.click();
    await expect(exam).toHaveAttribute("aria-pressed", "true");
    await expect(details.getByText("Marked as an exam. It counts down on Today.")).toBeVisible();
    await expect(open.getByText("Exam", { exact: true })).toBeVisible();

    await page.goto("/countdowns");
    await hydrated(page);
    await expect(page.locator("main").getByRole("button", { name: "Unpin Midterm" })).toBeVisible();

    await page.goBack();
    await hydrated(page);
    await page.getByRole("region", { name: "Open coursework" }).getByRole("button", { name: "Midterm", exact: true }).click();
    await page.getByRole("complementary").getByRole("button", { name: "Exam", exact: true }).click();
    await expect(page.getByRole("complementary").getByText("No longer an exam. Its countdown is off.")).toBeVisible();
    await page.goto("/countdowns");
    await hydrated(page);
    await expect(page.locator("main").getByRole("button", { name: "Unpin Midterm" })).toHaveCount(0);
  });

  signedIn("taking work out of a class and choosing the class again in its details", async ({ page }) => {
    await setUpMaths(page);
    await page.getByLabel("Next step").fill("Read chapter 2");
    await page.getByRole("button", { name: "Add", exact: true }).click();
    const open = page.getByRole("region", { name: "Open coursework" });
    await open.getByRole("button", { name: "Take out Read chapter 2" }).click();
    await expect(page.getByText("Read chapter 2 is out of this class. It is still in your lists.")).toBeVisible();

    await page.goto("/inbox");
    await hydrated(page);
    await page.locator("main").getByRole("button", { name: "Read chapter 2", exact: true }).first().click();
    const details = page.getByRole("complementary");
    await details.getByRole("button", { name: /^Class: No class/ }).click();
    await page.getByRole("menuitemradio", { name: "Maths" }).click();
    await details.getByRole("link", { name: "Open the class" }).click();
    await expect(page.getByRole("heading", { name: "Maths", level: 1 })).toBeVisible();
    await expect(page.getByRole("region", { name: "Open coursework" }).getByRole("button", { name: "Read chapter 2", exact: true })).toBeVisible();
  });

  signedIn("a long class name stays inside the details panel", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    const name = "Advanced Organic Chemistry and Molecular Spectroscopy";
    await setUpMaths(page, name);
    await page.getByLabel("Next step").fill("Problem set 1");
    await page.getByRole("button", { name: "Add", exact: true }).click();
    await page.getByRole("region", { name: "Open coursework" }).getByRole("button", { name: "Problem set 1", exact: true }).click();
    const details = page.getByRole("complementary");
    await expect(details.getByRole("button", { name: `Class: ${name}` })).toBeVisible();
    // The chip truncates the name. It used to widen the chip row, so the panel ran past the window and hid Close.
    expect(await details.evaluate((el) => el.firstElementChild!.scrollWidth - el.firstElementChild!.clientWidth)).toBeLessThanOrEqual(1);
    await expect(details.getByRole("link", { name: "Close details" })).toBeInViewport({ ratio: 1 });
  });
});
