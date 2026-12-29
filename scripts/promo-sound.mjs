// The promo film's sound, made from numbers alone: no samples, no licence, and the same every run.
//
// 120 beats a minute, in parts that follow the picture: a plucked opening, a build under the typing, full drums and
// bass once the line lands, a looser groove for lists and notes, a stop for the countdown, then the tune again a tone
// higher. `soundtrack(scenes)` takes the plan from promo-score.mjs and answers a 16-bit stereo WAV as long as the film.
import { BEAT, beatsOf, KEY } from "./promo-score.mjs";

const RATE = 48000;
const TURN = 2 * Math.PI;
const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);

/** Four beats a chord: a bass note, then the notes above it. The lift plays the first line a tone up. */
const LINES = {
  intro: [[38, 62, 66, 69, 73], [35, 62, 66, 69, 71]],
  build: [[43, 62, 66, 67, 71], [45, 61, 64, 69, 71]],
  drop: [[38, 62, 66, 69, 73], [37, 61, 64, 69, 71], [35, 62, 66, 69, 71], [43, 62, 66, 67, 71]],
  groove: [[40, 59, 62, 67, 71], [45, 61, 64, 67, 71], [42, 61, 64, 69, 73], [35, 62, 66, 69, 74]],
  break: [[43, 62, 66, 69, 71], [45, 62, 64, 69, 71]],
  lift: [[40, 64, 68, 71, 75], [39, 63, 66, 71, 73], [37, 64, 68, 71, 73], [45, 64, 68, 69, 73]],
  end: [[40, 64, 68, 71, 75]],
};
/** Tunes, as [beat, note, length] over eight beats; each part has its own, and the second time round ends differently. */
const TUNES = {
  drop: [
    [[0, 78, 0.7], [0.75, 81, 0.7], [1.5, 78, 0.45], [2, 76, 0.7], [2.75, 74, 0.45], [3.25, 76, 0.7], [4, 78, 0.7], [4.75, 83, 0.7], [5.5, 81, 0.45], [6, 78, 0.9], [7, 76, 0.9]],
    [[0, 74, 0.45], [0.5, 78, 0.45], [1, 81, 0.9], [2.25, 83, 0.45], [2.75, 81, 0.7], [3.5, 78, 0.45], [4, 79, 0.7], [4.75, 78, 0.45], [5.25, 74, 0.7], [6, 76, 0.45], [6.5, 78, 0.45], [7, 81, 1]],
  ],
  lift: [
    [[0, 83, 0.45], [0.5, 80, 0.45], [1, 83, 0.45], [1.5, 87, 0.9], [2.75, 85, 0.45], [3.25, 83, 0.7], [4, 80, 0.45], [4.5, 83, 0.45], [5, 85, 0.9], [6.25, 83, 0.45], [6.75, 80, 0.45], [7.25, 78, 0.7]],
    [[0, 80, 0.7], [0.75, 83, 0.7], [1.5, 88, 1], [2.75, 87, 0.45], [3.25, 83, 0.7], [4, 85, 0.45], [4.5, 87, 0.45], [5, 88, 0.9], [6, 90, 0.45], [6.5, 88, 0.45], [7, 87, 1]],
  ],
};
/** The groove's own figure, a mallet, by which of the chord's notes it plays on each half beat. */
const FIGURE = [1, 3, null, 4, 2, null, 3, 4, null, 1, 4, 3, null, 2, 4, null];

/** One turn of a bright wave with `n` overtones, read back at any speed. Few overtones for high notes, so none fold back. */
const TABLES = {};
function table(kind, n) {
  const size = 2048;
  return (TABLES[`${kind}${n}`] ??= Float32Array.from({ length: size + 1 }, (_, i) => {
    let v = 0;
    for (let k = 1; k <= n; k += kind === "square" ? 2 : 1) v += Math.sin((TURN * k * i) / size) / k;
    return v * (kind === "square" ? 0.9 : 0.6);
  }));
}

export function soundtrack(scenes) {
  const n = Math.round(beatsOf(scenes) * BEAT * RATE);
  // Drums keep their level; everything on `music` ducks under the kick, which is what makes it push.
  const bus = () => [new Float32Array(n), new Float32Array(n)];
  const music = bus();
  const drums = bus();
  const send = new Float32Array(n);
  const duck = new Float32Array(n).fill(1);
  let seed = 7;
  const noise = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;

  /** Adds a voice at a beat: `wave(t)` for `lasts` seconds, placed from -1 (left) to 1 (right), `wet` of it to the room. */
  const play = (to, beat, lasts, gain, pan, wet, wave) => {
    const from = Math.round(beat * BEAT * RATE);
    const until = Math.min(n, from + Math.round(lasts * RATE));
    const left = Math.cos(((pan + 1) * Math.PI) / 4) * gain;
    const right = Math.sin(((pan + 1) * Math.PI) / 4) * gain;
    for (let i = Math.max(0, from); i < until; i++) {
      const v = wave((i - from) / RATE);
      to[0][i] += v * left;
      to[1][i] += v * right;
      send[i] += v * gain * wet;
    }
  };
  /** A bright wave through a filter that opens and closes: `cut(t)` is where, in hertz. */
  const synth = ({ kind = "saw", midi, detune = 0, cut, ring = 0.4, shape }) => {
    const f = hz(midi) * 2 ** (detune / 1200);
    const wave = table(kind, Math.max(1, Math.min(60, Math.floor(16000 / f))));
    let [phase, low, band] = [0.25, 0, 0];
    return (t) => {
      phase = (phase + f / RATE) % 1;
      const at = phase * 2048;
      const i = at | 0;
      const x = wave[i] + (wave[i + 1] - wave[i]) * (at - i);
      const g = 2 * Math.sin((Math.PI * Math.min(9000, cut(t))) / RATE);
      low += g * band;
      band += g * (x - low - (2 - 1.8 * ring) * 0.5 * band);
      return low * shape(t);
    };
  };
  const fall = (attack, rate) => (t) => Math.min(1, t / attack) * Math.exp(-t * rate);
  const held = (attack, lasts, release) => (t) => Math.min(1, t / attack) * Math.min(1, Math.max(0, (lasts + release - t) / release));

  // The band.
  const kick = (b, gain = 0.62) => {
    let phase = 0;
    play(drums, b, 0.34, gain, 0, 0, (t) => {
      phase += (46 + 130 * Math.exp(-t * 34)) / RATE;
      return Math.sin(TURN * phase) * Math.min(1, t / 0.001) * Math.exp(-t * 9) + 0.18 * noise() * Math.exp(-t * 320);
    });
    const from = Math.round(b * BEAT * RATE);
    for (let i = from; i < Math.min(n, from + 0.3 * RATE); i++) duck[i] = Math.min(duck[i], 0.42 + 0.58 * Math.min(1, (i - from) / (0.28 * RATE)));
  };
  /** Noise with the bottom taken away; `dark` is how much of the top goes too. */
  const hiss = (dark) => {
    let [a, b] = [0, 0];
    return () => {
      const x = noise();
      a += 0.5 * (x - a);
      b += dark * (x - a - b);
      return b;
    };
  };
  const clap = (b, gain = 0.4) => {
    const h = hiss(0.55);
    play(drums, b, 0.3, gain, 0.05, 0.35, (t) => h() * (t < 0.024 ? Math.exp(-(t % 0.009) * 260) : Math.exp(-(t - 0.024) * 19)) * 1.7);
  };
  const hat = (b, gain, open = false, pan = 0.25) => {
    const h = hiss(0.95);
    play(drums, b, open ? 0.2 : 0.05, gain, pan, 0.04, (t) => h() * Math.min(1, t / 0.001) * Math.exp(-t * (open ? 15 : 75)));
  };
  const tom = (b, midi, pan) => {
    let phase = 0;
    play(drums, b, 0.32, 0.36, pan, 0.25, (t) => ((phase += (hz(midi) * (1 + 0.7 * Math.exp(-t * 28))) / RATE), Math.sin(TURN * phase) * fall(0.001, 11)(t)));
  };
  const crash = (b, gain = 0.2) => {
    const h = hiss(0.8);
    play(drums, b, 2.4, gain, -0.2, 0.4, (t) => h() * Math.exp(-t * 2.1));
  };
  /** A rush of air up to a beat, or away from one. */
  const sweep = (b, beats, gain) => {
    const lasts = beats * BEAT;
    let [low, band] = [0, 0];
    play(drums, b, lasts, gain, 0, 0.3, (t) => {
      const k = t / lasts;
      const g = 2 * Math.sin((Math.PI * (300 + 6500 * k * k)) / RATE);
      low += g * band;
      band += g * (noise() - low - 0.5 * band);
      return band * k * k;
    });
  };
  const boom = (b, gain = 0.6) => {
    let phase = 0;
    play(drums, b, 1.3, gain, 0, 0.12, (t) => ((phase += (38 + 60 * Math.exp(-t * 9)) / RATE), Math.sin(TURN * phase) * fall(0.002, 3.2)(t)));
  };
  const bass = (b, midi, beats, gain = 0.3) =>
    play(music, b, beats * BEAT + 0.05, gain, 0, 0, ((s, f) => (t) => 0.75 * s(t) + 0.6 * Math.sin(TURN * f * t) * held(0.004, beats * BEAT, 0.04)(t))(synth({ midi, cut: (t) => 180 + 1100 * Math.exp(-t * 13), ring: 0.55, shape: held(0.004, beats * BEAT, 0.04) }), hz(midi)));
  const stab = (b, notes, gain, bright = 2600) =>
    notes.forEach((midi, i) => [-7, 7].forEach((detune, d) => play(music, b, 0.5, gain, [-0.55, 0.55][d] * (1 - i * 0.12), 0.3, synth({ midi, detune, cut: (t) => 350 + bright * Math.exp(-t * 11), shape: fall(0.003, 8) }))));
  const pad = (b, notes, beats, gain, bright = 900) =>
    notes.forEach((midi, i) => [-9, 8].forEach((detune, d) => play(music, b, beats * BEAT + 0.4, gain, [-0.8, 0.8][(d + i) % 2], 0.4, synth({ midi, detune, cut: (t) => bright * (0.7 + (0.6 * t) / (beats * BEAT)), ring: 0.1, shape: held(0.12, beats * BEAT, 0.4) }))));
  const lead = (b, midi, beats, gain) =>
    [-5, 6].forEach((detune, d) => play(music, b, beats * BEAT + 0.12, gain, d ? 0.3 : -0.3, 0.4, synth({ kind: d ? "square" : "saw", midi, detune, cut: (t) => 900 + 3600 * Math.exp(-t * 7), ring: 0.3, shape: (t) => held(0.005, beats * BEAT, 0.12)(t) * (0.55 + 0.45 * Math.exp(-t * 6)) })));
  const pluck = (b, midi, gain, pan) => play(music, b, 0.9, gain, pan, 0.55, synth({ midi, cut: (t) => 500 + 4200 * Math.exp(-t * 16), ring: 0.45, shape: fall(0.002, 5.5) }));
  const mallet = (b, midi, gain, pan) => {
    const f = hz(midi);
    play(music, b, 1.1, gain, pan, 0.4, (t) => Math.min(1, t / 0.003) * (Math.sin(TURN * f * t) * Math.exp(-t * 5) + 0.3 * Math.sin(TURN * f * 4 * t) * Math.exp(-t * 17)));
  };
  const tock = (b, high) => play(drums, b, 0.06, 0.24, high ? 0.3 : -0.3, 0.3, (t) => Math.sin(TURN * (high ? 1900 : 1350) * t) * fall(0.0005, 85)(t));
  const key = (b, k) => {
    const h = hiss(0.4);
    play(drums, b, 0.03, 0.2 + 0.05 * (k % 3), -0.15 + 0.3 * ((k * 7) % 5) * 0.2, 0.1, (t) => h() * Math.exp(-t * 170));
  };

  // Which part plays when: scenes that share a part run on as one.
  const parts = [];
  for (const s of scenes) {
    const last = parts.at(-1);
    if (last?.name === s.part) last.beats += s.beats;
    else parts.push({ name: s.part, start: s.start, beats: s.beats });
  }
  /** Something at each step through a part: `each(beat from its start, beat in the film)`. */
  const steps = (p, step, each, from = 0, until = p.beats) => {
    for (let b = from; b < until - 1e-6; b += step) each(b, p.start + b);
  };

  for (const p of parts) {
    const line = LINES[p.name];
    const chord = (b) => line[Math.floor(b / 4) % line.length];
    const bars = (each) => steps(p, 4, (b, at) => each(chord(b), at, Math.min(4, p.beats - b), b / 4));
    const lastBar = p.beats - 2;

    if (p.name === "intro") {
      bars((c, at, beats) => pad(at, c.slice(1, 4), beats, 0.03, 700));
      // The run opens up as it goes: notes on the half beat, then twice as many.
      steps(p, 0.5, (b, at) => pluck(at, chord(b)[1 + ((b * 2) % 4)] + (b % 2 >= 1 ? 12 : 0), 0.13, b % 1 ? 0.4 : -0.4));
      steps(p, 0.5, (b, at) => pluck(at + 0.25, chord(b)[4 - ((b * 2) % 4)] + 12, 0.08, b % 1 ? -0.6 : 0.6), 4);
      [0, 2].forEach((b) => boom(p.start + b, 0.4));
      sweep(p.start + 5, 3, 0.16);
    }
    if (p.name === "build") {
      bars((c, at, beats) => pad(at, c.slice(1), beats, 0.03, 1100));
      crash(p.start, 0.14);
      steps(p, 0.5, (b, at) => bass(at, chord(b)[0], 0.3, 0.2));
      steps(p, 1, (b, at) => kick(at, 0.46), 0, 6);
      steps(p, 0.25, (b, at) => hat(at, b % 0.5 ? 0.06 : 0.11, false, b % 0.5 ? -0.3 : 0.3));
      steps(p, 1, (b, at) => stab(at + 0.5, chord(b).slice(1), 0.045, 1200 + b * 350), 2);
      // The roll into the drop: quarters, then twice as fast.
      steps(p, 0.5, (b, at) => clap(at, 0.12 + (b - 4) * 0.03), 4, 6);
      steps(p, 0.25, (b, at) => clap(at, 0.18 + (b - 6) * 0.07), 6, 7.75);
      sweep(p.start + 4, 4, 0.26);
    }
    if (p.name === "drop" || p.name === "lift") {
      const up = p.name === "lift";
      crash(p.start, 0.24);
      boom(p.start, 0.4);
      steps(p, 1, (b, at) => kick(at));
      steps(p, 2, (b, at) => clap(at + 1));
      steps(p, 1, (b, at) => hat(at + 0.5, 0.19, true));
      steps(p, 0.25, (b, at) => hat(at, b % 0.5 ? 0.05 : 0.08, false, -0.35));
      // The bass answers the kick rather than sitting on it.
      steps(p, 4, (b, at) => [[0, 0.4, 0], [0.75, 0.2, 0], [1.5, 0.4, 0], [2.25, 0.2, 12], [2.5, 0.4, 0], [3.25, 0.2, 7], [3.5, 0.4, 12]].forEach(([o, l, shift]) => b + o < p.beats && bass(at + o, chord(b)[0] + shift - (chord(b)[0] > 43 ? 12 : 0), l)));
      steps(p, 4, (b, at) => (up ? [0, 0.75, 1.5, 2.5, 3.25] : [0.5, 1.25, 2.5, 3.5]).forEach((o) => b + o < p.beats && stab(at + o, chord(b).slice(1), 0.05, up ? 3600 : 2500)));
      steps(p, 8, (b, at) => TUNES[p.name][(b / 8) % 2].forEach(([o, midi, l]) => b + o < p.beats && lead(at + o, midi, l, 0.085)));
      if (up) steps(p, 0.25, (b, at) => pluck(at, chord(b)[1 + ((b * 4 * 3) % 4)] + 12, 0.045, (b * 4) % 2 ? 0.7 : -0.7));
      [[0, 50, -0.4], [0.5, 47, 0], [1, 45, 0.2], [1.25, 45, 0.3], [1.5, 41, 0.4]].forEach(([o, midi, pan]) => tom(p.start + lastBar + o, midi, pan));
      sweep(p.start + p.beats - 2, 2, 0.16);
    }
    if (p.name === "groove") {
      // Fewer drums and a broken beat; the mallet carries it.
      crash(p.start, 0.12);
      bars((c, at, beats) => pad(at, c.slice(1, 4), beats, 0.022, 800));
      steps(p, 4, (b, at) => [0, 1.75, 2.5].forEach((o) => b + o < p.beats && kick(at + o, 0.52)));
      steps(p, 2, (b, at) => clap(at + 1, 0.28));
      steps(p, 0.25, (b, at) => hat(at + (b % 0.5 ? 0.04 : 0), b % 0.5 ? 0.07 : 0.1, false, b % 1 ? 0.35 : -0.35));
      steps(p, 4, (b, at) => [[0, 0.7, 0], [1, 0.3, 12], [1.75, 0.5, 0], [2.75, 0.3, 7], [3.25, 0.5, 10]].forEach(([o, l, shift]) => b + o < p.beats && bass(at + o, chord(b)[0] + shift - (chord(b)[0] > 43 ? 12 : 0), l, 0.28)));
      steps(p, 0.5, (b, at) => {
        const note = FIGURE[(b * 2) % 16];
        if (note !== null) mallet(at, chord(b)[note] + (Math.floor(b / 8) % 2 ? 24 : 12), 0.15, b % 1 ? 0.4 : -0.3);
      });
      sweep(p.start + p.beats - 2, 2, 0.12);
    }
    if (p.name === "break") {
      // Everything stops but a clock, and each number lands on its own.
      bars((c, at, beats) => pad(at, c.slice(1), beats, 0.03, 600));
      steps(p, 0.5, (b, at) => tock(at, b % 1 === 0));
      steps(p, 2, (b, at) => (boom(at, 0.75), stab(at, chord(b).slice(1).map((m) => m + 12), 0.06, 4200)));
      steps(p, 0.25, (b, at) => clap(at, 0.08 + (b - 4) * 0.09), 4, 5.75);
      sweep(p.start + 2, 4, 0.3);
    }
    if (p.name === "end") {
      const c = chord(0);
      crash(p.start, 0.26);
      boom(p.start, 0.7);
      kick(p.start);
      stab(p.start, c.slice(1), 0.09, 4200);
      pad(p.start, c.slice(1), 5, 0.034, 1100);
      // Four notes to leave with.
      [[0.5, 71], [1, 76], [1.5, 80], [2.5, 83]].forEach(([o, midi], i) => (mallet(p.start + o, midi, 0.24, -0.3 + i * 0.2), mallet(p.start + o, midi + 12, 0.07, 0.3 - i * 0.2)));
    }
  }

  // The picture's own sounds: letters on the beat's eighths, a bright pair of notes for anything that lands.
  for (const s of scenes) {
    if (s.keys) for (let k = 0; k < s.keys.count; k += 2) key(s.start + s.keys.from + k * KEY, k);
    if (!["title", "days", "end"].includes(s.name)) {
      const up = s.part === "lift" ? 2 : 0;
      s.hits.forEach((b, i) => [81, 86].forEach((midi, k) => mallet(s.start + b + k * 0.125, midi + up + (i % 2) * 3 * (1 - k), 0.13, 0.2 + k * 0.3)));
    }
  }

  const room = [reverb(send, [1557, 1617, 1491, 1422, 1277, 1356]), reverb(send, [1580, 1640, 1514, 1445, 1300, 1379])];
  const mixed = [0, 1].map((c) => {
    const out = new Float32Array(n);
    // The bottom twenty hertz are only in the way.
    let low = 0;
    let dull = 0;
    for (let i = 0; i < n; i++) {
      const v = (music[c][i] + room[c][i] * 0.38) * duck[i] + drums[c][i];
      low += 0.0026 * (v - low);
      // And everything over two kilohertz is lifted, so the tune carries on a phone's speaker.
      dull += 0.25 * (v - dull);
      out[i] = Math.tanh((v - low + 0.9 * (v - dull)) * 1.2) * Math.min(1, (n - 1 - i) / (1.2 * RATE));
    }
    return out;
  });
  const peak = mixed.reduce((most, side) => side.reduce((m, v) => Math.max(m, Math.abs(v)), most), 0);
  return wav(mixed, 0.78 / peak);
}
/** A small room: combs side by side, each darker as it rings, then two all-pass filters to blur them. */
function reverb(input, combs) {
  const out = new Float32Array(input.length);
  for (const size of combs) {
    const line = new Float32Array(size);
    let low = 0;
    for (let i = 0, p = 0; i < input.length; i++, p = (p + 1) % size) {
      const heard = line[p];
      low = heard * 0.7 + low * 0.3;
      line[p] = input[i] + low * 0.83;
      out[i] += heard / combs.length;
    }
  }
  for (const size of [556, 225]) {
    const line = new Float32Array(size);
    for (let i = 0, p = 0; i < out.length; i++, p = (p + 1) % size) {
      const held = line[p];
      line[p] = out[i] + held * 0.5;
      out[i] = held - line[p] * 0.5;
    }
  }
  return out;
}

function wav([left, right], gain) {
  const data = Buffer.alloc(44 + left.length * 4);
  data.write("RIFF", 0);
  data.writeUInt32LE(36 + left.length * 4, 4);
  data.write("WAVEfmt ", 8);
  data.writeUInt32LE(16, 16);
  data.writeUInt16LE(1, 20);
  data.writeUInt16LE(2, 22);
  data.writeUInt32LE(RATE, 24);
  data.writeUInt32LE(RATE * 4, 28);
  data.writeUInt16LE(4, 32);
  data.writeUInt16LE(16, 34);
  data.write("data", 36);
  data.writeUInt32LE(left.length * 4, 40);
  for (let i = 0; i < left.length; i++) {
    data.writeInt16LE(Math.round(left[i] * gain * 32767), 44 + i * 4);
    data.writeInt16LE(Math.round(right[i] * gain * 32767), 46 + i * 4);
  }
  return data;
}
