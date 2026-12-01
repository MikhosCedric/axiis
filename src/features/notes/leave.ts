/** The parts of a click that decide whether it leaves for another page of the app. */
export type LeavingClick = {
  button: number;
  metaKey: boolean;
  ctrlKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
  defaultPrevented: boolean;
  target: EventTarget | null;
};

/** A link that handles unsaved words itself, such as the note's own Back link, carries this attribute. */
export const OWN_FLUSH = "data-own-flush";

/**
 * The in-app address a plain click on a link would go to, or null when the click
 * stays here or is the browser's own (a new tab, a download, another site).
 * The note editor holds such a click until its last words are saved.
 */
export function leavingHref(e: LeavingClick, here: string): string | null {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return null;
  const el = e.target as { closest?: (selector: string) => Element | null } | null;
  const link = el?.closest?.("a[href]") as HTMLAnchorElement | null | undefined;
  if (!link) return null;
  if (link.hasAttribute(OWN_FLUSH) || link.hasAttribute("download")) return null;
  const target = link.getAttribute("target");
  if (target && target !== "_self") return null;
  let url: URL;
  try {
    url = new URL(link.getAttribute("href") ?? "", here);
  } catch {
    return null;
  }
  const from = new URL(here);
  if (url.origin !== from.origin) return null;
  // A jump within this page, such as the skip link, leaves nothing behind.
  if (url.hash && url.pathname === from.pathname && url.search === from.search) return null;
  return `${url.pathname}${url.search}${url.hash}`;
}
