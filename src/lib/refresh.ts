import { revalidatePath } from "next/cache";

/**
 * After a write, in a Server Action: the page on screen and every page fetched ahead (the phone's tabs, the day a step
 * or a swipe heads for) are read again.
 *
 * Not Next's own `refresh`, which leaves a page that was fetched ahead as it is, even while it is the one on screen: the
 * answer to the write carries the new rows, and the router ignores them. The path takes in the signed-in pages only, so
 * no public page is built again.
 */
export function refresh(): void {
  revalidatePath("/(app)", "layout");
}
