import { ImageResponse } from "next/og";
import { BrandMark } from "@/lib/brand-mark";
import { LAUNCH_SCREENS } from "@/lib/launch-screens";
import { PAPER_DARK, PAPER_LIGHT } from "@/lib/theme-colors";

export function generateStaticParams() {
  return LAUNCH_SCREENS.map(({ name }) => ({ screen: name }));
}

/** The mark's size on an opening screen, in points: the app icon's own, so the icon tapped seems to open out. */
const MARK = 88;

/** An iPhone's opening screen: the mark on the page's own paper. Anything but a listed screen is a 404. */
export async function GET(_request: Request, { params }: RouteContext<"/pwa-icon/launch/[screen]">) {
  const wanted = (await params).screen;
  const screen = LAUNCH_SCREENS.find((s) => s.name === wanted);
  if (!screen) return new Response("Not found", { status: 404 });
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: screen.dark ? PAPER_DARK : PAPER_LIGHT }}>
        <BrandMark size={MARK * screen.scale} tile={false} dark={screen.dark} />
      </div>
    ),
    { width: screen.width, height: screen.height },
  );
}
