import Link from "next/link";
import { BackLink } from "@/components/back-link";
import type { Area } from "@/domain/item";
import type {
  ClockSetting,
  Density,
  StartPage,
  Theme,
} from "@/components/shell/cookies";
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
import { AreasSection, type AreaActions } from "./areas-section";
import {
  DeleteAccountSection,
  type DeletionActions,
} from "./delete-account-section";
import { DesktopSection } from "./desktop-section";
import { DisplaySection } from "./display-section";
import type { Accent, Paper } from "@/components/shell/appearance";
import { SectionIndex, type SettingsPart } from "./section-index";

export const EXPORT_PATH = "/settings/export";

/** The page's parts, in order. A row of links under the heading; from 1180px a sticky index beside the page. */
function partsOf(
  desktop: boolean,
  templates: boolean,
  feed: boolean,
  reminders: boolean,
): SettingsPart[] {
  return [
    { id: "areas", name: "Areas" },
    { id: "tags", name: "Tags" },
    ...(templates ? [{ id: "templates", name: "Templates" }] : []),
    { id: "display", name: "Display" },
    ...(reminders ? [{ id: "reminders", name: "Reminders" }] : []),
    ...(feed ? [{ id: "calendar-feed", name: "Calendar feed" }] : []),
    ...(desktop ? [{ id: "desktop", name: "Desktop app" }] : []),
    { id: "your-data", name: "Your data and help" },
  ];
}

const row =
  "flex flex-wrap items-baseline justify-between gap-x-6 gap-y-0.5 border-b border-rule-soft py-2.5 pointer-coarse:min-h-11";
const rowLink = "font-medium text-ink underline-offset-2 hover:underline";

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
  startPage = "today",
  deletedCount = null,
  desktop = null,
  templates = null,
  feed = null,
  reminders = null,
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
}) {
  const parts = partsOf(desktop !== null, templates !== null, feed !== null, reminders !== null);
  return (
    <div className="max-w-[640px] px-4 pt-0.5 pb-16 rail:px-9 rail:pt-8 min-[1180px]:grid min-[1180px]:mx-auto min-[1180px]:max-w-[968px] min-[1180px]:grid-cols-[10rem_minmax(0,1fr)] min-[1180px]:gap-x-12">
      <header className="min-[1180px]:col-span-2">
        <BackLink />
        <h1 className="mt-2 headline">Settings</h1>
        <p className="page-summary break-words">
          {email ? (
            <>
              Signed in as <span className="text-ink">{email}</span>
            </>
          ) : (
            "Signed in"
          )}
        </p>
      </header>

      <SectionIndex parts={parts} />

      <div className="mt-10 min-w-0 space-y-12 max-rail:mt-5 max-rail:space-y-9 [&>*]:scroll-mt-8 max-rail:[&>*]:scroll-mt-24">
        <div id="areas">
          <AreasSection areas={areas} archived={archivedAreas} actions={areaActions} colorHint={colorHint} />
        </div>

        <div id="tags">
          <TagsSection tags={tags} actions={tagActions} hrefFor={tagHref} />
        </div>

        {templates && (
          <div id="templates">
            <TemplatesSection
              templates={templates.list}
              actions={templates.actions}
            />
          </div>
        )}

        <div id="display">
          <DisplaySection
            theme={theme}
            density={density}
            clock={clock}
            weekStart={weekStart}
            startPage={startPage}
            accent={appearance.accent}
            paper={appearance.paper}
          />
        </div>

        {reminders && (
          <div id="reminders">
            <RemindersSection {...reminders} />
          </div>
        )}

        {feed && (
          <div id="calendar-feed">
            <FeedSection state={feed.state} actions={feed.actions} />
          </div>
        )}

        {desktop && (
          <div id="desktop">
            <DesktopSection reminders={desktop.reminders} />
          </div>
        )}

        <div id="your-data" className="space-y-12">
          <section aria-labelledby="your-data-heading">
            <h2
              id="your-data-heading"
              className="font-display text-xl font-medium"
            >
              Your data and help
            </h2>
            <ul className="mt-3 border-t border-rule">
              <li id="help" className={row}>
                <Link href="/help" className={rowLink}>
                  Help
                </Link>
                <span className="text-ink-2">
                  Words, keys and views, written out.{" "}
                  <Link href="/changelog" className="underline">
                    Changelog
                  </Link>
                </span>
              </li>
              <li id="trash" className={row}>
                <Link href="/trash" className={rowLink}>
                  Recently deleted
                </Link>
                <span className="text-ink-2">
                  Kept 30 days, each can be restored.
                  {deletedCount !== null && <> {deletedWords(deletedCount)}</>}
                </span>
              </li>
              <li id="export" className={row}>
                <a href={EXPORT_PATH} download className={rowLink}>
                  Export your data
                </a>
                <span className="text-ink-2">One JSON file, times in UTC.</span>
              </li>
              <li className={`${row} pointer-coarse:hidden`}>
                <span className="font-medium text-ink">Keyboard shortcuts</span>
                <span className="text-ink-2">
                  Press <Kbd>{HELP_KEY}</Kbd>
                </span>
              </li>
            </ul>
          </section>

          <div className="border-t border-rule pt-10">
            <DeleteAccountSection actions={deletion} deletesOn={deletesOn} />
          </div>
        </div>
      </div>
    </div>
  );
}
