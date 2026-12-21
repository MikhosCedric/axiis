"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

/**
 * A page's large title folding into a bar, as Apple's large titles do: while the page's own heading is on
 * screen nothing shows; once it scrolls under the top, a glass bar with the title in a smaller size stays
 * at the top of the page column. On a phone the title takes the wordmark's place in the header, so there is one bar, not two. The bar repeats words the heading already
 * says, so it is hidden from assistive tech and takes no focus. It takes no room either: it lies over the
 * page's top padding until it shows.
 */
export function TitleBar({ heading, children }: { heading: string; children: ReactNode }) {
  const bar = useRef<HTMLDivElement>(null);
  const [folded, setFolded] = useState(false);

  useEffect(() => {
    const el = bar.current;
    const title = document.getElementById(heading);
    if (!el || !title) return;
    let observer: IntersectionObserver | null = null;
    const watch = () => {
      observer?.disconnect();
      // The heading counts as gone once it is under the bar, wherever the bar sticks.
      const under = (parseFloat(getComputedStyle(el).top) || 0) + el.offsetHeight;
      observer = new IntersectionObserver(([entry]) => setFolded(!entry.isIntersecting), {
        rootMargin: `-${Math.round(under)}px 0px 0px 0px`,
      });
      observer.observe(title);
    };
    watch();
    window.addEventListener("resize", watch);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", watch);
    };
  }, [heading]);

  return (
    <div
      ref={bar}
      aria-hidden="true"
      data-folded={folded || undefined}
      className={`title-bar sticky top-0 z-31 -mx-4 -mt-3 mb-[calc(12px-3rem)] flex h-12 items-center pr-16 pl-4 rail:z-20 rail:top-0 rail:-mx-9 rail:-mt-8 rail:mb-[calc(32px-3rem)] rail:px-9 ${
        folded ? "border-transparent rail:glass rail:border-rule-soft" : "border-transparent"
      }`}
    >
      <span className="title-bar-text truncate font-display text-[17px] leading-none font-medium">{children}</span>
    </div>
  );
}
