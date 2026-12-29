// The promo film's sound, made from numbers alone: no samples, no licence, and the same every run.
//
// A warm chord changes with each scene, a mallet plays over it on a steady beat, keys tap while the capture is
// typed, and two notes rise when something lands. `soundtrack(scenes)` answers a 16-bit stereo WAV as long as the film.
const RATE = 48000;
/** The beat, in seconds. Chords move to the beat nearest a scene's start, so the pulse never limps to meet a cut. */
const BEAT = 0.4;
const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);

// In D: a bass note, then the notes held and played over it.
const CHORDS = {
  D: [38, 57, 62, 64, 66, 69],
  Bm: [35, 57, 59, 62, 66, 69],
  G: [31, 55, 59, 62, 66, 69],
  Em: [28, 55, 59, 62, 64, 67],
  A: [33, 57, 59, 62, 64, 69],
};
const PATHS = {
  10: ["D", "G", "D", "Bm", "G", "D", "Em", "G", "A", "D"],
  13: ["D", "G", "D", "Bm", "G", "D", "Bm", "G", "Em", "D", "G", "A", "D"],
};
/** Which of the chord's notes the mallet plays on each beat; null rests. Eight beats, then again. */
const PATTERN = [1, 3, 5, null, 4, 2, 3, null];

export function soundtrack(scenes) {
  const length = scenes.reduce((n, s) => n + s.for, 0);
  const n = Math.round(length * RATE);
  const dry = [new Float32Array(n), new Float32Array(n)];
  const send = new Float32Array(n);

  let seed = 7;
  const noise = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;

  /** Adds a voice: `wave(t)` for `lasts` seconds from `at`, at `gain`, placed from -1 (left) to 1 (right), `wet` of it to the room. */
  const play = (at, lasts, gain, pan, wet, wave) => {
    const from = Math.max(0, Math.round(at * RATE));
    const to = Math.min(n, from + Math.round(lasts * RATE));
    const left = Math.cos(((pan + 1) * Math.PI) / 4) * gain;
    const right = Math.sin(((pan + 1) * Math.PI) / 4) * gain;
    for (let i = from; i < to; i++) {
      const v = wave((i - from) / RATE);
      dry[0][i] += v * left;
      dry[1][i] += v * right;
      send[i] += v * gain * wet;
    }
  };
  const turn = 2 * Math.PI;
  const mallet = (at, midi, gain, pan) => {
    const f = hz(midi);
    play(at, 1.8, gain, pan, 0.5, (t) => {
      const strike = Math.min(1, t / 0.004);
      return strike * (Math.sin(turn * f * t) * Math.exp(-t * 3.4) + 0.22 * Math.sin(turn * f * 4 * t) * Math.exp(-t * 13) + 0.05 * Math.sin(turn * f * 9.2 * t) * Math.exp(-t * 34));
    });
  };
  // One chord leaves as the next arrives, over the same second and at equal power, so the level holds through the change.
  const hold = (at, lasts, midi, gain, pan, wet) => {
    const f = hz(midi);
    const change = 1;
    play(at, lasts + change, gain, pan, wet, (t) => {
      const shape = Math.sin((Math.PI / 2) * Math.min(1, t / change, (lasts + change - t) / change));
      const drift = Math.sin(turn * f * 1.0018 * t) + Math.sin(turn * f * 0.9982 * t + 1);
      return shape * (0.5 * drift + 0.12 * Math.sin(turn * f * 2 * t) + 0.04 * Math.sin(turn * f * 3 * t));
    });
  };
  const tap = (at, gain, pan) => {
    let low = 0;
    play(at, 0.03, gain, pan, 0.12, (t) => {
      low += 0.35 * (noise() - low);
      return low * Math.min(1, t / 0.001) * Math.exp(-t * 190);
    });
  };

  const path = PATHS[scenes.length] ?? scenes.map((_, i) => ["D", "G"][i % 2]);
  const starts = [];
  scenes.reduce((at, s, i) => ((starts[i] = at), at + s.for), 0);
  const beats = starts.map((s) => Math.round(s / BEAT));
  const last = scenes.length - 1;

  scenes.forEach((scene, i) => {
    const chord = CHORDS[path[i]];
    const at = beats[i] * BEAT;
    const until = i === last ? length - 1.2 : beats[i + 1] * BEAT;
    hold(at, until - at, chord[0] + 12, 0.045, 0, 0);
    hold(at, until - at, chord[0], 0.03, 0, 0);
    chord.slice(1, 5).forEach((note, k) => hold(at, until - at, note, 0.018, [-0.6, 0.5, -0.25, 0.7][k], 0.35));

    if (i === last) {
      // The film comes to rest: one slow broken chord, and nothing after it.
      [62, 66, 69, 74].forEach((note, k) => mallet(at + k * BEAT * 0.5, note, 0.19 - k * 0.015, -0.3 + k * 0.2));
    } else {
      for (let b = beats[i]; b < beats[i + 1]; b++) {
        const step = PATTERN[b % PATTERN.length];
        if (step === null || (i === 0 && b < 2)) continue;
        mallet(b * BEAT, chord[step] + (b % 16 >= 8 && step === 5 ? 12 : 0), b % 4 === 0 ? 0.17 : 0.13, b % 2 ? 0.35 : -0.35);
      }
    }

    const pictures = scene.pictures ?? [];
    if (pictures.length > 3) pictures.slice(1).filter((p) => !p.quiet).forEach((p, k) => tap(starts[i] + p.at, 0.07 + 0.02 * noise(), -0.1 + 0.2 * noise() * (k % 2)));
    else pictures.slice(1).forEach((p) => [74, 81].forEach((note, k) => mallet(starts[i] + p.at + 0.12 + k * 0.13, note, 0.12, 0.1 + k * 0.2)));
  });

  const room = [reverb(send, [1557, 1617, 1491, 1422, 1277, 1356]), reverb(send, [1580, 1640, 1514, 1445, 1300, 1379])];
  const mix = dry.map((side, c) => side.map((v, i) => (v + room[c][i] * 0.5) * Math.min(1, i / (0.05 * RATE)) * Math.min(1, (n - 1 - i) / (0.9 * RATE))));
  const peak = mix.reduce((most, side) => side.reduce((m, v) => Math.max(m, Math.abs(v)), most), 0);
  return wav(mix, 0.7 / peak);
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
