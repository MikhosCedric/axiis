import type { CSSProperties, ReactNode } from "react";

/** One placeholder stroke, in the press tint, so it reads on paper and at night alike. */
export function Bone({ className = "", style }: { className?: string; style?: CSSProperties }) {
  return <div className={`rounded-[3px] bg-press ${className}`} style={style} />;
}

/**
 * The page frame every skeleton shares: the page's own padding, `width` and place, so the title lands where it was drawn.
 * A calendar page (`calendar`) has its phone bar drawn too: the date's row, and on the Day the week under it.
 */
export function SkeletonFrame({ title = "w-40", width, calendar, children }: { title?: string; width: string; calendar?: "day" | "wide"; children: ReactNode }) {
  return (
    <div role="status" className={`mx-auto w-full px-4 pt-0.5 pb-14 rail:px-9 rail:pt-8 ${width}`}>
      <span className="sr-only">Loading</span>
      <div aria-hidden="true" className="animate-breathe">
        <Bone className={`h-9 ${title} max-w-full ${calendar ? "max-rail:my-3 max-rail:h-5 max-rail:w-36" : ""}`} />
        {calendar === "day" && (
          <div className="-mx-2 mb-1 grid h-14 grid-cols-7 justify-items-center pt-1 rail:hidden">
            {Array.from({ length: 7 }, (_, i) => (
              <div key={i} className="grid content-start justify-items-center gap-2">
                <Bone className="h-2 w-2.5" />
                <Bone className="size-7 rounded-full!" />
              </div>
            ))}
          </div>
        )}
        <Bone className="mt-3.5 h-3.5 w-64 max-w-full" />
        {children}
      </div>
    </div>
  );
}

/** Where a page opens on the capture field: a field-sized outline, so the field lands where it was drawn. A phone has none. */
export function CaptureBone() {
  return <div className="mt-6 h-[42px] max-w-[440px] rounded-lg border border-rule-soft max-rail:hidden" />;
}

/** Shown while a list-shaped page loads: a heading, a summary line and a card of rows, as the list pages draw theirs. */
export function PageSkeleton({ capture = false, width = "max-w-[880px]" }: { capture?: boolean; width?: string }) {
  return (
    <SkeletonFrame width={width}>
      {capture && <CaptureBone />}
      <div className={`surface px-3 max-rail:mt-4 ${capture ? "mt-9" : "mt-8"}`}>
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className="flex h-12 items-center gap-3 border-b border-rule-soft last:border-b-0">
            <Bone className="size-5 rounded-full!" />
            <Bone className="h-2.5" style={{ width: `${58 - i * 7}%` }} />
          </div>
        ))}
      </div>
    </SkeletonFrame>
  );
}

/**
 * The time grid as it loads: the day headings, the Any time row and ruled hours, at the grid's own sizes
 * (a 44px gutter, 56px from 760px, and 52px an hour), so nothing jumps when the real page lands.
 */
export function GridBone({ days }: { days: number }) {
  const columns = Array.from({ length: days }, (_, i) => i);
  const tracks = { gridTemplateColumns: `var(--gutter) repeat(${days}, minmax(0, 1fr))` };
  return (
    <div className="surface mt-10 max-rail:-mx-4 max-rail:mt-4 max-rail:rounded-none max-rail:border-x-0 overflow-clip [--gutter:44px] rail:[--gutter:56px]">
      <div className="grid border-b border-rule" style={tracks}>
        <div />
        {columns.map((i) => (
          <div key={i} className="flex items-baseline gap-1.5 border-l border-rule-soft px-2 pt-2.5 pb-2">
            <Bone className="h-3 w-7" />
            <Bone className="h-5 w-6" />
          </div>
        ))}
        <div className="h-8 border-t border-rule-soft" />
        {columns.map((i) => (
          <div key={i} className="h-8 border-t border-l border-rule-soft" />
        ))}
      </div>
      <div className="grid h-[416px]" style={tracks}>
        <div />
        {columns.map((i) => (
          <div key={i} className="border-l border-rule-soft bg-[linear-gradient(to_bottom,var(--rule-soft)_1px,transparent_1px)] bg-[length:100%_52px]" />
        ))}
      </div>
    </div>
  );
}
