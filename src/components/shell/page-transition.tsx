"use client";

import { usePathname } from "next/navigation";
import { useLayoutEffect, useRef, ViewTransition, type ReactNode } from "react";

/**
 * The place a path belongs to. Stepping from one day to another, or one week to another, is the same place:
 * the page does not turn, and the grid slides its columns the way you went instead (item-motion.ts).
 */
export function placeOf(pathname: string): string {
  if (pathname === "/today" || pathname.startsWith("/day/") || pathname === "/day") return "/day";
  if (pathname === "/week" || pathname.startsWith("/week/")) return "/week";
  return pathname;
}

/** How wide a calendar place looks: a day, a week, a month, a year. Null for a page that is no calendar span. */
function breadthOf(place: string): number | null {
  if (place === "/day") return 0;
  if (place === "/week") return 1;
  if (place === "/month" || place.startsWith("/month/")) return 2;
  if (place === "/year") return 3;
  return null;
}

/**
 * Which way a change of place zooms: "out" to a wider span (the Day to the Week), "in" to a narrower one
 * (the Year to a month), or null when either page is no calendar span or both are the same breadth.
 */
export function zoomOf(from: string, to: string): "in" | "out" | null {
  const a = breadthOf(from);
  const b = breadthOf(to);
  if (a === null || b === null || a === b) return null;
  return b > a ? "out" : "in";
}

/**
 * A page arriving from the nav rises 6px into place while the one it replaces fades, so a change of
 * place reads as turning a page rather than a cut. Keyed by path only: a change of query (the selected
 * item, Score or List) is the same page and keeps its own transitions (the Score and List morph).
 * Between the calendar's spans the page zooms instead, as a phone's calendar does: out to the wider span,
 * in to the narrower one. Every way there (the panel, the phone bar, D W M Y, a day picked on the Month or
 * the Year) is one change of place, so the direction is read here, where the old place and the new meet,
 * and set on the root for the CSS before the browser draws the new page.
 * Navigations are transitions, which is what lets React run these; reduced motion drops them in globals.css.
 */
export function PageTransition({ children }: { children: ReactNode }) {
  const place = placeOf(usePathname());
  const was = useRef(place);
  useLayoutEffect(() => {
    const zoom = zoomOf(was.current, place);
    was.current = place;
    if (zoom) document.documentElement.dataset.zoom = zoom;
    else delete document.documentElement.dataset.zoom;
  }, [place]);
  return (
    <ViewTransition key={place} enter="page-in" exit="page-out" default="none">
      <div data-page="">{children}</div>
    </ViewTransition>
  );
}
