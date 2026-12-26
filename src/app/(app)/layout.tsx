import { cookies, headers } from "next/headers";
import type { Viewport } from "next";
import type { ReactNode } from "react";
import { DESKTOP_COOKIE, HIDDEN_PLACES_COOKIE, RAIL_COOKIE, readRailMin, readReminders, REMINDERS_COOKIE } from "@/components/shell/cookies";
import { readHiddenPlaces } from "@/components/shell/places";
import { NavRail } from "@/components/shell/nav-rail";
import { DesktopRefresh } from "@/components/shell/desktop-refresh";
import { OfflineNotice, ServiceWorkerRegistration } from "@/components/shell/offline";
import { OutboxProvider, PendingCaptures } from "@/components/shell/outbox";
import { PageTransition } from "@/components/shell/page-transition";
import { TimeZoneSync } from "@/components/shell/time-zone-sync";
import { undoDeletionAction } from "@/features/account/actions";
import { DeletionBanner } from "@/features/account/deletion-banner";
import { getDeletionDay } from "@/features/account/deletion-day";
import { getRailAreas, getRailBadges, getReminders, getTodayDate, getTrayRows } from "@/features/day/server";
import { getHiddenAreas } from "@/features/filter/server";
import { QuickIconSprite } from "@/features/actions/icon-sprite";
import { QuickActionsProvider } from "@/features/actions/provider";
import { PaletteProvider } from "@/features/palette/palette";
import { AreasProvider } from "@/components/shell/areas-context";
import { getOutboxOwner } from "@/lib/account";
import { TemplatesProvider } from "@/features/templates/context";
import { getTemplates } from "@/features/templates/server";
import { GoalsProvider } from "@/features/goals/context";
import { getGoalChoices } from "@/features/goals/server";
import { RemindersSync } from "@/features/reminders/reminders-sync";
import { getPushKey } from "@/lib/reminders";
import { isPhone } from "@/lib/is-phone";
import { PhoneGuess } from "@/lib/use-narrow";

/** The app draws to the edges of an iPhone's screen; its bars then keep clear of the home indicator and the notch. */
export const viewport: Viewport = { viewportFit: "cover" };

export default async function AppLayout({ children }: { children: ReactNode }) {
  const jar = await cookies();
  const phone = isPhone((await headers()).get("user-agent"));
  const min = readRailMin(jar.get(RAIL_COOKIE)?.value);
  // The desktop shell marks its pages with this cookie; only it shows a tray list, so the web pays nothing for one.
  const desktop = jar.get(DESKTOP_COOKIE)?.value === "1";
  // Settings can turn reminders off; the shell then simply finds none to speak.
  const remind = desktop && readReminders(jar.get(REMINDERS_COOKIE)?.value);
  const [today, areas, deletesOn, badges, owner, tray, reminders, hidden, templates, goals, pushKey] = await Promise.all([
    getTodayDate(),
    getRailAreas(),
    getDeletionDay(),
    getRailBadges(),
    getOutboxOwner(),
    desktop ? getTrayRows() : Promise.resolve([]),
    remind ? getReminders() : Promise.resolve([]),
    getHiddenAreas(),
    getTemplates(),
    getGoalChoices(),
    getPushKey(),
  ]);

  return (
    <PhoneGuess phone={phone}>
    <OutboxProvider owner={owner}>
    <AreasProvider areas={areas}>
    <TemplatesProvider templates={templates}>
    <GoalsProvider goals={goals}>
    <PaletteProvider today={today} areas={areas}>
      <QuickActionsProvider today={today} areas={areas}>
      <div
        id="app-shell"
        // The desktop shell reads these for the taskbar badge, the tray list and the reminders; nothing else uses them.
        data-inbox={badges.inbox}
        data-due={badges.due}
        // Installed desktop apps read the due count from `data-overdue` (BADGE_SCRIPT in src-tauri/src/lib.rs), so it
        // carries the same count until every shell in use reads `data-due`. Without it their due badge stays empty.
        data-overdue={badges.due}
        // The lines stay plain strings so an older installed shell still draws them; the ids, in step with them, let a
        // newer shell open each line's item.
        data-tray={tray.length > 0 ? JSON.stringify(tray.map((r) => r.label)) : undefined}
        data-tray-ids={tray.length > 0 ? JSON.stringify(tray.map((r) => r.id)) : undefined}
        data-reminders={reminders.length > 0 ? JSON.stringify(reminders) : undefined}
        style={{ "--rail-w": min ? "64px" : "216px" } as React.CSSProperties}
        className="min-h-dvh pr-[env(safe-area-inset-right)] pl-[env(safe-area-inset-left)] rail:grid rail:grid-cols-[var(--rail-w,216px)_minmax(0,1fr)] motion-safe:rail:transition-[grid-template-columns] motion-safe:rail:duration-200"
      >
        <NavRail today={today} areas={areas} badges={badges} min={min} hidden={hidden} hiddenPlaces={readHiddenPlaces(jar.get(HIDDEN_PLACES_COOKIE)?.value)} />
        {/* On a phone the dock floats over the foot of the page, so the page ends above it. */}
        <main id="main" className="ground min-w-0 overflow-x-clip max-rail:pb-[calc(var(--dock-b)+4.5rem)]">
          {deletesOn && <DeletionBanner deletesOn={deletesOn} undo={undoDeletionAction} />}
          <OfflineNotice />
          <PendingCaptures />
          <PageTransition>{children}</PageTransition>
          {/* Where the quick actions' layers and notes are drawn. Drawn into <main> itself they came before the next
              page, which then was not its first child and lost the line it shares with the phone's header. */}
          <div id="layers" />
        </main>
        <TimeZoneSync />
        <ServiceWorkerRegistration />
        {pushKey && owner && !desktop && <RemindersSync owner={owner} />}
        {desktop && <DesktopRefresh />}
        <QuickIconSprite />
      </div>
      </QuickActionsProvider>
    </PaletteProvider>
    </GoalsProvider>
    </TemplatesProvider>
    </AreasProvider>
    </OutboxProvider>
    </PhoneGuess>
  );
}
