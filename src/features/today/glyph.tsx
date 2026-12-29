import type { ItemType } from "@/domain/item";
import type { BeamState } from "./model";
import styles from "./glyph.module.css";

export function Glyph({
  type,
  state,
  justDone = false,
  small = false,
  className = "",
}: {
  type: ItemType;
  state: BeamState;
  justDone?: boolean;
  /** In a dense cell. */
  small?: boolean;
  /** Sizing and placement from the caller. */
  className?: string;
}) {
  const cls = [styles.ring, small ? styles.small : "", styles[state], styles[type], justDone ? styles.justDone : "", className].join(" ");
  return (
    <span className={cls} aria-hidden="true">
      <span className={styles.head} />
    </span>
  );
}
