import type { CSSProperties } from "react";
import type { AreaColor } from "@/domain/area-color";
import { scaleOf } from "@/features/calendar/grid-layout";
import { packSample } from "@/features/landing/grid-pack";
import { MiniBlock, MiniChip, TimeGrid } from "@/features/landing/mini-grid";
import { Glyph } from "@/features/today/glyph";
import type { BeamState } from "@/features/today/model";
import { formatMinutes, type Clock } from "@/lib/clock";
import styles from "./stage.module.css";

/**
 * What sits beside the sign-in sheet on a wide window: a sheet of the days as the app draws them (hours down the
 * page, days as columns, soft blocks in their area's colour, the line for now), with loose pieces floating around
 * it. It is decoration only (`aria-hidden`, no focusable parts) and carries sample lines, nothing from anyone's
 * account. Its motion is CSS; the shared public script parts the layers from the pointer (`data-parallax`) and
 * pauses the loops while the stage is out of view (`data-loop`).
 */
const vars = (v: Record<string, number | string>) => v as CSSProperties;

const at = (h: number, m = 0) => h * 60 + m;
const NOW = at(11, 35);
/** The sheet's hours, 9:00 to just before 15:00 (so no hour label sits on its foot), on the real grid's scale. */
const SCALE = scaleOf(at(9), at(14, 50), 40);

type Sample = { id: string; title: string; start: number; end: number; state: BeamState; area: AreaColor };

const DAYS: { head: string; today?: true; anyTime?: { title: string; area: AreaColor }; blocks: Sample[] }[] = [
  {
    head: "Today",
    today: true,
    anyTime: { title: "Packing list", area: "ochre" },
    blocks: [
      { id: "landlord", title: "Call the landlord", start: at(9, 15), end: at(9, 45), state: "done", area: "ochre" },
      { id: "brief", title: "Write the launch brief", start: at(10), end: at(11), state: "done", area: "indigo" },
      { id: "walk", title: "Walk to the park", start: at(11, 15), end: at(12), state: "live", area: "sage" },
      { id: "sync", title: "Design sync", start: at(13), end: at(13, 45), state: "planned", area: "indigo" },
      { id: "run", title: "Run", start: at(14), end: at(14, 45), state: "planned", area: "sage" },
    ],
  },
  {
    head: "Tomorrow",
    blocks: [
      { id: "stretch", title: "Stretch", start: at(9), end: at(9, 30), state: "planned", area: "sage" },
      { id: "review", title: "Review the draft", start: at(10), end: at(11, 30), state: "planned", area: "indigo" },
      { id: "lunch", title: "Lunch with Ana", start: at(12, 30), end: at(13, 30), state: "planned", area: "ochre" },
    ],
  },
];

/** Loose fragments behind the sheet, far (0) to near (2): how far each layer parts from the pointer, and how plainly it is drawn. */
const DRIFT: { reach: number; pieces: { form: "staff" | "ledger" | "barline" | "head" | "final"; x: string; y: string; w?: string }[] }[] = [
  {
    reach: 8,
    pieces: [
      { form: "staff", x: "2%", y: "70%", w: "9rem" },
      { form: "barline", x: "94%", y: "30%" },
      { form: "head", x: "46%", y: "5%" },
    ],
  },
  {
    reach: 16,
    pieces: [
      { form: "ledger", x: "90%", y: "62%" },
      { form: "staff", x: "78%", y: "8%", w: "7rem" },
      { form: "final", x: "6%", y: "34%" },
    ],
  },
  {
    reach: 26,
    pieces: [
      { form: "head", x: "12%", y: "88%" },
      { form: "head", x: "88%", y: "90%" },
    ],
  },
];

export function SignInStage({ clock }: { clock: Clock }) {
  return (
    <div className={styles.stage} aria-hidden="true" data-loop="">
      {DRIFT.map((depth, d) => (
        <div key={d} className={styles.drift} data-parallax={depth.reach} style={vars({ "--d": d })}>
          {depth.pieces.map((p, i) => (
            <span key={i} className={`${styles.piece} ${styles[p.form]}`} style={vars({ "--x": p.x, "--y": p.y, "--w": p.w ?? "0px", "--o": d * 3 + i })} />
          ))}
        </div>
      ))}

      <div className={styles.layer} data-parallax="7">
        <div className={styles.sheet}>
          <TimeGrid
            scale={SCALE}
            clock={clock}
            anyLabel="Any time"
            now={{ minutes: NOW, column: 0, label: formatMinutes(NOW, clock) }}
            columns={DAYS.map((day, d) => ({
              key: day.head,
              head: day.head,
              today: day.today,
              anyTime: day.anyTime && <MiniChip title={day.anyTime.title} area={day.anyTime.area} />,
              children: packSample(day.blocks, SCALE).map((b, i) => (
                <MiniBlock
                  key={b.id}
                  block={b}
                  clock={clock}
                  area={b.area}
                  state={b.state}
                  className={styles.block}
                  style={vars({ "--i": d * 6 + i })}
                />
              )),
            }))}
          />
        </div>
      </div>

      <Floater className={styles.capture} reach={34} order={0} bob={7}>
        <span className={styles.typed}>Call the vet from the train</span>
        <kbd className={styles.key}>C</kbd>
      </Floater>

      <Floater className={styles.next} reach={22} order={1} bob={9}>
        <span className={styles.nextTitle}>Next up</span>
        <span className={styles.row}>
          <Glyph line type="task" state="live" className={styles.chipGlyph} />
          <span>Review pull requests</span>
        </span>
        <span className={styles.row}>
          <Glyph line type="event" state="planned" className={styles.chipGlyph} />
          <span>Quick check-in</span>
        </span>
      </Floater>

      <Floater className={styles.done} reach={30} order={2} bob={6}>
        <span className={styles.row}>
          <Glyph line type="task" state="done" className={styles.chipGlyph} />
          <span>Pay the electricity bill</span>
        </span>
      </Floater>

      <Floater className={styles.plan} reach={18} order={3} bob={8}>
        <span className={styles.row}>
          <Glyph line type="task" state="planned" className={styles.chipGlyph} />
          <span>Book flights to Lisbon</span>
        </span>
      </Floater>
    </div>
  );
}

/**
 * A chip floating off the sheet. Three nested layers keep the three movements apart: the outer one is parted from the
 * pointer by script (`translate`), the next arrives (`transform`), the inner one bobs for as long as the page is open.
 */
function Floater({ className, reach, order, bob, children }: { className: string; reach: number; order: number; bob: number; children: React.ReactNode }) {
  return (
    <div className={`${styles.floater} ${className}`} data-parallax={reach} style={vars({ "--n": order, "--bob": `${bob}s` })}>
      <span className={styles.arrive}>
        <span className={styles.bob}>
          <span className={styles.chip}>{children}</span>
        </span>
      </span>
    </div>
  );
}

/** One staff and three beams in a strip, for a window too narrow for the stage. */
export function SignInStrip() {
  return (
    <div className={styles.strip} aria-hidden="true">
      <span className={styles.stripLines} />
      <span className={styles.stripBeam} style={vars({ "--x": "6%", "--w": "26%", "--i": 0 })}>
        <Glyph line type="task" state="done" className={styles.glyph} />
      </span>
      <span className={styles.stripBeam} style={vars({ "--x": "38%", "--w": "30%", "--i": 1 })}>
        <Glyph line type="task" state="live" className={styles.glyph} />
      </span>
      <span className={styles.stripBeam} style={vars({ "--x": "72%", "--w": "20%", "--i": 2 })}>
        <Glyph line type="task" state="planned" className={styles.glyph} />
      </span>
      <span className={styles.stripNow} />
    </div>
  );
}
