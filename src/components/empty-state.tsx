import type { ReactNode } from "react";

/** What a page with nothing on it yet says: its place's own icon over a sentence on what lands here, and a way to start where there is one. */
export function EmptyState({ icon, children, action }: { icon: ReactNode; children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mt-4 grid justify-items-center px-6 py-14 text-center">
      <span aria-hidden="true" className="mb-4 grid size-14 place-items-center rounded-full bg-hover text-ink-3 [&>svg]:size-6">
        {icon}
      </span>
      <p className="max-w-[40ch] text-[15px] text-pretty text-ink-2">{children}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
