import { Container, Graphics } from 'pixi.js';
import { clamp01, lerp, smoothstep } from '@/core/math';
import type { Birds } from '@/sim/Birds';
import { TUNING } from '@/sim/tuning';
import { PX_PER_M } from './projection';

/** Feral pigeon greys, a green-violet sheen on the neck, amber eyes (no red: see palette). */
const GREY = {
  body: 0x8e93a0,
  wing: 0x737886,
  bar: 0x43464f,
  head: 0x7c8190,
  neck: 0x5f8b80,
  sheen: 0x7d6f99,
};
/** The white one: she has ideas about Miwa. */
export const WHITE_PIGEON: typeof GREY = {
  body: 0xf4f1ea,
  wing: 0xdfdbd2,
  bar: 0xb9b6b0,
  head: 0xf7f4ee,
  neck: 0xe9e6e2,
  sheen: 0xcfc6dd,
};
const LEGS = 0xa57f78;
const BEAK = 0x3b3c42;
const EYE = 0xe6a23c;

interface Pigeon {
  g: Graphics;
  /** Spot within the flock (px) and the way it faces. */
  dx: number;
  face: 1 | -1;
  /** Idle clocks: the next peck / hop, and how far through the current one (s). */
  nextPeck: number;
  peck: number;
  nextHop: number;
  hop: number;
  /** Takes off a beat after the first one (s). */
  delay: number;
  /** Side-to-side spread once airborne (px/s). */
  drift: number;
  coat: typeof GREY;
}

const PIGEON_SCALE = 1.4;
const PECK_S = 0.28;
const HOP_S = 0.2;
const HOP_PX = 9;

/** Small deterministic hash so a flock always looks the same for its id. */
const hash = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

/**
 * A few pigeons pecking on the pavement. They bob for crumbs and hop about; when
 * Miwa (or anyone) comes close they're up in a clatter of wings, each a beat after
 * the last, climbing and curving away off the top of the screen.
 */
export class BirdView {
  readonly root = new Container();
  /** (Drawn at pigeon size: about half Miwa's length.) */
  private readonly flock = new Container();
  private readonly pigeons: Pigeon[] = [];
  private alert = 0;

  /** `white`: one of them isn't grey (she'll be back). */
  constructor(id: number, count: number, white = false) {
    this.flock.scale.set(PIGEON_SCALE);
    this.root.addChild(this.flock);
    for (let i = 0; i < count; i++) {
      const r = (k: number) => hash(id * 31 + i * 7 + k);
      const g = new Graphics();
      this.flock.addChild(g);
      this.pigeons.push({
        g,
        dx: (i - (count - 1) / 2) * 46 + (r(1) - 0.5) * 22,
        face: r(2) < 0.5 ? 1 : -1,
        nextPeck: r(3) * 1.2,
        peck: -1,
        nextHop: 1 + r(4) * 3,
        hop: -1,
        delay: i === 0 ? 0 : 0.04 + r(5) * 0.14,
        drift: (r(6) - 0.5) * 120,
        coat: white && i === 1 ? WHITE_PIGEON : GREY,
      });
    }
  }

  /** `dogDistance`: how far Miwa is (m); close, they stop pecking and watch her. */
  update(birds: Birds, dogDistance: number, dt: number): void {
    this.alert = lerp(this.alert, dogDistance < 2.6 ? 1 : 0, clamp01(dt * 8));
    for (const p of this.pigeons) {
      if (birds.state === 'pecking') this.idle(p, dt);
      else this.fly(p, birds, dt);
    }
  }

  private idle(p: Pigeon, dt: number): void {
    // Pecking (not while she's watching the dog), and now and then a little hop.
    if (p.peck >= 0) {
      p.peck += dt;
      if (p.peck > PECK_S) p.peck = -1;
    } else if ((p.nextPeck -= dt) <= 0 && this.alert < 0.5) {
      p.peck = 0;
      p.nextPeck = 0.5 + hash(p.dx + p.nextHop) * 1.1;
    }
    let lift = 0;
    if (p.hop >= 0) {
      const u = p.hop / HOP_S;
      p.dx += (p.face * HOP_PX * dt) / HOP_S;
      lift = Math.sin(u * Math.PI) * 6;
      p.hop += dt;
      if (p.hop > HOP_S) p.hop = -1;
    } else if ((p.nextHop -= dt) <= 0) {
      p.hop = 0;
      p.nextHop = 1.5 + hash(p.dx) * 3;
      if (Math.abs(p.dx) > 70) p.face = p.dx > 0 ? -1 : 1; // wander back toward the others
    }
    const down = p.peck >= 0 ? Math.sin((p.peck / PECK_S) * Math.PI) : 0;
    p.g.position.set(p.dx, -lift);
    p.g.scale.set(p.face, 1);
    p.g.rotation = 0;
    drawPigeon(p.g.clear(), down * (1 - this.alert), null, p.coat);
  }

  private fly(p: Pigeon, birds: Birds, dt: number): void {
    const t = Math.max(0, birds.flyTime - p.delay);
    // The flock's x is the sim's; each bird climbs (accelerating) and drifts apart.
    const rise = (280 * t + 220 * t * t) / PIGEON_SCALE;
    // (Late starters hold their spot until they go, so they trail the flock.)
    const lag =
      (birds.dir * Math.min(birds.flyTime, p.delay) * TUNING.birds.flySpeed * PX_PER_M) /
      PIGEON_SCALE;
    p.dx += p.drift * dt * smoothstep(clamp01(t * 3));
    p.face = birds.dir;
    p.g.position.set(p.dx - lag, -rise);
    p.g.scale.set(p.face, 1);
    // Nose up at take-off, levelling out as it climbs away.
    p.g.rotation = -p.face * lerp(0.55, 0.2, clamp01(t * 1.5)) * (t > 0 ? 1 : 0);
    const flap = t > 0 ? Math.sin(t * 46) : 0.9;
    drawPigeon(p.g.clear(), 0, flap, p.coat);
  }
}

/**
 * One pigeon facing right, feet at the origin. `peck` 0..1 dips the head to the
 * ground; `flap` (−1..1, null standing) spreads the wings and tucks the feet.
 */
export function drawPigeon(
  g: Graphics,
  peck: number,
  flap: number | null,
  C: typeof GREY = GREY,
): void {
  const flying = flap !== null;
  const by = flying ? -18 : -17;
  // Far wing behind the body when flying.
  if (flying) wing(g, flap, -1, C);
  if (!flying) {
    g.moveTo(-3, -8).lineTo(-4, 0).stroke({ width: 2.5, color: LEGS, cap: 'round' });
    g.moveTo(4, -8).lineTo(5, 0).stroke({ width: 2.5, color: LEGS, cap: 'round' });
    g.moveTo(-8, 0).lineTo(0, 0).stroke({ width: 2, color: LEGS, cap: 'round' });
    g.moveTo(1, 0).lineTo(9, 0).stroke({ width: 2, color: LEGS, cap: 'round' });
  }
  // Tail fan, body, folded wing with its two dark bars.
  g.poly([-12, by - 3, -31, by + 1, -30, by + 6, -11, by + 4]).fill(C.wing);
  g.ellipse(0, by, 17, 10).fill(C.body);
  if (!flying) {
    g.ellipse(-4, by - 1, 12, 6.5).fill(C.wing);
    g.moveTo(-9, by - 2)
      .lineTo(-1, by + 1)
      .stroke({ width: 1.8, color: C.bar });
    g.moveTo(-12, by + 1)
      .lineTo(-4, by + 4)
      .stroke({ width: 1.8, color: C.bar });
  }
  // Neck and head: pecking swings them down and forward to the pavement.
  const hx = lerp(14, 21, peck);
  const hy = lerp(by - 15, -6, peck);
  g.moveTo(6, by - 6)
    .quadraticCurveTo(lerp(12, 18, peck), lerp(by - 12, by - 4, peck), hx, hy)
    .stroke({ width: 11, color: C.neck, cap: 'round' });
  g.moveTo(8, by - 7)
    .lineTo(lerp(11, 16, peck), lerp(by - 10, by - 4, peck))
    .stroke({ width: 4, color: C.sheen, alpha: 0.7, cap: 'round' });
  g.circle(hx, hy, 6).fill(C.head);
  g.poly([hx + 5, hy - 1, hx + 11, hy + 1.5, hx + 5, hy + 2.5]).fill(BEAK);
  g.circle(hx + 1.5, hy - 1.5, 1.6).fill(EYE);
  if (flying) wing(g, flap, 1, C);
}

/** A spread wing from the shoulder: up on the downstroke's start, down at its end. */
function wing(g: Graphics, flap: number, near: 1 | -1, C: typeof GREY): void {
  const sx = 2;
  const sy = -22;
  const tipY = sy - 26 * flap * (near > 0 ? 1 : 0.8);
  const tipX = sx - 14;
  g.poly([sx + 6, sy, tipX + 4, tipY, tipX - 10, tipY + 4, sx - 10, sy + 3]).fill(
    near > 0 ? C.wing : C.bar,
  );
}
