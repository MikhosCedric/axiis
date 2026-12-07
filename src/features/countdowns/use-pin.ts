"use client";

import { useCallback, useState } from "react";
import { useQuick } from "@/features/actions/context";
import type { ActionResult } from "@/features/today/commands";
import { reach } from "@/lib/reach";
import { setCountdownAction } from "./actions";

export type SetCountdown = (key: string, pinned: boolean) => Promise<ActionResult>;

/**
 * Pinning and unpinning for the places that draw a countdown. Each says what it did with an Undo that does the
 * opposite, in the app's own note when the page has one and in `status` where it does not (a harness). `set` is
 * the server action unless a harness passes an in-memory one.
 */
export function usePin(set: SetCountdown = setCountdownAction) {
  const quick = useQuick();
  const [status, setStatus] = useState<{ text: string; undo?: () => void } | null>(null);

  const say = useCallback(
    (text: string, undo?: () => void) => {
      if (quick) quick.tell(text, undo);
      else setStatus({ text, undo });
    },
    [quick],
  );

  const change = useCallback(
    async (key: string, title: string, pinned: boolean): Promise<boolean> => {
      const result = await reach(set(key, pinned));
      if (!result.ok) {
        say(result.error);
        return false;
      }
      // Undo does the opposite and says so, without an Undo of its own.
      const back = async () => {
        const undone = await reach(set(key, !pinned));
        say(undone.ok ? (pinned ? `${title} is no longer a countdown.` : `${title} is a countdown again.`) : undone.error);
      };
      say(pinned ? `${title} is a countdown now.` : `${title} is no longer a countdown.`, () => void back());
      return true;
    },
    [say, set],
  );

  return { change, status, clear: () => setStatus(null) };
}
