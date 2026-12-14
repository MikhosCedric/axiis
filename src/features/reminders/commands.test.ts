import { describe, expect, it } from "vitest";
import { memoryDevices } from "@/lib/reminders/fake";
import { refreshDevice, removeDevice, saveDevice, sendTest } from "./commands";
import { onOpen, type Mark } from "./mark";
import { endpointSchema } from "./subscription";

const sub = (n: number) => ({ endpoint: `https://web.push.apple.com/${n}`, p256dh: "B".repeat(87), auth: "a".repeat(22) });
const at = { timeZone: "Europe/London", clock: "24" as const };

describe("a device's address", () => {
  it.each(["https://fcm.googleapis.com/fcm/send/a", "https://web.push.apple.com/a", "https://updates.push.services.mozilla.com/wpush/v2/a", "https://wns2-sg2p.notify.windows.com/w/?token=a"])(
    "accepts %s",
    (url) => expect(endpointSchema.safeParse(url).success).toBe(true),
  );
  it.each(["http://fcm.googleapis.com/a", "https://fcm.googleapis.com.evil.example/a", "https://evil.example/fcm.googleapis.com/", "https://fcm.googleapis.com@evil.example/", "https://169.254.169.254/", "https://a.b.notify.windows.com/"])(
    "refuses %s",
    (url) => expect(endpointSchema.safeParse(url).success).toBe(false),
  );
});

describe("turning reminders on and off", () => {
  it("saves, removes one, and removes all", async () => {
    const port = memoryDevices();
    expect(await saveDevice(port, sub(1), at)).toEqual({ ok: true });
    await saveDevice(port, sub(2), at);
    expect(await saveDevice(port, { ...sub(3), endpoint: "https://evil.example/" }, at)).toMatchObject({ ok: false });
    expect(await removeDevice(port, sub(1).endpoint)).toEqual({ ok: true });
    expect(await port.endpoints()).toEqual([sub(2).endpoint]);
    await removeDevice(port, "all");
    expect(await port.endpoints()).toEqual([]);
  });

  it("refreshes a changed address, but never turns a device back on", async () => {
    const port = memoryDevices();
    await saveDevice(port, sub(1), at);
    expect(await refreshDevice(port, sub(2), sub(1).endpoint, at)).toEqual({ ok: true, known: true });
    expect(await port.endpoints()).toEqual([sub(2).endpoint]);
    await removeDevice(port, "all");
    expect(await refreshDevice(port, sub(2), sub(2).endpoint, at)).toEqual({ ok: true, known: false });
    expect(await port.endpoints()).toEqual([]);
  });

  it("tests only a device the account has, and drops one that is gone", async () => {
    const port = memoryDevices();
    expect(await sendTest(port, async () => "sent", sub(1).endpoint)).toMatchObject({ ok: false });
    await saveDevice(port, sub(1), at);
    expect(await sendTest(port, async () => "sent", sub(1).endpoint)).toEqual({ ok: true });
    expect(await sendTest(port, null, sub(1).endpoint)).toMatchObject({ ok: false });
    expect(await sendTest(port, async () => "gone", sub(1).endpoint)).toMatchObject({ ok: false });
    expect(await port.endpoints()).toEqual([]);
  });
});

describe("opening Axiis on a device", () => {
  const now = { endpoint: "e", timeZone: "Europe/London", clock: "24" };
  const mark: Mark = { ...now, owner: "me", at: 0 };
  const DAY = 86_400_000;
  it("does nothing when nothing changed, and saves after a day, a trip or a new address", () => {
    expect(onOpen(mark, "me", now, DAY - 1)).toBe("nothing");
    expect(onOpen(mark, "me", now, DAY)).toBe("save");
    expect(onOpen(mark, "me", { ...now, timeZone: "Asia/Manila" }, 1)).toBe("save");
    expect(onOpen(mark, "me", { ...now, endpoint: "f" }, 1)).toBe("save");
  });
  it("drops what another account, or nobody, left here", () => {
    expect(onOpen(mark, "you", now, 1)).toBe("drop");
    expect(onOpen(null, "me", now, 1)).toBe("drop");
    expect(onOpen(mark, "me", null, 1)).toBe("nothing");
  });
});
