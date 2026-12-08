import { Graphics } from 'pixi.js';
import { PALETTE, shade } from './palette';

const POINTS = 18;
const ITERATIONS = 14;
const GRAVITY = 2400; // px/s^2
const DAMPING = 0.985;
const GROUND_FRICTION = 0.55; // fraction of horizontal velocity kept by points lying on the ground
/** How fast (1/s) a taut leash snaps onto the straight line. */
const TAUT_PULL = 30;
const ROPE_RADIUS = 3; // keeps the rope resting *on* the pavement, not inside it

export interface LeashEnds {
  /** Hand position. */
  ax: number;
  ay: number;
  /** Collar position. */
  bx: number;
  by: number;
  /** Ground height under the owner and under the shiba (the rope can't go below it). */
  floorA: number;
  floorB: number;
}

/**
 * Visual leash: a Verlet rope pinned to the hand and collar. Cosmetic only;
 * gameplay tension comes from the sim's constraint. It sags, swings, piles on
 * the pavement, straightens exactly when the sim leash is taut, and twangs on
 * a snap.
 */
export class LeashView {
  readonly graphics = new Graphics();
  private readonly x = new Float32Array(POINTS);
  private readonly y = new Float32Array(POINTS);
  private readonly px = new Float32Array(POINTS);
  private readonly py = new Float32Array(POINTS);
  private initialized = false;
  private time = 0;
  private hum = 0;

  /** Snap: kicks the rope's interior sideways so it visibly vibrates and settles. */
  twang(intensity: number): void {
    const amp = 10 + 26 * intensity;
    for (let i = 1; i < POINTS - 1; i++) {
      const t = i / (POINTS - 1);
      this.py[i] = this.py[i]! + Math.sin(Math.PI * t) * amp;
    }
  }

  /**
   * @param taut 0..1, how taut the gameplay leash is: a taut rope is pulled onto
   *   the hand-collar line (twangs still ring briefly on top of it).
   */
  update(e: LeashEnds, lengthPx: number, tension: number, dt: number, taut = 0): void {
    const n = POINTS;
    this.time += dt;
    if (!this.initialized) {
      for (let i = 0; i < n; i++) {
        const t = i / (n - 1);
        this.x[i] = this.px[i] = e.ax + (e.bx - e.ax) * t;
        this.y[i] = this.py[i] = e.ay + (e.by - e.ay) * t;
      }
      this.initialized = true;
    }

    const h = Math.min(dt, 1 / 30);
    for (let i = 1; i < n - 1; i++) {
      const vx = (this.x[i]! - this.px[i]!) * DAMPING;
      const vy = (this.y[i]! - this.py[i]!) * DAMPING;
      this.px[i] = this.x[i]!;
      this.py[i] = this.y[i]!;
      this.x[i] = this.x[i]! + vx;
      this.y[i] = this.y[i]! + vy + GRAVITY * h * h;
    }
    this.x[0] = e.ax;
    this.y[0] = e.ay;
    this.x[n - 1] = e.bx;
    this.y[n - 1] = e.by;

    const seg = lengthPx / (n - 1);
    for (let k = 0; k < ITERATIONS; k++) {
      for (let i = 0; i < n - 1; i++) {
        const dx = this.x[i + 1]! - this.x[i]!;
        const dy = this.y[i + 1]! - this.y[i]!;
        const d = Math.hypot(dx, dy);
        if (d <= seg || d === 0) continue; // a rope resists stretching, never compression
        const diff = (d - seg) / d;
        const aPinned = i === 0;
        const bPinned = i + 1 === n - 1;
        const wa = aPinned ? 0 : bPinned ? 1 : 0.5;
        const wb = bPinned ? 0 : aPinned ? 1 : 0.5;
        this.x[i] = this.x[i]! + dx * diff * wa;
        this.y[i] = this.y[i]! + dy * diff * wa;
        this.x[i + 1] = this.x[i + 1]! - dx * diff * wb;
        this.y[i + 1] = this.y[i + 1]! - dy * diff * wb;
      }
      this.collideGround(e);
    }

    // Taut: interior points converge on the straight line (stiffness a few
    // iterations of a Verlet chain can't reach against gravity).
    if (taut > 0) {
      const k = taut * (1 - Math.exp(-TAUT_PULL * dt));
      for (let i = 1; i < n - 1; i++) {
        const t = i / (n - 1);
        const sx = e.ax + (e.bx - e.ax) * t;
        const sy = e.ay + (e.by - e.ay) * t;
        this.x[i] = this.x[i]! + (sx - this.x[i]!) * k;
        this.y[i] = this.y[i]! + (sy - this.y[i]!) * k;
      }
    }

    this.draw(tension, dt);
  }

  private collideGround(e: LeashEnds): void {
    const n = POINTS;
    for (let i = 1; i < n - 1; i++) {
      const t = i / (n - 1);
      const floor = e.floorA + (e.floorB - e.floorA) * t - ROPE_RADIUS;
      if (this.y[i]! > floor) {
        this.y[i] = floor;
        this.py[i] = floor; // no bounce
        this.px[i] = this.x[i]! - (this.x[i]! - this.px[i]!) * GROUND_FRICTION;
      }
    }
  }

  private draw(tension: number, dt: number): void {
    const n = POINTS;
    // A taut leash hums: a small vibration perpendicular to the rope, eased in.
    const targetHum = tension > 0.5 ? (tension - 0.5) * 3 : 0;
    this.hum += (targetHum - this.hum) * Math.min(1, dt * 12);

    const g = this.graphics.clear();
    for (const [width, color] of [
      [7, shade(PALETTE.leash, 0.45)],
      [4, PALETTE.leash],
    ] as const) {
      g.moveTo(this.x[0]!, this.y[0]!);
      for (let i = 1; i < n - 1; i++) {
        const t = i / (n - 1);
        const jitter = Math.sin(Math.PI * t) * Math.sin(this.time * 90 + i) * this.hum;
        const mx = (this.x[i]! + this.x[i + 1]!) / 2;
        const my = (this.y[i]! + this.y[i + 1]!) / 2 + jitter;
        g.quadraticCurveTo(this.x[i]!, this.y[i]! + jitter, mx, my);
      }
      g.lineTo(this.x[n - 1]!, this.y[n - 1]!);
      g.stroke({ width, color, cap: 'round', join: 'round' });
    }
  }
}
