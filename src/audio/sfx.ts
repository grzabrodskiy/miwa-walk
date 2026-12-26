import type { AudioEngine } from './AudioEngine';

/**
 * Sound recipes. Each is a few oscillators and noise bursts; `pan` places it where it
 * happens on screen. Levels are relative (the buses and compressor do the rest).
 */
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

// ------------------------------------------------------------------ steps

/** The owner's footfall: hers a crisp heel, his a soft tabi. */
export function ownerStep(e: AudioEngine, pan: number, samurai: boolean, wet: boolean): void {
  if (samurai) {
    e.noise({ dur: 0.09, gain: 0.3, filter: 'lowpass', freq: 900, freq1: 300, pan });
    e.tone({ f0: 95, f1: 55, dur: 0.07, gain: 0.1, pan });
  } else {
    e.noise({ dur: 0.05, gain: 0.2, filter: 'bandpass', freq: rnd(2200, 2800), q: 2.2, pan });
    e.tone({ f0: rnd(110, 130), f1: 60, dur: 0.07, gain: 0.12, pan });
  }
  if (wet)
    e.noise({ dur: 0.14, gain: 0.03, filter: 'bandpass', freq: 2600, q: 0.8, pan, at: 0.01 });
}

/** A paw landing: the tick of claws on pavement (quiet: four of them per stride). */
export function pawStep(e: AudioEngine, pan: number, wet: boolean): void {
  e.noise({ dur: 0.025, gain: 0.119, filter: 'bandpass', freq: rnd(4200, 5600), q: 4, pan });
  if (wet) e.noise({ dur: 0.07, gain: 0.025, filter: 'bandpass', freq: 3000, q: 0.8, pan });
}

/** A step in snow: a soft, creaky crunch (`k`: a shoe 1, a paw much less). */
export function snowStep(e: AudioEngine, pan: number, k: number): void {
  const f = rnd(0.9, 1.1);
  e.noise({
    dur: 0.11,
    gain: 0.17 * k,
    filter: 'bandpass',
    freq: 1900 * f,
    freq1: 900,
    q: 1.1,
    pan,
  });
  e.noise({ dur: 0.08, gain: 0.1 * k, filter: 'bandpass', freq: 3300 * f, q: 2.4, pan, at: 0.045 });
}

/** Head-first into a drift: pomf. */
export function snowPomf(e: AudioEngine, pan: number): void {
  e.noise({ dur: 0.26, gain: 0.3, filter: 'lowpass', freq: 1300, freq1: 260, pan });
  e.tone({ f0: 130, f1: 60, dur: 0.12, gain: 0.12, pan });
  e.noise({
    dur: 0.4,
    gain: 0.05,
    filter: 'bandpass',
    freq: 3800,
    freq1: 2200,
    q: 0.8,
    pan,
    at: 0.08,
  });
}

// ------------------------------------------------------------------ leash

/** The leash snapping taut: a rope thwap, harder with `k` (0–1). */
export function leashSnap(e: AudioEngine, pan: number, k: number): void {
  e.noise({
    dur: 0.12,
    gain: 0.12 + 0.25 * k,
    filter: 'bandpass',
    freq: 1400,
    freq1: 500,
    q: 1.4,
    pan,
  });
  e.tone({ f0: 180 + 60 * k, f1: 70, dur: 0.12, gain: 0.12 + 0.18 * k, pan });
  collarJingle(e, pan, 0.25 + 0.5 * k, 0.02);
}

/** Pulled out of a strike, she gives in: a quick creak and swish of the lead. */
export function giveIn(e: AudioEngine, pan: number): void {
  e.noise({ dur: 0.16, gain: 0.24, filter: 'bandpass', freq: 700, freq1: 1800, q: 1.2, pan });
  e.tone({ type: 'triangle', f0: 240, f1: 150, dur: 0.1, gain: 0.105, pan, at: 0.02 });
  collarJingle(e, pan, 0.45, 0.06);
}

/** Her collar tag: two little bright pings. */
export function collarJingle(e: AudioEngine, pan: number, k: number, at = 0): void {
  for (let i = 0; i < 2; i++) {
    e.tone({ f0: rnd(4100, 4700), dur: 0.18, gain: 0.04 * k, pan, at: at + i * rnd(0.04, 0.07) });
    e.tone({ f0: rnd(6100, 6600), dur: 0.12, gain: 0.02 * k, pan, at: at + i * 0.05 });
  }
}

/** Held firm as she bolted: a solid thunk, then a little sparkle. */
export function heldFirm(e: AudioEngine, pan: number): void {
  e.tone({ f0: 140, f1: 55, dur: 0.22, gain: 0.32, pan });
  e.noise({ dur: 0.08, gain: 0.18, filter: 'lowpass', freq: 600, pan });
  [1046, 1318, 1568].forEach((f, i) =>
    e.tone({ type: 'triangle', f0: f, dur: 0.35, gain: 0.07, at: 0.12 + i * 0.06 }),
  );
}

// ------------------------------------------------------------------ Miwa's voice

const SHIBA_FORMANTS: [number, number][] = [
  [900, 5],
  [2100, 7],
];

/** A happy little yip ("♪"). */
export function yip(e: AudioEngine, pan: number, at = 0): void {
  e.voice({ f: [700, 1150, 900], dur: 0.13, gain: 0.32, formants: SHIBA_FORMANTS, pan, at });
}

/** A low, unimpressed "boof". */
export function boof(e: AudioEngine, pan: number, at = 0): void {
  e.voice({
    f: [260, 300, 210],
    dur: 0.16,
    gain: 0.4,
    formants: [
      [500, 4],
      [1300, 6],
    ],
    pan,
    at,
    breath: 0.3,
  });
}

/** A sad little whine ("…"). */
export function whine(e: AudioEngine, pan: number): void {
  e.voice({
    f: [1100, 1250, 820],
    dur: 0.6,
    gain: 0.256,
    formants: SHIBA_FORMANTS,
    vib: [7, 25],
    pan,
    attack: 0.06,
  });
}

/** "Hmph": a short snort through the nose. */
export function snort(e: AudioEngine, pan: number): void {
  e.noise({ dur: 0.14, gain: 0.45, filter: 'bandpass', freq: 900, freq1: 500, q: 2, pan });
  e.noise({ dur: 0.1, gain: 0.27, filter: 'bandpass', freq: 800, q: 2, pan, at: 0.16 });
}

/** A grumbly "nope": low, wobbly, unconvinced. */
export function grumble(e: AudioEngine, pan: number): void {
  e.voice({
    f: [330, 380, 290, 340],
    dur: 0.5,
    gain: 0.308,
    formants: [
      [600, 4],
      [1500, 6],
    ],
    vib: [18, 30],
    pan,
    breath: 0.25,
  });
}

/** Sniff-sniff-sniff. */
export function sniff(e: AudioEngine, pan: number, n = 3): void {
  for (let i = 0; i < n; i++)
    e.noise({
      dur: 0.07,
      gain: 0.224,
      filter: 'bandpass',
      freq: rnd(2600, 3400),
      q: 2.5,
      pan,
      at: i * 0.11,
    });
}

/**
 * The shiba scream: a strained, raspy, warbling "AAAAH" in bursts (a short one, a
 * gasp, then the long one), with the voice cracking up now and then. Built from three
 * detuned buzzy voices sharing one jittery pitch, roughened, softly distorted for
 * the rasp, and shaped into an "ah" by formant filters, with plenty of breath.
 */
export function scream(e: AudioEngine, pan: number, seconds: number): void {
  const ctx = e.ctx;
  if (!ctx || !e.sound) return;
  const d = Math.min(seconds, 2.6);
  // Bursts: "AAH!" (gasp) "AAAAAAAH!" for a long scream; one burst for a short one.
  const bursts: [number, number][] =
    d > 1.3
      ? [
          [0, 0.36],
          [0.5, d - 0.5],
        ]
      : [[0, d]];
  for (const [at, len] of bursts) screamBurst(e, ctx, pan, at, len);
  if (bursts.length > 1) gasp(e, pan, 0.38);
  e.duck(d + 0.3, 0.2);
}

function screamBurst(
  e: AudioEngine,
  ctx: AudioContext,
  pan: number,
  at: number,
  len: number,
): void {
  const t = ctx.currentTime + at;
  const end = t + len;
  // The pitch contour: a fast climb, then an unsteady wobble between ~1.0 and 1.35 kHz,
  // with a crack (a sudden jump up) now and then, sagging at the very end.
  const pitch: [number, number][] = [
    [t, rnd(620, 720)],
    [t + 0.07, rnd(1050, 1150)],
  ];
  let k = t + 0.07;
  while (k < end - 0.12) {
    k += rnd(0.045, 0.09);
    const crack = Math.random() < 0.14;
    pitch.push([k, crack ? rnd(1500, 1700) : rnd(1000, 1350)]);
    if (crack) {
      k += rnd(0.06, 0.1);
      pitch.push([k, rnd(1050, 1250)]);
    }
  }
  pitch.push([end, rnd(780, 880)]);

  // Loudness: in hard, a strained swell, out with a little catch.
  const amp = ctx.createGain();
  amp.gain.setValueAtTime(0.0001, t);
  amp.gain.exponentialRampToValueAtTime(1, t + 0.035);
  amp.gain.setValueAtTime(1, Math.max(t + 0.04, end - 0.1));
  amp.gain.exponentialRampToValueAtTime(0.0001, end);

  // Roughness: the voice flutters (amplitude wobble ~45–70 Hz).
  const rough = ctx.createGain();
  rough.gain.value = 0.7;
  const flutter = ctx.createOscillator();
  flutter.frequency.setValueAtTime(rnd(45, 70), t);
  const flutterDepth = ctx.createGain();
  flutterDepth.gain.value = 0.3;
  flutter.connect(flutterDepth).connect(rough.gain);

  // Jitter: random pitch wander (low-passed noise into every voice's frequency).
  const jitterSrc = ctx.createBufferSource();
  jitterSrc.buffer = e.noiseBuffer;
  jitterSrc.loop = true;
  const jitterLp = ctx.createBiquadFilter();
  jitterLp.type = 'lowpass';
  jitterLp.frequency.value = 28;
  const jitter = ctx.createGain();
  jitter.gain.value = 220;
  jitterSrc.connect(jitterLp).connect(jitter);

  const mix = ctx.createGain();
  mix.gain.value = 0.33;
  const voices: OscillatorNode[] = [];
  for (const [type, cents] of [
    ['sawtooth', 0],
    ['sawtooth', 14],
    ['square', -11],
  ] as const) {
    const o = ctx.createOscillator();
    o.type = type;
    o.detune.value = cents;
    o.frequency.setValueAtTime(pitch[0]![1], pitch[0]![0]);
    for (const [pt, f] of pitch.slice(1)) o.frequency.linearRampToValueAtTime(f, pt);
    jitter.connect(o.frequency);
    o.connect(mix);
    voices.push(o);
  }

  // Rasp: soft clipping, then the "ah" vowel (formants), plus breath.
  const shaper = ctx.createWaveShaper();
  shaper.curve = rasp(3.2);
  const vowel = ctx.createGain();
  for (const [freq, q, g] of [
    [1050, 5, 1],
    [1750, 7, 0.75],
    [3000, 9, 0.45],
    [4300, 10, 0.2],
  ] as const) {
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = freq;
    f.Q.value = q;
    const fg = ctx.createGain();
    fg.gain.value = g * 2.2;
    shaper.connect(f).connect(fg).connect(vowel);
  }
  mix.connect(rough).connect(shaper);

  const breathSrc = ctx.createBufferSource();
  breathSrc.buffer = e.noiseBuffer;
  const breathBp = ctx.createBiquadFilter();
  breathBp.type = 'bandpass';
  breathBp.frequency.value = 2600;
  breathBp.Q.value = 0.9;
  const breath = ctx.createGain();
  breath.gain.value = 0.22;
  breathSrc.connect(breathBp).connect(breath).connect(vowel);

  const level = ctx.createGain();
  level.gain.value = 0.13;
  vowel.connect(amp).connect(level);
  if (!e.out(level, pan)) return;
  const stopAt = end + 0.05;
  for (const v of voices) {
    v.start(t);
    v.stop(stopAt);
  }
  flutter.start(t);
  flutter.stop(stopAt);
  jitterSrc.start(t, Math.random() * 3);
  jitterSrc.stop(stopAt);
  breathSrc.start(t, Math.random() * 2, len + 0.1);
}

/** The quick, squeaky in-breath between bursts. */
function gasp(e: AudioEngine, pan: number, at: number): void {
  e.noise({
    attack: 0.03,
    dur: 0.11,
    gain: 0.16,
    filter: 'bandpass',
    freq: 2200,
    freq1: 3400,
    q: 3,
    pan,
    at,
  });
}

/** A soft-clipping curve (tanh): the rasp of a strained voice. */
function rasp(drive: number): Float32Array<ArrayBuffer> {
  const n = 1024;
  const c = new Float32Array(new ArrayBuffer(n * 4));
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    c[i] = Math.tanh(x * drive) / Math.tanh(drive);
  }
  return c;
}

/** The shake-off: a flappy whirr (`flaps` of it), and the tag rattling. */
export function shake(e: AudioEngine, pan: number, flaps = 7): void {
  for (let i = 0; i < flaps; i++)
    e.noise({
      dur: 0.06,
      gain: 0.192,
      filter: 'bandpass',
      freq: rnd(900, 1500),
      q: 1.2,
      pan,
      at: i * 0.07,
    });
  collarJingle(e, pan, 1, 0.05);
  collarJingle(e, pan, 0.8, 0.25);
}

/** A hand smoothed over thick fur: a soft brush, rising a little and gone. */
export function stroke(e: AudioEngine, pan: number): void {
  for (let i = 0; i < 4; i++)
    e.noise({
      dur: 0.16,
      gain: 0.05 * [0.6, 1, 0.8, 0.4][i]!,
      filter: 'bandpass',
      freq: 1500 + i * 220 + rnd(-80, 80),
      q: 0.7,
      pan,
      at: i * 0.11,
    });
}

/** A treat: crunch-crunch, and a warm two-note "yes". */
export function treat(e: AudioEngine, pan: number): void {
  for (let i = 0; i < 3; i++)
    e.noise({
      dur: 0.05,
      gain: 0.16,
      filter: 'bandpass',
      freq: rnd(1800, 2600),
      q: 1.5,
      pan,
      at: 0.08 + i * 0.12,
    });
  e.tone({ type: 'triangle', f0: 784, dur: 0.25, gain: 0.08 });
  e.tone({ type: 'triangle', f0: 1046, dur: 0.35, gain: 0.08, at: 0.1 });
}

/** Out of treats: a soft, empty pat of the pocket. */
export function treatEmpty(e: AudioEngine): void {
  e.noise({ dur: 0.08, gain: 0.15, filter: 'lowpass', freq: 500 });
  e.tone({ type: 'triangle', f0: 330, f1: 250, dur: 0.2, gain: 0.06, at: 0.05 });
}

// ------------------------------------------------------------------ the owner

/** Good girl: a two-note whistle (hers bright, his lower and plainer). */
export function whistle(e: AudioEngine, pan: number, samurai: boolean): void {
  const base = samurai ? 1180 : 1500;
  e.tone({ f0: base, f1: base * 1.32, dur: 0.16, gain: 0.08, pan, vib: [6, 8] });
  e.tone({ f0: base * 1.12, f1: base * 1.5, dur: 0.2, gain: 0.08, pan, at: 0.2, vib: [6, 8] });
}

/** The Shiba police: two sharp blasts on a pea whistle. */
export function policeWhistle(e: AudioEngine, pan: number): void {
  for (const [at, dur] of [
    [0, 0.16],
    [0.24, 0.42],
  ] as const) {
    e.tone({ f0: 2350, f1: 2420, dur, gain: 0.07, pan, at, vib: [34, 90] });
    e.noise({ dur, gain: 0.03, filter: 'bandpass', freq: 2500, q: 5, pan, at });
  }
}

/** Praise: a warm little rising chime. */
export function praise(e: AudioEngine): void {
  [659, 880, 1046].forEach((f, i) =>
    e.tone({ type: 'triangle', f0: f, dur: 0.4, gain: 0.07, at: i * 0.07 }),
  );
}

/** Look what she's found: a sparkle, running up. */
export function find(e: AudioEngine): void {
  [784, 988, 1175, 1568, 1976].forEach((f, i) =>
    e.tone({ type: 'triangle', f0: f, dur: 0.45, gain: 0.055, at: i * 0.06 }),
  );
}

/** A rubber ball between the teeth. */
export function squeak(e: AudioEngine, pan: number): void {
  e.tone({ f0: 1500, f1: 2300, dur: 0.09, gain: 0.07, pan, at: 0.25 });
  e.tone({ f0: 2300, f1: 1500, dur: 0.1, gain: 0.06, pan, at: 0.36 });
}

/** A crusty bite. */
export function crunch(e: AudioEngine, pan: number): void {
  for (let i = 0; i < 3; i++)
    e.noise({
      dur: 0.045,
      gain: 0.26 - i * 0.06,
      filter: 'bandpass',
      freq: rnd(1500, 3200),
      q: 1.6,
      pan,
      at: i * rnd(0.05, 0.09),
    });
}

/** A long noodle going up. */
export function slurp(e: AudioEngine, pan: number): void {
  e.noise({
    attack: 0.12,
    dur: 1.05,
    gain: 0.2,
    filter: 'bandpass',
    freq: 700,
    freq1: 2900,
    q: 5,
    pan,
  });
  e.tone({ f0: 500, f1: 1100, dur: 0.07, gain: 0.08, pan, at: 1.1 });
}

/** One wet lick. */
export function lick(e: AudioEngine, pan: number): void {
  e.noise({ dur: 0.13, gain: 0.16, filter: 'bandpass', freq: 900, freq1: 2000, q: 3, pan });
}

/** Ah-CHOO, dog size. */
export function sneeze(e: AudioEngine, pan: number): void {
  e.noise({ dur: 0.2, gain: 0.5, filter: 'bandpass', freq: 2600, freq1: 900, q: 1.1, pan });
  e.voice({ f: [900, 520], dur: 0.13, gain: 0.22, formants: SHIBA_FORMANTS, pan, breath: 0.6 });
}

/** Aroo: singing along. */
export function howl(e: AudioEngine, pan: number): void {
  e.voice({
    f: [420, 690, 760, 730, 560],
    dur: 0.95,
    gain: 0.26,
    formants: [
      [620, 5],
      [1250, 7],
    ],
    vib: [5.5, 14],
    pan,
    attack: 0.09,
  });
}

/** A big yawn, with the squeak at the end. */
export function yawn(e: AudioEngine, pan: number): void {
  e.voice({
    f: [640, 820, 700, 1150],
    dur: 0.95,
    gain: 0.13,
    formants: SHIBA_FORMANTS,
    pan,
    attack: 0.2,
    breath: 0.7,
  });
}

/** Three very small cats. */
export function mews(e: AudioEngine, pan: number): void {
  for (let i = 0; i < 3; i++) {
    const p = 1.7 + 0.18 * i;
    e.voice({
      f: [760 * p, 980 * p, 820 * p],
      dur: 0.22,
      gain: 0.1,
      formants: [
        [2100, 5],
        [3600, 6],
      ],
      pan,
      at: 0.2 + i * 0.27,
    });
  }
}

/** Out of breath: two heavy breaths. */
export function puff(e: AudioEngine, pan: number): void {
  for (let i = 0; i < 2; i++)
    e.noise({
      attack: 0.08,
      dur: 0.4,
      gain: 0.12,
      filter: 'bandpass',
      freq: 1100,
      freq1: 700,
      q: 0.8,
      pan,
      at: i * 0.55,
    });
}

/** The umbrella opening: a fwump. */
export function umbrella(e: AudioEngine, pan: number): void {
  e.noise({ attack: 0.02, dur: 0.25, gain: 0.25, filter: 'lowpass', freq: 400, freq1: 1500, pan });
}

// ------------------------------------------------------------------ the street

/** A cat: "meow" (a gliding nasal vowel). */
export function meow(e: AudioEngine, pan: number): void {
  const p = rnd(0.9, 1.15);
  e.voice({
    f: [620 * p, 900 * p, 700 * p],
    dur: rnd(0.45, 0.6),
    gain: 0.16,
    formants: [
      [1300, 5],
      [2900, 6],
    ],
    vib: [5, 12],
    pan,
    attack: 0.05,
  });
}

/** A cat bolting: a startled "mrrOW!" as she goes, and a scrabble of claws. */
export function catBolt(e: AudioEngine, pan: number): void {
  const p = rnd(0.95, 1.1);
  e.voice({
    f: [700 * p, 1150 * p, 1300 * p, 760 * p],
    dur: 0.42,
    gain: 0.2,
    formants: [
      [1400, 5],
      [3000, 6],
    ],
    vib: [9, 30],
    pan,
    attack: 0.02,
    breath: 0.2,
  });
  for (let i = 0; i < 5; i++)
    e.noise({
      dur: 0.03,
      gain: 0.07,
      filter: 'bandpass',
      freq: rnd(3500, 5000),
      q: 3,
      pan,
      at: 0.3 + i * 0.05,
    });
}

/** Another dog: a bark (yappy ones high and sharp, big friendly ones deep). */
export function bark(e: AudioEngine, pan: number, yappy: boolean): void {
  const f = yappy ? rnd(650, 780) : rnd(300, 360);
  e.voice({
    f: [f, f * 1.25, f * 0.8],
    dur: yappy ? 0.12 : 0.2,
    gain: 0.3,
    formants: yappy
      ? [
          [1100, 4],
          [2500, 6],
        ]
      : [
          [550, 4],
          [1400, 5],
        ],
    pan,
    attack: 0.01,
    breath: 0.4,
  });
}

/** Joining in with the scream: a rising, wavering howl (another shiba's is higher and rougher). */
export function dogHowl(e: AudioEngine, pan: number, size: number, shiba: boolean): void {
  const f = ((shiba ? 640 : 400) / Math.sqrt(size)) * rnd(0.95, 1.05);
  e.voice({
    f: [f * 0.7, f * 1.25, f * 1.3, f * 1.2, f * 0.75],
    dur: shiba ? 1.1 : 1.4,
    gain: 0.2,
    formants: shiba
      ? SHIBA_FORMANTS
      : [
          [600, 4],
          [1300, 5],
        ],
    vib: [6, shiba ? 40 : 14],
    pan,
    attack: 0.09,
    breath: shiba ? 0.35 : 0.15,
  });
}

/** The start of a howl, twice; and she thinks better of it, twice. */
export function almostHowl(e: AudioEngine, pan: number): void {
  for (const [at, f] of [
    [0.85, 560],
    [1.65, 640],
  ] as const)
    e.voice({
      f: [f * 0.7, f, f * 0.85],
      dur: 0.32,
      gain: 0.15,
      formants: SHIBA_FORMANTS,
      vib: [6, 18],
      pan,
      at,
      attack: 0.05,
      breath: 0.35,
    });
}

/** Birds: a few quick chirps. */
export function chirps(e: AudioEngine, pan: number, n = 3, bus: 'sfx' | 'amb' = 'sfx'): void {
  let t = 0;
  for (let i = 0; i < n; i++) {
    const f = rnd(3200, 4600);
    e.tone({
      f0: f,
      f1: f * rnd(1.2, 1.5),
      dur: rnd(0.05, 0.09),
      gain: bus === 'amb' ? 0.035 : 0.06,
      pan,
      at: t,
      bus,
    });
    t += rnd(0.08, 0.16);
  }
}

/** Birds taking off: a flutter of wings. */
export function flutter(e: AudioEngine, pan: number): void {
  for (let i = 0; i < 9; i++)
    e.noise({
      dur: 0.04,
      gain: 0.1 * (1 - i / 10),
      filter: 'bandpass',
      freq: rnd(700, 1100),
      q: 1.5,
      pan,
      at: i * 0.045,
    });
  chirps(e, pan, 2);
}

/** A shelf coming down: a crack, then everything that was on it. */
export function crash(e: AudioEngine, pan: number): void {
  e.noise({ dur: 0.18, gain: 0.34, filter: 'lowpass', freq: 1800, freq1: 300, pan });
  e.tone({ f0: 150, f1: 60, dur: 0.16, gain: 0.14, pan });
  for (let i = 0; i < 7; i++) {
    const at = 0.08 + i * rnd(0.05, 0.09);
    const f0 = rnd(700, 2600);
    e.tone({ f0, f1: f0 * 0.8, dur: 0.07, gain: 0.05, pan, at });
    e.noise({ dur: 0.04, gain: 0.1, filter: 'bandpass', freq: rnd(1200, 3600), q: 2, pan, at });
  }
}

/** A shop door: the bell over it. */
export function doorBell(e: AudioEngine, pan: number): void {
  for (let i = 0; i < 2; i++) {
    const at = i * 0.13;
    e.tone({ f0: 2093, dur: 0.9, gain: 0.07, pan, at });
    e.tone({ f0: 2093 * 2.76, dur: 0.4, gain: 0.025, pan, at });
    e.tone({ f0: 2093 * 5.4, dur: 0.2, gain: 0.012, pan, at });
  }
}

/**
 * Mochi's bell: small, round and soft, always the same note. The partials of a little
 * brass bell, well under the paws and voices; a harder swing is brighter, not just louder.
 */
export function littleBell(e: AudioEngine, pan: number, hard: number): void {
  const f = 2640 * rnd(0.995, 1.005);
  const g = 0.012 + 0.018 * hard;
  e.tone({ f0: f, dur: 0.32, gain: g, pan });
  e.tone({ f0: f * 1.52, dur: 0.2, gain: g * 0.4, pan });
  e.tone({ f0: f * 2.74, dur: 0.1, gain: g * 0.35 * hard, pan });
}

/** Bought it: a cheerful till "ding". */
export function bought(e: AudioEngine): void {
  e.tone({ type: 'triangle', f0: 1318, dur: 0.5, gain: 0.08 });
  e.tone({ type: 'triangle', f0: 1760, dur: 0.6, gain: 0.07, at: 0.09 });
}

// ------------------------------------------------------------------ the clock

/** Time's getting short: a soft two-note chime. */
export function timeWarn(e: AudioEngine): void {
  e.tone({ f0: 988, dur: 0.6, gain: 0.07 });
  e.tone({ f0: 784, dur: 0.8, gain: 0.07, at: 0.3 });
}

/** Out of time: a gentle falling phrase. */
export function timeUp(e: AudioEngine): void {
  [784, 659, 587, 523].forEach((f, i) =>
    e.tone({ type: 'triangle', f0: f, dur: 0.5, gain: 0.08, at: i * 0.22 }),
  );
}

/** Everything on the list: a happy little fanfare. */
export function fanfare(e: AudioEngine): void {
  [523, 659, 784, 1046, 784, 1046].forEach((f, i) =>
    e.tone({
      type: 'triangle',
      f0: f,
      dur: i === 5 ? 0.9 : 0.25,
      gain: 0.09,
      at: [0, 0.12, 0.24, 0.36, 0.56, 0.68][i],
    }),
  );
  e.duck(1.6, 0.4);
}

/** A soft tick for menu taps. */
export function uiTick(e: AudioEngine): void {
  e.tone({ type: 'triangle', f0: 1400, f1: 1100, dur: 0.05, gain: 0.05 });
}

/** A camera shutter: two soft clicks. */
export function shutter(e: AudioEngine): void {
  e.noise({ dur: 0.03, gain: 0.12, filter: 'highpass', freq: 2600 });
  e.noise({ dur: 0.045, gain: 0.1, filter: 'bandpass', freq: 1700, q: 1.4, at: 0.07 });
}

/** The "!" of a wind-up: a tiny rising blip, so the tell is heard as well as seen. */
export function tellBlip(e: AudioEngine, pan: number): void {
  e.tone({ type: 'triangle', f0: 880, f1: 1320, dur: 0.09, gain: 0.06, pan });
}
