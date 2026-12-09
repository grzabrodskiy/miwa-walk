import type { AudioEngine } from './AudioEngine';

/**
 * Background music, generated as it plays: a slow chord loop with a soft pad and a
 * walking bass, and a plucked melody that wanders the scale, never quite repeating.
 * Two flavours, by who's walking Miwa: a warm, jazzy F major for her, and a sparse,
 * koto-like Japanese scale (miyako-bushi on D) over a drone for him.
 */
export type MusicStyle = 'cozy' | 'koto';

const midi = (n: number) => 440 * Math.pow(2, (n - 69) / 12);

interface Style {
  bpm: number;
  /** Chords (MIDI notes) one per bar, looped; [0] is the bass root. */
  chords: number[][];
  /** Melody notes (MIDI), in order up the scale. */
  scale: number[];
  /** Chance of a melody note on each eighth. */
  density: number;
  pluck: (e: AudioEngine, f: number, at: number) => void;
  pad: (e: AudioEngine, notes: number[], at: number, dur: number) => void;
  bass: (e: AudioEngine, f: number, at: number, beat: number) => void;
}

const STYLES: Record<MusicStyle, Style> = {
  cozy: {
    bpm: 84,
    chords: [
      [41, 57, 60, 64, 69], // Fmaj7
      [38, 57, 60, 65, 69], // Dm7
      [46, 58, 62, 65, 69], // Bbmaj7
      [36, 58, 60, 65, 67], // C7sus
    ],
    scale: [65, 67, 69, 72, 74, 77, 79, 81], // F major pentatonic
    density: 0.42,
    pluck: (e, f, at) => {
      e.tone({ type: 'sine', f0: f, dur: 0.9, gain: 0.11, at, bus: 'music', attack: 0.006 });
      e.tone({ type: 'triangle', f0: f * 2, dur: 0.25, gain: 0.025, at, bus: 'music' });
    },
    pad: (e, notes, at, dur) => {
      for (const n of notes.slice(1))
        e.tone({
          type: 'triangle',
          f0: midi(n),
          dur,
          gain: 0.022,
          at,
          bus: 'music',
          attack: 0.5,
          lp: 1400,
          detune: (Math.random() - 0.5) * 8,
        });
    },
    bass: (e, f, at, beat) => {
      if (beat === 0 || beat === 2)
        e.tone({
          type: 'sine',
          f0: beat === 2 ? f * 1.5 : f,
          dur: 0.6,
          gain: 0.13,
          at,
          bus: 'music',
          attack: 0.02,
        });
    },
  },
  koto: {
    bpm: 72,
    chords: [
      [38, 50, 57],
      [38, 50, 57],
      [43, 50, 55],
      [38, 50, 57],
    ],
    scale: [62, 63, 67, 69, 70, 74, 75, 79], // D miyako-bushi: D Eb G A Bb
    density: 0.3,
    pluck: (e, f, at) => {
      // Koto-ish: a bright twang that dies fast, with a little pitch bend down.
      e.tone({
        type: 'triangle',
        f0: f * 1.012,
        f1: f,
        dur: 1.1,
        gain: 0.1,
        at,
        bus: 'music',
        attack: 0.003,
      });
      e.tone({ type: 'sawtooth', f0: f, dur: 0.18, gain: 0.018, at, bus: 'music', lp: 2400 });
    },
    pad: (e, notes, at, dur) => {
      for (const n of notes.slice(1))
        e.tone({ type: 'sine', f0: midi(n), dur, gain: 0.025, at, bus: 'music', attack: 0.8 });
    },
    bass: (e, f, at, beat) => {
      // A soft drum on the one, every other bar.
      if (beat === 0) {
        e.tone({ type: 'sine', f0: 90, f1: 55, dur: 0.5, gain: 0.12, at, bus: 'music' });
        e.tone({ type: 'sine', f0: f, dur: 1.6, gain: 0.07, at, bus: 'music', attack: 0.1 });
      }
    },
  },
};

export class Music {
  private style: MusicStyle = 'cozy';
  private timer: number | null = null;
  /** Next eighth to schedule: its time (context s) and index. */
  private nextAt = 0;
  private eighth = 0;
  private note = 3; // (index into the scale: where the melody is)
  private quiet = 0; // (rain: thinner, softer melody)

  constructor(private readonly e: AudioEngine) {}

  setStyle(style: MusicStyle): void {
    this.style = style;
  }

  /** 0–1: thins the melody out (rain). */
  setQuiet(q: number): void {
    this.quiet = q;
  }

  start(): void {
    if (this.timer !== null || !this.e.ctx) return;
    this.nextAt = this.e.now + 0.3;
    this.eighth = 0;
    this.timer = window.setInterval(() => this.schedule(), 100);
  }

  stop(): void {
    if (this.timer !== null) window.clearInterval(this.timer);
    this.timer = null;
  }

  /** Schedules everything in the next 0.4 s (timers jitter; the audio clock doesn't). */
  private schedule(): void {
    const e = this.e;
    if (!e.ready) return;
    const now = e.now;
    if (this.nextAt < now - 0.5) this.nextAt = now + 0.05; // (back from a hidden tab)
    while (this.nextAt < now + 0.4) {
      if (e.music && e.sound) this.play(this.eighth, this.nextAt - now);
      this.nextAt += 60 / STYLES[this.style].bpm / 2;
      this.eighth++;
    }
  }

  private play(i: number, at: number): void {
    const s = STYLES[this.style];
    const bar = Math.floor(i / 8) % s.chords.length;
    const chord = s.chords[bar]!;
    const inBar = i % 8;
    const barDur = (60 / s.bpm) * 4;
    if (inBar === 0) s.pad(this.e, chord, at, barDur * 1.05);
    if (inBar % 2 === 0) s.bass(this.e, midi(chord[0]!), at, inBar / 2);
    // Melody: a random walk on the scale, resting more at the end of each phrase.
    const phraseEnd = i % 32 >= 28;
    const p = s.density * (1 - this.quiet * 0.6) * (phraseEnd ? 0.3 : 1) * (inBar % 2 ? 0.7 : 1);
    if (Math.random() < p) {
      const step = [-2, -1, -1, 1, 1, 2, 0][Math.floor(Math.random() * 7)]!;
      this.note = Math.max(0, Math.min(s.scale.length - 1, this.note + step));
      s.pluck(this.e, midi(s.scale[this.note]!), at);
    }
  }
}
