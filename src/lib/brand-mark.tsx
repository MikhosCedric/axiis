import { PAPER_LIGHT } from "@/lib/theme-colors";

export const INK = "#14151b";
export const ACCENT = "#066a5b";
const INK_DARK = "#ecebe6";
const ACCENT_DARK = "#47d3b8";

/**
 * The crossing-axes mark as an image-generation element (the same drawing as `src/app/icon.svg`, with
 * the colours as attributes because the image renderer does not read a stylesheet). `tile` paints the paper square behind it;
 * `dark` draws it for dark paper.
 */
export function BrandMark({ size, tile = true, dark = false }: { size: number; tile?: boolean; dark?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none">
      {tile && <rect width="32" height="32" fill={PAPER_LIGHT} />}
      <g stroke={dark ? INK_DARK : INK} strokeLinecap="round">
        <path d="M5 20.5h22M12 5v22" strokeWidth="2.75" />
        <path d="M19.5 16v9M24.5 16v9" strokeWidth="2.25" />
      </g>
      <circle cx="12" cy="20.5" r="3.75" fill={dark ? ACCENT_DARK : ACCENT} />
    </svg>
  );
}
