// The promo video, filmed from the real app with the made-up student account (src/lib/supabase/showcase.ts). It needs
// the browser-test build running, that run's secret, and ffmpeg on the path:
//
//   E2E_FAKE_SESSION_SECRET=... node scripts/promo.mjs <wide|tall> out/video [http://localhost:3917]
//
// `wide` is 1920x1080 for the Store and the web, `tall` 1080x1920 for a phone feed. promo-score.mjs is the plan, in
// beats. Pictures of the app are taken first (promo-stills.mjs); a stage then draws each frame from the time alone
// (promo-stage.mjs), so the film is the same every run; and the music is played from the same plan (promo-sound.mjs).
// `wide` also leaves the two pictures the Store wants beside a trailer: a still, and art without words.
import { spawn } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "@playwright/test";
import { BEAT, beatsOf, KEY, score } from "./promo-score.mjs";
import { soundtrack } from "./promo-sound.mjs";
import { stage } from "./promo-stage.mjs";
import { stills } from "./promo-stills.mjs";

const [cut = "wide", out = "out/video", base = "http://localhost:3917"] = process.argv.slice(2);
const secret = process.env.E2E_FAKE_SESSION_SECRET;
if (!secret) throw new Error("Set E2E_FAKE_SESSION_SECRET to the running browser-test build's secret");
const FPS = 30;
/** The beat the Store's thumbnail is taken on: the computer and three phones, with their line over them. */
const THUMB = 82;
const tall = cut === "tall";
const scenes = score(tall);
const LENGTH = beatsOf(scenes) * BEAT;

/** The wide picture behind the trailer on the Store page, where words are not allowed: a week of blocks, and now. */
async function storeArt(path) {
  const { default: sharp } = await import("sharp");
  const [sage, sand, blue, plum, clay] = ["#cdd1c0", "#e5dbc3", "#d1d9e1", "#d6cad4", "#e4d0c7"];
  const week = [
    [[150, 170, sage], [610, 150, plum]],
    [[250, 150, sand], [480, 170, blue], [800, 120, clay]],
    [[150, 170, sage], [390, 190, sage], [610, 150, plum], [840, 90, clay]],
    [[250, 150, sand], [480, 170, blue], [720, 150, plum]],
    [[250, 330, blue], [690, 170, sage]],
    [[350, 170, sage], [860, 130, clay]],
    [[600, 190, clay]],
  ];
  const blocks = week.flatMap((day, d) => day.map(([y, h, fill]) => `<rect x="${64 + d * 260}" y="${y}" width="232" height="${h}" rx="18" fill="${fill}"/>`));
  const lines = Array.from({ length: 9 }, (_, i) => `<rect x="0" y="${130 + i * 110}" width="1920" height="2" fill="#dfddd4"/>`);
  await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1080"><rect width="1920" height="1080" fill="#f4f3ee"/>${lines.join("")}${blocks.join("")}<rect x="584" y="452" width="232" height="6" rx="3" fill="#066a59"/><circle cx="584" cy="455" r="17" fill="#066a59" stroke="#f4f3ee" stroke-width="6"/></svg>`)).png().toFile(path);
}

const browser = await chromium.launch({ channel: process.env.E2E_CHANNEL ?? "msedge" });
const { shots, spots } = await stills(browser, { base, secret, tall });
const size = tall ? { width: 1080, height: 1920 } : { width: 1920, height: 1080 };
const frames = join(out, `frames-${cut}`);
rmSync(frames, { recursive: true, force: true });
mkdirSync(frames, { recursive: true });
const total = Math.round(LENGTH * FPS);
const HANDS = 5;
await Promise.all(
  Array.from({ length: HANDS }, async (_, hand) => {
    const context = await browser.newContext({ viewport: size, bypassCSP: true, colorScheme: "light" });
    const page = await context.newPage();
    await page.goto(`${base}/privacy`);
    await page.evaluate(stage, { scenes, shots, spots, tall, BEAT, KEY });
    for (let f = hand; f < total; f += HANDS) {
      await page.evaluate((t) => window.draw(t), f / FPS);
      await page.screenshot({ path: join(frames, `${String(f).padStart(5, "0")}.jpg`), type: "jpeg", quality: 95 });
    }
    if (hand === 0 && !tall) {
      await page.evaluate((t) => window.draw(t), THUMB * BEAT);
      await page.screenshot({ path: join(out, "axiis-trailer-thumbnail.png") });
    }
    await context.close();
  }),
);
await browser.close();

const file = join(out, `axiis-${cut}.mp4`);
const sound = join(frames, "sound.wav");
writeFileSync(sound, soundtrack(scenes));
if (!tall) await storeArt(join(out, "axiis-store-hero.png"));
await new Promise((done, fail) => {
  const args = ["-y", "-loglevel", "error", "-framerate", String(FPS), "-i", join(frames, "%05d.jpg"), "-i", sound, "-c:a", "aac", "-b:a", "192k", "-c:v", "libx264", "-preset", "slow", "-crf", "17", "-pix_fmt", "yuv420p", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-vf", "scale=out_color_matrix=bt709:out_range=tv", "-movflags", "+faststart", file];
  spawn("ffmpeg", args, { stdio: "inherit" }).on("exit", (code) => (code ? fail(new Error(`ffmpeg ended with ${code}`)) : done())).on("error", fail);
});
rmSync(frames, { recursive: true, force: true });
console.log(`${file}, ${LENGTH.toFixed(1)} s`);
