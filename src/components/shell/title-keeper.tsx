"use client";

import { useEffect } from "react";

/**
 * Keeps the tab's title while a refresh is drawn.
 *
 * Next 16 renders the page title inside the router's head, and when two refreshes overlap (a save that
 * refreshes while another refresh is in flight) the router can treat the head as missing and draw none
 * until a retry lands: React takes the `<title>` out, the tab shows the address and a screen reader gets
 * no page name. In CI that gap has lasted more than ten seconds. So whenever the head is left with no
 * title, this puts the last one back. React adopts that element when it draws its own title again
 * (it reuses a first `<title>` it does not own), and a stray copy behind React's is removed.
 */
export function TitleKeeper() {
  useEffect(() => {
    const head = document.head;
    let last = document.title;
    let ours: HTMLTitleElement | null = null;

    const check = () => {
      // Once React has adopted the element it is React's to move or remove, never ours.
      if (ours && Object.keys(ours).some((key) => key.startsWith("__react"))) ours = null;
      const first = head.querySelector("title");
      if (first) {
        if (ours && ours !== first) {
          ours.remove();
          ours = null;
        }
        if (first.textContent) last = first.textContent;
        return;
      }
      if (!last) return;
      ours = document.createElement("title");
      ours.textContent = last;
      head.prepend(ours);
    };

    const watcher = new MutationObserver(check);
    watcher.observe(head, { childList: true, subtree: true, characterData: true });
    check();
    return () => watcher.disconnect();
  }, []);
  return null;
}
