import type { ReactNode } from "react";

/**
 * The head of every signed-in page, one structure everywhere (ADR-0004), laid out by the
 * `page-header` utility in `globals.css` as a grid of named slots:
 *
 * - the title (an `h1`; on a calendar view, the calendar bar's Today and steps plus the title);
 * - the summary line and the filter it is narrowed to, under the title;
 * - the page's own controls, the Guide always last;
 * - the page's capture: its status line, and on a first day the field itself. The field is otherwise
 *   the card Create opens (capture-field.tsx), and takes no room here.
 *
 * Narrow, those stack; wider, the title row holds the steps, the title and the controls.
 */
export function PageHeader({
  heading,
  controls,
  capture,
  bar = false,
  children,
}: {
  /** An `h1`, or the calendar bar, which carries the `h1` and its steps itself. */
  heading: ReactNode;
  controls?: ReactNode;
  capture?: ReactNode;
  /** A calendar view: the heading brings Today and the steps. */
  bar?: boolean;
  /** The summary line and the filter chips. */
  children?: ReactNode;
}) {
  return (
    <header className="page-header" data-bar={bar ? "" : undefined}>
      {heading}
      {children && <div data-slot="sum">{children}</div>}
      {controls && (
        <div data-slot="ctl" className="flex flex-none items-center gap-2">
          {controls}
        </div>
      )}
      {capture && <div data-slot="cap">{capture}</div>}
    </header>
  );
}
