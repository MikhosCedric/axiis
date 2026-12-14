/** What a save says when the browser could not deliver it: offline, or no answer from the server. */
export const UNREACHABLE = "Could not reach Axiis. Check your connection and try again.";

let waiting = 0;

function askFirst(e: BeforeUnloadEvent) {
  e.preventDefault();
}

/** Counts a call in or out. The listener is there only while something waits, as a page with one may not be kept for Back. */
function count(by: 1 | -1) {
  if (typeof window === "undefined") return;
  waiting += by;
  if (by === 1 && waiting === 1) window.addEventListener("beforeunload", askFirst);
  if (waiting === 0) window.removeEventListener("beforeunload", askFirst);
}

/**
 * A server action's answer, or a refusal when the call itself failed. A rejected action inside a
 * transition goes to the error boundary and replaces the whole page, so every save from a client
 * component awaits its action through this.
 *
 * Until the answer is here, closing or reloading the page asks first: actions are sent one at a time, so a second
 * quick change may not have left the browser yet, and leaving would drop it without a word.
 */
export async function reach<T>(call: Promise<T>): Promise<T | { ok: false; error: string }> {
  count(1);
  try {
    return await call;
  } catch {
    return { ok: false, error: UNREACHABLE };
  } finally {
    count(-1);
  }
}

/**
 * Loads a part of the page that is split into its own file. A failed load rejects, and a rejected lazy part replaces
 * the whole page with the error page. Offline that is no fault: the part is waited for until the connection is back,
 * then tried again. Online, a failure is real and still throws.
 */
export function loadWhenReachable<T>(load: () => Promise<T>): Promise<T> {
  return load().catch((error: unknown) => {
    if (navigator.onLine) throw error;
    return new Promise<T>((resolve, reject) => {
      window.addEventListener("online", () => loadWhenReachable(load).then(resolve, reject), { once: true });
    });
  });
}
