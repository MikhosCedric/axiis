import Link from "next/link";
import type { Area } from "@/domain/item";
import type {
  ClockSetting,
  Density,
  StartPage,
  Theme,
} from "@/components/shell/cookies";
import type { PlaceId } from "@/components/shell/places";
import type { WeekStart } from "@/features/week/week-of";
import type { Clock } from "@/lib/clock";
import type { TagSummary } from "@/domain/tag";
import { Kbd } from "@/features/palette/guide";
import { HELP_KEY } from "@/features/palette/shortcuts";
import {
  FeedSection,
  type FeedActions,
  type FeedSectionState,
} from "@/features/feed/feed-section";
import { TagsSection, type TagActions } from "@/features/tags/tags-section";
import type { TemplateSummary } from "@/domain/template-name";
import {
  TemplatesSection,
  type TemplateActions,
} from "@/features/templates/templates-section";
import { RemindersSection, type RemindersActions } from "@/features/reminders/reminders-section";
import { RestoreRow, type RestoreActions } from "@/features/restore/restore-row";
import { AreasSection, type AreaActions } from "./areas-section";
import {
  DeleteAccountSection,
  type DeletionActions,
} from "./delete-account-section";
import { DesktopSection } from "./desktop-section";
import { DisplaySection } from "./display-section";
import type { Accent, Paper } from "@/components/shell/appearance";
import { AreasIcon, DataIcon, DesktopIcon, MonthIcon, RemindersIcon, TagsIcon, TemplatesIcon, ThemeIcon } from "@/components/shell/icons";
import { Onward, SettingsFrame, type SettingsPart } from "./settings-frame";

export const EXPORT_PATH = "/settings/export";

const row = "relative flex min-h-13 items-center gap-3 border-rule-soft py-2";
const words = "grid min-w-0 flex-1 gap-0.5";
/** The link is its name; the whole row answers a press. */
const rowLink = "justify-self-start font-medium text-ink no-underline after:absolute after:inset-0 hover:underline hover:underline-offset-2 active:opacity-60";
const hint = "text-[13px] text-ink-2";

/** How many items wait in Recently deleted, in words. */
function deletedWords(n: number): string {
  if (n === 0) return "Empty now.";
  return n === 1 ? "One item now." : `${n} items now.`;
}

export function SettingsView({
  email,
  areas,
  archivedAreas = null,
  areaActions,
  tags,
  tagActions,
  tagHref,
  deletion,
  deletesOn = null,
  theme = "system",
  density = "spacious",
  appearance = { accent: "verdigris", paper: "chalk" },
  clock = { setting: "auto", clock: "24" },
  colorHint = true,
  weekStart = 1,
  hiddenPlaces,
  startPage = "today",
  deletedCount = null,
  desktop = null,
  templates = null,
  feed = null,
  reminders = null,
  restore = null,
}: {
  email: string | null;
  areas: Area[];
  /** Archived areas, or null while the database has no archive. */
  archivedAreas?: Area[] | null;
  areaActions: AreaActions;
  tags: TagSummary[];
  tagActions: TagActions;
  tagHref?: (name: string) => string;
  deletion: DeletionActions;
  /** The day a scheduled deletion falls due, or null when none is scheduled. */
  deletesOn?: string | null;
  /** The theme and density saved on this device. */
  theme?: Theme;
  density?: Density;
  /** The accent and paper saved on this device. */
  appearance?: { accent: Accent; paper: Paper };
  /** The time format chosen on this device, and the clock it comes to. */
  clock?: { setting: ClockSetting; clock: Clock };
  /** The first day of the week and the start page chosen on this device. */
  weekStart?: WeekStart;
  /** The pages left out of the menus on this device. */
  hiddenPlaces?: readonly PlaceId[];
  startPage?: StartPage;
  /** The suggestion to colour areas has not been dismissed on this device. */
  colorHint?: boolean;
  /** How many items are in Recently deleted, or null when not counted. */
  deletedCount?: number | null;
  /** In the desktop app, its settings as saved on this device; null on the web, where the section is not shown. */
  desktop?: { reminders: boolean } | null;
  /** The account's templates and how to change them; null hides the section (no templates table yet). */
  templates?: {
    list: readonly TemplateSummary[];
    actions: TemplateActions;
  } | null;
  /** The calendar feed link and its actions; null hides the section (before migration 0017, or when it cannot be read). */
  feed?: { state: FeedSectionState; actions: FeedActions } | null;
  /** Reminders on this device; null hides the section (not set up, before migration 0026, or in the desktop app). */
  reminders?: { owner: string; pushKey: string; saved: readonly string[]; actions: RemindersActions } | null;
  /** Puts an exported file back; null leaves the row out. */
  restore?: RestoreActions | null;
}) {
  // Grouped as a phone lists them: what a reader's things are called, how this device behaves, then their data.
  const groups: SettingsPart[][] = [
    [
      {
        id: "areas",
        name: "Areas",
        icon: <AreasIcon />,
        count: areas.length,
        body: <AreasSection areas={areas} archived={archivedAreas} actions={areaActions} colorHint={colorHint} />,
      },
      {
        id: "tags",
        name: "Tags",
        icon: <TagsIcon />,
        count: tags.length,
        body: <TagsSection tags={tags} actions={tagActions} hrefFor={tagHref} />,
      },
    ],
    [
      {
        id: "display",
        name: "Display",
        icon: <ThemeIcon />,
        body: (
          <DisplaySection
            theme={theme}
            density={density}
            clock={clock}
            weekStart={weekStart}
            hiddenPlaces={hiddenPlaces}
            startPage={startPage}
            accent={appearance.accent}
            paper={appearance.paper}
          />
        ),
      },
    ],
    [
      {
        id: "your-data",
        name: "Your data and help",
        icon: <DataIcon />,
        body: (
          <>
            <section aria-labelledby="your-data-heading">
              <h2 id="your-data-heading" className="font-display text-xl font-medium">
                Your data and help
              </h2>
              <ul className="surface mt-3 overflow-hidden px-3.5 max-rail:mt-4 [&>li+li]:border-t">
                <li id="help" className={row}>
                  <span className={words}>
                    <Link href="/help" className={rowLink}>
                      Help
                    </Link>
                    <span className={hint}>Words, keys and views, written out.</span>
                  </span>
                  <Onward />
                </li>
                <li className={row}>
                  <span className={words}>
                    <Link href="/changelog" className={rowLink}>
                      Changelog
                    </Link>
                    <span className={hint}>What is new, by date.</span>
                  </span>
                  <Onward />
                </li>
                <li id="trash" className={row}>
                  <span className={words}>
                    <Link href="/trash" className={rowLink}>
                      Recently deleted
                    </Link>
                    <span className={hint}>
                      Kept 30 days, each can be restored.
                      {deletedCount !== null && <> {deletedWords(deletedCount)}</>}
                    </span>
                  </span>
                  <Onward />
                </li>
                <li id="export" className={row}>
                  <span className={words}>
                    <a href={EXPORT_PATH} download className={rowLink}>
                      Export your data
                    </a>
                    <span className={hint}>Everything you have, in one file to keep as a backup.</span>
                  </span>
                </li>
                {restore && <RestoreRow actions={restore} className={row} />}
                <li className={`${row} pointer-coarse:hidden`}>
                  <span className="flex-1 font-medium text-ink">Keyboard shortcuts</span>
                  <span className="text-[13px] text-ink-2">
                    Press <Kbd>{HELP_KEY}</Kbd>
                  </span>
                </li>
              </ul>
            </section>
            <div className="mt-12">
              <DeleteAccountSection actions={deletion} deletesOn={deletesOn} />
            </div>
          </>
        ),
      },
    ],
  ];
  if (templates) {
    groups[0].push({
      id: "templates",
      name: "Templates",
      icon: <TemplatesIcon />,
      count: templates.list.length,
      body: <TemplatesSection templates={templates.list} actions={templates.actions} />,
    });
  }
  if (reminders) groups[1].push({ id: "reminders", name: "Reminders", icon: <RemindersIcon />, body: <RemindersSection {...reminders} /> });
  if (feed) groups[1].push({ id: "calendar-feed", name: "Calendar feed", icon: <MonthIcon />, body: <FeedSection state={feed.state} actions={feed.actions} /> });
  if (desktop) groups[1].push({ id: "desktop", name: "Desktop app", icon: <DesktopIcon />, body: <DesktopSection reminders={desktop.reminders} /> });

  return (
    <SettingsFrame
      groups={groups}
      summary={
        email ? (
          <>
            Signed in as <span className="text-ink">{email}</span>
          </>
        ) : (
          "Signed in"
        )
      }
    />
  );
}
