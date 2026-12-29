/**
 * The parts of the story, in page order: the table the header's links and the page's sections both read, so a
 * link and its section never disagree.
 */
export const SECTIONS = [
  { id: "capture", name: "Capture" },
  { id: "drag", name: "Drag" },
  { id: "done", name: "Done" },
  { id: "focus", name: "Focus" },
  { id: "month", name: "Month" },
  { id: "term", name: "Term" },
  { id: "phone", name: "Phone" },
] as const;

export type Section = (typeof SECTIONS)[number];

type Span = { top: number; bottom: number };

/**
 * The section a reader is in: the first, in page order, whose box spans the probe line (a height in the
 * viewport, measured from its top). -1 above the first, below the last, or in a gap between two.
 */
export function currentSection(boxes: readonly Span[], probe: number): number {
  return boxes.findIndex((box) => box.top <= probe && box.bottom > probe);
}
