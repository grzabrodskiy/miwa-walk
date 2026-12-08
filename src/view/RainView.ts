import { Container, Graphics, Sprite } from 'pixi.js';
import { hash2 } from '@/core/Rng';
import { clamp01, damp, smoothstep } from '@/core/math';
import { awningAt, FACADE_CHUNK_M } from '@/sim/street';
import { PX_PER_M, CURB_Y, GROUND_Y, ROAD_Y } from './projection';
import { AWNING_LIP_Y, AWNING_TOP_Y } from './streetGraybox';
import { verticalGradient } from './textures';

/**
 * Rain, purely presentational: it reads the sim's weather intensity and the
 * shared street layout (so drops stop on exactly the awnings Miwa shelters under).
 *
 * - Two depths of slanted streaks, world-anchored (they drift with the camera).
 * - Streaks over an awning end on it with a tiny splash; its lip drips.
 * - Crown splashes on the open sidewalk, rings in puddles.
 * - Overcast sky and a cool tint; the street darkens and puddles appear as it
 *   gets wet, and dries slowly after the shower.
 */

interface Drop {
  /** World x (m) and screen-space y (px, in world-container coordinates). */
  x: number;
  y: number;
  speed: number;
  len: number;
  near: boolean;
}

interface Splash {
  x: number;
  y: number;
  age: number;
  life: number;
  size: number;
  kind: 'crown' | 'ring' | 'tick';
}

interface Drip {
  x: number;
  y: number;
  vy: number;
}

export interface RainFrame {
  /** 0..1 shower intensity from the sim. */
  intensity: number;
  anchorX: number;
  cameraPx: number;
  viewW: number;
  /** Top of the visible area in world-container y (negative when the view is taller than 1080). */
  viewTop: number;
  seed: number;
  dt: number;
  /** The owner's open umbrella (screen x, world-container y), or null. */
  umbrella: { x0: number; x1: number; y: number } | null;
}

const MAX_DROPS = 340;
/** Wind slant: horizontal px per vertical px. */
const SLANT = 0.16;
const DROP_COLOR = 0xdfe9f2;
const PUDDLE_COLOR = 0x6f8596;

export class RainView {
  /** Sky overlay (behind the street). */
  readonly sky: Sprite;
  /** Over the street, under the actors: wet ground and puddles. */
  readonly ground = new Graphics();
  /** Over the actors: streaks, splashes, tint. */
  readonly front = new Container();

  private readonly streaks = new Graphics();
  private readonly splashG = new Graphics();
  private readonly tint = new Graphics();
  private readonly drops: Drop[] = [];
  private readonly splashes: Splash[] = [];
  private readonly drips: Drip[] = [];
  /** Street wetness lags the rain: soaks in fast, dries slowly. */
  private wet = 0;
  private time = 0;
  private seedCounter = 1;
  private readonly spray: { x: number; y: number; vx: number; vy: number; age: number }[] = [];

  constructor() {
    this.sky = new Sprite(
      verticalGradient([
        [0, '#5d6d7e'],
        [1, '#a9b3bb'],
      ]),
    );
    this.sky.alpha = 0;
    this.front.addChild(this.tint, this.streaks, this.splashG);
  }

  resize(width: number, height: number): void {
    this.sky.width = width;
    this.sky.height = height;
  }

  /** Cheap deterministic-enough noise for presentation (not sim state). */
  private rand(): number {
    this.seedCounter = (this.seedCounter * 1664525 + 1013904223) >>> 0;
    return this.seedCounter / 4294967296;
  }

  update(f: RainFrame): void {
    const { intensity: k, dt } = f;
    this.time += dt;
    this.wet = damp(this.wet, k, k > this.wet ? 0.5 : 0.06, dt);
    this.sky.alpha = 0.85 * k;
    const toScreen = (xm: number) => f.anchorX + xm * PX_PER_M - f.cameraPx;
    const toWorld = (sx: number) => (sx - f.anchorX + f.cameraPx) / PX_PER_M;

    this.drawGround(f, toScreen);

    // Tint: cool and dim, strongest at the top where the cloud is.
    this.tint.clear();
    if (k > 0.01) {
      this.tint
        .rect(0, f.viewTop, f.viewW, 1080 - f.viewTop)
        .fill({ color: 0x2c3a4c, alpha: 0.16 * k });
    }

    // ---- Streaks. Count follows intensity; drops are world-anchored in x.
    const want = Math.round(MAX_DROPS * k);
    while (this.drops.length < want) this.drops.push(this.spawnDrop(f, toWorld, true));
    if (this.drops.length > want) this.drops.length = want;

    this.streaks.clear();
    for (let i = 0; i < this.drops.length; i++) {
      const d = this.drops[i]!;
      const fall = d.speed * dt;
      d.y += fall;
      d.x += (fall * SLANT) / PX_PER_M;
      const sx = toScreen(d.x);
      // Off the sides (camera moved on): recycle on the other side of the view.
      if (sx < -80 || sx > f.viewW + 80) {
        this.drops[i] = this.spawnDrop(f, toWorld, false);
        continue;
      }
      const u = f.umbrella;
      const floor = u && sx > u.x0 && sx < u.x1 && d.y < u.y + 4 ? u.y : this.floorFor(f.seed, d);
      if (d.y >= floor) {
        this.land(d, floor, f.seed);
        this.drops[i] = this.spawnDrop(f, toWorld, false);
        continue;
      }
      const top = Math.max(d.y - d.len, f.viewTop);
      const len = d.y - top;
      this.streaks
        .moveTo(sx - len * SLANT, top)
        .lineTo(sx, d.y)
        .stroke({
          width: d.near ? 2.6 : 1.5,
          color: DROP_COLOR,
          alpha: (d.near ? 0.5 : 0.32) * Math.min(1, k * 1.6),
          cap: 'round',
        });
    }

    // ---- Awning lips drip.
    this.updateDrips(f, toScreen, toWorld, k);

    // ---- Splashes.
    this.splashG.clear();
    for (let i = this.splashes.length - 1; i >= 0; i--) {
      const s = this.splashes[i]!;
      s.age += dt;
      if (s.age >= s.life) {
        this.splashes.splice(i, 1);
        continue;
      }
      this.drawSplash(s, toScreen(s.x), s.age / s.life);
    }
    this.updateSpray(dt, toScreen);
  }

  private spawnDrop(f: RainFrame, toWorld: (sx: number) => number, anywhere: boolean): Drop {
    const near = this.rand() < 0.22;
    const y = anywhere
      ? f.viewTop + this.rand() * (ROAD_Y - f.viewTop)
      : f.viewTop - this.rand() * 200;
    return {
      x: toWorld(-60 + this.rand() * (f.viewW + 120)),
      y,
      speed: (near ? 2300 : 1700) + this.rand() * 300,
      len: near ? 70 + this.rand() * 30 : 38 + this.rand() * 22,
      near,
    };
  }

  /** Where this drop stops: an awning's top, or the street (spread over its depth). */
  private floorFor(seed: number, d: Drop): number {
    const a = awningAt(seed, Math.floor(d.x / FACADE_CHUNK_M));
    if (a && d.x > a.x0 && d.x < a.x1) return AWNING_TOP_Y;
    // Each drop has its own landing depth on the sidewalk / road (stable per drop).
    const h = ((d.len * 7919) % 1000) / 1000;
    return GROUND_Y + 14 + h * (ROAD_Y + 50 - GROUND_Y);
  }

  private land(d: Drop, floor: number, seed: number): void {
    if (this.splashes.length > 90) return;
    if (floor < GROUND_Y) {
      if (this.rand() < 0.4)
        this.splashes.push({ x: d.x, y: floor, age: 0, life: 0.12, size: 5, kind: 'tick' });
      return;
    }
    if (this.rand() > 0.55) return;
    const inPuddle = this.puddleAt(seed, d.x, floor);
    this.splashes.push({
      x: d.x,
      y: floor,
      age: 0,
      life: inPuddle ? 0.45 : 0.2,
      size: (d.near ? 1.3 : 1) * (inPuddle ? 16 : 9),
      kind: inPuddle && this.wet > 0.3 ? 'ring' : 'crown',
    });
  }

  private drawSplash(s: Splash, sx: number, t: number): void {
    const g = this.splashG;
    const a = 1 - t;
    if (s.kind === 'ring') {
      const r = s.size * (0.3 + t);
      g.ellipse(sx, s.y, r, r * 0.28).stroke({ width: 1.6, color: DROP_COLOR, alpha: 0.55 * a });
    } else if (s.kind === 'crown') {
      // Two little arcs flicking up and out, plus a couple of beads.
      const r = s.size * (0.4 + 0.8 * t);
      const lift = s.size * 0.9 * Math.sin(t * Math.PI);
      g.moveTo(sx - 2, s.y)
        .quadraticCurveTo(sx - r * 0.6, s.y - lift, sx - r, s.y - lift * 0.4)
        .moveTo(sx + 2, s.y)
        .quadraticCurveTo(sx + r * 0.6, s.y - lift, sx + r, s.y - lift * 0.4)
        .stroke({ width: 1.6, color: DROP_COLOR, alpha: 0.6 * a, cap: 'round' });
      g.circle(sx - r * 0.7, s.y - lift * 1.3, 1.4)
        .circle(sx + r * 0.8, s.y - lift * 1.1, 1.2)
        .fill({ color: DROP_COLOR, alpha: 0.6 * a });
    } else {
      g.moveTo(sx - s.size, s.y - 2)
        .lineTo(sx + s.size, s.y - 2)
        .stroke({ width: 1.4, color: DROP_COLOR, alpha: 0.5 * a });
    }
  }

  /** Water gathers along each awning lip and falls in fat drops. */
  private updateDrips(
    f: RainFrame,
    toScreen: (xm: number) => number,
    toWorld: (sx: number) => number,
    k: number,
  ): void {
    if (k > 0.2 && this.rand() < k * 0.9 * f.dt * 30) {
      const x = toWorld(this.rand() * f.viewW);
      const a = awningAt(f.seed, Math.floor(x / FACADE_CHUNK_M));
      if (a && x > a.x0 + 0.05 && x < a.x1 - 0.05) this.drips.push({ x, y: AWNING_LIP_Y, vy: 0 });
    }
    const u = f.umbrella;
    if (u && k > 0.2 && this.rand() < k * f.dt * 7) {
      const side = this.rand() < 0.5 ? u.x0 + 3 : u.x1 - 3;
      this.drips.push({ x: toWorld(side), y: u.y + 20, vy: 60 });
    }
    for (let i = this.drips.length - 1; i >= 0; i--) {
      const d = this.drips[i]!;
      d.vy += 2600 * f.dt;
      d.y += d.vy * f.dt;
      const sx = toScreen(d.x);
      if (d.y >= GROUND_Y + 22) {
        this.splashes.push({
          x: d.x,
          y: GROUND_Y + 22,
          age: 0,
          life: 0.22,
          size: 8,
          kind: 'crown',
        });
        this.drips.splice(i, 1);
        continue;
      }
      const stretch = Math.min(14, 3 + d.vy * 0.012);
      this.streaks
        .ellipse(sx, d.y - stretch / 2, 2.2, stretch / 2 + 2)
        .fill({ color: DROP_COLOR, alpha: 0.75 });
    }
  }

  private coveredAt(seed: number, xm: number, wm: number): boolean {
    const a = awningAt(seed, Math.floor(xm / FACADE_CHUNK_M));
    return a !== null && xm + wm / 2 > a.x0 && xm - wm / 2 < a.x1;
  }

  /** A wet dog shaking off: a burst of droplets from her coat (world m, world-container y). */
  shakeSpray(xm: number, y: number): void {
    for (let i = 0; i < 26; i++) {
      const a = -Math.PI * (0.05 + 0.9 * this.rand());
      const v = 220 + 260 * this.rand();
      this.spray.push({
        x: xm + (this.rand() - 0.5) * 0.5,
        y: y + (this.rand() - 0.5) * 40,
        vx: Math.cos(a) * v * (this.rand() < 0.5 ? -1 : 1),
        vy: Math.sin(a) * v,
        age: 0,
      });
    }
  }

  private updateSpray(dt: number, toScreen: (xm: number) => number): void {
    for (let i = this.spray.length - 1; i >= 0; i--) {
      const p = this.spray[i]!;
      p.age += dt;
      p.vy += 1500 * dt;
      p.x += (p.vx * dt) / PX_PER_M;
      p.y += p.vy * dt;
      if (p.age > 0.7) {
        this.spray.splice(i, 1);
        continue;
      }
      this.splashG
        .circle(toScreen(p.x), p.y, 2.4)
        .fill({ color: DROP_COLOR, alpha: 0.85 * (1 - p.age / 0.7) });
    }
  }

  /** Puddles: fixed spots in the street, visible only while it's wet. */
  private puddleAt(seed: number, xm: number, y: number): boolean {
    const i = Math.floor(xm / PUDDLE_CELL_M);
    const p = puddle(seed, i);
    return p !== null && Math.abs(xm - p.x) < p.w / 2 && Math.abs(y - p.y) < 14;
  }

  private drawGround(f: RainFrame, toScreen: (xm: number) => number): void {
    const g = this.ground.clear();
    const w = this.wet;
    if (w < 0.01) return;
    // Darkened sidewalk and road; the pavement under each awning stays dry, with soft
    // edges (rain blows in at the sides and the front).
    const base = 0.2 * w;
    const wetRect = (x0: number, y0: number, x1: number, y1: number, a: number) => {
      if (x1 > x0 && y1 > y0 && a > 0.002)
        g.rect(x0, y0, x1 - x0, y1 - y0).fill({ color: WET, alpha: a });
    };
    let x = 0;
    const c0 = Math.floor((f.cameraPx - f.anchorX) / PX_PER_M / FACADE_CHUNK_M) - 1;
    const c1 = c0 + Math.ceil(f.viewW / PX_PER_M / FACADE_CHUNK_M) + 2;
    const dryBottom = GROUND_Y + DRY_DEPTH;
    for (let i = c0; i <= c1; i++) {
      const a = awningAt(f.seed, i);
      if (!a) continue;
      const s0 = toScreen(a.x0);
      const s1 = toScreen(a.x1);
      if (s1 + FEATHER < 0 || s0 - FEATHER > f.viewW) continue;
      wetRect(x, GROUND_Y, s0 - FEATHER, CURB_Y, base);
      // Grid over the patch: dryness = (inside in x) × (inside in y), smoothstepped edges.
      const xs = edges(s0 - FEATHER, s0 + FEATHER, s1 - FEATHER, s1 + FEATHER);
      const ys = [GROUND_Y, ...steps(dryBottom - FEATHER, dryBottom + FEATHER), CURB_Y];
      for (let cx = 0; cx < xs.length - 1; cx++) {
        const mx = (xs[cx]! + xs[cx + 1]!) / 2;
        const dx = Math.min(
          smoothstep(clamp01((mx - (s0 - FEATHER)) / (2 * FEATHER))),
          smoothstep(clamp01((s1 + FEATHER - mx) / (2 * FEATHER))),
        );
        for (let cy = 0; cy < ys.length - 1; cy++) {
          const my = (ys[cy]! + ys[cy + 1]!) / 2;
          const dy = smoothstep(clamp01((dryBottom + FEATHER - my) / (2 * FEATHER)));
          wetRect(xs[cx]!, ys[cy]!, xs[cx + 1]!, ys[cy + 1]!, base * (1 - 0.92 * dx * dy));
        }
      }
      x = Math.max(x, s1 + FEATHER);
    }
    wetRect(x, GROUND_Y, f.viewW, CURB_Y, base);
    g.rect(0, ROAD_Y, f.viewW, 200).fill({ color: WET, alpha: 0.24 * w });
    g.rect(0, GROUND_Y + 2, f.viewW, 3).fill({ color: 0xffffff, alpha: 0.08 * w });
    // Puddles, each with a sky-coloured sheen.
    const lo = Math.floor((f.cameraPx - f.anchorX) / PX_PER_M / PUDDLE_CELL_M) - 1;
    const hi = lo + Math.ceil(f.viewW / PX_PER_M / PUDDLE_CELL_M) + 2;
    for (let i = lo; i <= hi; i++) {
      const p = puddle(f.seed, i);
      if (!p || this.coveredAt(f.seed, p.x, p.w)) continue;
      const sx = toScreen(p.x);
      const rw = (p.w * PX_PER_M) / 2;
      const grow = Math.min(1, w * 1.4);
      g.ellipse(sx, p.y, rw * grow, 9 * grow).fill({ color: PUDDLE_COLOR, alpha: 0.5 * w });
      g.ellipse(sx - rw * 0.25 * grow, p.y - 2, rw * 0.45 * grow, 2.5 * grow).fill({
        color: 0xffffff,
        alpha: 0.22 * w,
      });
    }
  }
}

const PUDDLE_CELL_M = 4.5;
const WET = 0x1d2a36;
/** Soft edge of the dry patch under an awning (px). */
const FEATHER = 34;
const FEATHER_STEPS = 6;

/** n even steps across [a, b] (cell edges, excluding a). */
function steps(a: number, b: number): number[] {
  return Array.from({ length: FEATHER_STEPS + 1 }, (_, i) => a + ((b - a) * i) / FEATHER_STEPS);
}

/** Column edges: feathered left edge, one inner span, feathered right edge. */
function edges(l0: number, l1: number, r0: number, r1: number): number[] {
  if (r0 <= l1) return steps(l0, r1);
  return [...steps(l0, l1), ...steps(r0, r1)];
}
/** How far out from the wall (px of sidewalk depth) an awning keeps the pavement dry. */
const DRY_DEPTH = 120;

/** A puddle per street cell (some cells have none), stable per seed. */
function puddle(seed: number, i: number): { x: number; y: number; w: number } | null {
  const h = hash2(seed ^ 0x9dd1e, i);
  if (h % 100 < 35) return null;
  const u = ((h >>> 8) % 1000) / 1000;
  const v = ((h >>> 18) % 1000) / 1000;
  return {
    x: (i + 0.15 + 0.7 * u) * PUDDLE_CELL_M,
    y: GROUND_Y + 30 + v * (CURB_Y - GROUND_Y - 50),
    w: 0.7 + (0.8 * ((h >>> 4) % 100)) / 100,
  };
}
