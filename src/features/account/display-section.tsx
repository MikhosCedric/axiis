"use client";

import { useState } from "react";
import {
  CLOCK_COOKIE,
  CLOCK_SETTINGS,
  clockCookieValue,
  DENSITIES,
  START_PAGE_COOKIE,
  START_PAGES,
  THEMES,
  WEEK_STARTS,
  weekStartSetting,
  type StartPage,
  type WeekStartSetting,
  type ClockSetting,
  type Density,
  type Theme,
} from "@/components/shell/cookies";
import {
  PAPERS,
  readAccent,
  readPaper,
  saveAccent,
  savePaper,
  type Accent,
  type Paper,
} from "@/components/shell/appearance";
import { PlacesChoice } from "./places-choice";
import { AccentPicker, useAppearance } from "@/components/appearance-picker";
import { Segmented } from "@/components/segmented";
import { saveDensity, saveWeekStart } from "@/components/shell/prefs";
import { applyTheme, useTheme } from "@/components/shell/theme-toggle";
import { deviceClock, type Clock } from "@/lib/clock";
import { useRefresh } from "@/lib/use-refresh";
import type { PlaceId } from "@/components/shell/places";
import type { WeekStart } from "@/features/week/week-of";

const WEEK_START_LABEL: Record<WeekStartSetting, { name: string }> = {
  monday: { name: "Monday" },
  sunday: { name: "Sunday" },
};

const START_PAGE_LABEL: Record<StartPage, { name: string }> = {
  today: { name: "Today" },
  week: { name: "Week" },
  month: { name: "Month" },
  inbox: { name: "Inbox" },
  due: { name: "Due" },
};

const YEAR = "path=/; max-age=31536000; samesite=lax";

const THEME_LABEL: Record<Theme, { name: string }> = {
  system: { name: "System" },
  light: { name: "Light" },
  dark: { name: "Dark" },
};

const DENSITY_LABEL: Record<Density, { name: string }> = {
  spacious: { name: "Spacious" },
  compact: { name: "Compact" },
};

const CLOCK_LABEL: Record<ClockSetting, { name: string }> = {
  auto: { name: "Auto" },
  "12": { name: "12-hour" },
  "24": { name: "24-hour" },
};

/** A choice in Settings: the app's segmented switch, as wide as the page on a phone. */
const CHOICE_LOOK = "mt-2 h-[38px] whitespace-nowrap pointer-coarse:h-11 max-rail:w-full max-rail:[&>.segment]:flex-1 max-rail:[&>.segment]:justify-center";

function Choice<T extends string>({
  label,
  options,
  names,
  value,
  onChoose,
}: {
  label: string;
  options: readonly T[];
  names: Record<T, { name: string }>;
  value: T;
  onChoose: (next: T) => void;
}) {
  return (
    <Segmented
      label={label}
      segments={options.map((option) => ({ key: option, label: names[option].name }))}
      chosen={value}
      onChoose={(key) => onChoose(key as T)}
      className={CHOICE_LOOK}
    />
  );
}

const PAPER_LABEL: Record<Paper, { name: string }> = {
  chalk: { name: "Chalk" },
  cream: { name: "Cream" },
  grey: { name: "Grey" },
};

/**
 * Theme, row spacing and time format, each kept for this device in a cookie, so the first paint already has them.
 * The rail's toggle changes the same theme; this section follows it.
 */
export function DisplaySection({
  theme,
  density,
  clock,
  weekStart = 1,
  startPage = "today",
  hiddenPlaces = [],
  accent = "verdigris",
  paper = "chalk",
}: {
  theme: Theme;
  density: Density;
  accent?: Accent;
  paper?: Paper;
  clock: { setting: ClockSetting; clock: Clock };
  weekStart?: WeekStart;
  startPage?: StartPage;
  hiddenPlaces?: readonly PlaceId[];
}) {
  const refresh = useRefresh();
  const shownTheme = useTheme(theme);
  const [shownDensity, setDensity] = useState(density);
  const shownAccent = useAppearance(readAccent, "accent", accent);
  const shownPaper = useAppearance(readPaper, "paper", paper);
  const isDefault = shownAccent === "verdigris" && shownPaper === "chalk" && shownDensity === "spacious";

  /** Back to Verdigris on Chalk at Spacious; the theme (light or dark) is its own choice and stays. */
  function resetLook() {
    saveAccent("verdigris");
    savePaper("chalk");
    saveDensity("spacious");
    setDensity("spacious");
    setSaved("Accent, paper and density are back to the defaults on this device.");
  }
  const [shownClock, setClock] = useState(clock);
  const [shownWeekStart, setWeekStart] = useState(weekStartSetting(weekStart));
  const [shownStartPage, setStartPage] = useState(startPage);
  // Each choice saves at once; this says so, and where it is kept.
  const [saved, setSaved] = useState<string | null>(null);

  /** Times the server wrote, such as the Month's marks, need the new cookie, so the page is drawn again. */
  function chooseClock(setting: ClockSetting) {
    const device = deviceClock();
    setClock({ setting, clock: setting === "auto" ? device : setting });
    document.cookie = `${CLOCK_COOKIE}=${clockCookieValue(setting, device)}; path=/; max-age=31536000; samesite=lax`;
    setSaved("Time format saved on this device.");
    refresh();
  }

  /** The Week and the Month are drawn on the server from the cookie, so the page is drawn again with it. */
  function chooseWeekStart(next: WeekStartSetting) {
    setWeekStart(next);
    saveWeekStart(next);
    setSaved("First day of the week saved on this device.");
    refresh();
  }

  function chooseStartPage(next: StartPage) {
    setStartPage(next);
    document.cookie = `${START_PAGE_COOKIE}=${next}; ${YEAR}`;
    setSaved("Start page saved on this device.");
  }

  return (
    <section aria-labelledby="display-heading">
      <h2 id="display-heading" className="font-display text-xl font-medium">
        Display
      </h2>
      <p className="mt-1.5 max-w-[60ch] text-ink-2">Kept on this device.</p>

      <h3 className="mt-5 font-medium text-ink">Theme</h3>
      <Choice label="Theme" options={THEMES} names={THEME_LABEL} value={shownTheme} onChoose={(next) => {
          applyTheme(next);
          setSaved("Theme saved on this device.");
        }}
      />

      <h3 className="mt-6 font-medium text-ink">Accent</h3>
      <p className="mt-1 max-w-[60ch] text-ink-2">The colour of now, focus and a drop target. Areas keep their own colours.</p>
      <AccentPicker
        value={shownAccent}
        onChoose={(next) => {
          saveAccent(next);
          setSaved("Accent saved on this device.");
        }}
      />

      <h3 className="mt-6 font-medium text-ink">Paper</h3>
      <p className="mt-1 max-w-[60ch] text-ink-2">The page&apos;s tone, by day and by night.</p>
      <Choice
        label="Paper"
        options={PAPERS}
        names={PAPER_LABEL}
        value={shownPaper}
        onChoose={(next) => {
          savePaper(next);
          setSaved("Paper saved on this device.");
        }}
      />

      <h3 className="mt-6 font-medium text-ink">Density</h3>
      <p className="mt-1 max-w-[60ch] text-ink-2">Compact tightens list rows and calendar blocks. An hour keeps its height.</p>
      <Choice
        label="Density"
        options={DENSITIES}
        names={DENSITY_LABEL}
        value={shownDensity}
        onChoose={(next) => {
          setDensity(next);
          saveDensity(next);
          setSaved("Density saved on this device.");
        }}
      />
      <div className="mt-3">
        <button
          type="button"
          onClick={resetLook}
          disabled={isDefault}
          className="rounded-lg px-2 py-1.5 -ml-2 font-medium text-ink-2 underline decoration-rule underline-offset-4 hover:bg-hover hover:text-ink active:bg-press disabled:cursor-default disabled:no-underline disabled:text-ink-3 disabled:hover:bg-transparent pointer-coarse:min-h-11"
        >
          Reset accent, paper and density
        </button>
      </div>

      <h3 className="mt-6 font-medium text-ink">Time format</h3>
      <p className="mt-1 max-w-[60ch] text-ink-2">How times are written. Either way can be typed.</p>
      <Choice label="Time format" options={CLOCK_SETTINGS} names={CLOCK_LABEL} value={shownClock.setting} onChoose={chooseClock} />

      <h3 className="mt-6 font-medium text-ink">Week starts on</h3>
      <p className="mt-1 max-w-[60ch] text-ink-2">First column of the Week and the Month.</p>
      <Choice label="Week starts on" options={WEEK_STARTS} names={WEEK_START_LABEL} value={shownWeekStart} onChoose={chooseWeekStart} />

      <h3 className="mt-6 font-medium text-ink">Start page</h3>
      <p className="mt-1 max-w-[60ch] text-ink-2">Where Axiis opens.</p>
      {/* Five pages are too many for one row of buttons on a phone, so this one is a list. */}
      <select
        aria-label="Start page"
        value={shownStartPage}
        onChange={(e) => chooseStartPage(e.target.value as StartPage)}
        className="mt-2 rounded-lg border border-field bg-sheet px-3 py-2 font-medium text-ink pointer-coarse:min-h-11"
      >
        {START_PAGES.map((page) => (
          <option key={page} value={page}>
            {START_PAGE_LABEL[page].name}
          </option>
        ))}
      </select>

      <h3 className="mt-6 font-medium text-ink">Pages in the menu</h3>
      <p className="mt-1 max-w-[60ch] text-ink-2">
        Untick the ones you do not use. They leave the menu and keep what is in them; search still opens them.
      </p>
      <PlacesChoice
        hidden={hiddenPlaces}
        onSaved={(message) => {
          setSaved(message);
          refresh();
        }}
      />
      <p role="status" className="mt-3 min-h-5 text-[13px] text-ink-2">
        {saved}
      </p>
    </section>
  );
}
