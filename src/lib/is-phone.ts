/** Whether a browser names itself as a phone's. A tablet does not count: its screen takes the side panel. */
export function isPhone(userAgent: string | null): boolean {
  return /iPhone|iPod|Android.+Mobile/.test(userAgent ?? "");
}
