"use client";

import { useEffect, useId, useState, useTransition } from "react";
import { useClock } from "@/components/shell/clock-context";
import type { ActionResult } from "@/features/today/commands";
import { formatMinutes } from "@/lib/clock";
import { reach } from "@/lib/reach";
import { readDevice, subscribe, unsubscribe, type DeviceState } from "./device";
import { writeMark } from "./mark";
import { DUE_HOUR } from "./times";

export type RemindersActions = {
  save: (subscription: unknown) => Promise<ActionResult>;
  /** One device by its address, or "all". */
  remove: (endpoint: string) => Promise<ActionResult>;
  test: (endpoint: string) => Promise<ActionResult>;
};

const quietButton =
  "rounded-lg border border-rule px-3.5 py-2 font-medium text-ink hover:bg-hover active:bg-press aria-disabled:cursor-default aria-disabled:text-ink-3 pointer-coarse:min-h-11";

const NOT_ON = "Reminders could not be turned on. Check your connection and try again.";
const REFUSED = "Notifications were not allowed, so reminders stay off.";

const BLOCKED = "Notifications are blocked for Axiis on this device. Allow them in your browser's or phone's settings, then open this page again.";
const UNSUPPORTED = "This browser cannot show reminders. On a phone, use Safari or Chrome.";

export function RemindersSection({
  owner,
  pushKey,
  saved,
  actions,
}: {
  owner: string;
  pushKey: string;
  /** The addresses of the account's devices with reminders on. */
  saved: readonly string[];
  actions: RemindersActions;
}) {
  const id = useId();
  const clock = useClock();
  // Null until the browser has been asked: the server cannot know what this device allows.
  const [device, setDevice] = useState<DeviceState | null>(null);
  const [endpoints, setEndpoints] = useState(saved);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const on = device?.kind === "on" ? device.endpoint : null;
  const others = endpoints.filter((e) => e !== on).length;

  useEffect(() => {
    let cancelled = false;
    readDevice(saved)
      .catch((): DeviceState => ({ kind: "off" }))
      .then((state) => !cancelled && setDevice(state));
    return () => {
      cancelled = true;
    };
    // Read once, as the page opens: after that this section makes every change itself.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function turnOn() {
    if (pending) return;
    setMessage(null);
    // Asked for right in the press: a phone refuses a question that comes later.
    const answer = await Notification.requestPermission().catch(() => "default" as const);
    if (answer !== "granted") {
      if (answer === "denied") setDevice({ kind: "blocked" });
      setMessage(REFUSED);
      return;
    }
    start(async () => {
      const sub = await reach(subscribe(pushKey));
      if ("ok" in sub) return setMessage(NOT_ON);
      const result = await reach(actions.save(sub));
      if (!result.ok) return setMessage(result.error);
      writeMark({ owner, endpoint: sub.endpoint, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone, clock, at: Date.now() });
      setEndpoints((now) => [...now.filter((e) => e !== sub.endpoint), sub.endpoint]);
      setDevice({ kind: "on", endpoint: sub.endpoint });
      setMessage("Reminders are on for this device.");
    });
  }

  function turnOff(which: string) {
    if (pending) return;
    setMessage(null);
    start(async () => {
      const result = await reach(actions.remove(which));
      if (!result.ok) return setMessage(result.error);
      writeMark(null);
      await reach(unsubscribe());
      setEndpoints((now) => (which === "all" ? [] : now.filter((e) => e !== which)));
      setDevice((now) => (now?.kind === "on" ? { kind: "off" } : now));
      setMessage(which === "all" ? "Reminders are off on every device." : "Reminders are off for this device.");
    });
  }

  function test(endpoint: string) {
    if (pending) return;
    setMessage(null);
    start(async () => {
      const result = await reach(actions.test(endpoint));
      setMessage(result.ok ? "Sent. It should arrive in a few seconds." : result.error);
    });
  }

  return (
    <section aria-labelledby={`${id}-heading`}>
      <h2 id={`${id}-heading`} className="font-display text-xl font-medium">
        Reminders
      </h2>
      <p className="mt-1.5 max-w-[60ch] text-ink-2">
        A message ten minutes before a timed item starts, and one at {formatMinutes(DUE_HOUR * 60, clock)} with what is
        due today and tomorrow, even with Axiis closed. Turn them on for each device you use.
      </p>

      {device?.kind === "install" && (
        <>
          <p className="mt-4 max-w-[60ch] text-ink">On an iPhone or iPad, put Axiis on the Home Screen first:</p>
          <ol className="mt-1.5 max-w-[60ch] list-decimal space-y-1 pl-5 text-ink-2">
            <li>In Safari, tap Share, then Add to Home Screen.</li>
            <li>Open Axiis from its new icon and sign in there, with the code from the email.</li>
            <li>Come back to Settings, Reminders and turn them on.</li>
          </ol>
        </>
      )}
      {device?.kind === "unsupported" && <p className="mt-4 max-w-[60ch] text-ink">{UNSUPPORTED}</p>}
      {device?.kind === "blocked" && <p className="mt-4 max-w-[60ch] text-ink">{BLOCKED}</p>}

      {(device === null || device.kind === "off" || on || others > 0) && (
        <div className="mt-4 flex flex-wrap gap-2">
          {(device === null || device.kind === "off") && (
            <button type="button" aria-disabled={pending || device === null} onClick={() => device && void turnOn()} className={quietButton}>
              Turn on for this device
            </button>
          )}
          {on && (
            <>
              <button type="button" aria-disabled={pending} onClick={() => test(on)} className={quietButton}>
                Send a test
              </button>
              <button type="button" aria-disabled={pending} onClick={() => turnOff(on)} className={quietButton}>
                Turn off for this device
              </button>
            </>
          )}
          {others > 0 && (
            <button type="button" aria-disabled={pending} onClick={() => turnOff("all")} className={quietButton}>
              Turn off on every device
            </button>
          )}
        </div>
      )}
      {others > 0 && (
        <p className="mt-2 text-[13px] text-ink-2">
          On for {others === 1 ? "one other device" : `${others} other devices`}.
        </p>
      )}
      <p role="status" className="mt-2 min-h-5 text-[13px] text-ink-2">
        {message}
      </p>
    </section>
  );
}
