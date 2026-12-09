/**
 * The audio graph and the small toolkit every sound is built from. Everything is
 * synthesized (no audio files): oscillators, filtered noise and envelopes.
 *
 *   sfx ─┐
 *   amb ─┼─► master ─► compressor ─► speakers
 *   music┘
 *
 * Browsers only start audio from a tap or a key, so the context is created (or
 * resumed) on the first one: `unlock()`.
 */
export type Bus = 'sfx' | 'amb' | 'music';

export interface Tone {
  /** Oscillator shape. */
  type?: OscillatorType;
  /** Start and end frequency (Hz): a glide between them over the note. */
  f0: number;
  f1?: number;
  /** Seconds from now. */
  at?: number;
  /** Attack, then an exponential-ish decay to silence (s). */
  attack?: number;
  dur: number;
  gain: number;
  /** Stereo position, -1 (left) … 1 (right). */
  pan?: number;
  bus?: Bus;
  /** Optional low-pass (Hz) to soften it. */
  lp?: number;
  /** Vibrato: rate (Hz) and depth (Hz). */
  vib?: [number, number];
  detune?: number;
}

export interface Noise {
  at?: number;
  attack?: number;
  dur: number;
  gain: number;
  /** Band-pass centre (Hz) and Q; or a high/low-pass. */
  filter: BiquadFilterType;
  freq: number;
  /** Filter sweep to this frequency over the sound. */
  freq1?: number;
  q?: number;
  pan?: number;
  bus?: Bus;
  /** Brown (rumbly) instead of white noise. */
  brown?: boolean;
}

const BUS_GAIN: Record<Bus, number> = { sfx: 0.9, amb: 0.5, music: 0.45 };

export class AudioEngine {
  ctx: AudioContext | null = null;
  private master!: GainNode;
  private readonly buses = new Map<Bus, GainNode>();
  private white!: AudioBuffer;
  private brown!: AudioBuffer;
  private soundOn = true;
  private musicOn = true;
  /** Ducking: music and ambience dip under a big moment (the scream). */
  private duckUntil = 0;
  /** Listeners for "the context just started" (start loops then). */
  readonly onReady: (() => void)[] = [];

  get ready(): boolean {
    return this.ctx !== null && this.ctx.state === 'running';
  }

  get now(): number {
    return this.ctx?.currentTime ?? 0;
  }

  /**
   * Call from a tap or key handler: creates or resumes the context. Safe to call
   * on every input; it does nothing once audio is running.
   *
   * iPhone specifics: the context only starts from a real activation (pointerup /
   * touchend / click, not pointerdown), it can sit "interrupted" after a call or
   * Siri, and Web Audio follows the ring/silent switch unless the page asks for
   * the "playback" audio session.
   */
  unlock(): void {
    if (!this.ctx) {
      const Ctx =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return; // (no Web Audio: a silent game)
      const ctx = new Ctx({ latencyHint: 'interactive' });
      this.ctx = ctx;
      this.build(ctx);
      for (const fn of this.onReady) fn();
    }
    if (this.ctx.state === 'running') return;
    this.claimSession();
    void this.ctx.resume().catch(() => {});
    // A one-sample silent buffer started inside the gesture: older WebKit only
    // unmutes the context once something has actually played from a tap.
    const blip = this.ctx.createBufferSource();
    blip.buffer = this.ctx.createBuffer(1, 1, this.ctx.sampleRate);
    blip.connect(this.ctx.destination);
    blip.start();
  }

  /** Ask iOS for media playback, so the silent switch doesn't mute the game. */
  private claimSession(): void {
    const session = (navigator as unknown as { audioSession?: { type: string } }).audioSession;
    if (session && session.type !== 'playback') {
      try {
        session.type = 'playback';
      } catch {
        // (not supported here: nothing to do)
      }
    }
  }

  /** Pause everything while the tab is hidden; carry on when it's back. */
  suspend(hidden: boolean): void {
    if (!this.ctx) return;
    if (hidden) void this.ctx.suspend().catch(() => {});
    else void this.ctx.resume().catch(() => {});
  }

  setSound(on: boolean): void {
    this.soundOn = on;
    this.applyLevels();
  }

  setMusic(on: boolean): void {
    this.musicOn = on;
    this.applyLevels();
  }

  get sound(): boolean {
    return this.soundOn;
  }

  get music(): boolean {
    return this.musicOn;
  }

  bus(name: Bus): AudioNode {
    return this.buses.get(name)!;
  }

  /** Dip the music and ambience for `seconds` (a big sound plays over them). */
  duck(seconds: number, depth = 0.35): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    if (t + seconds <= this.duckUntil) return;
    this.duckUntil = t + seconds;
    for (const b of ['music', 'amb'] as const) {
      const g = this.buses.get(b)!.gain;
      const full = this.level(b);
      g.cancelScheduledValues(t);
      g.setValueAtTime(g.value, t);
      g.linearRampToValueAtTime(full * depth, t + 0.08);
      g.setValueAtTime(full * depth, t + seconds);
      g.linearRampToValueAtTime(full, t + seconds + 0.6);
    }
  }

  // ------------------------------------------------------------ the toolkit

  tone(o: Tone): void {
    const ctx = this.ctx;
    if (!ctx || !this.soundOnFor(o.bus ?? 'sfx')) return;
    const t = ctx.currentTime + (o.at ?? 0);
    const osc = ctx.createOscillator();
    osc.type = o.type ?? 'sine';
    osc.frequency.setValueAtTime(o.f0, t);
    if (o.f1 !== undefined)
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.f1), t + o.dur);
    if (o.detune) osc.detune.value = o.detune;
    if (o.vib) {
      const lfo = ctx.createOscillator();
      lfo.frequency.value = o.vib[0];
      const depth = ctx.createGain();
      depth.gain.value = o.vib[1];
      lfo.connect(depth).connect(osc.frequency);
      lfo.start(t);
      lfo.stop(t + o.dur + 0.05);
    }
    let node: AudioNode = osc;
    if (o.lp) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = o.lp;
      node = node.connect(f);
    }
    const g = this.envelope(t, o.attack ?? 0.005, o.dur, o.gain);
    node.connect(g);
    this.route(g, o.pan, o.bus ?? 'sfx');
    osc.start(t);
    osc.stop(t + o.dur + 0.05);
  }

  noise(o: Noise): void {
    const ctx = this.ctx;
    if (!ctx || !this.soundOnFor(o.bus ?? 'sfx')) return;
    const t = ctx.currentTime + (o.at ?? 0);
    const src = ctx.createBufferSource();
    src.buffer = o.brown ? this.brown : this.white;
    // (A random spot in the loop, so repeats don't sound identical.)
    const offset = Math.random() * (src.buffer.duration - o.dur - 0.1);
    const f = ctx.createBiquadFilter();
    f.type = o.filter;
    f.frequency.setValueAtTime(o.freq, t);
    if (o.freq1 !== undefined) f.frequency.exponentialRampToValueAtTime(o.freq1, t + o.dur);
    f.Q.value = o.q ?? 1;
    const g = this.envelope(t, o.attack ?? 0.003, o.dur, o.gain);
    src.connect(f).connect(g);
    this.route(g, o.pan, o.bus ?? 'sfx');
    src.start(t, Math.max(0, offset), o.dur + 0.1);
  }

  /**
   * A voice: a buzzy source shaped by formant filters (vowel), with a pitch contour
   * (`f` points spread over the duration) and vibrato. Barks, whines, the scream.
   */
  voice(o: {
    f: number[];
    at?: number;
    dur: number;
    gain: number;
    formants: [number, number][];
    attack?: number;
    vib?: [number, number];
    pan?: number;
    breath?: number;
  }): void {
    const ctx = this.ctx;
    if (!ctx || !this.soundOnFor('sfx')) return;
    const t = ctx.currentTime + (o.at ?? 0);
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    const n = o.f.length;
    osc.frequency.setValueAtTime(o.f[0]!, t);
    for (let i = 1; i < n; i++)
      osc.frequency.exponentialRampToValueAtTime(o.f[i]!, t + (o.dur * i) / (n - 1));
    if (o.vib) {
      const lfo = ctx.createOscillator();
      lfo.frequency.value = o.vib[0];
      const depth = ctx.createGain();
      depth.gain.value = o.vib[1];
      lfo.connect(depth).connect(osc.frequency);
      lfo.start(t);
      lfo.stop(t + o.dur + 0.05);
    }
    const g = this.envelope(t, o.attack ?? 0.02, o.dur, o.gain);
    for (const [freq, q] of o.formants) {
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = freq;
      f.Q.value = q;
      osc.connect(f).connect(g);
    }
    if (o.breath) {
      const src = ctx.createBufferSource();
      src.buffer = this.white;
      const hp = ctx.createBiquadFilter();
      hp.type = 'bandpass';
      hp.frequency.value = o.formants[0]![0];
      hp.Q.value = 1.2;
      const bg = ctx.createGain();
      bg.gain.value = o.breath;
      src.connect(hp).connect(bg).connect(g);
      src.start(t, Math.random() * 2, o.dur + 0.1);
    }
    this.route(g, o.pan, 'sfx');
    osc.start(t);
    osc.stop(t + o.dur + 0.05);
  }

  /** A looping noise bed (rain, the street) whose level is set from outside. */
  loop(brown: boolean, filter: BiquadFilterType, freq: number, bus: Bus, q = 0.7): GainNode | null {
    const ctx = this.ctx;
    if (!ctx) return null;
    const src = ctx.createBufferSource();
    src.buffer = brown ? this.brown : this.white;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = filter;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.value = 0;
    src.connect(f).connect(g).connect(this.bus(bus));
    src.start();
    return g;
  }

  /** Glide a gain to a level (for loops). */
  setLevel(g: GainNode | null, level: number, seconds = 0.4): void {
    if (!g || !this.ctx) return;
    const t = this.ctx.currentTime;
    g.gain.cancelScheduledValues(t);
    g.gain.setValueAtTime(g.gain.value, t);
    g.gain.linearRampToValueAtTime(level, t + seconds);
  }

  // ------------------------------------------------------------ raw access

  /** White noise (for recipes that build their own graph). */
  get noiseBuffer(): AudioBuffer {
    return this.white;
  }

  /** Send a recipe's own graph out on a bus (panned), if sound is on. */
  out(node: AudioNode, pan: number | undefined, bus: Bus = 'sfx'): boolean {
    if (!this.ctx || !this.soundOnFor(bus)) return false;
    this.route(node, pan, bus);
    return true;
  }

  // ------------------------------------------------------------ internals

  private build(ctx: AudioContext): void {
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.knee.value = 10;
    comp.ratio.value = 4;
    comp.attack.value = 0.004;
    comp.release.value = 0.2;
    comp.connect(ctx.destination);
    this.master = ctx.createGain();
    this.master.gain.value = 1.5; // (about -20 dB average in play; the compressor holds the peaks)
    this.master.connect(comp);
    for (const b of ['sfx', 'amb', 'music'] as const) {
      const g = ctx.createGain();
      g.connect(this.master);
      this.buses.set(b, g);
    }
    this.applyLevels();
    this.white = makeNoise(ctx, false);
    this.brown = makeNoise(ctx, true);
  }

  private level(b: Bus): number {
    if (!this.soundOn) return 0;
    if (b === 'music' && !this.musicOn) return 0;
    return BUS_GAIN[b];
  }

  private applyLevels(): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    for (const [b, g] of this.buses) {
      g.gain.cancelScheduledValues(t);
      g.gain.setValueAtTime(g.gain.value, t);
      g.gain.linearRampToValueAtTime(this.level(b), t + 0.25);
    }
  }

  private soundOnFor(b: Bus): boolean {
    return this.level(b) > 0;
  }

  /** Attack to `peak`, then a smooth decay to silence by `dur`. */
  private envelope(t: number, attack: number, dur: number, peak: number): GainNode {
    const g = this.ctx!.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(dur, attack + 0.01));
    return g;
  }

  private route(node: AudioNode, pan: number | undefined, bus: Bus): void {
    const ctx = this.ctx!;
    if (pan && ctx.createStereoPanner) {
      const p = ctx.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, pan));
      node.connect(p).connect(this.bus(bus));
    } else {
      node.connect(this.bus(bus));
    }
  }
}

/** Four seconds of white or brown noise (looped and sliced by every noisy sound). */
function makeNoise(ctx: AudioContext, brown: boolean): AudioBuffer {
  const len = ctx.sampleRate * 4;
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1;
    if (brown) {
      last = (last + 0.02 * w) / 1.02;
      d[i] = last * 3.5;
    } else {
      d[i] = w;
    }
  }
  return buf;
}
