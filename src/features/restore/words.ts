import type { RestorePlan } from "./plan";

const some = (n: number, one: string, many = `${one}s`) => (n === 0 ? [] : [n === 1 ? `1 ${one}` : `${n.toLocaleString("en")} ${many}`]);

function list(parts: string[]): string {
  if (parts.length < 2) return parts.join("");
  return `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}`;
}

function added({ adds }: RestorePlan): string {
  return list([
    ...some(adds.items, "item"),
    ...some(adds.areas, "area"),
    ...some(adds.tags, "tag"),
    ...some(adds.goals, "goal"),
    ...some(adds.templates, "template"),
    ...(adds.timetable ? ["your timetable"] : []),
  ]);
}

/** What the file holds against what is here, before anything is added. */
export function planWords(plan: RestorePlan): string {
  const kept = plan.here > 0 ? ` ${plan.here === 1 ? "1 item is" : `${plan.here.toLocaleString("en")} items are`} already here.` : "";
  const trash = plan.trashed > 0 ? ` ${plan.trashed === 1 ? "1 is" : `${plan.trashed.toLocaleString("en")} are`} in Recently deleted, to restore there.` : "";
  if (plan.batches.length === 0) return `Nothing to put back.${kept}${trash}`;
  const what = added(plan);
  return `${what ? `This adds ${what}.` : "This adds what was missing from your goals."}${kept}${trash}`;
}

export function waitWords(minutes: number): string {
  if (minutes <= 0) return "Restoring. Keep Axiis open.";
  return `Restoring. This takes about ${minutes === 1 ? "a minute" : `${minutes} minutes`}. Keep Axiis open.`;
}

export function doneWords(plan: RestorePlan, refused: number): string {
  const lost = refused > 0 ? ` ${refused === 1 ? "1 row" : `${refused} rows`} in the file could not be read and ${refused === 1 ? "was" : "were"} left out.` : "";
  const what = added(plan);
  return `Restored${what && refused === 0 ? `: ${what}` : ""}.${lost}`;
}
