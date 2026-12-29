// The promo film's stage. `stage` runs inside the browser: it builds every scene once and leaves `draw(seconds)` on the
// window, which places everything from the time alone, so a frame is the same whenever and by whomever it is drawn.
export function stage({ scenes, shots, spots, tall, BEAT, KEY }) {
  const W = tall ? 1080 : 1920;
  const H = tall ? 1920 : 1080;
  const C = { paper: "#efeee8", ink: "#14141b", night: "#0f0f16", accent: "#066a59", sage: "#d5dac8", sand: "#ecdfc2", blue: "#d0dae4", plum: "#dccfda", clay: "#ecd3c7" };
  const BLOCKS = ["#a9b291", "#dcc48d", "#a3b8cc", "#bda6b9", "#d9a893"];

  // No will-change here: with it the browser stretches an old drawing through a zoom, and the close-up is blurred.
  const css = document.createElement("style");
  css.textContent = `
    html, body { margin: 0; overflow: hidden; background: ${C.paper}; color: ${C.ink}; }
    .s { position: fixed; inset: 0; overflow: hidden; perspective: 2200px; }
    .s > * { position: absolute; }
    .f { overflow: hidden; background: ${C.paper}; box-shadow: 0 3px 6px rgb(20 20 27 / .1), 0 60px 120px -30px rgb(20 20 27 / .45); box-sizing: border-box; }
    .f img { position: absolute; left: 0; top: 0; width: 100%; height: 100%; max-width: none; object-fit: fill; }
    .phone { border: 11px solid ${C.ink}; border-radius: 78px; }
    .t { font: 500 100px/1.02 var(--font-bricolage), sans-serif; letter-spacing: -0.035em; white-space: nowrap; }
    .t .l { display: block; }
    .t .m { display: inline-block; overflow: hidden; padding: .12em .06em .2em; margin: -.12em -.06em -.2em; vertical-align: top; }
    .t .m > i { display: inline-block; font-style: normal; }
    .n { font: 600 760px/.8 var(--font-bricolage), sans-serif; letter-spacing: -0.06em; font-variant-numeric: tabular-nums; }
    .r { border: 5px solid ${C.accent}; box-sizing: border-box; pointer-events: none; }
    .p { font: 500 ${tall ? 40 : 34}px/1.45 var(--font-hanken), sans-serif; white-space: nowrap; }`;
  const mark = document.querySelector("header svg, a svg").outerHTML;
  document.body.replaceChildren(css);

  // Time and motion. `at` below is always beats since the scene began.
  const clamp = (x) => Math.min(1, Math.max(0, x));
  const mix = (a, b, k) => a + (b - a) * k;
  const EASE = {
    out: (x) => 1 - (1 - clamp(x)) ** 4,
    both: (x) => ((x = clamp(x)) < 0.5 ? 8 * x ** 4 : 1 - (-2 * x + 2) ** 4 / 2),
    line: clamp,
    // Goes a little past and settles, as something with weight does.
    back: (x) => ((x = clamp(x)), 1 + 2.4 * (x - 1) ** 3 + 1.4 * (x - 1) ** 2),
  };
  /** Keyframes: [[beat, pose, ease], ...]; a pose is { x, y, s, rx, ry, rz, o }. */
  const REST = { x: 0, y: 0, s: 1, rx: 0, ry: 0, rz: 0, o: 1 };
  const along = (keys, at) => {
    let i = keys.findIndex((k) => k[0] > at);
    if (i === -1) i = keys.length;
    const a = { ...REST, ...keys[Math.max(0, i - 1)][1] };
    if (i === 0 || i === keys.length) return a;
    const [to, pose, ease = "both"] = keys[i];
    const b = { ...REST, ...pose };
    const k = EASE[ease]((at - keys[i - 1][0]) / (to - keys[i - 1][0]));
    return Object.fromEntries(Object.keys(REST).map((n) => [n, mix(a[n], b[n], k)]));
  };
  const place = (el, p) => {
    el.style.transform = `translate3d(${p.x}px, ${p.y}px, 0) rotateX(${p.rx}deg) rotateY(${p.ry}deg) rotateZ(${p.rz}deg) scale(${p.s})`;
    el.style.opacity = p.o;
  };

  // Things on the stage.
  const add = (parent, cls, style = "", html = "") => {
    const el = document.createElement("div");
    el.className = cls;
    el.style.cssText = style;
    el.innerHTML = html;
    parent.append(el);
    return el;
  };
  const picture = (parent, name, style = "") => {
    const img = document.createElement("img");
    img.src = shots[name];
    img.style.cssText = style;
    parent.append(img);
    return img;
  };
  const FW = tall ? 760 : 1560;
  const FH = tall ? 1520 : 877.5;
  /** A whole page of the app, in the middle of the stage; a phone where `phone` says so. */
  const screen = (parent, names, { phone = tall, w = FW, h = FH } = {}) => {
    const el = add(parent, `f ${phone ? "phone" : ""}`, `left: ${(W - w) / 2}px; top: ${(H - h) / 2}px; width: ${w}px; height: ${h}px; ${phone ? "" : "border-radius: 22px;"}`);
    return { el, w, h, layers: names.map((n) => picture(el, n)) };
  };
  /** Where a spot on a screen is, in the screen's own pixels. A phone's picture sits inside its rim. */
  const rim = (sc) => (sc.el.classList.contains("phone") ? 11 : 0);
  const inside = (sc, spot) => {
    const r = rim(sc);
    const [w, h] = [sc.w - 2 * r, sc.h - 2 * r];
    return { x: spot.x * w, y: spot.y * h, w: spot.w * w, h: spot.h * h };
  };
  /** The pose that puts a spot's middle at (cx, cy) on the stage, `width` wide. */
  const focus = (sc, spot, width, cx = W / 2, cy = H / 2, more = {}) => {
    const b = inside(sc, spot);
    const s = width / b.w;
    const r = rim(sc);
    return { s, x: cx - W / 2 - (b.x + b.w / 2 + r - sc.w / 2) * s, y: cy - H / 2 - (b.y + b.h / 2 + r - sc.h / 2) * s, ...more };
  };
  /** A piece of a page cut out as a card of its own. */
  const cutout = (parent, names, spot, width, cx, cy) => {
    const [pw, ph] = tall ? [390, 780] : [1440, 810];
    const height = (width * spot.h * ph) / (spot.w * pw);
    const el = add(parent, "f", `left: ${cx - width / 2}px; top: ${cy - height / 2}px; width: ${width}px; height: ${height}px; border-radius: 34px;`);
    const full = width / spot.w;
    const layers = names.map((n) => picture(el, n, `width: ${full}px; height: ${(full * ph) / pw}px; left: ${-spot.x * full}px; top: ${(-spot.y * full * ph) / pw}px;`));
    return { el, layers, at: (s) => ({ x: (s.x - spot.x) * full, y: ((s.y - spot.y) * full * ph) / pw, w: s.w * full, h: (s.h * full * ph) / pw }), full };
  };
  /** Small pictures laid over one place on a page, one showing at a time: the letters as they are typed. */
  const typedOver = (host, b, name, count) => Array.from({ length: count + 1 }, (_, i) => picture(host, `${name}${i}`, `left: ${b.x}px; top: ${b.y}px; width: ${b.w}px; height: ${b.h}px; opacity: 0;`));
  const typedTo = (letters, at, from) => {
    const n = Math.max(0, Math.min(letters.length - 1, Math.floor((at - from) / KEY + 1.001)));
    letters.forEach((el, i) => (el.style.opacity = Number(i === n)));
    return n / (letters.length - 1);
  };
  const ring = (host, b, round = 10) => add(host, "r", `position: absolute; left: ${b.x}px; top: ${b.y}px; width: ${b.w}px; height: ${b.h}px; border-radius: ${round}px; opacity: 0;`);
  /** Rings go out from something as it lands. */
  const pulse = (el, at, when, spread = 0.35) => {
    const k = (at - when) / 1.6;
    el.style.opacity = k < 0 || k > 1 ? 0 : (1 - k) ** 1.5;
    el.style.transform = `scale(${1 + EASE.out(k) * spread})`;
  };

  /**
   * Words. `how` is their own way in: rise from behind a line, drop, slide along, grow, or be typed out.
   * Lines are split at "/". Positions are the block's left, middle or right edge by `align`.
   */
  const words = (parent, text, { x = W / 2, y, size, align = "center", color = C.ink, how = "rise", pill = false }) => {
    const shift = { left: 0, center: -50, right: -100 }[align];
    const holder = add(parent, "", `left: ${x}px; top: ${y}px; transform: translateX(${shift}%); ${pill ? `background: ${C.ink}; color: ${C.paper}; border-radius: 999px; padding: ${size * 0.42}px ${size * 0.8}px ${size * 0.46}px;` : ""}`);
    const el = add(holder, "t", `font-size: ${size}px; text-align: ${align}; color: ${pill ? C.paper : color};`, text.split("/").map((l) => `<span class="l">${l.trim().split(" ").map((w) => `<span class="m"><i>${w}</i></span>`).join(" ")}</span>`).join(""));
    const parts = [...el.querySelectorAll("i")];
    return (at, from = 0.4, until = Infinity) => {
      const gone = EASE.both((at - until) / 0.8);
      holder.style.opacity = at < from ? 0 : 1 - gone;
      if (pill) holder.style.transform = `translateX(${shift}%) scale(${mix(0.7, 1, EASE.back((at - from) / 1.1))})`;
      parts.forEach((p, i) => {
        const k = (at - from - i * (how === "slide" ? 0.1 : 0.17)) / (how === "grow" ? 0.9 : 1.3);
        const e = EASE[how === "grow" ? "back" : "out"](k);
        if (how === "rise") p.style.transform = `translateY(${mix(115, 0, e)}%) rotate(${mix(7, 0, e)}deg)`;
        if (how === "drop") p.style.transform = `translateY(${mix(-115, 0, e)}%)`;
        if (how === "slide") p.style.transform = `translateX(${mix(-110, 0, e)}%)`;
        if (how === "grow") p.style.transform = `scale(${mix(0.2, 1, e)})`;
        if (how === "grow") p.style.opacity = clamp(k * 3);
      });
    };
  };

  const D = { cx: W / 2, cy: H / 2 };
  const size = (wide, high) => (tall ? high : wide);

  // Each scene: its paper, and what it draws at a beat.
  const SCENES = {
    title(root) {
      root.style.background = C.paper;
      // Loose blocks drift; on the third line they fall into a week.
      const cols = tall ? 5 : 7;
      const top = size(520, 900);
      const gap = size(20, 18);
      const cw = (W - size(320, 120) - gap * (cols - 1)) / cols;
      const plan = [[0, 150], [190, 120], [40, 180], [250, 130], [0, 210], [240, 100], [90, 150]];
      const pieces = plan.slice(0, cols).flatMap(([y, h], c) => [[y, h, c], [y + h + 34, 90 + ((c * 53) % 90), c]]).map(([y, h, c], i) => {
        const el = add(root, "", `left: ${size(160, 60) + c * (cw + gap)}px; top: ${top + y * size(1, 1.5)}px; width: ${cw}px; height: ${h * size(1, 1.5)}px; border-radius: 20px; background: ${BLOCKS[(i * 3) % 5]};`);
        const a = i * 2.4;
        return { el, i, loose: { x: Math.cos(a) * W * 0.32, y: Math.sin(a * 1.3) * H * 0.3 - size(260, 420), rz: Math.sin(a * 2) * 38, s: 0.55 } };
      });
      const y = size(360, 700);
      const s = size(230, 170);
      const one = words(root, "Your tasks.", { y, size: s, how: "rise" });
      const two = words(root, "Your time.", { y, size: s, how: "drop" });
      const three = words(root, "On one page.", { y: size(210, 560), size: size(190, 164), how: "grow" });
      return (at) => {
        one(at, -0.6, 1.5);
        two(at, 1.9, 3.4);
        three(at, 3.8);
        for (const { el, i, loose } of pieces) {
          const sway = { ...loose, x: loose.x + Math.sin(at * 0.5 + i) * 40, y: loose.y + Math.cos(at * 0.4 + i) * 30, rz: loose.rz + at * 5, o: 0.5 * clamp((at + 0.4 - i * 0.07) * 2) };
          const k = EASE.back((at - 3.8 - i * 0.08) / 1.7);
          place(el, Object.fromEntries(Object.keys(REST).map((n) => [n, mix(sway[n] ?? REST[n], REST[n], k)])));
        }
      };
    },
    type(root) {
      root.style.background = C.sage;
      const count = scenes.find((s) => s.name === "type").keys.count;
      const sc = screen(root, ["typePage"]);
      const small = typedOver(sc.el, inside(sc, spots.room), "type", count);
      // The card alone, large, until the line is written; then it goes home to its place on the page.
      const width = size(1500, 1000);
      const cy = size(640, 1000);
      const card = cutout(root, ["typePage"], spots.card, width, D.cx, cy);
      card.el.style.borderRadius = `${size(56, 46)}px`;
      const letters = typedOver(card.el, card.at(spots.room), "type", count);
      const say = words(root, tall ? "Write it the way/you would say it." : "Write it the way you would say it.", { y: size(150, 330), size: size(96, 112), how: "slide" });
      return (at) => {
        typedTo(letters, at, 1);
        typedTo(small, at, 1);
        const k = EASE.both((at - 6.1) / 1.3);
        const far = { ...REST, s: size(0.78, 0.84), y: size(170, 230) };
        const b = inside(sc, spots.card);
        const home = { x: far.x + (b.x + b.w / 2 + rim(sc) - sc.w / 2) * far.s, y: D.cy - cy + far.y + (b.y + b.h / 2 + rim(sc) - sc.h / 2) * far.s, s: (b.w / width) * far.s };
        place(sc.el, { ...far, y: far.y + mix(H * 0.9, 0, k), s: far.s * mix(0.8, 1, k), o: clamp(k * 4) });
        const near = { x: 0, y: mix(20, -20, at / 6), s: mix(0.94, 1.04, at / 6), rz: mix(-3, 1, EASE.both(at / 6)) };
        place(card.el, { ...REST, x: mix(near.x, home.x, k), y: mix(near.y, home.y, k), s: mix(near.s, home.s, k), rz: mix(near.rz, 0, k), o: 1 - clamp((k - 0.97) / 0.03) });
        say(at, 0.3);
      };
    },
    lands(root) {
      root.style.background = C.clay;
      const sc = screen(root, ["week0", "week1"]);
      const hit = ring(sc.el, inside(sc, spots.landed));
      const say = words(root, "It lands where you meant.", { y: size(890, 230), size: size(62, 68), how: "rise", pill: true });
      return (at) => {
        const near = focus(sc, spots.landed, size(560, 620), size(1080, 560), size(480, 1060), { rz: size(3, 2) });
        place(sc.el, along([[0, { s: size(0.9, 0.9), ry: size(-26, -20), rx: 8, x: -60, y: size(0, 120) }], [1.7, near, "both"], [6, { ...near, s: near.s * 1.12, x: near.x * 1.12, y: near.y * 1.12, rz: 0 }, "line"]], at));
        const k = EASE.back((at - 2) / 0.7);
        sc.layers[1].style.opacity = clamp((at - 1.95) * 8);
        sc.layers[1].style.transform = `scale(${mix(1.05, 1, k)})`;
        pulse(hit, at, 2);
        say(at, 2.3);
      };
    },
    classes(root) {
      root.style.background = C.plum;
      const sc = screen(root, ["timetable"]);
      const say = words(root, tall ? "Enter your/classes once." : "Enter your/classes/once.", { x: size(100, D.cx), y: size(330, 170), size: size(124, 128), align: size("left", "center"), how: "rise" });
      return (at) => {
        place(sc.el, along([[0, { x: size(900, 300), y: size(160, 900), ry: size(-58, -30), rx: size(10, 24), s: size(1, 0.9) }], [2.4, { x: size(500, 0), y: size(20, 230), ry: size(-26, 0), rx: size(8, 16), s: size(0.92, 0.92) }, "out"], [6, { x: size(480, 0), y: size(-10, 170), ry: size(-12, 0), rx: size(4, 4), s: size(0.98, 0.96) }, "line"]], at));
        say(at, 0.5);
      };
    },
    sessions(root) {
      root.style.background = C.sand;
      const card = cutout(root, ["plan"], spots.panel, 560, 560, 540);
      const say = words(root, "Say how long/the essay/needs.", { x: 960, y: 330, size: 132, align: "left", how: "slide" });
      return (at) => {
        // The card climbs past, so the eye reads down it to the times it found.
        place(card.el, along([[0, { y: 760, rz: 9, s: 1.1 }], [1.6, { y: 330, rz: -3, s: 1.12 }, "out"], [6, { y: -390, rz: -3, s: 1.12 }, "both"]], at));
        say(at, 0.6);
      };
    },
    free(root) {
      root.style.background = C.ink;
      // The week is seen through a window under the words, so the camera can go close without running over them.
      const pane = add(root, "s", `position: absolute; background: ${C.paper}; clip-path: inset(232px 110px 0 110px round 34px 34px 0 0);`);
      const sc = screen(pane, ["week1", "week2"]);
      sc.el.style.boxShadow = "none";
      const rings = spots.sessions.map((s) => ring(sc.el, inside(sc, s)));
      const say = words(root, "Axiis finds the free time.", { y: 78, size: 104, color: C.paper, how: "drop" });
      const [first, second] = [spots.sessions[0], spots.sessions.at(-1)];
      return (at) => {
        const a = focus(sc, first, 330, 820, 965);
        const b = focus(sc, second, 330, 1130, 640);
        place(sc.el, along([[0, { s: 1.1, y: 170 }], [1.4, { ...a, rz: -1.5 }], [2.4, { ...a, rz: -1 }, "line"], [3.4, { ...b, rz: 1.5 }], [4.4, { ...b, rz: 1.5 }, "line"], [6, { s: 1.1, y: 170 }]], at));
        sc.layers[1].style.opacity = clamp((at - 1.5) * 8);
        rings.forEach((r, i) => pulse(r, at, 1.6 + i * 1.8, 0.5));
        say(at, 0.4);
      };
    },
    list(root) {
      root.style.background = C.accent;
      const crop = tall ? { x: 0.01, y: 0.075, w: 0.98, h: 0.46 } : { x: 0.772, y: 0.02, w: 0.228, h: 0.6 };
      const card = cutout(root, ["list0", "list1", "list2"], crop, size(820, 960), size(1370, 540), size(620, 1130));
      const rings = ["tick1", "tick2"].map((n) => {
        const b = card.at(spots[n]);
        return ring(card.el, { x: b.x - 34, y: b.y - 34, w: 68, h: 68 }, 99);
      });
      const say = words(root, tall ? "Tick it off/as you pack." : "Tick it off/as you/pack.", { x: size(130, D.cx), y: size(330, 230), size: size(150, 146), align: size("left", "center"), color: C.paper, how: "grow" });
      return (at) => {
        const beat = (when) => Math.max(0, 1 - Math.abs(at - when - 0.15) / 0.3) * 0.028;
        const p = along([[0, { y: 500, ry: size(30, 0), rz: 6, s: 0.8 }], [1.6, { ry: size(-14, 0), rz: -2.5 }, "back"], [6, { ry: size(-6, 0), rz: -1, s: 1.05 }, "line"]], at);
        place(card.el, { ...p, s: p.s * (1 - beat(2) - beat(3)) });
        [2, 3].forEach((when, i) => {
          card.layers[i + 1].style.opacity = clamp((at - when) * 7);
          pulse(rings[i], at, when, 1.6);
        });
        say(at, 0.5);
      };
    },
    note(root) {
      root.style.background = C.blue;
      const card = cutout(root, ["notePage"], spots.note, size(1060, 960), size(1290, 540), size(545, 1290));
      const letters = typedOver(card.el, card.at(spots.noted), "note", scenes.find((s) => s.name === "note").keys.count);
      const say = words(root, tall ? "Keep notes/with the work." : "Keep notes/with/the work.", { x: size(90, D.cx), y: size(360, 210), size: size(120, 134), align: size("left", "center"), how: "rise" });
      return (at) => {
        typedTo(letters, at, 1);
        place(card.el, along([[0, { x: size(300, 0), y: size(60, 200), s: size(1.2, 1), rz: 2 }], [3.6, { x: 0, y: size(10, 0), s: 1.02 }], [6, { x: -20, y: size(-30, -20), s: 1.06, rz: -1 }, "line"]], at));
        say(at, 0.4);
      };
    },
    goal(root) {
      root.style.background = C.sand;
      const R = 250;
      const round = 2 * Math.PI * R;
      const dial = add(root, "", "left: 170px; top: 200px; width: 680px; height: 680px;", `<svg viewBox="0 0 680 680" width="680" height="680" fill="none" stroke-width="44"><circle cx="340" cy="340" r="${R}" stroke="rgb(20 20 27 / .12)"/><circle cx="340" cy="340" r="${R}" stroke="${C.accent}" stroke-linecap="round" transform="rotate(-90 340 340)" stroke-dasharray="${round}"/></svg>`);
      const arc = dial.querySelectorAll("circle")[1];
      const count = add(dial, "t", "position: absolute; inset: 0; display: grid; place-content: center; text-align: center; font-size: 146px;", "");
      const sc = screen(root, ["goal0", "goal1"]);
      const say = words(root, "See how far/a goal has come.", { x: 900, y: 120, size: 104, align: "left", how: "slide" });
      return (at) => {
        const done = at < 2 ? mix(0, 5, EASE.both(at / 1.7)) : mix(5, 6, EASE.back((at - 2) / 0.9));
        arc.style.strokeDashoffset = round * (1 - done / 7);
        count.innerHTML = `<span>${Math.min(6, Math.floor(done + 0.02))}<span style="opacity:.35"> of 7</span></span>`;
        place(dial, { ...REST, s: mix(0.6, 1, EASE.back(at / 1.4)) * (1 + 0.05 * Math.max(0, 1 - Math.abs(at - 2.2) / 0.4)) });
        place(sc.el, along([[0, { x: 900, y: 620, s: 0.9, rz: 8 }], [1.8, { x: 610, y: 300, s: 0.86, rz: 0, ry: -14 }, "out"], [6, { x: 575, y: 270, s: 0.9, ry: -8 }, "line"]], at));
        sc.layers[1].style.opacity = clamp((at - 2) * 7);
        say(at, 0.5);
      };
    },
    days(root) {
      root.style.background = C.ink;
      const all = [["17", "days to the field trip", BLOCKS[0]], ["14", "days to the essay", BLOCKS[3]], ["8", "days to the midterm", "#fff"]].map(([n, text, color]) => ({
        n: add(root, "n", `left: 0; right: 0; top: ${size(190, 560)}px; text-align: center; color: ${color};`, n),
        t: words(root, text, { y: size(840, 1290), size: size(76, 92), color: C.paper, how: "rise" }),
      }));
      return (at) => {
        all.forEach(({ n, t }, i) => {
          const a = at - i * 2;
          const last = i === all.length - 1;
          const k = EASE.back(a / 0.6);
          // Each number drops in and is thrown out upwards by the next; the last one keeps growing.
          const away = last ? 0 : EASE.both((a - 1.65) / 0.45);
          place(n, { ...REST, y: mix(-H * 0.5, 0, k) - away * H * 0.9, s: mix(1.5, 1, k) + (last ? EASE.line(a / 6) * 0.35 : a * 0.015), o: a < 0 ? 0 : 1 });
          t(a, 0.15, last ? Infinity : 1.5);
        });
      };
    },
    spans(root) {
      root.style.background = C.paper;
      const names = ["day", "week1", "month", "year"];
      const into = [null, spots.weekDay, spots.monthWeek, spots.yearMonth];
      const screens = names.map((n) => screen(root, [n]));
      const says = ["Day.", "Week.", "Month.", "Year."].map((w, i) => words(root, w, { y: size(36, 90), size: size(128, 190), how: i % 2 ? "drop" : "rise" }));
      const base = { s: size(0.88, 0.9), y: size(108, 150) };
      return (at) => {
        const step = Math.min(3, Math.floor(at / 2 + 0.0001));
        screens.forEach((sc, i) => {
          // One long pull back: each view shrinks into its own place on the next.
          const coming = i === 0 ? 1 : EASE.both((at - i * 2 + 0.55) / 1.15);
          const going = i === 3 ? 0 : EASE.both((at - (i + 1) * 2 + 0.55) / 1.15);
          const slow = 1 - 0.025 * clamp((at - i * 2) / 2);
          const rest = { ...REST, ...base, s: base.s * slow };
          let p = rest;
          if (i > 0 && coming < 1) {
            const b = inside(sc, into[i]);
            const wide = { ...REST, ...focus(sc, into[i], Math.min(sc.w * 1.1, (sc.h * b.w) / b.h), D.cx, D.cy + base.y) };
            p = Object.fromEntries(Object.keys(REST).map((n) => [n, mix(wide[n], rest[n], coming)]));
          }
          if (i < 3 && going > 0) {
            const next = screens[i + 1];
            const b = inside(next, into[i + 1]);
            const nx = (b.x + b.w / 2 + rim(next) - next.w / 2) * base.s;
            const ny = (b.y + b.h / 2 + rim(next) - next.h / 2) * base.s + base.y;
            p = { ...REST, x: mix(rest.x, nx, going), y: mix(rest.y, ny, going), s: mix(rest.s, (b.w / sc.w) * base.s, going), o: 1 };
          }
          place(sc.el, { ...p, o: (i === 0 ? 1 : clamp(coming * 5)) * (1 - clamp((going - 0.45) / 0.4)) });
          sc.el.style.zIndex = i === step || going > 0 ? 5 - i : 0;
          says[i](at - i * 2, i ? -0.2 : 0.2, i === 3 ? Infinity : 1.25);
        });
      };
    },
    night(root) {
      root.style.background = C.paper;
      const make = (name, paper, ink) => {
        const layer = add(root, "s", `position: absolute; background: ${paper};`);
        return { layer, sc: screen(layer, [name]), say: words(layer, tall ? "Easy on the eyes/at night." : "Easy on the eyes at night.", { y: size(60, 110), size: size(100, 116), color: ink, how: "grow" }) };
      };
      const day = make("day", C.paper, C.ink);
      const night = make("night", C.night, C.paper);
      return (at) => {
        const p = along([[0, { s: size(0.88, 0.88), y: size(130, 170), rx: 0 }], [6, { s: size(0.96, 0.95), y: size(150, 190) }, "line"]], at);
        for (const l of [day, night]) {
          place(l.sc.el, p);
          l.say(at, 0.3);
        }
        // Night opens from the dot that says now.
        const b = inside(day.sc, spots.now);
        const x = W / 2 + p.x + (b.x + b.w / 2 + rim(day.sc) - day.sc.w / 2) * p.s;
        const y = H / 2 + p.y + (b.y + b.h / 2 + rim(day.sc) - day.sc.h / 2) * p.s;
        night.layer.style.clipPath = `circle(${EASE.both((at - 1.9) / 1.6) * Math.hypot(W, H)}px at ${x}px ${y}px)`;
        night.layer.style.visibility = at < 1.9 ? "hidden" : "visible";
      };
    },
    devices(root) {
      root.style.background = C.sage;
      const back = screen(root, ["week1"]);
      const phones = ["phoneWeek", "phoneDay", "phoneDue"].map((n) => screen(root, [n], { phone: true, w: 380, h: 760 }));
      const say = words(root, "One place, on every screen.", { y: 60, size: 104, how: "drop" });
      const rest = [{ x: -440, y: 190, rz: -7 }, { x: 0, y: 150, s: 1.08 }, { x: 440, y: 190, rz: 7 }];
      return (at) => {
        place(back.el, along([[0, { s: 1, y: 160 }], [2, { s: 0.86, y: 120, rx: 14 }, "out"], [6, { s: 0.82, y: 110, rx: 8 }, "line"]], at));
        phones.forEach((sc, i) => {
          const k = EASE.back((at - 0.4 - i * 0.5) / 1.4);
          const r = { ...REST, ...rest[i] };
          place(sc.el, { ...r, x: r.x * mix(0.4, 1, k), y: mix(1000, r.y, k) - at * (4 + i * 3), rz: r.rz * mix(4, 1, k) });
        });
        say(at, 0.4);
      };
    },
    end(root) {
      root.style.background = C.paper;
      const svg = add(root, "", `left: ${W / 2 - 110}px; top: ${size(210, 560)}px; width: 220px; height: 220px;`, mark);
      Object.assign(svg.firstChild.style, { width: "220px", height: "220px", display: "block" });
      const name = words(root, "Axiis", { y: size(450, 830), size: size(210, 230), how: "rise" });
      const lines = [
        add(root, "p", `left: 0; right: 0; text-align: center; top: ${size(720, 1130)}px; color: #55524b;`, `Free on the web, your iPhone${tall ? "<br>" : " "}and Windows`),
        add(root, "p", `left: 0; right: 0; text-align: center; top: ${size(785, 1270)}px; font-weight: 600;`, "axiis-lovat.vercel.app"),
      ];
      return (at) => {
        place(svg, { ...REST, s: mix(0.2, 1, EASE.back(at / 1.2)), rz: mix(-90, 0, EASE.out(at / 1.6)) });
        name(at, 0.5);
        lines.forEach((l, i) => place(l, { ...REST, y: mix(40, 0, EASE.out((at - 1.6 - i * 0.5) / 1.2)), o: clamp((at - 1.6 - i * 0.5) / 0.7) }));
      };
    },
  };

  const built = scenes.map((scene, i) => {
    const root = add(document.body, "s", `z-index: ${i};`);
    return { ...scene, root, draw: SCENES[scene.name](root) };
  });

  // Ways in. Each takes the arriving scene and the one under it, with 0 to 1 of the way there.
  const ENTER = {
    cut: () => {},
    push(on, under, k) {
      const e = EASE.both(k);
      on.style.transform = `translateX(${mix(W, 0, e)}px)`;
      under.style.transform = `translateX(${mix(0, -W * 0.5, e)}px)`;
    },
    rise(on, under, k) {
      const e = EASE.both(k);
      on.style.transform = `translateY(${mix(H, 0, e)}px)`;
      under.style.transform = `translateY(${mix(0, -H * 0.18, e)}px) scale(${mix(1, 0.9, e)})`;
      under.style.filter = `brightness(${mix(1, 0.6, e)})`;
    },
    zoom(on, under, k) {
      under.style.transform = `scale(${mix(1, 3.2, EASE.both(k))})`;
      on.style.opacity = clamp((k - 0.35) / 0.3);
      on.style.transform = `scale(${mix(0.5, 1, EASE.out((k - 0.3) / 0.7))})`;
    },
    /** Seven days rise one after another, as the week's columns stand. */
    columns(on, _under, k) {
      const n = 7;
      const steps = Array.from({ length: n }, (_, c) => {
        const y = mix(H, 0, EASE.both((k - c * 0.07) / 0.58));
        return `${(c * W) / n}px ${y}px, ${((c + 1) * W) / n}px ${y}px`;
      });
      on.style.clipPath = `polygon(0 ${H}px, ${steps.join(", ")}, ${W}px ${H}px)`;
    },
    slash(on, _under, k) {
      const x = mix(-W * 0.4, W * 1.05, EASE.both(k));
      on.style.clipPath = `polygon(0 0, ${x + W * 0.35}px 0, ${x}px ${H}px, 0 ${H}px)`;
    },
    iris(on, _under, k) {
      on.style.clipPath = `circle(${EASE.both(k) * Math.hypot(W, H) * 0.52}px at 50% 50%)`;
    },
  };
  const ARRIVE = 1.1;
  window.draw = (seconds) => {
    const beat = seconds / BEAT;
    built.forEach((s, i) => {
      const at = beat - s.start;
      const next = built[i + 1];
      const lead = next && next.enter !== "cut" ? ARRIVE : 0;
      const seen = at > -1e-6 && (!next || at < s.beats + lead);
      s.root.style.display = seen ? "block" : "none";
      if (!seen) return;
      Object.assign(s.root.style, { transform: "", clipPath: "", filter: "", opacity: "" });
      s.draw(at);
    });
    built.forEach((s, i) => {
      const at = beat - s.start;
      if (i > 0 && at >= 0 && at < ARRIVE) ENTER[s.enter](s.root, built[i - 1].root, at / ARRIVE);
    });
  };
  return Promise.all([...document.images].map((img) => img.decode())).then(() => document.fonts.ready).then(() => undefined);
}
