import { ImageResponse } from "next/og";
import { ACCENT, BrandMark, INK } from "@/lib/brand-mark";
import { PAPER_LIGHT } from "@/lib/theme-colors";

export const alt = "Axiis: your tasks and your time, on one page. Three days of a time grid with coloured blocks and a line for now.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const QUIET = "#625e55";
const RULE = "rgba(28, 27, 34, 0.12)";
const BAR = "rgba(28, 27, 34, 0.28)";
const SHEET = "#fcfcf9";

/** Where the grid sits on the card, and where now falls on it (a share of its height). */
const GRID = { left: 96, top: 396, width: 1008, height: 190, gutter: 56, now: 0.46 };

/** The area colours as the light theme draws them: slate, ochre, moss. */
const AREA = { work: "89, 123, 153", home: "157, 117, 47", health: "72, 83, 32" } as const;

/** An area's colour laid on the sheet, solid, so the rules and the line for now pass under a block. */
function wash(area: keyof typeof AREA, share: number): string {
  const sheet = [252, 252, 249];
  return `rgb(${AREA[area].split(", ").map((c, i) => Math.round(Number(c) * share + sheet[i] * (1 - share))).join(", ")})`;
}

type Block = { title: string; from: number; to: number; area: keyof typeof AREA; form: "done" | "live" | "planned"; lane?: [number, number] };
/** Three days; blocks as shares of the grid's height. */
const DAYS: Block[][] = [
  [
    { title: "Biology", from: 0.03, to: 0.27, area: "health", form: "done" },
    { title: "Lab report", from: 0.32, to: 0.6, area: "work", form: "live" },
    { title: "Lunch with Ana", from: 0.66, to: 0.9, area: "home", form: "planned" },
  ],
  [
    { title: "Calculus", from: 0.12, to: 0.4, area: "work", form: "planned", lane: [0, 2] },
    { title: "Groceries", from: 0.24, to: 0.5, area: "home", form: "planned", lane: [1, 2] },
    { title: "Revise chapter 7", from: 0.62, to: 0.88, area: "health", form: "planned" },
  ],
  [
    { title: "Gym", from: 0.06, to: 0.3, area: "home", form: "planned" },
    { title: "Essay outline", from: 0.46, to: 0.76, area: "work", form: "planned" },
  ],
];

/** The app's own mark: a ring, tinted by now while it is happening and filled once done. */
function Mark({ form, area }: { form: Block["form"]; area: keyof typeof AREA }) {
  const color = form === "live" ? ACCENT : `rgb(${AREA[area]})`;
  return <div style={{ width: 18, height: 18, borderRadius: 9, border: `2px solid ${color}`, background: form === "done" ? color : "transparent", marginRight: 10, flex: "none", display: "flex" }} />;
}

/** The card a shared link shows: the name and the line, over a strip of the time grid with its line for now. */
export default function OpenGraphImage() {
  const columnWidth = (GRID.width - GRID.gutter) / DAYS.length;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: PAPER_LIGHT, color: INK, position: "relative" }}>
        <div style={{ display: "flex", alignItems: "center", margin: "64px 0 0 96px" }}>
          <BrandMark size={64} tile={false} />
          <div style={{ fontSize: 52, fontWeight: 700, letterSpacing: "-0.02em", marginLeft: 20 }}>Axiis</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", fontSize: 76, lineHeight: 1.05, letterSpacing: "-0.03em", margin: "40px 0 0 96px" }}>
          <div>Your tasks and your time,</div>
          <div>on one page.</div>
        </div>

        <div
          style={{
            position: "absolute",
            left: GRID.left,
            top: GRID.top,
            width: GRID.width,
            height: GRID.height,
            display: "flex",
            background: SHEET,
            border: `2px solid ${BAR}`,
            borderRadius: 8,
            overflow: "hidden",
          }}
        >
          {/* Hour rules across the whole grid. */}
          {[0.2, 0.4, 0.6, 0.8].map((at) => (
            <div key={at} style={{ position: "absolute", left: GRID.gutter, right: 0, top: GRID.height * at, height: 2, background: RULE, display: "flex" }} />
          ))}
          <div style={{ width: GRID.gutter, height: "100%", borderRight: `2px solid ${RULE}`, display: "flex" }} />
          {/* The line for now, across today's column, with its dot. The blocks are drawn over it, as in the app. */}
          <div style={{ position: "absolute", left: GRID.gutter, width: columnWidth, top: GRID.height * GRID.now, height: 4, background: ACCENT, display: "flex" }} />
          <div style={{ position: "absolute", left: GRID.gutter - 6, top: GRID.height * GRID.now - 8, width: 20, height: 20, borderRadius: 10, background: ACCENT, display: "flex" }} />
          {DAYS.map((blocks, d) => (
            <div key={d} style={{ position: "relative", width: columnWidth, height: "100%", borderLeft: d ? `2px solid ${RULE}` : "0px solid transparent", display: "flex" }}>
              {blocks.map((b) => {
                const lanes = b.lane?.[1] ?? 1;
                const lane = b.lane?.[0] ?? 0;
                const width = (columnWidth - 8) / lanes;
                return (
                  <div
                    key={b.from}
                    style={{
                      position: "absolute",
                      left: 4 + lane * width,
                      width: width - 3,
                      top: GRID.height * b.from,
                      height: GRID.height * (b.to - b.from),
                      borderRadius: 8,
                      background: wash(b.area, b.form === "done" ? 0.1 : 0.24),
                      display: "flex",
                      alignItems: "center",
                      paddingLeft: 12,
                      fontSize: 21,
                      color: b.form === "done" ? QUIET : INK,
                      overflow: "hidden",
                      whiteSpace: "nowrap",
                    }}
                  >
                    <Mark form={b.form} area={b.area} />
                    {b.title}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    ),
    size,
  );
}
