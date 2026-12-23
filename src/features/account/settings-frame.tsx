"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { BackLink, backLook, BackMark } from "@/components/back-link";
import { SectionIndex } from "./section-index";
import { PART_PARAM, type SettingsPartId } from "./settings-part";

export type SettingsPart = {
  id: SettingsPartId;
  name: string;
  /** The part itself, headed by an `h2` with the same name. */
  body: ReactNode;
  icon: ReactNode;
  /** How many of them there are, at the end of the phone's row. */
  count?: number;
};

/** Marks a history entry made by opening a part from the list, so Back can return to the list and not add to it. */
const OPENED = "axiisSettingsPart";
const PHONE = "(max-width: 759.98px)";
const onPhone = () => window.matchMedia(PHONE).matches;

/** The mark at the end of a row that leads somewhere. */
export const Onward = () => (
  <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="flex-none text-ink-3">
    <path d="m6 3 5 5-5 5" />
  </svg>
);

/**
 * Settings, laid out for the screen. From 760px every part is on one page with links to each. On a phone the page
 * is a short list, and a part opens on its own from it, at once: every part is already here, so only the address
 * changes (`?part=`), which the server reads too, and Back, a swipe back and a reload all work as on any page.
 */
export function SettingsFrame({ groups, summary }: { groups: readonly (readonly SettingsPart[])[]; summary: ReactNode }) {
  const parts = groups.flat();
  const params = useSearchParams();
  const open = parts.find((p) => p.id === params.get(PART_PARAM)) ?? null;
  const at = open?.id ?? null;

  // Which way the last move went. The page a reader lands on does not slide in.
  const [seen, setSeen] = useState(at);
  const [move, setMove] = useState<"in" | "out" | null>(null);
  if (seen !== at) {
    setSeen(at);
    setMove(at ? "in" : "out");
  }
  const slide =
    move === "in" ? "max-rail:motion-safe:animate-push-in" : move === "out" ? "max-rail:motion-safe:animate-push-out" : "";

  const title = useRef<HTMLHeadingElement>(null);
  const list = useRef<HTMLElement>(null);
  const last = useRef(at);
  useEffect(() => {
    const from = last.current;
    last.current = at;
    if (from === at || !onPhone()) return;
    window.scrollTo(0, 0);
    if (at) title.current?.focus({ preventScroll: true });
    else list.current?.querySelector<HTMLElement>(`[data-part="${from}"]`)?.focus({ preventScroll: true });
  }, [at]);

  // An older link names a part, or a line inside one, by its anchor alone. On a phone that part has to be opened.
  useEffect(() => {
    if (at || !onPhone() || !window.location.hash) return;
    const id = document.getElementById(window.location.hash.slice(1))?.closest("[data-settings-part]")?.id;
    if (id) window.history.replaceState(null, "", `?${PART_PARAM}=${id}`);
  }, [at]);

  function show(e: MouseEvent, id: string) {
    if (e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    window.history.pushState({ [OPENED]: true }, "", `?${PART_PARAM}=${id}`);
  }

  function back(e: MouseEvent) {
    if (e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    if (window.history.state?.[OPENED]) window.history.back();
    else window.history.replaceState(null, "", window.location.pathname);
  }

  return (
    <div className="max-w-[640px] px-4 pt-0.5 pb-16 max-rail:overflow-x-clip rail:px-9 rail:pt-8 min-[1180px]:mx-auto min-[1180px]:grid min-[1180px]:max-w-[968px] min-[1180px]:grid-cols-[10rem_minmax(0,1fr)] min-[1180px]:gap-x-12">
      <header className="min-[1180px]:col-span-2">
        <div className={open ? "max-rail:hidden" : undefined}>
          <BackLink />
        </div>
        {open && (
          <a href="?" onClick={back} className={`${backLook} rail:hidden`}>
            <BackMark />
            Settings
          </a>
        )}
        <div key={at} className={slide}>
          <h1 ref={title} tabIndex={-1} className="mt-2 headline outline-none">
            <span className={open ? "max-rail:hidden" : undefined}>Settings</span>
            {open && <span className="rail:hidden">{open.name}</span>}
          </h1>
          <p className={`page-summary break-words ${open ? "max-rail:hidden" : ""}`}>{summary}</p>
        </div>
      </header>

      <SectionIndex parts={parts} />

      {!open && (
        <nav ref={list} aria-label="Settings" className={`mt-5 grid gap-5 rail:hidden ${slide}`}>
          {groups.map((group) => (
            <ul key={group[0].id} className="surface overflow-hidden pl-3.5 [&_li:last-child>a]:border-b-0">
              {group.map((part) => (
                <li key={part.id} className="flex items-center gap-3.5">
                  <span aria-hidden="true" className="flex-none text-ink-2 [&>svg]:size-5">
                    {part.icon}
                  </span>
                  <a
                    href={`?${PART_PARAM}=${part.id}`}
                    data-part={part.id}
                    onClick={(e) => show(e, part.id)}
                    className="flex min-h-13 min-w-0 flex-1 items-center gap-2 border-b border-rule-soft pr-3 text-[16px] text-ink no-underline active:opacity-60"
                  >
                    <span className="min-w-0 flex-1">{part.name}</span>
                    {part.count ? <span className="text-[15px] text-ink-3 tabular">{part.count}</span> : null}
                    <Onward />
                  </a>
                </li>
              ))}
            </ul>
          ))}
        </nav>
      )}

      <div className="mt-10 min-w-0 space-y-12 max-rail:mt-1 max-rail:space-y-0 [&>*]:scroll-mt-8">
        {parts.map((part) => (
          <div key={part.id} id={part.id} data-settings-part data-open={part.id === at || undefined} className={part.id === at ? slide : "max-rail:hidden"}>
            {part.body}
          </div>
        ))}
      </div>
    </div>
  );
}
