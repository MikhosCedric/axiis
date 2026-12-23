import AxeBuilder from "@axe-core/playwright";
import { expect, type APIRequestContext, type Page } from "@playwright/test";
import { hydrated, SESSION_COOKIE, sessionSecret, signedIn } from "./session";

// Phone reminders on their own in-memory account (`axiis-e2e-account=reminders`). A test browser has no push service,
// so the page's PushManager is replaced by one that remembers its subscription; what the worker does with a message is
// tested for real, delivered through the browser's own debugging protocol. Nothing here leaves the machine.

const reset = (request: APIRequestContext) =>
  request.post("/dev/e2e-session", { headers: { cookie: `${SESSION_COOKIE}=${sessionSecret()}; axiis-e2e-account=reminders` } });

async function axe(page: Page) {
  const { violations } = await new AxeBuilder({ page }).analyze();
  return violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(" ")}`);
}

/** A push service in the page: one address at a time, kept across reloads. */
function fakePush() {
  const KEY = "e2e-push";
  const make = (endpoint: string) => ({
    endpoint,
    toJSON: () => ({ endpoint, keys: { p256dh: "B".repeat(87), auth: "a".repeat(22) } }),
    unsubscribe: async () => (localStorage.removeItem(KEY), true),
  });
  PushManager.prototype.getSubscription = async () => {
    const endpoint = localStorage.getItem(KEY);
    return endpoint ? (make(endpoint) as unknown as PushSubscription) : null;
  };
  PushManager.prototype.subscribe = async () => {
    const endpoint = `https://fcm.googleapis.com/fcm/send/${crypto.randomUUID()}`;
    localStorage.setItem(KEY, endpoint);
    return make(endpoint) as unknown as PushSubscription;
  };
  Notification.requestPermission = async () => Notification.permission;
}

const section = (page: Page) => page.getByRole("region", { name: "Reminders" });
const open = async (page: Page) => {
  await page.goto("/settings?part=reminders");
  await hydrated(page);
};
const pushed = (page: Page) => page.evaluate(() => localStorage.getItem("e2e-push"));

signedIn.describe("phone reminders", () => {
  signedIn.describe.configure({ mode: "serial" });

  signedIn.beforeEach(async ({ context, request, baseURL }) => {
    expect((await reset(request)).status()).toBe(204);
    await context.addCookies([{ name: "axiis-e2e-account", value: "reminders", url: baseURL }]);
  });

  signedIn("turns on, sends a test, stays on after a reload, and turns off", async ({ page, context, baseURL }) => {
    await context.grantPermissions(["notifications"], { origin: baseURL });
    await page.addInitScript(fakePush);
    await open(page);
    await expect(section(page).getByText("one at 08:00 with what is due today and tomorrow")).toBeVisible();
    await section(page).getByRole("button", { name: "Turn on for this device" }).click();
    await expect(section(page).getByRole("status")).toHaveText("Reminders are on for this device.");
    expect(await axe(page)).toEqual([]);

    await section(page).getByRole("button", { name: "Send a test" }).click();
    await expect(section(page).getByRole("status")).toHaveText("Sent. It should arrive in a few seconds.");

    await page.reload();
    await hydrated(page);
    await section(page).getByRole("button", { name: "Turn off for this device" }).click();
    await expect(section(page).getByRole("status")).toHaveText("Reminders are off for this device.");
    await expect(section(page).getByRole("button", { name: "Turn on for this device" })).toBeVisible();
    expect(await pushed(page)).toBeNull();
  });

  signedIn("turned off on every device stays off here, even once the daily refresh comes round", async ({ page, context, baseURL, browser }) => {
    await context.grantPermissions(["notifications"], { origin: baseURL });
    await page.addInitScript(fakePush);
    await open(page);
    await section(page).getByRole("button", { name: "Turn on for this device" }).click();
    await expect(section(page).getByRole("status")).toHaveText("Reminders are on for this device.");

    const laptop = await browser.newContext({ baseURL, storageState: await context.storageState() });
    const there = await laptop.newPage();
    await there.addInitScript(() => localStorage.clear());
    await open(there);
    await expect(section(there).getByText("On for one other device.")).toBeVisible();
    await section(there).getByRole("button", { name: "Turn off on every device" }).click();
    await expect(section(there).getByRole("status")).toHaveText("Reminders are off on every device.");
    await laptop.close();

    await page.evaluate(() => {
      const mark = JSON.parse(localStorage.getItem("axiis-reminders")!);
      localStorage.setItem("axiis-reminders", JSON.stringify({ ...mark, at: 0 }));
    });
    await page.goto("/today");
    await hydrated(page);
    await expect.poll(() => pushed(page)).toBeNull();
    await open(page);
    await expect(section(page).getByRole("button", { name: "Turn on for this device" })).toBeVisible();
    await expect(section(page).getByText("other device")).toHaveCount(0);
  });

  signedIn("what another account left on a shared phone ends when this one opens Axiis", async ({ page, context, baseURL }) => {
    await context.grantPermissions(["notifications"], { origin: baseURL });
    await page.addInitScript(fakePush);
    await page.goto("/privacy");
    // A subscription always belongs to a worker, so the one left behind needs its worker here too.
    await page.evaluate(() => navigator.serviceWorker.register("/sw.js").then(() => navigator.serviceWorker.ready).then(() => {}));
    await page.evaluate(() => {
      localStorage.setItem("e2e-push", "https://fcm.googleapis.com/fcm/send/theirs");
      localStorage.setItem("axiis-reminders", JSON.stringify({ owner: "someone-else", endpoint: "https://fcm.googleapis.com/fcm/send/theirs", timeZone: "UTC", clock: "24", at: Date.now() }));
    });
    await page.goto("/today");
    await hydrated(page);
    await expect.poll(() => pushed(page)).toBeNull();
    expect(await page.evaluate(() => localStorage.getItem("axiis-reminders"))).toBeNull();
  });

  signedIn("an iPhone in Safari is told to add Axiis to the Home Screen, and a refusal says how to undo it", async ({ browser, context, baseURL }) => {
    const state = await context.storageState();
    const iphone = await browser.newContext({
      baseURL,
      storageState: state,
      viewport: { width: 375, height: 812 },
      userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
    });
    const safari = await iphone.newPage();
    await safari.addInitScript(() => delete (window as { PushManager?: unknown }).PushManager);
    await open(safari);
    await expect(section(safari).getByText("In Safari, tap Share, then Add to Home Screen.")).toBeVisible();
    await expect(section(safari).getByRole("button")).toHaveCount(0);
    expect(await safari.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await iphone.close();

    const refused = await browser.newContext({ baseURL, storageState: state });
    const page = await refused.newPage();
    await page.addInitScript(() => Object.defineProperty(Notification, "permission", { get: () => "denied" }));
    await open(page);
    await expect(section(page).getByText("Notifications are blocked for Axiis on this device.")).toBeVisible();
    await refused.close();
  });

  signedIn("a message from the server shows as a notification naming its item, and a broken one still shows", async ({ page, context, baseURL }) => {
    await context.grantPermissions(["notifications"], { origin: baseURL });
    await page.goto("/privacy");
    await page.evaluate(() => navigator.serviceWorker.register("/sw.js").then(() => navigator.serviceWorker.ready));
    // What the browser accepted, kept by the worker: a busy headless browser's own list, getNotifications(), at times
    // drops one it has shown.
    const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent("serviceworker"));
    await worker.evaluate(() => {
      const scope = self as unknown as { accepted: object[]; ServiceWorkerRegistration: { prototype: ServiceWorkerRegistration } };
      const { prototype } = scope.ServiceWorkerRegistration;
      const show = prototype.showNotification;
      scope.accepted = [];
      prototype.showNotification = async function (title, options) {
        await show.call(this, title, options);
        scope.accepted.push({ title, body: options?.body, tag: options?.tag, url: options?.data.url });
      };
    });
    const cdp = await context.newCDPSession(page);
    const found = new Promise<string>((resolve) => cdp.on("ServiceWorker.workerRegistrationUpdated", (e) => e.registrations[0] && resolve(e.registrations[0].registrationId)));
    await cdp.send("ServiceWorker.enable");
    const deliver = async (data: string) => cdp.send("ServiceWorker.deliverPushMessage", { origin: new URL(baseURL!).origin, registrationId: await found, data });
    const accepted = () => worker.evaluate(() => (self as unknown as { accepted: object[] }).accepted);

    const biology = { title: "Biology", body: "Starts at 10:00.", tag: "start:1@2", url: "/today?item=1" };
    await deliver(JSON.stringify({ key: "start:1@2", title: "Biology", body: "Starts at 10:00.", url: "/today?item=1" }));
    await expect.poll(accepted).toEqual([biology]);
    await deliver("not json");
    await expect.poll(accepted).toEqual([biology, { title: "Axiis", body: "Something is about to start.", tag: "axiis", url: "/today" }]);
  });

  signedIn("tapping a reminder opens its item in the open window, never another site, and signing out ends reminders here", async ({ page, context }) => {
    await page.goto("/privacy");
    await page.evaluate(() => navigator.serviceWorker.register("/sw.js").then(() => navigator.serviceWorker.ready).then(() => {}));
    await page.reload();
    const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent("serviceworker"));
    // A made-up tap carries no permission to focus a window, and a test browser has no subscription to end.
    await worker.evaluate(() => {
      const scope = self as unknown as { WindowClient: { prototype: object }; PushManager: { prototype: object }; ended?: boolean };
      Object.assign(scope.WindowClient.prototype, { focus: async () => {} });
      Object.assign(scope.PushManager.prototype, { getSubscription: async () => ({ unsubscribe: async () => (scope.ended = true) }) });
    });
    const tap = (url: string) =>
      worker.evaluate((to) => {
        const event = new Event("notificationclick");
        Object.assign(event, { notification: { close() {}, data: { url: to } }, waitUntil() {} });
        self.dispatchEvent(event);
      }, url);

    await tap("/due");
    await expect(page).toHaveURL("/due");
    await tap("https://evil.example/");
    await expect(page).toHaveURL("/today");

    await hydrated(page);
    await page.getByRole("button", { name: "Account", exact: true }).click();
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect.poll(() => worker.evaluate(() => (self as unknown as { ended?: boolean }).ended)).toBe(true);
  });

  signedIn("the job's address answers no one without its secret", async ({ request }) => {
    const answer = await request.post("/api/reminders", { headers: { authorization: "Bearer guess" } });
    expect(answer.status()).toBe(503);
    expect(await answer.json()).toEqual({ ok: false, error: "Reminders are not set up here." });
  });
});
