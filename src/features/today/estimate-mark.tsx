import { estimateMark, estimateSpoken, takesEstimate } from "@/domain/estimate";
import type { ShownItem } from "@/domain/item";

/**
 * The small "~30m" beside a row's title: an open, untimed task or checklist with an estimate. A timed item
 * shows its times instead, and a done one no longer needs it.
 */
export function EstimateMark({ item, className = "" }: { item: Pick<ShownItem, "type" | "status" | "schedule" | "estimateMinutes">; className?: string }) {
  const minutes = item.estimateMinutes;
  if (!minutes || item.status !== "open" || item.schedule.kind === "timed" || !takesEstimate(item)) return null;
  return (
    <span className={`ml-1.5 font-normal text-ink-2 tabular ${className}`} data-estimate>
      <span aria-hidden="true">{estimateMark(minutes)}</span>
      <span className="sr-only">, {estimateSpoken(minutes)}</span>
    </span>
  );
}
