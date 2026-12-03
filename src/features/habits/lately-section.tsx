import { useId } from "react";
import type { DotState, LatelyView } from "./lately";

/**
 * One time, in the app's line forms: a hollow ring when done, as the done tick reads elsewhere; a dashed ring
 * when skipped; a small quiet dot when its day passed without it.
 */
function Dot({ state }: { state: DotState }) {
  return (
    <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true" className={`block ${state === "missed" ? "text-ink-3" : "text-ink-2"}`}>
      {state === "missed" ? (
        <circle cx="6" cy="6" r="2.5" fill="currentColor" />
      ) : (
        <circle
          cx="6"
          cy="6"
          r="4.25"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeDasharray={state === "skipped" ? "2.2 2.2" : undefined}
        />
      )}
    </svg>
  );
}

/**
 * Lately, in a repeating task's or checklist's detail panel: the latest times as a row of dots, then
 * the run and the share as plain facts. A time not done is drawn and nothing more is said about it.
 */
export function LatelySection({ lately }: { lately: LatelyView }) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className="grid gap-1.5" data-testid="lately">
      <h3 id={headingId} className="text-[13px] font-medium text-ink-2">
        Lately
      </h3>
      <ol aria-label={`The last ${lately.dots.length} times`} className="flex flex-wrap items-center gap-1">
        {lately.dots.map((dot) => (
          <li key={dot.on} title={dot.label} data-state={dot.state} className="p-0.5">
            <Dot state={dot.state} />
            <span className="sr-only">{dot.label}</span>
          </li>
        ))}
      </ol>
      {(lately.run || lately.share) && (
        <p className="text-[13px] text-ink-2">
          {lately.run && <span className="block">{lately.run}.</span>}
          {lately.share && <span className="block tabular">{lately.share}.</span>}
        </p>
      )}
    </section>
  );
}
