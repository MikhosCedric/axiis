"use client";

import { useEffect, useId, useRef, useState, useTransition } from "react";
import type { ActionResult } from "@/features/today/commands";
import { reach } from "@/lib/reach";
import type { CreateLinkResult } from "./commands";
import { feedPath } from "./token";

export type FeedActions = {
  create: () => Promise<CreateLinkResult>;
  turnOff: () => Promise<ActionResult>;
};

/** `since` is the day the current link was made, in words, or null when there is no link. */
export type FeedSectionState = { on: false } | { on: true; since: string };

const quietButton =
  "rounded-lg border border-rule px-3.5 py-2 font-medium text-ink hover:bg-hover active:bg-press aria-disabled:cursor-default pointer-coarse:min-h-11";
const smallButton = "rounded-md px-2 py-1 font-medium hover:bg-hover active:bg-press pointer-coarse:min-h-11";

type Asking = "replace" | "off" | null;

export function FeedSection({ state, actions }: { state: FeedSectionState; actions: FeedActions }) {
  const id = useId();
  const [token, setToken] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [asking, setAsking] = useState<Asking>(null);
  const [copied, setCopied] = useState(false);
  const [pending, startChange] = useTransition();
  const no = useRef<HTMLButtonElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const url = token && typeof window !== "undefined" ? `${window.location.origin}${feedPath(token)}` : null;
  const on = state.on || token !== null;

  useEffect(() => {
    if (asking) no.current?.focus();
  }, [asking]);

  // A question replaces the last news, so "Your link is ready." does not sit under "Turn off the feed?".
  function ask(what: Exclude<Asking, null>) {
    setMessage(null);
    setAsking(what);
  }

  useEffect(() => {
    if (token) field.current?.focus();
  }, [token]);

  function create(replacing: boolean) {
    if (pending) return;
    setAsking(null);
    setMessage(null);
    startChange(async () => {
      const result = await reach(actions.create());
      if (!result.ok) {
        setMessage(result.error);
        return;
      }
      setCopied(false);
      setToken(result.token);
      setMessage(replacing ? "A new link is ready. The old one no longer works." : "Your link is ready.");
    });
  }

  function turnOff() {
    if (pending) return;
    setAsking(null);
    setMessage(null);
    startChange(async () => {
      const result = await reach(actions.turnOff());
      if (!result.ok) {
        setMessage(result.error);
        return;
      }
      setToken(null);
      setMessage("The feed is off. Calendars using the link stop updating.");
    });
  }

  async function copy() {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setMessage("Copied.");
    } catch {
      field.current?.select();
      setMessage("Copying was blocked. The link is selected: copy it with your keyboard.");
    }
  }

  const prompt =
    asking === "replace"
      ? "Make a new link? The old one stops working in any calendar using it."
      : "Turn off the feed? Calendars using the link stop updating.";

  return (
    <section aria-labelledby={`${id}-heading`}>
      <h2 id={`${id}-heading`} className="font-display text-xl font-medium">
        Calendar feed
      </h2>
      <p className="mt-1.5 max-w-[60ch] text-ink-2">
        Subscribe from Google Calendar, Apple Calendar or Outlook to see your timed and day-only items there, from 30
        days back to 180 ahead.
      </p>
      <p className="mt-1.5 max-w-[60ch] text-ink-2">
        It is read-only. Anyone with the link can see the titles, so keep it to yourself.
      </p>

      {url ? (
        <div className="mt-4 max-w-[560px]">
          <label htmlFor={`${id}-url`} className="block text-ink">
            Your link
          </label>
          <div className="mt-1.5 flex flex-wrap gap-2">
            <input
              ref={field}
              id={`${id}-url`}
              readOnly
              value={url}
              onFocus={(e) => e.currentTarget.select()}
              spellCheck={false}
              aria-describedby={`${id}-once`}
              className="min-w-0 flex-1 basis-64 rounded-lg border border-field bg-sheet px-3 py-2 font-mono text-[13px] text-ink"
            />
            <button type="button" onClick={copy} className={quietButton}>
              {copied ? "Copied" : "Copy"}
            </button>
          </div>
          <p id={`${id}-once`} className="mt-1.5 text-[13px] text-ink-2">
            Shown once. Axiis keeps only a fingerprint of it, so copy it now.
          </p>
        </div>
      ) : (
        state.on && (
          <p className="mt-4 max-w-[60ch] text-ink">
            A link is on, made {state.since}. It cannot be shown again; make a new link if you need it.
          </p>
        )
      )}

      <div className="mt-4">
        {asking ? (
          <div
            role="group"
            aria-label={prompt}
            className="-ml-1 flex flex-wrap items-center gap-x-1 text-[13px]"
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                e.stopPropagation();
                setAsking(null);
              }
            }}
          >
            <span className="px-1 text-ink-2">{prompt}</span>
            <button
              type="button"
              className={`${smallButton} text-ink underline decoration-rule underline-offset-3`}
              onClick={() => (asking === "replace" ? create(true) : turnOff())}
            >
              Yes
            </button>
            <button ref={no} type="button" className={`${smallButton} text-ink-2`} onClick={() => setAsking(null)}>
              No
            </button>
          </div>
        ) : on ? (
          <div className="flex flex-wrap gap-2">
            <button type="button" aria-disabled={pending || undefined} onClick={() => ask("replace")} className={quietButton}>
              Make a new link
            </button>
            <button type="button" aria-disabled={pending || undefined} onClick={() => ask("off")} className={quietButton}>
              Turn off
            </button>
          </div>
        ) : (
          <button type="button" aria-disabled={pending || undefined} onClick={() => create(false)} className={quietButton}>
            {pending ? "Making the link" : "Create link"}
          </button>
        )}
      </div>
      <p role="status" className="mt-1.5 min-h-5 text-[13px] text-ink-2">
        {message}
      </p>
    </section>
  );
}
