/** The hidden areas after "Show only this": every other area. */
export function onlyShown(ids: readonly string[], id: string): string[] {
  return ids.filter((other) => other !== id);
}

/** Whether `id` is the one area showing, so its menu offers all of them back instead. */
export function isOnlyShown(ids: readonly string[], hidden: readonly string[], id: string): boolean {
  return !hidden.includes(id) && ids.length > 1 && ids.every((other) => other === id || hidden.includes(other));
}
