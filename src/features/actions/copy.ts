"use client";

import { reach } from "@/lib/reach";
import type { Quick, QuickActions } from "./context";
import { copiedWords } from "./copy-text";

/** What copying needs: the read, and somewhere to say how it went. The quick actions are one; the palette is another. */
export type CopyTo = { actions: Pick<QuickActions, "copyText">; tell: Quick["tell"] };

/**
 * Reads the items as Markdown from the server and puts it on the clipboard, then says so in the undo note's place.
 * The text is handed to the clipboard as a promise where the browser allows it, so Safari still counts the click
 * that asked for it; elsewhere it is written once it arrives.
 */
export async function copyAsText(quick: CopyTo, keys: string[], title?: string): Promise<void> {
  const read = quick.actions.copyText;
  if (!read || keys.length === 0) return;
  const result = reach(read(keys));
  const fail = "That could not be copied. Try again.";
  try {
    const clip = navigator.clipboard;
    if (!clip) throw new Error("no clipboard");
    if (typeof ClipboardItem !== "undefined" && typeof clip.write === "function") {
      const blob = result.then((r) => {
        if (!r.ok) throw new Error(r.error);
        return new Blob([r.text], { type: "text/plain" });
      });
      try {
        await clip.write([new ClipboardItem({ "text/plain": blob })]);
      } catch {
        // A browser that takes no promise in a ClipboardItem: write the text itself.
        const r = await result;
        if (!r.ok) throw new Error(r.error);
        await clip.writeText(r.text);
      }
    } else {
      const r = await result;
      if (!r.ok) throw new Error(r.error);
      await clip.writeText(r.text);
    }
    const r = await result;
    quick.tell(r.ok ? copiedWords(r.count, keys.length === 1 ? title : undefined) : r.error);
  } catch {
    const r = await result;
    quick.tell(r.ok ? fail : r.error);
  }
}
