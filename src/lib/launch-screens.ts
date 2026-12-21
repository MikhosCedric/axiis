/**
 * The opening screens iOS shows while the app starts from the Home Screen. It draws one only when a link names an image
 * of exactly the phone's own size, so every iPhone size is listed: width and height in points, then pixels to a point.
 * A new size of iPhone needs a line here, or it opens on a blank screen. Upright only, as a phone's app is opened.
 */
const IPHONES = [
  [375, 667, 2], // SE (2nd, 3rd), 8
  [414, 736, 3], // 8 Plus
  [375, 812, 3], // X, XS, 11 Pro, 12 mini, 13 mini
  [414, 896, 2], // XR, 11
  [414, 896, 3], // XS Max, 11 Pro Max
  [390, 844, 3], // 12, 13, 14, 16e
  [428, 926, 3], // 12 Pro Max, 13 Pro Max, 14 Plus
  [393, 852, 3], // 14 Pro, 15, 16
  [430, 932, 3], // 14 Pro Max, 15 Plus, 15 Pro Max, 16 Plus
  [402, 874, 3], // 16 Pro, 17, 17 Pro
  [420, 912, 3], // Air
  [440, 956, 3], // 16 Pro Max, 17 Pro Max
] as const;

export type LaunchScreen = { name: string; media: string; width: number; height: number; scale: number; dark: boolean };

export const LAUNCH_SCREENS: readonly LaunchScreen[] = IPHONES.flatMap(([w, h, scale]) =>
  [false, true].map((dark) => ({
    name: `${w * scale}x${h * scale}-${dark ? "dark" : "light"}`,
    media: `(prefers-color-scheme: ${dark ? "dark" : "light"}) and (device-width: ${w}px) and (device-height: ${h}px) and (-webkit-device-pixel-ratio: ${scale}) and (orientation: portrait)`,
    width: w * scale,
    height: h * scale,
    scale,
    dark,
  })),
);

export const launchHref = (screen: LaunchScreen) => `/pwa-icon/launch/${screen.name}`;
