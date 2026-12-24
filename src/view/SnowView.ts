import { Container, Graphics, GraphicsContext, Point, Sprite } from 'pixi.js';
import { clamp01, smoothstep } from '@/core/math';
import { TUNING } from '@/sim/tuning';
import type { WalkSim } from '@/sim/WalkSim';
import { CURB_Y, GROUND_Y, ROAD_Y } from './projection';
import type { ShibaScript, ShibaView } from './ShibaView';
import { SNOW } from './snowArt';
import { flakeDot, verticalGradient } from './textures';

/**
 * A snowy day, purely presentational: flakes at three depths (some behind the walkers),
 * the tracks everyone leaves, the powder Miwa throws up, and what she looks like at play
 * in it (the sim says when: `zoomies` and `snowDive`).
 */

interface Flake {
  s: Sprite;
  /** How near it is (0 far … 1 right in front of us): size, speed and parallax. */
  near: number;
  x: number;
  y: number;
  floor: number;
  sway: number;
  rate: number;
  size: number;
}

interface Powder {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  t: number;
  life: number;
}

interface Track {
  g: Graphics;
  x: number;
  t: number;
}

export interface SnowFrame {
  anchorX: number;
  cameraPx: number;
  viewW: number;
  viewTop: number;
  /** The light on the pavement (a tint). */
  ground: number;
  dt: number;
}

const FLAKES = 240;
/** Paw prints are drawn this much over life size, to read as paws. */
export const PAW_PRINT = 1.45;
/** Tracks fill in over this long (s); at most this many. */
const TRACK_S = 38;
const TRACKS = 420;
/** Prints on the same line are at least this far apart (px). */
const TRODDEN = 21;
/** How far into a dive her nose meets the snow (s: down from the hop, and head down). */
const NOSE_IN = 0.64;
/** Standing about this long, she starts trying to catch flakes (s), this often. */
const CATCH_AFTER = 2.2;
const CATCH_EVERY = 3.4;
/** …and it's in her mouth this far into it (s). */
const SNAP = 1.25;

/** Prints, toes to the right; flattened, they're on the ground. */
const PAW = pressed((g) => {
  g.ellipse(-4, 0, 4.4, 3.4);
  for (const [x, y] of [
    [1.4, -4.6],
    [6, -2],
    [6, 2],
    [1.4, 4.6],
  ] as const)
    g.ellipse(x, y, 2.2, 1.35);
});
const SHOE = pressed((g) => {
  g.ellipse(8, 0, 14, 4.6).ellipse(-15, 0, 8, 3.8);
});
const FURROW = pressed((g) => {
  g.ellipse(0, 0, 14, 5.5);
});

/** A hollow in the snow: a lit rim along the near edge, blue shade in it. */
function pressed(shape: (g: GraphicsContext) => void): () => GraphicsContext {
  let made: GraphicsContext | null = null;
  return () => {
    if (made) return made;
    made = new GraphicsContext();
    made.save();
    made.translate(0, 0.9);
    shape(made);
    made.fill({ color: 0xffffff, alpha: 0.9 });
    made.restore();
    shape(made);
    made.fill(0xa9bcd1);
    return made;
  };
}

export class SnowView {
  /** Over the day's sky. */
  readonly sky = new Sprite(
    verticalGradient([
      [0, '#a9bdd1'],
      [0.55, '#d3dee9'],
      [1, '#f0ece8'],
    ]),
  );
  /** On the pavement: tracks. */
  readonly ground = new Container();
  /** Behind everyone out on it, and in front. */
  readonly back = new Container();
  readonly front = new Container();

  private readonly powderG = new Graphics();
  private readonly flakes: Flake[] = [];
  private readonly powder: Powder[] = [];
  private readonly tracks: Track[] = [];
  private offset = NaN;
  private time = 0;
  private seed = 7;
  private still = 0;
  /** Seconds into her nose-first go at it (−1: not at it), and since her nose got its cap. */
  private diveT = -1;
  private cap: Graphics | null = null;
  private capT = 0;
  private lastFurrow = NaN;
  /** The flake she's after. */
  private readonly prey = new Sprite(flakeDot());
  private readonly p = new Point();

  constructor(
    private readonly sim: WalkSim,
    private readonly miwa: ShibaView,
    private readonly sound: () => void,
  ) {
    for (let i = 0; i < FLAKES; i++) {
      // (Mostly small and far: the big soft ones are few.)
      const near = this.rand() ** 1.6;
      const s = new Sprite(flakeDot());
      s.anchor.set(0.5);
      s.alpha = 0;
      const size = 5 + 11 * near + 3 * this.rand();
      s.width = s.height = size;
      (near < 0.16 ? this.back : this.front).addChild(s);
      this.flakes.push({
        s,
        near,
        x: this.rand(),
        y: this.rand(),
        floor: 0,
        sway: 0,
        rate: 0,
        size,
      });
    }
    this.prey.anchor.set(0.5);
    this.prey.width = this.prey.height = 13;
    this.prey.visible = false;
    this.front.addChild(this.powderG, this.prey);
  }

  resize(width: number, height: number): void {
    this.sky.width = width;
    this.sky.height = height;
  }

  private rand(): number {
    this.seed = (this.seed * 1664525 + 1013904223) >>> 0;
    return this.seed / 4294967296;
  }

  /** Where the street is on screen this frame (before anybody takes a step on it). */
  place(anchorX: number, cameraPx: number): void {
    const was = this.offset;
    this.offset = anchorX - cameraPx;
    const moved = Number.isNaN(was) ? 0 : this.offset - was;
    for (const f of this.flakes) f.x += moved * (0.45 + 0.75 * f.near);
    for (const t of this.tracks) t.g.x = t.x + this.offset;
  }

  /** Somebody's foot (or paw) came down here (global), pointing `dir`. */
  print(kind: 'paw' | 'shoe', at: Point, dir: number, size: number, side: number): void {
    const p = this.ground.toLocal(at, undefined, this.p);
    if (p.y < GROUND_Y + 6 || p.y > CURB_Y + 4) return; // (up at a door, or not on the pavement)
    // (Left and right feet are on their own lines, nearer us and further off.)
    const y = p.y + side * (kind === 'paw' ? 4.5 : 5.5) * size + 2;
    this.track(kind === 'paw' ? PAW() : SHOE(), p.x, y, dir * size, size);
  }

  private track(shape: GraphicsContext, x: number, y: number, sx: number, sy: number): void {
    // (Trodden there already: the old one's made fresh, not another laid on top.)
    const at = x - this.offset;
    const close = shape === FURROW() ? 7 : TRODDEN;
    const old = this.tracks.find(
      (t) => t.g.context === shape && Math.abs(t.x - at) < close && Math.abs(t.g.y - y) < 6,
    );
    if (old) {
      old.t = Math.min(old.t, TRACK_S * 0.2);
      return;
    }
    const g = new Graphics(shape);
    g.position.set(x, y);
    g.scale.set(sx, sy);
    this.ground.addChild(g);
    this.tracks.push({ g, x: x - this.offset, t: 0 });
    if (this.tracks.length > TRACKS) this.tracks.shift()!.g.destroy();
  }

  /** Miwa's paw: a print, and at the gallop a kick of powder. */
  paw(at: Point, side: number): void {
    const s = this.miwa.root.scale.y;
    const { shiba } = this.sim;
    this.print('paw', at, shiba.facing, s * PAW_PRINT, side);
    if (shiba.behavior !== 'zoomies' || Math.abs(shiba.actualVelocity) < 1.1) return;
    const p = this.front.toLocal(at, undefined, this.p);
    this.puff(p.x, p.y, 9, -Math.sign(shiba.actualVelocity), 1.15);
  }

  /** Powder thrown up at a point on screen, mostly toward `dir` (0: all round). */
  puff(x: number, y: number, n: number, dir: number, force = 1): void {
    for (let i = 0; i < n; i++) {
      const a = this.rand();
      this.powder.push({
        x: x - this.offset + (this.rand() - 0.5) * 16,
        y: y - this.rand() * 5,
        vx: (dir ? dir * (30 + 170 * a) : (a - 0.5) * 420) * force,
        vy: -(110 + 230 * this.rand()) * force,
        r: 2.2 + 4.6 * this.rand() * force,
        t: 0,
        life: 0.5 + 0.35 * this.rand(),
      });
    }
  }

  /** How she looks at it (null: nothing special). */
  get script(): ShibaScript | null {
    const { shiba, visit } = this.sim;
    if (visit) return null;
    const { phaseTime: t } = shiba;
    if (shiba.behavior === 'zoomies' && shiba.phase === 'tell')
      return { bow: smoothstep(clamp01(t / 0.22)), wag: 1 };
    if (shiba.behavior === 'snowDive' && shiba.phase === 'active') {
      const N = TUNING.snow;
      const down = smoothstep(clamp01((t - 0.26) / 0.2));
      const up = smoothstep(clamp01((t - N.pounceFor - N.ploughFor + 0.05) / 0.3));
      // Up she comes, white-nosed and very pleased about it.
      if (up > 0.5) return { head: -0.3, ears: 0.35, wag: 1, look: 0.35 };
      return { dig: down * (1 - up), wag: 1, snuffle: down > 0.9 };
    }
    const at = this.catching;
    if (at === null) return null;
    // Chin up, following one down… and snap.
    const snap = at > SNAP && at < SNAP + 0.15;
    return {
      head: -0.55 + 0.14 * Math.sin(at * 3),
      ears: 0.3,
      jaw: snap ? 0.05 : at > 0.7 ? 0.42 : 0,
      wag: 0.5,
    };
  }

  /** Seconds into trying to catch a flake, or null. */
  private get catching(): number | null {
    const { shiba } = this.sim;
    if (
      shiba.behavior !== 'trot' ||
      shiba.recovering ||
      shiba.screaming ||
      shiba.focused ||
      shiba.absorbed
    )
      return null;
    const t = this.still - CATCH_AFTER;
    if (t < 0) return null;
    const at = t % CATCH_EVERY;
    return at < 1.7 ? at : null;
  }

  update(f: SnowFrame): void {
    const { dt } = f;
    this.ground.tint = f.ground;
    if (dt <= 0) return;
    this.time += dt;
    const { shiba, visit } = this.sim;
    this.still = !visit && Math.abs(shiba.actualVelocity) < 0.08 ? this.still + dt : 0;
    this.stepDive(dt);
    this.stepPrey();
    this.stepFlakes(f);
    this.stepPowder(dt);
    for (let i = this.tracks.length - 1; i >= 0; i--) {
      const t = this.tracks[i]!;
      t.t += dt;
      t.g.alpha = clamp01((TRACK_S - t.t) / (TRACK_S * 0.6));
      t.g.visible = t.g.x > -60 && t.g.x < f.viewW + 60;
      if (t.t < TRACK_S) continue;
      t.g.destroy();
      this.tracks.splice(i, 1);
    }
  }

  /** Down it drifts, from up in front of her, right into her mouth. */
  private stepPrey(): void {
    const at = this.catching;
    this.prey.visible = at !== null && at < SNAP;
    if (at === null || at >= SNAP) return;
    const left = 1 - at / SNAP;
    const m = this.front.toLocal(this.miwa.mouthGlobal(this.p), undefined, this.p);
    const { facing } = this.sim.shiba;
    this.prey.position.set(
      m.x + facing * (6 + 46 * left) + 13 * Math.sin(at * 5) * left,
      m.y - 128 * left,
    );
    this.prey.alpha = clamp01(at / 0.25);
  }

  private stepDive(dt: number): void {
    const { shiba } = this.sim;
    const { miwa } = this;
    const N = TUNING.snow;
    const diving = shiba.behavior === 'snowDive' && shiba.phase === 'active' && !this.sim.visit;
    const was = this.diveT;
    this.diveT = diving ? shiba.phaseTime : -1;
    const now = (at: number) => diving && was < at && this.diveT >= at;
    if (now(0) || (diving && was < 0)) miwa.hop(40);
    const nose = () => this.front.toLocal(miwa.noseGlobal(this.p), undefined, this.p);
    const ground = () => miwa.root.y;
    if (now(NOSE_IN)) {
      // In she goes.
      this.puff(nose().x, ground(), 34, 0, 1.25);
      this.sound();
      this.lastFurrow = NaN;
      if (!miwa.wearing('nose')) {
        this.cap = noseCap();
        miwa.wear('nose', this.cap);
        this.capT = 0;
      }
    }
    if (diving && this.diveT > NOSE_IN + 0.04 && this.diveT < N.pounceFor + N.ploughFor) {
      // Ploughing on: a furrow behind her nose, and it flies up either side.
      const { x } = nose();
      const s = miwa.root.scale.y;
      const at = x - this.offset;
      if (Number.isNaN(this.lastFurrow) || Math.abs(at - this.lastFurrow) > 9) {
        this.track(FURROW(), x, ground() + 2, s, s);
        this.lastFurrow = at;
      }
      if (this.rand() < dt * 26)
        this.puff(x, ground(), 2, shiba.facing * (this.rand() < 0.7 ? 1 : -1), 0.8);
    }
    if (!this.cap) return;
    // It stays on a good while; then a shake of the head and it's off.
    this.capT += dt;
    const on = miwa.wearing('nose') === this.cap;
    if (on && this.capT < 5.5 && !this.sim.visit) return;
    if (on) {
      const { x, y } = nose();
      this.puff(x, y, 9, 0, 0.5);
      miwa.wear('nose', null);
      if (!this.sim.visit) miwa.shakeHead();
    }
    this.cap = null;
  }

  private stepFlakes(f: SnowFrame): void {
    const { dt, viewW, viewTop } = f;
    const w = viewW + 120;
    for (const k of this.flakes) {
      if (k.floor === 0) {
        // (The first frame: all over the sky already.)
        k.x = -60 + k.x * w;
        this.drop(k);
        k.y = viewTop + k.y * (k.floor - viewTop);
      }
      k.y += (62 + 95 * k.near) * dt;
      const x = k.x + Math.sin(this.time * k.rate + k.sway) * (9 + 14 * k.near);
      k.x -= (10 + 12 * k.near) * dt; // (a breath of wind)
      if (k.x < -60) k.x += w * Math.ceil((-60 - k.x) / w);
      else if (k.x > viewW + 60) k.x -= w * Math.ceil((k.x - viewW - 60) / w);
      if (k.y > k.floor) {
        this.drop(k);
        k.y = viewTop - 20;
      }
      k.s.position.set(x, k.y);
      k.s.alpha = (0.72 + 0.23 * k.near) * clamp01((k.floor - k.y) / 26);
    }
  }

  /** A fresh one: how it falls, and how far down the pavement it lands. */
  private drop(k: Flake): void {
    k.rate = 0.7 + 0.9 * this.rand();
    k.sway = this.rand() * 7;
    k.floor =
      k.near < 0.16
        ? GROUND_Y + 8 + 60 * this.rand()
        : GROUND_Y + 60 + (ROAD_Y - GROUND_Y) * (0.4 + k.near);
  }

  private stepPowder(dt: number): void {
    const g = this.powderG.clear();
    for (let i = this.powder.length - 1; i >= 0; i--) {
      const p = this.powder[i]!;
      p.t += dt;
      if (p.t >= p.life) {
        this.powder.splice(i, 1);
        continue;
      }
      p.vy += 620 * dt;
      p.vx *= Math.exp(-2.4 * dt);
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const u = p.t / p.life;
      const x = p.x + this.offset;
      g.circle(x, p.y + 0.8, p.r * (1 + 0.5 * u)).fill({ color: 0xb9cade, alpha: 0.5 * (1 - u) });
      g.circle(x, p.y, p.r * (0.9 + 0.5 * u)).fill({ color: SNOW, alpha: 0.95 * (1 - u * u) });
    }
  }
}

/** A dab of snow on the end of her nose (face-on; `wear` turns it). */
function noseCap(): Graphics {
  return new Graphics()
    .ellipse(-1, -3.5, 9.5, 5.6)
    .fill(0xcfdcea)
    .ellipse(-1.5, -5, 9, 5.4)
    .circle(-5, -8, 4)
    .circle(2, -8.6, 3.6)
    .fill(SNOW);
}
