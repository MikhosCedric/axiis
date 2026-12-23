import type { ReactNode } from "react";

function Icon({ children, size = 18 }: { children: ReactNode; size?: number }) {
  return (
    <svg
      viewBox="0 0 18 18"
      width={size}
      height={size}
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

export const TodayIcon = () => (
  <Icon>
    <rect x="2.5" y="3.5" width="13" height="11" rx="1.5" />
    <path d="M7.5 9h5" />
    <circle cx="6" cy="9" r="1.5" fill="currentColor" />
  </Icon>
);

export const DueIcon = () => (
  <Icon>
    <rect x="2.5" y="3.5" width="13" height="11" rx="1.5" />
    <path d="M2.5 7h13M6 2v3M12 2v3" />
    <path d="M9 9.5v2.2l1.4 0.8" />
  </Icon>
);

export const DoneIcon = () => (
  <Icon>
    <circle cx="9" cy="9" r="6.5" />
    <path d="M6.3 9.2l2 2 3.6-4" />
  </Icon>
);

/** A loop back over the week: the weekly review. */
export const ReviewIcon = () => (
  <Icon>
    <path d="M14.5 9a5.5 5.5 0 1 1-1.6-3.9" />
    <path d="M13.5 2.5v2.8h-2.8" />
    <path d="M6.5 9.2l1.8 1.8 3.2-3.5" />
  </Icon>
);

export const InboxIcon = () => (
  <Icon>
    <path d="M2.5 10.5l2-6h9l2 6v4h-13z" />
    <path d="M2.5 10.5h4l1 2h3l1-2h4" />
  </Icon>
);

export const NotesIcon = () => (
  <Icon>
    <path d="M4 2.5h7l3 3v10H4z" />
    <path d="M7 9h5M7 12h5" />
  </Icon>
);

export const ListsIcon = () => (
  <Icon>
    <path d="M3 5l1.5 1.5L7 4M3 10l1.5 1.5L7 9M9 5h6M9 10h6M9 15h6" />
  </Icon>
);

/** Goals: a hollow ring with a small solid centre, the progress mark at rest. */
export const GoalsIcon = () => (
  <Icon>
    <circle cx="9" cy="9" r="6.25" />
    <circle cx="9" cy="9" r="2.4" fill="currentColor" />
  </Icon>
);

export const ThemeIcon = () => (
  <Icon>
    <circle cx="9" cy="9" r="6" />
    <path d="M9 3v12" />
  </Icon>
);

export const SignOutIcon = () => (
  <Icon>
    <path d="M7 15.5H3.5v-13H7" />
    <path d="M11 5.5L14.5 9 11 12.5M14.5 9H7" />
  </Icon>
);

export function BrandMark() {
  return (
    <svg
      viewBox="0 0 28 28"
      width={28}
      height={28}
      aria-hidden="true"
      className="flex-none"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
    >
      <path d="M3 18.5h22" />
      <path d="M11 3v22" />
      <path d="M7 15.5v6M15 15.5v6M19 15.5v6M23 15.5v6" strokeWidth={1.4} />
      <circle cx="11" cy="18.5" r="2.6" fill="var(--accent)" stroke="none" />
    </svg>
  );
}

export const WeekIcon = () => (
  <Icon>
    <rect x="2.5" y="3.5" width="13" height="11" rx="1.5" />
    <path d="M6.8 3.5v11M11.2 3.5v11" />
  </Icon>
);

export const MonthIcon = () => (
  <Icon>
    <rect x="2.5" y="3.5" width="13" height="11" rx="1.5" />
    <path d="M2.5 7.2h13M2.5 10.8h13M6.8 3.5v11M11.2 3.5v11" />
  </Icon>
);

/** Four small months in two rows, as the Year lays them out. */
export const YearIcon = () => (
  <Icon>
    <rect x="2.5" y="3" width="5.5" height="5" rx="1" />
    <rect x="10" y="3" width="5.5" height="5" rx="1" />
    <rect x="2.5" y="10" width="5.5" height="5" rx="1" />
    <rect x="10" y="10" width="5.5" height="5" rx="1" />
  </Icon>
);

export const SettingsIcon = () => (
  <Icon>
    <path d="M3 5.5h12M3 12.5h12" />
    <circle cx="6.5" cy="5.5" r="1.6" fill="var(--ground, var(--paper-2))" />
    <circle cx="11.5" cy="12.5" r="1.6" fill="var(--ground, var(--paper-2))" />
  </Icon>
);

export const AreasIcon = () => (
  <Icon>
    <rect x="2.5" y="2.5" width="9" height="9" rx="2" />
    <path d="M14 6.6c.9.2 1.5 1 1.5 1.9v5a2 2 0 0 1-2 2h-5c-.9 0-1.7-.6-1.9-1.5" />
  </Icon>
);

export const TemplatesIcon = () => (
  <Icon>
    <rect x="3" y="2.5" width="12" height="13" rx="1.5" />
    <path d="M9 6.5v5M6.5 9h5" />
  </Icon>
);

export const RemindersIcon = () => (
  <Icon>
    <path d="M4.5 12.5V8a4.5 4.5 0 0 1 9 0v4.5M3 12.5h12M7.7 15.2c.7.5 1.9.5 2.6 0" />
  </Icon>
);

export const DesktopIcon = () => (
  <Icon>
    <rect x="2.5" y="3" width="13" height="9" rx="1.5" />
    <path d="M6.5 15h5M9 12v3" />
  </Icon>
);

export const DataIcon = () => (
  <Icon>
    <rect x="2.5" y="3" width="13" height="4" rx="1" />
    <path d="M4 7v6.5A1.5 1.5 0 0 0 5.5 15h7a1.5 1.5 0 0 0 1.5-1.5V7M7.5 10h3" />
  </Icon>
);

export const TagsIcon = () => (
  <Icon>
    <path d="M7 2.5l-1.5 13M12.5 2.5l-1.5 13M3 6.5h12.5M2.5 11.5H15" />
  </Icon>
);

export const TimetableIcon = () => (
  <Icon>
    <path d="M3 4h12M3 9h12M3 14h12M7 2.5v13" />
  </Icon>
);

export const SearchIcon = () => (
  <Icon>
    <circle cx="8" cy="8" r="4.6" />
    <path d="M11.5 11.5L15.5 15.5" />
  </Icon>
);

/** Three dots, for the phone bar's More. */
export const MoreIcon = () => (
  <Icon>
    <circle cx="3.75" cy="9" r="1.25" fill="currentColor" stroke="none" />
    <circle cx="9" cy="9" r="1.25" fill="currentColor" stroke="none" />
    <circle cx="14.25" cy="9" r="1.25" fill="currentColor" stroke="none" />
  </Icon>
);

export function GuideIcon() {
  return (
    <Icon>
      <circle cx="9" cy="9" r="6.75" />
      <path d="M7.2 7.2a1.85 1.85 0 1 1 2.6 1.7c-.5.2-.8.6-.8 1.1v.4" />
      <path d="M9 12.6v.01" />
    </Icon>
  );
}
