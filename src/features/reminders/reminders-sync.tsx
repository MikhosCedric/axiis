"use client";

import { useEffect } from "react";
import { useClock } from "@/components/shell/clock-context";
import { reach } from "@/lib/reach";
import { refreshDeviceAction } from "./actions";
import { currentSubscription, unsubscribe } from "./device";
import { onOpen, readMark, writeMark } from "./mark";

/**
 * Keeps a device with reminders on up to date when Axiis opens: its push address can change, and so can its zone
 * and clock. A subscription another account left here is ended, and so is one turned off from another device.
 */
export function RemindersSync({ owner }: { owner: string }) {
  const clock = useClock();
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const sub = await currentSubscription();
      const now = sub && { endpoint: sub.endpoint, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone, clock };
      const mark = readMark();
      const step = onOpen(mark, owner, now, Date.now());
      if (cancelled || !now || step === "nothing") return;
      if (step === "save") {
        const result = await reach(refreshDeviceAction(sub, mark?.endpoint));
        if (!result.ok) return;
        if (result.known) return writeMark({ ...now, owner, at: Date.now() });
      }
      writeMark(null);
      await unsubscribe();
    })().catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [owner, clock]);
  return null;
}
