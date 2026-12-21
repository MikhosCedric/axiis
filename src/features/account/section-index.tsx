"use client";

import { useEffect, useState } from "react";

export type SettingsPart = { id: string; name: string };

/**
 * The page's sections as links. On a phone and a tablet a quiet row under the heading; from 1180px a list that
 * stays beside the page and marks the section being read. The mark follows scrolling, so it is a plain
 * `aria-current`, never focus; a link click still moves focus to the section with the browser's own jump.
 */
export function SectionIndex({ parts }: { parts: readonly SettingsPart[] }) {
  const [current, setCurrent] = useState<string | null>(null);
  const ids = parts.map((p) => p.id).join(" ");

  useEffect(() => {
    const sections = ids
      .split(" ")
      .map((id) => document.getElementById(id))
      .filter((el): el is HTMLElement => el !== null);
    if (sections.length === 0) return;
    // The section being read is the last one whose top has passed the upper part of the window; scrolled to the
    // end, it is the last section, whose top may never get that high. Picking the first section still on screen
    // instead marked the one above while its tail lingered in view.
    let frame = 0;
    const read = () => {
      frame = 0;
      const line = window.innerHeight * 0.45;
      const atEnd = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
      let at: HTMLElement | undefined;
      for (const s of sections) if (s.getBoundingClientRect().top <= line) at = s;
      setCurrent((atEnd ? sections[sections.length - 1] : at)?.id ?? null);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(read);
    };
    read();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [ids]);

  return (
    <nav
      aria-label="Settings sections"
      className="mt-6 max-rail:mt-2 min-[1180px]:sticky min-[1180px]:top-8 min-[1180px]:mt-10 min-[1180px]:self-start"
    >
      <ul className="-mx-2 flex flex-wrap gap-x-1 max-rail:-mx-4 max-rail:flex-nowrap max-rail:overflow-x-auto max-rail:px-2 max-rail:whitespace-nowrap max-rail:[scrollbar-width:none] border-y border-rule-soft py-1 min-[1180px]:mx-0 min-[1180px]:block min-[1180px]:border-b-0 min-[1180px]:border-t-rule min-[1180px]:py-0">
        {parts.map((part) => {
          const here = current === part.id;
          return (
            <li key={part.id} className={`min-[1180px]:border-b min-[1180px]:border-rule-soft`}>
              <a
                href={`#${part.id}`}
                aria-current={here ? "true" : undefined}
                className={`relative block rounded-md px-2 py-1.5 text-[14px] no-underline hover:bg-hover hover:text-ink active:bg-press pointer-coarse:min-h-11 pointer-coarse:py-2.5 min-[1180px]:py-2 min-[1180px]:text-[15px] ${
                  here ? "font-medium text-ink min-[1180px]:before:absolute min-[1180px]:before:inset-y-2 min-[1180px]:before:-left-3 min-[1180px]:before:w-px min-[1180px]:before:bg-ink" : "text-ink-2"
                }`}
              >
                {part.name}
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
