"use client";

import { Segmented } from "@/components/segmented";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { saveReminders } from "@/components/shell/prefs";

/**
 * Shown only in the desktop app. Reminders are on unless turned off here: the page then hands the app no
 * reminders to speak, so the shell needs no setting of its own. The lead time is the app's, ten minutes.
 */
export function DesktopSection({ reminders }: { reminders: boolean }) {
  const router = useRouter();
  const [on, setOn] = useState(reminders);
  const [said, setSaid] = useState<string | null>(null);

  function choose(next: boolean) {
    setOn(next);
    saveReminders(next);
    setSaid(next ? "Reminders are on." : "Reminders are off.");
    // The reminders ride on the page the app reads, so it is drawn again with or without them.
    router.refresh();
  }

  return (
    <section aria-labelledby="desktop-heading">
      <h2 id="desktop-heading" className="font-display text-xl font-medium">
        Desktop app
      </h2>
      <p className="mt-1.5 max-w-[60ch] text-ink-2">
        While Axiis runs in the tray, it tells you ten minutes before a timed item starts.
      </p>
      <Segmented
        label="Reminders"
        segments={[
          { key: "on", label: "Reminders on" },
          { key: "off", label: "Off" },
        ]}
        chosen={on ? "on" : "off"}
        onChoose={(key) => choose(key === "on")}
        className="mt-4 h-[38px] pointer-coarse:h-11"
      />
      <p role="status" className="mt-2 min-h-5 text-[13px] text-ink-3">
        {said}
      </p>
    </section>
  );
}
