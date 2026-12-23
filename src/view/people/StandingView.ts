import { Container, Graphics } from 'pixi.js';
import { clamp, clamp01, damp, lerp, smoothstep } from '@/core/math';
import { Spring } from '@/core/Spring';
import { drawItem } from '../shopItems';
import type { StandingPerson } from './cast';
import { drawBalloon, drawBroom, drawCane, drawUmbrella } from './props';
import { SpeechBubble } from './SpeechBubble';
import { StandingFigure } from './StandingFigure';

/** A wave: hand up, a few sweeps, down again (s). */
const WAVE_S = 2;
const WAVE_RISE_S = 0.35;
/** How far off (m) they turn their heads to watch her. */
const WATCH_M = 3.6;

/**
 * Somebody standing outside a shop, facing the street: they glance about, follow Miwa
 * with their eyes as she passes, and wave.
 */
export class StandingView {
  readonly root = new Container();
  readonly bubble = new SpeechBubble();
  private readonly body = new Container();
  private readonly figure: StandingFigure;
  private readonly back = new Graphics();
  private readonly props = new Graphics();
  private time: number;
  private look = 0;
  private glance = 0;
  private glanceLeft = 0;
  private blinkClock = 1;
  private waveT = -1;
  private waves = 0;
  private umbrella = 0;
  /** Where the bubble's tail points (px up): over their head, or their open umbrella. */
  private readonly headTop: number;
  private readonly hop = new Spring(0, 320, 15);
  private readonly start = new Spring(0, 160, 13);
  private readonly sway = new Spring(0, 14, 1.6);

  constructor(
    readonly person: StandingPerson,
    private readonly seed: number,
  ) {
    this.time = person.x * 1.7;
    this.figure = new StandingFigure(person.look);
    const { size } = person.look;
    const shadow = new Graphics()
      .ellipse(0, 1, 50 * size, 8 * size)
      .fill({ color: 0x000000, alpha: 0.17 });
    this.body.scale.set(size);
    this.body.addChild(this.back, this.figure.root, this.props);
    this.root.addChild(shadow, this.body, this.bubble.root);
    this.headTop = (person.look.hat === 'baker' ? 470 : 446) * size + (size < 0.8 ? 22 : 0);
  }

  private get child(): boolean {
    return this.person.role === 'girl' || this.person.role === 'boy';
  }

  wave(): void {
    if (this.waveT >= 0 || this.umbrella > 0.3) return;
    this.waveT = 0;
    this.waves = 0;
  }

  /** A fright (the shiba scream): shoulders up, and children jump for joy. */
  startle(): void {
    this.start.impulse(9);
    this.hop.impulse(this.child ? 420 : 130);
  }

  /** `toMiwa`: metres from here to her (+ = to the right), or null when she's out of sight. */
  update(toMiwa: number | null, raining: boolean, bubbleScale: number, dt: number): void {
    this.time += dt;
    const { look, side, kind } = this.person;
    // Eyes: on Miwa when she's near, else a slow glance up or down the street.
    this.glanceLeft -= dt;
    if (this.glanceLeft <= 0) {
      this.glanceLeft = 2 + 2.5 * fract(Math.sin(this.time * 12.9898) * 43758.5);
      this.glance = 0.5 * (fract(Math.sin(this.time * 78.233) * 9631.7) - 0.5);
    }
    const near = toMiwa !== null && Math.abs(toMiwa) < WATCH_M;
    const want = near ? clamp(toMiwa / 1.6, -1, 1) * 0.36 : this.glance;
    this.look = damp(this.look, want, near ? 6 : 2.5, dt);
    this.blinkClock -= dt;
    if (this.blinkClock < -0.12)
      this.blinkClock = 2 + 3 * fract(Math.sin(this.time * 39.425) * 24634.6);

    this.umbrella = damp(this.umbrella, raining ? 1 : 0, 4, dt);
    const u = smoothstep(clamp01(this.umbrella * 1.04 - 0.02));

    // The wave.
    let up = 0;
    if (this.waveT >= 0) {
      this.waveT += dt;
      up =
        smoothstep(clamp01(this.waveT / WAVE_RISE_S)) *
        smoothstep(clamp01((WAVE_S - this.waveT) / WAVE_RISE_S));
      if (this.child && this.waveT > 0.3 + this.waves * 0.42 && this.waves < 3) {
        this.waves++;
        this.hop.impulse(330); // (jumping up and down)
      }
      if (this.waveT >= WAVE_S) this.waveT = -1;
    }
    const sweep = Math.sin(this.waveT * 11) * 13;

    // The other hand: their stick, their wares, the balloon; an umbrella in the rain.
    const held = look.held;
    const os = -side as -1 | 1;
    const rest =
      held === 'cane'
        ? { x: os * 45, y: -188 }
        : held === 'broom'
          ? { x: os * 46, y: -262 }
          : held === 'balloon'
            ? { x: os * 46, y: -238 }
            : { x: os * 30, y: -240 };
    const hand = { x: lerp(rest.x, os * 45, u), y: lerp(rest.y, -290, u) };
    const breathe = Math.sin(this.time * 1.7) * 0.8;
    const shrug = clamp01(this.start.update(0, dt));
    this.figure.draw({
      view: 'front',
      phase: 0,
      walk: 0,
      turn: this.look * 0.4,
      look: this.look * 0.6,
      nod: near ? 0.35 * (1 - Math.min(1, Math.abs(toMiwa) / WATCH_M)) : 0,
      reach: { side, x: side * 74 + sweep, y: -398 + Math.abs(sweep) * 0.3, amount: up },
      openHand: up > 0.25,
      elbowFlat: true,
      leashSide: side,
      blink: this.blinkClock < 0,
      shrug: shrug + breathe * 0.02,
      reachOther: { side: os, x: hand.x, y: hand.y, amount: held ? 1 : u },
    });

    const h = this.figure.otherHand;
    const g = this.props.clear();
    const b = this.back.clear();
    const away = 1 - u; // (whatever they had is put by while the umbrella's up)
    this.sway.impulse(Math.sin(this.time * 0.9) * 14 * dt + this.hop.velocity * 0.002 * dt);
    if (held === 'balloon')
      drawBalloon(
        b,
        h.x,
        h.y + 8,
        os * 30 + clamp(this.sway.update(0, dt), -14, 14),
        0x5fa39c,
        away,
      );
    else if (held === 'cane' && u < 0.5) drawCane(g, h.x, h.y + 4, os * 52);
    else if (held === 'broom' && u < 0.5) drawBroom(b, h.x, h.y + 8, os);
    else if (held === 'item' && away > 0.05)
      drawItem(g, kind, h.x, h.y + 14, 0.82 * away, 0, this.seed);
    if (u > 0.02) drawUmbrella(b, h.x, h.y + 6, { x: os * 16, y: -522 }, look.umbrella, u);

    const hop = Math.max(0, this.hop.update(0, dt));
    this.body.y = -hop;
    this.bubble.root.y = -lerp(this.headTop, 542 * look.size, u);
    this.bubble.update(bubbleScale, dt);
  }
}

const fract = (v: number) => v - Math.floor(v);
