/** A test helper: the wall-clock time `HH:MM` an instant shows in a zone. */
export function formatInTimeZone(at: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone }).format(at);
}
