import { ThemeScript } from "@/components/shell/theme-script";
import type { Metadata, Viewport } from "next";
import { cookies, headers } from "next/headers";
import { Bricolage_Grotesque, Hanken_Grotesk } from "next/font/google";
import { ClockProvider } from "@/components/shell/clock-context";
import { HydratedMark } from "@/components/shell/hydrated-mark";
import { TitleKeeper } from "@/components/shell/title-keeper";
import { ACCENT_COOKIE, accentAttr, appearanceScript, PAPER_COOKIE, paperAttr, readAccent, readPaper } from "@/components/shell/appearance";
import { DENSITY_COOKIE, readDensity, readWeekStart, WEEK_START_COOKIE } from "@/components/shell/cookies";
import { getRequestClock } from "@/components/shell/request-clock";
import { WeekStartProvider } from "@/components/shell/week-start-context";
import { LAUNCH_SCREENS, launchHref } from "@/lib/launch-screens";
import { SITE_DESCRIPTION, SITE_NAME, siteUrl } from "@/lib/site";
import { PAPER_DARK, PAPER_LIGHT } from "@/lib/theme-colors";
import "./globals.css";

const bricolage = Bricolage_Grotesque({ variable: "--font-bricolage", subsets: ["latin"], axes: ["opsz"] });
const hanken = Hanken_Grotesk({ variable: "--font-hanken", subsets: ["latin"] });

export const metadata: Metadata = {
  metadataBase: siteUrl,
  title: { default: SITE_NAME, template: `%s · ${SITE_NAME}` },
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  // Added to an iPhone's Home Screen it opens on the mark, not a blank screen. iOS reads these when it is added.
  appleWebApp: { title: SITE_NAME, startupImage: LAUNCH_SCREENS.map((s) => ({ url: launchHref(s), media: s.media })) },
  // Next writes the standard name of this tag; iOS shows the opening screen for its own.
  other: { "apple-mobile-web-app-capable": "yes" },
  openGraph: {
    type: "website",
    siteName: SITE_NAME,
    title: `${SITE_NAME} · Tasks and time, on one page`,
    description: SITE_DESCRIPTION,
    url: "/",
    locale: "en",
  },
  twitter: {
    card: "summary_large_image",
    title: `${SITE_NAME} · Tasks and time, on one page`,
    description: SITE_DESCRIPTION,
  },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: PAPER_LIGHT },
    { media: "(prefers-color-scheme: dark)", color: PAPER_DARK },
  ],
};

// Runs before first paint so a saved theme never flashes the other one, and a page from the read cache takes
// today's accent, paper and density. The string is a constant; no request data reaches it.
const themeScript = appearanceScript();

export default async function RootLayout({ children }: LayoutProps<"/">) {
  // Reading the request's nonce also makes every page render per request, which a nonce needs.
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  const saved = await cookies();
  const density = readDensity(saved.get(DENSITY_COOKIE)?.value);
  const { clock } = await getRequestClock();
  const weekStart = readWeekStart(saved.get(WEEK_START_COOKIE)?.value);
  const accent = accentAttr(readAccent(saved.get(ACCENT_COOKIE)?.value));
  const paper = paperAttr(readPaper(saved.get(PAPER_COOKIE)?.value));
  return (
    <html
      lang="en"
      className={`${bricolage.variable} ${hanken.variable}`}
      data-density={density === "compact" ? "compact" : undefined}
      data-accent={accent}
      data-paper={paper}
      suppressHydrationWarning
    >
      <head>
        <ThemeScript nonce={nonce} code={themeScript} />
      </head>
      <body className="min-h-dvh">
        <a
          href="#main"
          className="fixed top-3 left-3 z-50 -translate-y-24 rounded-md bg-ink px-4 py-2.5 font-medium text-paper focus:translate-y-0"
        >
          Skip to content
        </a>
        <ClockProvider clock={clock}>
          <WeekStartProvider start={weekStart}>{children}</WeekStartProvider>
        </ClockProvider>
        <TitleKeeper />
        <HydratedMark />
      </body>
    </html>
  );
}
