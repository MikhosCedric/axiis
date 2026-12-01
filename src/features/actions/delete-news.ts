/**
 * What the undo note says after a delete or a skip, and after its Undo. One wording for a row, the
 * Delete key and the detail panel, so the same act reads the same wherever it was done.
 */
export function deletedNews(title: string, skipped: boolean, everyTime: boolean): string {
  if (skipped) return `${title} is skipped on this day.`;
  return everyTime ? `${title} is deleted, every time.` : `${title} is deleted.`;
}

export function backNews(title: string, skipped: boolean): string {
  return skipped ? `${title} is back on its day.` : `${title} is back.`;
}
