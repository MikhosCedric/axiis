export type SettingsPartId = "areas" | "tags" | "templates" | "display" | "reminders" | "calendar-feed" | "desktop" | "your-data";

/** Names the part of Settings a phone shows on its own (settings-frame.tsx). */
export const PART_PARAM = "part";

/** The address of one part of Settings: a phone opens it on its own, a wider screen goes to it on the page. */
export const partHref = (id: SettingsPartId) => `/settings?${PART_PARAM}=${id}#${id}`;
