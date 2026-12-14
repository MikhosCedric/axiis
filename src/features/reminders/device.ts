import type { Subscription } from "./subscription";

/** Browser only. Whether this device can get reminders, whether it does, and turning them on and off here. */

/**
 * `install`: an iPhone or iPad, where only an app on the Home Screen may send notifications.
 * `blocked`: the person, or the device, refused notifications for Axiis.
 */
export type DeviceState = { kind: "install" | "unsupported" | "blocked" | "off" } | { kind: "on"; endpoint: string };

/** A browser's own subscription as plain data, its keys as unpadded base64url. The server checks the values. */
function plain(sub: PushSubscription): Subscription {
  const { endpoint, keys } = sub.toJSON();
  const key = (name: string) => (keys?.[name] ?? "").replace(/=+$/, "");
  return { endpoint: endpoint ?? "", p256dh: key("p256dh"), auth: key("auth") };
}

const supported = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

function isAppleTouch(): boolean {
  // An iPad says it is a Mac; only its touch screen tells.
  return /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
}

const onHomeScreen = () => window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;

async function registration(): Promise<ServiceWorkerRegistration | null> {
  return (await navigator.serviceWorker.getRegistration("/")) ?? null;
}

export async function currentSubscription(): Promise<Subscription | null> {
  if (!supported()) return null;
  const sub = await (await registration())?.pushManager.getSubscription();
  return sub ? plain(sub) : null;
}

/** `saved`: the addresses the account has on record, as the server read them. */
export async function readDevice(saved: readonly string[]): Promise<DeviceState> {
  if (!supported()) return { kind: isAppleTouch() && !onHomeScreen() ? "install" : "unsupported" };
  if (Notification.permission === "denied") return { kind: "blocked" };
  const sub = await currentSubscription();
  return sub && saved.includes(sub.endpoint) && Notification.permission === "granted" ? { kind: "on", endpoint: sub.endpoint } : { kind: "off" };
}

function bytes(key: string): Uint8Array<ArrayBuffer> {
  const text = atob(key.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(text, (c) => c.charCodeAt(0));
}

/** Subscribes this device, once notifications are allowed. Rejects when the browser's push service does not answer. */
export async function subscribe(key: string): Promise<Subscription> {
  await navigator.serviceWorker.register("/sw.js");
  const ready = await navigator.serviceWorker.ready;
  const options = { userVisibleOnly: true, applicationServerKey: bytes(key) };
  let sub;
  try {
    sub = await ready.pushManager.subscribe(options);
  } catch (error) {
    // Subscribed before with another key: start again with this one.
    const old = await ready.pushManager.getSubscription();
    if (!old) throw error;
    await old.unsubscribe();
    sub = await ready.pushManager.subscribe(options);
  }
  return plain(sub);
}

export async function unsubscribe(): Promise<void> {
  if (!supported()) return;
  await (await (await registration())?.pushManager.getSubscription())?.unsubscribe();
}
