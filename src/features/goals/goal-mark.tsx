import type { GoalProgress } from "./model";
import { progressShare } from "./model";

/**
 * A goal's progress in line form: a hollow ring that fills from the middle as items are done, solid once all are.
 * Decorative: the words beside it say the same. Nothing to finish yet stays hollow and dashed, like anything planned.
 */
export function GoalMark({ progress, size = 20, className = "" }: { progress: GoalProgress; size?: number; className?: string }) {
  const share = progressShare(progress);
  const empty = progress.total === 0;
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" width={size} height={size} className={`flex-none ${className}`} data-progress={Math.round(share * 100)}>
      <circle cx="10" cy="10" r="8.25" fill="none" stroke="currentColor" strokeWidth="1.5" strokeDasharray={empty ? "2.4 2.4" : undefined} />
      {share > 0 && <circle cx="10" cy="10" r={Math.max(1.5, 8.25 * Math.sqrt(share))} fill="currentColor" />}
    </svg>
  );
}
