import type { ItemType } from "@/domain/item";
import type { BeamState } from "./model";
import styles from "./glyph.module.css";

export function Glyph({
  type,
  state,
  justDone = false,
  line = false,
  small = false,
  className = "",
}: {
  type: ItemType;
  state: BeamState;
  justDone?: boolean;
  /** The brand's line form, for the signed-out pages. The app draws the ring. */
  line?: boolean;
  /** In a dense cell. */
  small?: boolean;
  /** Sizing and placement from the caller; the line form stays here. */
  className?: string;
}) {
  const cls = [line ? styles.line : styles.ring, small ? styles.small : "", styles[state], styles[type], justDone ? styles.justDone : "", className].join(" ");
  return (
    <span className={cls} aria-hidden="true">
      <span className={styles.beam}>
        <span className={styles.sweep} />
      </span>
      <span className={styles.head} />
    </span>
  );
}
