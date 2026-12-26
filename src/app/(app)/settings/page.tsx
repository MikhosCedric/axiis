import type { Metadata } from "next";
import { cookies } from "next/headers";
import {
  COLOR_HINT_COOKIE,
  DENSITY_COOKIE,
  DESKTOP_COOKIE,
  HIDDEN_PLACES_COOKIE,
  readStartPage,
  readWeekStart,
  START_PAGE_COOKIE,
  WEEK_START_COOKIE,
  readDensity,
  readReminders,
  readTheme,
  REMINDERS_COOKIE,
  THEME_COOKIE,
  TZ_COOKIE,
} from "@/components/shell/cookies";
import { readHiddenPlaces } from "@/components/shell/places";
import { getRequestClock } from "@/components/shell/request-clock";
import { ACCENT_COOKIE, PAPER_COOKIE, readAccent, readPaper } from "@/components/shell/appearance";
import {
  addAreaAction,
  archiveAreaAction,
  deleteAccountAction,
  moveAreaAction,
  removeAreaAction,
  renameAreaAction,
  restoreAreaAction,
  scheduleDeletionAction,
  setAreaColorAction,
  unarchiveAreaAction,
  undoDeletionAction,
} from "@/features/account/actions";
import { getDeletionDay } from "@/features/account/deletion-day";
import { SettingsView } from "@/features/account/settings-view";
import {
  deleteTagAction,
  mergeTagsAction,
  previewMergeAction,
  renameTagAction,
  setTagColorAction,
} from "@/features/tags/actions";
import { loadTagIndex } from "@/features/tags/commands";
import {
  deleteTemplateAction,
  renameTemplateAction,
} from "@/features/templates/actions";
import { getTemplates } from "@/features/templates/server";
import { getAreasRepo } from "@/lib/areas";
import { getItemsRepo } from "@/lib/items";
import { getFakeAccount } from "@/lib/supabase/fake-session";
import {
  createFeedLinkAction,
  turnOffFeedAction,
} from "@/features/feed/actions";
import { getFeedStatus } from "@/lib/feed";
import { removeDeviceAction, saveDeviceAction, sendTestAction } from "@/features/reminders/actions";
import { readPresentAction, restoreBatchAction, restoredAction } from "@/features/restore/actions";
import { getOutboxOwner } from "@/lib/account";
import { getPushKey, getReminderEndpoints } from "@/lib/reminders";
import { resolveTimeZone } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Settings" };

const dayMonth = (at: Date, timeZone: string) =>
  new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone,
  }).format(at);

async function signedInEmail(): Promise<string | null> {
  const fake = await getFakeAccount();
  if (fake) return fake.email;
  const { data } = await (await createClient()).auth.getClaims();
  const email = data?.claims?.email;
  return typeof email === "string" && email ? email : null;
}

export default async function SettingsPage() {
  const saved = await cookies();
  const items = await getItemsRepo();
  const areasRepo = await getAreasRepo();
  const [email, areas, archivedAreas, tags, deletesOn, deleted, templates, feedStatus, pushKey, endpoints, owner] = await Promise.all([
    signedInEmail(),
    areasRepo.list(),
    areasRepo.listArchived(),
    loadTagIndex(items),
    getDeletionDay(),
    // Only a count for the Recently deleted line; a failed read leaves the line without it.
    items.listDeleted().then(
      (rows) => rows.length,
      () => null,
    ),
    getTemplates(),
    getFeedStatus(),
    getPushKey(),
    getReminderEndpoints(),
    getOutboxOwner(),
  ]);
  const zone = resolveTimeZone(saved.get(TZ_COOKIE)?.value);
  const feed =
    feedStatus === null
      ? null
      : {
          state:
            feedStatus.kind === "on"
              ? { on: true as const, since: dayMonth(feedStatus.since, zone) }
              : { on: false as const },
          actions: { create: createFeedLinkAction, turnOff: turnOffFeedAction },
        };
  const desktop =
    saved.get(DESKTOP_COOKIE)?.value === "1"
      ? { reminders: readReminders(saved.get(REMINDERS_COOKIE)?.value) }
      : null;
  // The desktop app speaks its own reminders while it runs, and its window cannot receive these.
  const reminders =
    pushKey && endpoints && owner && !desktop
      ? { owner, pushKey, saved: endpoints, actions: { save: saveDeviceAction, remove: removeDeviceAction, test: sendTestAction } }
      : null;

  return (
    <SettingsView
      email={email}
      areas={areas}
      archivedAreas={archivedAreas}
      areaActions={{
        add: addAreaAction,
        rename: renameAreaAction,
        remove: removeAreaAction,
        restore: restoreAreaAction,
        move: moveAreaAction,
        color: setAreaColorAction,
        archive: archiveAreaAction,
        unarchive: unarchiveAreaAction,
      }}
      tags={tags}
      tagActions={{
        rename: renameTagAction,
        remove: deleteTagAction,
        color: setTagColorAction,
        merging: { preview: previewMergeAction, merge: mergeTagsAction },
      }}
      deletion={{
        schedule: scheduleDeletionAction,
        undo: undoDeletionAction,
        deleteNow: deleteAccountAction,
      }}
      deletesOn={deletesOn}
      restore={{ present: readPresentAction, batch: restoreBatchAction, done: restoredAction }}
      theme={readTheme(saved.get(THEME_COOKIE)?.value)}
      density={readDensity(saved.get(DENSITY_COOKIE)?.value)}
      appearance={{ accent: readAccent(saved.get(ACCENT_COOKIE)?.value), paper: readPaper(saved.get(PAPER_COOKIE)?.value) }}
      clock={await getRequestClock()}
      hiddenPlaces={readHiddenPlaces(saved.get(HIDDEN_PLACES_COOKIE)?.value)}
      weekStart={readWeekStart(saved.get(WEEK_START_COOKIE)?.value)}
      startPage={readStartPage(saved.get(START_PAGE_COOKIE)?.value)}
      colorHint={saved.get(COLOR_HINT_COOKIE)?.value !== "off"}
      deletedCount={deleted}
      desktop={desktop}
      templates={
        templates && {
          list: templates,
          actions: {
            rename: renameTemplateAction,
            remove: deleteTemplateAction,
          },
        }
      }
      feed={feed}
      reminders={reminders}
    />
  );
}
