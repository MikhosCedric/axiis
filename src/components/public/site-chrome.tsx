import Link from "next/link";
import { ViewTransition, type ReactNode } from "react";
import { BrandMark } from "@/components/shell/icons";
import { PublicMotion } from "./motion";
import styles from "./site-chrome.module.css";

export const primaryAction = styles.primary;

export const quietAction = styles.quiet;

/** A text link whose underline is drawn in under the pointer or focus. */
export const drawnLink = styles.drawn;

/** The public column: between the gutters (`--gutter`), up to `--content-max`, centred. */
export const siteWrap = styles.wrap;

/** The beam inside the primary action: dashed at rest, solid under the pointer, as a planned item turns live. */
export function ActionBeam() {
  return <span className={styles.actionBeam} aria-hidden="true" />;
}

/** The arrow after a quiet in-page link, pointing down the page to where it goes. */
export function DownArrow() {
  return (
    <span className={styles.arrow} aria-hidden="true">
      ↓
    </span>
  );
}

/**
 * The mark and the name, as a link home. One element across the public pages and sign in, so a change
 * of page moves it from where it was to where it is (a named view transition) instead of redrawing it.
 */
export function BrandHome({ className = "" }: { className?: string }) {
  return (
    <ViewTransition name="brand-mark" share="brand" default="none">
      <Link href="/" className={`flex w-fit items-center gap-2.5 rounded-sm text-ink no-underline ${className}`}>
        <BrandMark />
        <span className="font-display text-[22px] leading-none font-semibold tracking-[-0.01em]">Axiis</span>
      </Link>
    </ViewTransition>
  );
}

/** A public page's body: it turns like a page when the address changes. */
export function PageTurn({ children }: { children: ReactNode }) {
  return (
    <ViewTransition enter="public-in" exit="public-out" default="none">
      <div className={styles.page}>
        <PublicMotion />
        {children}
      </div>
    </ViewTransition>
  );
}
