import type { ItemsRepo } from "@/lib/items/repo";
import { pinCountdown, unpinCountdown } from "@/features/countdowns/commands";
import type { CountdownStore } from "@/features/countdowns/store";
import type { Pins } from "./commands";

/** Exam marks pin through the countdowns' own commands, never a copy of them. */
export function countdownPins(store: CountdownStore, items: ItemsRepo, now: Date, timeZone: string): Pins {
  return {
    pin: (id) => pinCountdown(store, items, id, now, timeZone),
    unpin: (id) => unpinCountdown(store, id),
  };
}
