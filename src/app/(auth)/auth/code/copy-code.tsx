"use client";

import { useId, useState } from "react";
import { primaryAction } from "@/components/public/site-chrome";

export function CopyCode({ code }: { code: string }) {
  const id = useId();
  const [message, setMessage] = useState<string | null>(null);

  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      setMessage("Copied. Now open Axiis from your Home Screen and paste it.");
    } catch {
      setMessage("It could not be copied. Select the code above and copy it.");
    }
  }

  return (
    <div className="space-y-3">
      <label htmlFor={id} className="block text-sm text-ink-2">
        Sign-in code
      </label>
      <input
        id={id}
        readOnly
        value={code}
        onFocus={(e) => e.currentTarget.select()}
        className="w-full rounded-xl border border-rule bg-sheet px-3.5 py-2.5 text-ink"
      />
      <button type="button" onClick={copy} className={`${primaryAction} w-full`}>
        Copy code
      </button>
      <p role="status" className="min-h-5 text-sm text-ink">
        {message}
      </p>
    </div>
  );
}
