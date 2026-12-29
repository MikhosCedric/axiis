import type { ReactNode } from "react";

function Icon({ children }: { children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 18 18"
      width={16}
      height={16}
      aria-hidden="true"
      className="flex-none"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {children}
    </svg>
  );
}

export const CloseIcon = () => (
  <Icon>
    <path d="M4.5 4.5l9 9M13.5 4.5l-9 9" />
  </Icon>
);

export const DotsIcon = () => (
  <svg viewBox="0 0 16 16" width={16} height={16} fill="currentColor" aria-hidden="true">
    {[3, 8, 13].map((x) => (
      <circle key={x} cx={x} cy={8} r={1.3} />
    ))}
  </svg>
);

/** Going to the page of what a chip names, such as its goal or its class. */
export const GoIcon = () => (
  <Icon>
    <path d="M6 12L12.5 5.5M7 5.5h5.5V11" />
  </Icon>
);

/** Planning again: an arrow turning back round. */
export const AgainIcon = () => (
  <Icon>
    <path d="M4 9.5a5.2 5.2 0 1 0 1.6-4" />
    <path d="M5.2 2.6v3.2h3.2" />
  </Icon>
);

/** A line lifted out of its group, for promoting a subtask. */
export const LiftIcon = () => (
  <Icon>
    <path d="M6 15.5h8.5M6 11.5h8.5" />
    <path d="M3.5 7.5V2.5h5M3.5 2.5l6 6" />
  </Icon>
);

/** A dashed card with two lines on it, as the row menu draws Save as template. */
export const TemplateIcon = () => (
  <Icon>
    <rect x="3.25" y="2.75" width="11.5" height="12.5" rx="1.5" strokeDasharray="2 1.6" />
    <path d="M6.25 7h5.5M6.25 10.5h3.5" />
  </Icon>
);

export const DeleteIcon = () => (
  <Icon>
    <path d="M3 5h12M7 5V3h4v2M4.5 5l.8 10.5h7.4L13.5 5" />
  </Icon>
);

export const BackIcon = () => (
  <Icon>
    <path d="M10.5 4.5L6 9l4.5 4.5" />
  </Icon>
);

/** Stepping over one occurrence. */
export const SkipIcon = () => (
  <Icon>
    <path d="M3 12.5c1.5-4.5 6.5-6 10-3" />
    <path d="M13.5 6.5v3.2h-3.2" />
    <path d="M4 15.5h2M12 15.5h2" />
  </Icon>
);

/** Turning back to put a skipped occurrence in place again: the skip arrow, mirrored. */
export const RestoreIcon = () => (
  <Icon>
    <path d="M15 12.5c-1.5-4.5-6.5-6-10-3" />
    <path d="M4.5 6.5v3.2h3.2" />
  </Icon>
);

/** A line that ends at a bar, for ending a series. */
export const StopIcon = () => (
  <Icon>
    <path d="M2.5 9h9" />
    <path d="M14.5 4.5v9" />
  </Icon>
);

export const CalendarIcon = () => (
  <Icon>
    <rect x="2.5" y="3.5" width="13" height="12" rx="2" />
    <path d="M2.5 7.5h13M6 2v3M12 2v3" />
  </Icon>
);

export const ClockIcon = () => (
  <Icon>
    <circle cx="9" cy="9" r="6.5" />
    <path d="M9 5.5V9l2.5 1.5" />
  </Icon>
);

export const RepeatIcon = () => (
  <Icon>
    <path d="M3 8V7a2.5 2.5 0 0 1 2.5-2.5H14M11.5 2l2.5 2.5-2.5 2.5" />
    <path d="M15 10v1a2.5 2.5 0 0 1-2.5 2.5H4M6.5 16 4 13.5 6.5 11" />
  </Icon>
);

export const DueIcon = () => (
  <Icon>
    <path d="M4.5 16V2.5M4.5 3.5h9l-2 3 2 3h-9" />
  </Icon>
);

/** An hourglass, for how long something is expected to take. */
export const EstimateIcon = () => (
  <Icon>
    <path d="M5 2.5h8M5 15.5h8M6 2.5c0 3.5 6 3.5 6 6.5s-6 3-6 6.5M12 2.5c0 3.5-6 3.5-6 6.5s6 3 6 6.5" />
  </Icon>
);

/** A page of a calendar with two stretches of time on it, for sessions. */
export const SessionsIcon = () => (
  <Icon>
    <path d="M3 4.5h12v11H3zM6 2.5v3M12 2.5v3M6 9h4M8 12.5h4" />
  </Icon>
);

export const TagIcon = () => (
  <Icon>
    <path d="M2.5 9.5V3.5h6l7 7-6 6z" />
    <circle cx="6" cy="7" r="0.8" />
  </Icon>
);

export const NoteIcon = () => (
  <Icon>
    <path d="M4 2.5h7l3.5 3.5v9.5H4z" />
    <path d="M11 2.5V6h3.5M6.5 9.5h5M6.5 12.5h5" />
  </Icon>
);

export const MoveUpIcon = () => (
  <Icon>
    <path d="M4 11.5L9 6.5l5 5" />
  </Icon>
);

export const MoveDownIcon = () => (
  <Icon>
    <path d="M4 6.5l5 5 5-5" />
  </Icon>
);

export const PlusIcon = () => (
  <Icon>
    <path d="M9 4v10M4 9h10" />
  </Icon>
);

/** A drop of ink, for changing a colour. */
export const InkIcon = () => (
  <Icon>
    <path d="M9 3c2.6 3 4 5.2 4 7.2a4 4 0 0 1-8 0C5 8.2 6.4 6 9 3z" />
  </Icon>
);

/** Three sliders, for the page where something is managed. */
export const ManageIcon = () => (
  <Icon>
    <path d="M3.5 5.5h11M3.5 9h11M3.5 12.5h11" />
    <circle cx="7" cy="5.5" r="1.4" fill="var(--sheet)" />
    <circle cx="11.5" cy="9" r="1.4" fill="var(--sheet)" />
    <circle cx="6" cy="12.5" r="1.4" fill="var(--sheet)" />
  </Icon>
);
