// The promo video, filmed from the real app with the made-up student account (src/lib/supabase/showcase.ts). It needs
// the browser-test build running, that run's secret, and ffmpeg on the path:
//
//   E2E_FAKE_SESSION_SECRET=... node scripts/promo.mjs <wide|tall> out/video [http://localhost:3917]
//
// `wide` is 1920x1080 for the Store and the web, `tall` 1080x1920 for a phone feed. Stills of the app are taken first;
// a stage then draws each frame from the time alone, so the film is the same every run. The sound is made from the same
// scenes (promo-sound.mjs). `wide` also leaves the two pictures the Store wants beside a trailer: a still, and art
// without words.
import { spawn } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "@playwright/test";
import { soundtrack } from "./promo-sound.mjs";

const [cut = "wide", out = "out/video", base = "http://localhost:3917"] = process.argv.slice(2);
const secret = process.env.E2E_FAKE_SESSION_SECRET;
if (!secret) throw new Error("Set E2E_FAKE_SESSION_SECRET to the running browser-test build's secret");
const FPS = 30;
const NOW = "2027-02-10T10:40";
const TYPED = "chemistry revision friday 4pm to 5:30pm";
const NOTED = "Ask about fermentation";
const tall = cut === "tall";
const id = (n) => `e2e00000-0000-4000-8000-${String(700 + n).padStart(12, "0")}`;
const cookies = { "axiis-e2e-session": secret, "axiis-e2e-account": "showcase", "axiis-e2e-at": NOW, tour: "done", clock: "12", "color-hint": "off" };
const reset = () => fetch(`${base}/dev/e2e-session`, { method: "POST", headers: { cookie: `axiis-e2e-session=${secret}; axiis-e2e-account=showcase` } });

const browser = await chromium.launch({ channel: process.env.E2E_CHANNEL ?? "msedge" });

/** The app's own pages, as pictures: the capture as it is typed, the week before and after, and the rest. */
async function stills() {
  await reset();
  const shape = tall ? { viewport: { width: 390, height: 768 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true } : { viewport: { width: 1440, height: 810 }, deviceScaleFactor: 2 };
  const shots = {};
  const open = async (path, dark = false) => {
    const context = await browser.newContext({ ...shape, colorScheme: dark ? "dark" : "light" });
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    await context.addCookies(Object.entries({ ...cookies, tz: encodeURIComponent(zone) }).map(([name, value]) => ({ name, value, url: base })));
    const page = await context.newPage();
    await page.clock.setFixedTime(new Date(NOW));
    await page.goto(base + path);
    await page.locator("html[data-hydrated]").waitFor({ state: "attached" });
    await page.evaluate(() => document.documentElement.setAttribute("spellcheck", "false"));
    await page.waitForTimeout(900);
    return page;
  };
  const snap = async (page, name) => void (shots[name] = `data:image/jpeg;base64,${(await page.screenshot({ type: "jpeg", quality: 94 })).toString("base64")}`);
  const still = async (name, path, dark) => {
    const page = await open(path, dark);
    await snap(page, name);
    await page.context().close();
  };

  await Promise.all([still("day", "/today"), still("week0", "/week"), still("timetable", "/timetable"), still("month", "/month"), still("night", "/today", true), still("due", "/due")]);

  const day = await open("/today");
  if (tall) await day.getByRole("button", { name: /^Create/ }).last().click();
  else await day.keyboard.press("c");
  await day.waitForTimeout(700);
  await snap(day, "type0");
  for (let i = 1; i <= TYPED.length; i++) {
    await day.keyboard.type(TYPED[i - 1]);
    await day.waitForTimeout(60);
    await snap(day, `type${i}`);
  }
  await day.keyboard.press("Enter");
  await day.waitForTimeout(1200);
  await day.context().close();
  await still("week1", "/week");

  const due = await open(`/due?item=${id(41)}`);
  await snap(due, "plan0");
  const row = due.getByRole("button", { name: /^Plan sessions/ });
  await row.scrollIntoViewIfNeeded();
  await row.click();
  await due.waitForTimeout(900);
  const add = due.getByRole("button", { name: /^Add \d sessions/ });
  await add.scrollIntoViewIfNeeded();
  await due.waitForTimeout(300);
  await snap(due, "plan1");
  await add.click();
  await due.waitForTimeout(1200);
  await due.context().close();
  await still("week2", "/week");

  // A checklist, ticked line by line; a note, with one more question typed at its foot; a goal, one step nearer.
  const list = await open(`/lists?item=${id(50)}`);
  await snap(list, "list0");
  for (const [n, line] of ["Field notebook", "Sunscreen"].entries()) {
    await list.getByRole("checkbox", { name: line }).focus();
    await list.keyboard.press("Space");
    await list.evaluate(() => document.activeElement?.blur());
    await list.waitForTimeout(900);
    await snap(list, `list${n + 1}`);
  }
  await list.context().close();

  const note = await open(`/notes/${id(60)}`);
  const asked = note.getByRole("textbox", { name: "Cell respiration" }).getByText("What happens without oxygen?", { exact: true });
  // A press past the last word puts the caret at its end, on a phone too, where End does not.
  await asked.click({ position: { x: (await asked.boundingBox()).width - 3, y: 12 } });
  await note.waitForTimeout(300);
  await note.keyboard.press("Enter");
  await note.waitForTimeout(200);
  await snap(note, "note0");
  for (let i = 1; i <= NOTED.length; i++) {
    await note.keyboard.type(NOTED[i - 1]);
    await note.waitForTimeout(40);
    await snap(note, `note${i}`);
  }
  await note.getByRole("status").filter({ hasText: "Saved" }).waitFor();
  await snap(note, "saved");
  await note.context().close();

  if (!tall) {
    const goals = await open("/goals");
    await goals.getByRole("link", { name: /^Finish the term/ }).click();
    await goals.getByRole("checkbox", { name: /Problem set 5/ }).waitFor({ state: "attached" });
    await goals.mouse.move(2, 2);
    await goals.waitForTimeout(900);
    await snap(goals, "goal0");
    await goals.getByRole("checkbox", { name: /Problem set 5/ }).focus();
    await goals.keyboard.press("Space");
    await goals.evaluate(() => document.activeElement?.blur());
    await goals.waitForTimeout(1200);
    await snap(goals, "goal1");
    await goals.context().close();
  }
  await still("countdowns", "/countdowns");
  await reset();
  return shots;
}

/** A scene: when it runs, its words, and its pictures with the second each arrives. `view` is where the camera goes: [scale, x, y], x and y the share of the picture it centres on. */
const typing = Array.from({ length: TYPED.length + 1 }, (_, i) => ({ still: `type${i}`, at: 0.5 + i * 0.062 }));
const noting = Array.from({ length: NOTED.length + 1 }, (_, i) => ({ still: `note${i}`, at: 0.8 + i * 0.07 })).concat({ still: "saved", at: 2.9, quiet: true });
const ticking = [{ still: "list0", at: 0 }, { still: "list1", at: 1 }, { still: "list2", at: 1.8 }];
const SCENES = tall
  ? [
      { for: 2.6, title: true },
      { for: 4.6, words: "Write it the way you would say it.", pictures: typing, view: [[1, 0.5, 0.5], [1, 0.5, 0.5]] },
      { for: 3, words: "It lands where you meant.", pictures: [{ still: "week0", at: 0 }, { still: "week1", at: 0.8 }], view: [[1, 0.5, 0.5], [1, 0.5, 0.5]] },
      { for: 2.8, words: "Your classes, every week.", pictures: [{ still: "timetable", at: 0 }], view: [[1, 0.5, 0.3], [1, 0.5, 0.3]] },
      { for: 2.8, words: "What is due, in order.", pictures: [{ still: "due", at: 0 }], view: [[1, 0.5, 0.4], [1, 0.5, 0.4]] },
      { for: 3.4, words: "Tick it off as you pack.", pictures: ticking, view: [[1, 0.5, 0.5], [1, 0.5, 0.5]] },
      { for: 3.6, words: "Keep notes with the work.", pictures: noting, view: [[1, 0.5, 0.5], [1, 0.5, 0.5]] },
      { for: 2.6, words: "Count down to the big days.", pictures: [{ still: "countdowns", at: 0 }], view: [[1, 0.5, 0.2], [1, 0.5, 0.2]] },
      { for: 2.6, words: "Easy on the eyes at night.", pictures: [{ still: "day", at: 0 }, { still: "night", at: 0.9 }], view: [[1, 0.5, 0.5], [1, 0.5, 0.5]] },
      { for: 3, end: true },
    ]
  : [
      { for: 2.8, title: true },
      { for: 5.2, words: "Write it the way you would say it.", pictures: typing, view: [[1, 0.5, 0.5], [1.75, 0.5, 0.2]] },
      { for: 3.8, words: "It lands where you meant.", pictures: [{ still: "week0", at: 0 }, { still: "week1", at: 1 }], view: [[1, 0.5, 0.5], [1.5, 0.75, 0.75]] },
      { for: 3.8, words: "Enter your classes once.", pictures: [{ still: "timetable", at: 0 }], view: [[1, 0.5, 0.5], [1.35, 0.58, 0.3]] },
      { for: 4.4, words: "Say how long the essay needs.", pictures: [{ still: "plan0", at: 0 }, { still: "plan1", at: 1 }], view: [[1, 0.5, 0.5], [1.45, 1, 1]] },
      { for: 3.8, words: "Axiis finds the free time.", pictures: [{ still: "week1", at: 0 }, { still: "week2", at: 1 }], view: [[1, 0.5, 0.5], [1.2, 0.7, 0.8]] },
      { for: 3.8, words: "Tick it off as you pack.", pictures: ticking, view: [[1, 0.5, 0.5], [1.5, 1, 0]] },
      { for: 4, words: "Keep notes with the work.", pictures: noting, view: [[1, 0.5, 0.5], [1.4, 0.4, 0.4]] },
      { for: 3.4, words: "See how far a goal has come.", pictures: [{ still: "goal0", at: 0 }, { still: "goal1", at: 1.1 }], view: [[1, 0.5, 0.5], [1.4, 0.55, 0.25]] },
      { for: 3, words: "Count down to the big days.", pictures: [{ still: "countdowns", at: 0 }], view: [[1, 0.5, 0.5], [1.4, 0.55, 0.1]] },
      { for: 3, words: "Step back to the month.", pictures: [{ still: "month", at: 0 }], view: [[1.12, 0.6, 0.5], [1, 0.5, 0.5]] },
      { for: 3.2, words: "Easy on the eyes at night.", pictures: [{ still: "day", at: 0 }, { still: "night", at: 0.9 }], view: [[1, 0.5, 0.5], [1.06, 0.5, 0.5]] },
      { for: 3.6, end: true },
    ];
const LENGTH = SCENES.reduce((n, s) => n + s.for, 0);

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

/** Runs in the page: builds the stage once and leaves `draw(seconds)` on the window. */
function stage({ scenes, shots, tall }) {
  const css = document.createElement("style");
  css.textContent = `
    html, body { margin: 0; overflow: hidden; background: #efeee8; color: #14141b; }
    .s { position: fixed; inset: 0; opacity: 0; }
    .w { position: absolute; left: 0; right: 0; top: ${tall ? 130 : 52}px; padding: 0 ${tall ? 80 : 0}px; text-align: center; font: 500 ${tall ? 76 : 60}px/1.1 var(--font-bricolage), sans-serif; letter-spacing: -0.03em; text-wrap: balance; }
    .f { position: absolute; ${tall ? "left: 175px; top: 370px; width: 730px; height: 1460px; border-radius: 84px; border: 12px solid #14141b" : "left: 180px; top: 164px; width: 1560px; height: 877.5px; border-radius: 22px"}; box-sizing: ${tall ? "border-box" : "content-box"}; overflow: hidden; background: #efeee8; box-shadow: 0 2px 4px rgb(28 27 34 / .08), 0 50px 100px -30px rgb(28 27 34 / .38); }
    .f img { position: absolute; left: 0; top: ${tall ? 44 : 0}px; width: 100%; height: calc(100% - ${tall ? 44 : 0}px); object-fit: cover; object-position: top; transform-origin: 0 0; opacity: 0; }
    .c { position: absolute; inset: 0; display: grid; place-content: center; justify-items: center; gap: ${tall ? 44 : 34}px; text-align: center; }
    .c svg { width: ${tall ? 210 : 170}px; height: ${tall ? 210 : 170}px; }
    .c h1 { margin: 0; font: 500 ${tall ? 90 : 118}px/1.04 var(--font-bricolage), sans-serif; letter-spacing: -0.035em; }
    .c p { margin: 0; font: 500 ${tall ? 42 : 36}px/1.45 var(--font-hanken), sans-serif; color: #55524b; }
    .c b { color: #14141b; font-weight: 600; }`;
  const mark = document.querySelector("header svg, a svg").outerHTML;
  document.body.replaceChildren(css);
  const add = (parent, tag, cls, html = "") => {
    const el = document.createElement(tag);
    el.className = cls;
    el.innerHTML = html;
    parent.append(el);
    return el;
  };
  let from = 0;
  const built = scenes.map((scene) => {
    const el = add(document.body, "div", "s");
    const start = from;
    from += scene.for;
    if (scene.title) add(el, "div", "c", `${mark}<h1>Your tasks and your time,<br>on one page.</h1>`);
    if (scene.end) add(el, "div", "c", `${mark}<h1>Axiis</h1><p>Free on the web, your iPhone${tall ? "<br>" : " "}and Windows.</p><p><b>axiis-lovat.vercel.app</b></p>`);
    if (!scene.pictures) return { ...scene, el, start };
    const words = add(el, "div", "w", scene.words);
    const frame = add(el, "div", "f");
    const images = scene.pictures.map((p) => {
      const img = add(frame, "img", "");
      img.src = shots[p.still];
      return { ...p, img };
    });
    return { ...scene, el, start, words, frame, images };
  });
  const clamp = (x) => Math.min(1, Math.max(0, x));
  const out = (x) => 1 - (1 - clamp(x)) ** 4;
  const both = (x) => ((x = clamp(x)) < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2);
  const mix = (a, b, k) => a + (b - a) * k;
  const FADE = 0.4;
  window.draw = (t) => {
    built.forEach((s, i) => {
      const at = t - s.start;
      const last = i === built.length - 1;
      const seen = at > -0.001 && at < s.for + (last ? 1 : FADE);
      s.el.style.display = seen ? "block" : "none";
      if (!seen) return;
      // A scene comes in over the one before it, which stays whole underneath: no dip to the paper between two.
      s.el.style.zIndex = i;
      s.el.style.background = "#efeee8";
      s.el.style.opacity = i === 0 ? 1 : clamp(at / FADE);
      if (!s.images) {
        s.el.firstChild.style.transform = `translateY(${mix(26, 0, out(at / 0.9))}px)`;
        return;
      }
      // The words leave before the next ones arrive, so two lines never sit on each other.
      s.words.style.opacity = Math.min(clamp((at - 0.15) / 0.35), 1 - clamp((at - s.for + 0.3) / 0.3));
      s.words.style.transform = `translateY(${mix(24, 0, out(at / 0.8))}px)`;
      s.frame.style.transform = `translateY(${mix(46, 0, out(at / 0.9))}px)`;
      const k = both((at - 0.5) / Math.min(2.2, s.for - 1));
      const [a, b] = s.view;
      const [scale, x, y] = a.map((v, n) => mix(v, b[n], k));
      const w = s.frame.clientWidth, h = s.frame.clientHeight;
      const shift = (share, size) => Math.min(0, Math.max(size - size * scale, size / 2 - share * size * scale));
      const typed = s.images.length > 3;
      s.images.forEach((p, n) => {
        p.img.style.transform = `translate(${shift(x, w)}px, ${shift(y, h)}px) scale(${scale})`;
        p.img.style.opacity = n === 0 ? 1 : typed ? Number(at >= p.at) : clamp((at - p.at) / 0.5);
      });
    });
  };
  return Promise.all([...document.images].map((img) => img.decode())).then(() => document.fonts.ready).then(() => undefined);
}

const shots = await stills();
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
    await page.evaluate(stage, { scenes: SCENES, shots, tall });
    for (let f = hand; f < total; f += HANDS) {
      await page.evaluate((t) => window.draw(t), f / FPS);
      await page.screenshot({ path: join(frames, `${String(f).padStart(5, "0")}.jpg`), type: "jpeg", quality: 95 });
    }
    if (hand === 0 && !tall) {
      await page.evaluate((t) => window.draw(t), 8.5);
      await page.screenshot({ path: join(out, "axiis-trailer-thumbnail.png") });
    }
    await context.close();
  }),
);
await browser.close();

const file = join(out, `axiis-${cut}.mp4`);
const sound = join(frames, "sound.wav");
writeFileSync(sound, soundtrack(SCENES));
if (!tall) await storeArt(join(out, "axiis-store-hero.png"));
await new Promise((done, fail) => {
  const args = ["-y", "-loglevel", "error", "-framerate", String(FPS), "-i", join(frames, "%05d.jpg"), "-i", sound, "-c:a", "aac", "-b:a", "192k", "-c:v", "libx264", "-preset", "slow", "-crf", "17", "-pix_fmt", "yuv420p", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-vf", "scale=out_color_matrix=bt709:out_range=tv", "-movflags", "+faststart", file];
  spawn("ffmpeg", args, { stdio: "inherit" }).on("exit", (code) => (code ? fail(new Error(`ffmpeg ended with ${code}`)) : done())).on("error", fail);
});
rmSync(frames, { recursive: true, force: true });
console.log(`${file}, ${LENGTH.toFixed(1)} s`);
