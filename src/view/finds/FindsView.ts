import { type Container, Graphics, Point } from 'pixi.js';
import { clamp, clamp01, damp, lerp, smoothstep } from '@/core/math';
import { inMouth, type FindKind } from '@/sim/Finds';
import type { FindEnd, SimEvent } from '@/sim/types';
import type { WalkSim } from '@/sim/WalkSim';
import { drawPigeon, WHITE_PIGEON } from '../BirdView';
import { laneScale, laneY, PX_PER_M } from '../projection';
import type { ShibaView } from '../ShibaView';
import { drawTreat } from '../treatArt';
import { FriendView } from './FriendView';
import {
  BALL_R,
  GLOVE_TIP,
  drawBag,
  drawBall,
  drawButterfly,
  drawGlove,
  drawStick,
  drawWallet,
  WALLET_TIP,
} from './findArt';

/** Things lie at the foot of the post, just out from the wall. */
const LIE_LANE = 0.25;
const PAST_POST_M = 0.31;
const STICK_LANE = 0.3;
const GRAVITY = 2600;

export interface FindsFrame {
  anchorX: number;
  cameraPx: number;
  viewW: number;
  /** Between the last two sim steps (0..1). */
  alpha: number;
  tint: number;
  /** They're in a shop: whatever's out on the street waits. */
  indoors: boolean;
  dt: number;
}

interface XY {
  x: number;
  y: number;
}
/** Tossed or handed over: an arc to somewhere that may be moving. Street px. */
interface Flight {
  g: Graphics;
  from: XY;
  to: () => XY;
  t: number;
  T: number;
  h: number;
  spin: number;
  size: number;
  /** Lands in the owner's basket. */
  keep: boolean;
  then?: () => void;
  /** Which way it points (a glove in her mouth points where she does). */
  dir: 1 | -1;
}
/** Let go of: falls, bounces, rolls to a stop and stays there. */
interface Loose {
  g: Graphics;
  x: number;
  y: number;
  vx: number;
  vy: number;
  floor: number;
  ball: boolean;
}

/**
 * Everything you see of Miwa's surprises (sim/Finds.ts) but the kittens (with their cat)
 * and whoever lost the glove (with the people): the things lying at the posts, what's in
 * her mouth, the butterfly, the pigeon on her back, and her shiba friends.
 */
export class FindsView {
  private readonly lying = new Map<number, { g: Graphics; kind: FindKind; x: number }>();
  /** The sticks, by which one they are. */
  private readonly sticks = new Map<number, Graphics>();
  private carried: { kind: FindKind; g: Graphics } | null = null;
  private readonly flights: Flight[] = [];
  private readonly loose: Loose[] = [];
  private butterfly: { g: Graphics; p: XY; v: XY; t: number; leaving: number } | null = null;
  private pigeon: {
    g: Graphics;
    t: number;
    leaving: number;
    p: XY;
    dir: number;
    face: number;
    hop: number;
  } | null = null;
  /** Her friends' own views (they're shibas too), by dog, while they're on screen. */
  readonly friends = new Map<number, FriendView>();
  private readonly tmp = new Point();
  private readonly tmp2 = new Point();
  private f!: FindsFrame;

  constructor(
    private readonly sim: WalkSim,
    private readonly parent: Container,
    private readonly miwa: ShibaView,
    /** Where whoever lost the glove has a hand out for it (global), or null. */
    private readonly thanksHand: (out: Point, kind: 'glove' | 'wallet') => Point | null,
    /** …and it's in it (how big it's drawn, which way it points). */
    private readonly taken: (size: number, dir: 1 | -1, kind: 'glove' | 'wallet') => void,
    /** The owner's basket: where it is (global), and something for it. */
    private readonly keep: { mouth(out: Point): Point; drop(g: Graphics, size: number): void },
    /** Mochi's bell: which dog is wearing it, and how hard it rang (0..1). */
    private readonly ring: (dog: number, hard: number) => void,
    /** A friend's paw came down here (global). */
    private readonly pawDown: (p: Point, who: FriendView, side: number) => void,
  ) {}

  onEvent(e: SimEvent): void {
    if (e.type === 'find') this.found(e.kind);
    else if (e.type === 'findEnd') this.gone(e.kind, e.how);
    else if (e.type === 'greetSniff') this.friends.get(e.id)?.shiba.onEvent(e);
    else if (e.type === 'dogHeard') this.friends.get(e.id)?.joinIn();
    else if (e.type === 'playBow') this.friends.get(e.id)?.bow();
  }

  update(f: FindsFrame): void {
    this.f = f;
    this.placeLying();
    this.placeSticks();
    this.placeFriends();
    if (f.dt <= 0) return;
    this.stepButterfly();
    this.stepPigeon();
    this.stepFlights();
    this.stepLoose();
    if (this.carried) this.carried.g.tint = 0xffffff; // (lit with her)
  }

  // ---------------------------------------------------------------- street px ↔ screen

  private get offset(): number {
    return this.f.anchorX - this.f.cameraPx;
  }
  /** A global point as street px (x) and the actors' y. */
  private street(p: Point): XY {
    this.parent.toLocal(p, undefined, p);
    return { x: p.x - this.offset, y: p.y };
  }
  private put(g: Container, x: number, y: number, z: number, scale = 1): void {
    g.position.set(x + this.offset, y);
    g.zIndex = z;
    g.scale.set(scale);
    g.tint = this.f.tint;
  }
  private get scale(): number {
    return this.miwa.root.scale.y;
  }
  private get inFront(): number {
    return this.miwa.root.zIndex + 0.6;
  }
  private mouth = (): XY => this.street(this.miwa.mouthGlobal(this.tmp));
  private basket = (): XY => this.street(this.keep.mouth(this.tmp));

  // ---------------------------------------------------------------- found, and gone

  private found(kind: FindKind): void {
    if (!this.f) return;
    const lying = [...this.lying].find(
      ([i, l]) => l.kind === kind && this.sim.scentSpots[i]!.found,
    );
    const from = lying
      ? { x: lying[1].g.x - this.offset, y: lying[1].g.y }
      : kind === 'stick'
        ? this.takeStick()
        : this.mouth();
    if (lying) {
      lying[1].g.destroy();
      this.lying.delete(lying[0]);
    }
    switch (kind) {
      case 'glove':
      case 'wallet':
      case 'ball':
      case 'stick': {
        // Up off the pavement and into her mouth.
        const g = art(kind);
        this.fly(g, from, this.mouth, {
          T: 0.24,
          h: 10,
          then: () => {
            if (this.sim.company?.kind !== kind) return;
            this.carried = { kind, g: art(kind) };
            this.miwa.carry(this.carried.g);
          },
        });
        break;
      }
      case 'biscuits':
        // One for her, there and then; the rest into your basket.
        this.miwa.catchTreat();
        this.fly(art(kind), from, this.basket, { T: 0.75, h: 120, spin: -0.25, keep: true });
        break;
      case 'butterfly':
        this.butterfly = { g: this.add(), p: from, v: { x: 0, y: -160 }, t: 0, leaving: -1 };
        break;
      case 'pigeon':
        this.pigeon = {
          g: this.add(),
          t: 0,
          leaving: -1,
          p: { x: 0, y: 0 },
          dir: this.sim.shiba.facing,
          face: -this.sim.shiba.facing,
          hop: -1,
        };
        break;
      default:
        break;
    }
  }

  private gone(kind: FindKind, how: FindEnd): void {
    if (!this.f) return;
    if (this.butterfly) this.butterfly.leaving = Math.max(0, this.butterfly.leaving);
    if (this.pigeon) this.pigeon.leaving = Math.max(0, this.pigeon.leaving);
    if (!inMouth(kind)) return;
    const from = this.mouth();
    if (this.carried) {
      this.miwa.carry(null);
      this.carried.g.destroy();
      this.carried = null;
    }
    const g = art(kind);
    if (how === 'returned') {
      const lost = kind === 'wallet' ? 'wallet' : 'glove';
      const tip = lost === 'wallet' ? WALLET_TIP : GLOVE_TIP;
      // Out of her mouth into the hand held out for it: they get hold of the fingertips.
      const dir = this.sim.shiba.facing;
      const hand = (): XY => {
        const p = this.thanksHand(this.tmp, lost);
        return p ? this.street(p) : from;
      };
      const to = (): XY => {
        const p = hand();
        return { x: p.x - dir * tip * this.scale, y: p.y };
      };
      this.miwa.offer();
      this.fly(g, from, to, {
        T: 0.2,
        h: 5,
        dir,
        then: () => {
          this.taken(this.scale, dir, lost);
          if (lost === 'wallet') return; // (theirs is for another day)
          // A biscuit for her trouble, into your basket.
          this.fly(drawTreat(new Graphics()), hand(), this.basket, {
            T: 0.75,
            h: 90,
            spin: 1.5,
            keep: true,
            size: 1.4,
            wait: 0.9,
          });
        },
      });
    } else if ((how === 'done' || how === 'kept') && kind !== 'stick')
      this.fly(g, from, this.basket, { T: 0.65, h: 125, spin: -0.25, keep: true });
    else {
      const { shiba } = this.sim;
      this.parent.addChild(g);
      this.loose.push({
        g,
        ...from,
        vx: shiba.velocity * PX_PER_M + shiba.facing * (kind === 'ball' ? 190 : 40),
        vy: -140,
        floor: this.miwa.root.y,
        ball: kind === 'ball',
      });
    }
  }

  /** From there (a global point) into the owner's basket. */
  toBasket(g: Graphics, from: Point): void {
    this.fly(g, this.street(from), this.basket, { T: 0.7, h: 110, keep: true });
  }

  /** …and out of it, to somebody's hand (a global point). */
  fromBasket(g: Graphics, to: Point, then: () => void): void {
    const at = this.street(to);
    this.fly(g, this.basket(), () => at, { T: 0.6, h: 90, then });
  }

  /** From her mouth into the owner's basket. */
  readonly handOver = (g: Graphics): void =>
    this.fly(g, this.mouth(), this.basket, { T: 0.65, h: 125, spin: -0.25, keep: true });

  private add(): Graphics {
    return this.parent.addChild(new Graphics());
  }

  private fly(
    g: Graphics,
    from: XY,
    to: () => XY,
    o: {
      T: number;
      h: number;
      spin?: number;
      keep?: boolean;
      size?: number;
      dir?: 1 | -1;
      wait?: number;
      then?: () => void;
    },
  ): void {
    this.parent.addChild(g);
    const { wait = 0, ...rest } = o;
    const f: Flight = { g, from, to, t: -wait, spin: 0, size: 1, keep: false, dir: 1, ...rest };
    g.visible = wait <= 0;
    this.flights.push(f);
    this.put(g, from.x, from.y, 60, f.size * this.scale);
    g.scale.x *= f.dir;
  }

  private stepFlights(): void {
    for (const f of [...this.flights]) {
      f.t += this.f.dt;
      if (f.t < 0) continue;
      f.g.visible = true;
      const u = clamp01(f.t / f.T);
      const to = f.to();
      this.put(
        f.g,
        lerp(f.from.x, to.x, u),
        lerp(f.from.y, to.y, u) - 4 * f.h * u * (1 - u),
        60,
        f.size * this.scale,
      );
      f.g.scale.x *= f.dir;
      f.g.rotation = f.spin * u * Math.PI * 2;
      if (u < 1) continue;
      this.flights.splice(this.flights.indexOf(f), 1);
      f.then?.();
      if (f.keep) this.keep.drop(f.g, f.size * this.scale);
      else f.g.destroy();
    }
  }

  private stepLoose(): void {
    const { dt } = this.f;
    for (const l of [...this.loose]) {
      const r = (l.ball ? BALL_R : 8) * this.scale;
      l.vy += GRAVITY * dt;
      l.x += l.vx * dt;
      l.y += l.vy * dt;
      if (l.y > l.floor - r) {
        l.y = l.floor - r;
        l.vy = Math.abs(l.vy) < 90 ? 0 : -l.vy * (l.ball ? 0.58 : 0.15);
        l.vx *= Math.exp(-(l.ball ? 0.9 : 14) * dt);
        if (Math.abs(l.vx) < 6) l.vx = 0;
      }
      this.put(l.g, l.x, l.y, this.miwa.root.zIndex - 0.7, this.scale);
      if (l.ball) l.g.rotation += (l.vx * dt) / r;
      if (this.off(l.x)) {
        l.g.destroy();
        this.loose.splice(this.loose.indexOf(l), 1);
      }
    }
  }

  private off(streetPx: number, margin = 200): boolean {
    const sx = streetPx + this.offset;
    return sx < -margin || sx > this.f.viewW + margin;
  }

  // ---------------------------------------------------------------- lying at the posts

  private placeLying(): void {
    this.sim.scentSpots.forEach((spot, i) => {
      if (!spot.find) return;
      let l = this.lying.get(i);
      // (Just past the post, the way they're walking: where her nose comes down.)
      const x = l?.x ?? (spot.x + this.sim.owner.heading * PAST_POST_M) * PX_PER_M;
      if (spot.found || this.off(x)) {
        // (Found: `found` picks it up from here.)
        if (l && this.off(x)) {
          l.g.destroy();
          this.lying.delete(i);
        }
        return;
      }
      if (!l) {
        l = { g: art(spot.find), kind: spot.find, x };
        this.parent.addChild(l.g);
        this.lying.set(i, l);
      }
      const lift = spot.find === 'biscuits' ? 0 : spot.find === 'butterfly' ? 14 : 9;
      this.put(l.g, x, laneY(LIE_LANE) - lift, 5, laneScale(LIE_LANE));
      if (spot.find === 'butterfly')
        drawButterfly(l.g.clear(), 0.5 + 0.5 * Math.sin(this.sim.time * 2.2));
    });
  }

  /** (Lying across the pavement a little, clear of the wall.) */
  private placeSticks(): void {
    this.sim.sticks.forEach((stick, i) => {
      const x = stick.x * PX_PER_M;
      let g = this.sticks.get(i);
      if (stick.taken || this.off(x)) {
        // (Taken: `found` picks it up from here.)
        if (g && this.off(x)) {
          g.destroy();
          this.sticks.delete(i);
        }
        return;
      }
      if (!g) this.sticks.set(i, (g = this.parent.addChild(art('stick'))));
      this.put(g, x, laneY(STICK_LANE) - 5, 5, laneScale(STICK_LANE));
    });
  }

  /** Up it comes: from where it was lying. */
  private takeStick(): XY {
    const i = this.sim.sticks.findIndex((s, n) => s.taken && this.sticks.has(n));
    const g = this.sticks.get(i);
    if (!g) return this.mouth();
    this.sticks.delete(i);
    const from = { x: g.x - this.offset, y: g.y };
    g.destroy();
    return from;
  }

  // ---------------------------------------------------------------- the butterfly

  private stepButterfly(): void {
    const b = this.butterfly;
    if (!b) return;
    const { dt } = this.f;
    b.t += dt;
    const face = this.sim.shiba.facing;
    const nose = this.street(this.miwa.noseGlobal(this.tmp));
    const s = this.scale;
    const t = b.t;
    // Up in a loop, onto her nose for a while, then dancing along just ahead of her.
    const settled = b.leaving < 0 && t > 1.1 && t < 5.2;
    let to: XY;
    if (b.leaving >= 0) {
      b.leaving += dt;
      to = { x: b.p.x + 160 * face + 60 * Math.sin(t * 5), y: b.p.y - 260 };
    } else if (settled) to = { x: nose.x + 1 * face, y: nose.y - 12 * s };
    else if (t <= 1.1)
      to = { x: nose.x + 70 * Math.sin(t * 6) * face, y: nose.y - 60 - 50 * Math.sin(t * 3) };
    else
      to = {
        x: nose.x + face * (85 + 34 * Math.sin(t * 1.9)),
        y: nose.y - 44 + 30 * Math.sin(t * 3.3) + 9 * Math.sin(t * 9),
      };
    if (settled && Math.hypot(to.x - b.p.x, to.y - b.p.y) < 26) {
      // Riding on her nose: it goes where the nose goes.
      b.p.x = damp(b.p.x, to.x, 30, dt);
      b.p.y = damp(b.p.y, to.y, 30, dt);
      b.v = { x: this.sim.shiba.actualVelocity * PX_PER_M, y: 0 };
    } else {
      const k = b.leaving >= 0 ? 9 : 46;
      const c = b.leaving >= 0 ? 4 : 10;
      const vx = b.leaving >= 0 ? 0 : this.sim.shiba.actualVelocity * PX_PER_M;
      b.v.x += ((to.x - b.p.x) * k - (b.v.x - vx) * c) * dt;
      b.v.y += ((to.y - b.p.y) * k - b.v.y * c) * dt;
      b.p.x += b.v.x * dt;
      b.p.y += b.v.y * dt;
    }
    const open = settled ? 0.55 + 0.45 * Math.sin(t * 2.6) : 0.5 + 0.5 * Math.sin(t * 34);
    drawButterfly(b.g.clear(), open);
    this.put(b.g, b.p.x, b.p.y, this.inFront + 0.2, s * 1.15);
    b.g.rotation = settled ? 0.12 * Math.sin(t * 1.4) : clamp(b.v.x / 900, -0.5, 0.5);
    if (b.leaving > 0 && (b.p.y < -200 || this.off(b.p.x))) {
      b.g.destroy();
      this.butterfly = null;
    }
  }

  // ---------------------------------------------------------------- the pigeon

  private stepPigeon(): void {
    const b = this.pigeon;
    if (!b) return;
    const { dt } = this.f;
    b.t += dt;
    const s = this.scale * 1.25;
    const seat = this.street(this.miwa.backGlobal(this.tmp));
    const LAND = 1.25;
    let flap: number | null = null;
    let tilt: number;
    let peck = 0;
    if (b.leaving >= 0) {
      const u = (b.leaving += dt);
      b.p.x += b.dir * (120 + 420 * u) * dt;
      b.p.y -= (180 + 620 * u) * dt;
      flap = Math.sin(u * 44);
      tilt = -b.dir * lerp(0.5, 0.2, clamp01(u * 1.5));
    } else if (b.t < LAND) {
      // Back it comes: down in a curve, braking hard over her back.
      const u = b.t / LAND;
      const k = 1 - smoothstep(u) * (0.35 + 0.65 * u);
      b.p = { x: seat.x + b.dir * 620 * k, y: seat.y - 720 * k * k - 60 * Math.sin(u * Math.PI) };
      flap = Math.sin(b.t * (u > 0.6 ? 58 : 40));
      tilt = b.dir * 0.5 * smoothstep(clamp01((u - 0.55) / 0.3)); // (nose up, braking)
    } else {
      b.p = seat;
      const t = b.t - LAND;
      // It lands looking back the way it came, then hops round to see where they're going
      // (and again whenever she turns).
      const { facing } = this.sim.shiba;
      if (b.hop < 0 && t > 0.7 && b.face !== facing) b.hop = 0;
      if (b.hop >= 0) {
        b.hop += dt / 0.28;
        b.p.y -= 16 * Math.sin(Math.min(1, b.hop) * Math.PI) * this.scale;
        if (b.hop >= 0.5) b.face = b.dir = facing;
        if (b.hop >= 1) b.hop = -1;
      }
      // Settling: a wing-stretch, then riding like a queen, a look about, a preen.
      if (t < 0.35) flap = lerp(0.6, -0.2, t / 0.35);
      peck = 0.22 * Math.max(0, Math.sin(t * 2.1)) ** 8 + 0.06 * Math.sin(t * 9);
      tilt = 0.05 * Math.sin(t * 5) * clamp01(Math.abs(this.sim.shiba.actualVelocity));
    }
    if (b.leaving >= 0) b.face = b.dir;
    drawPigeon(b.g.clear(), Math.max(0, peck), flap, WHITE_PIGEON);
    this.put(b.g, b.p.x, b.p.y, this.miwa.root.zIndex + 0.3, s);
    b.g.scale.x *= b.face;
    b.g.rotation = tilt;
    if (b.leaving > 0 && b.p.y < -250) {
      b.g.destroy();
      this.pigeon = null;
    }
  }

  // ---------------------------------------------------------------- her friends

  private placeFriends(): void {
    const { friends, shiba, company, visit } = this.sim;
    const { f } = this;
    for (const friend of friends) {
      const { id } = friend.dog;
      let v = this.friends.get(id);
      if (this.off(lerp(friend.prevX, friend.x, f.alpha) * PX_PER_M, 300)) {
        v?.destroy();
        this.friends.delete(id);
        continue;
      }
      if (!v) {
        const it = new FriendView(friend, this.parent, (hard) => this.ring(id, hard));
        it.shiba.onPawDown.push((p, side) => this.pawDown(p, it, side));
        this.friends.set(id, (v = it));
      }
      v.update(f, shiba.x, company?.friend === friend, visit !== null, (root, x, y, z, size) =>
        this.put(root, x, y, z, size),
      );
    }
    this.noseToNose();
  }

  /** Two friends sniffing hello: both aim for the point between their noses. */
  private noseToNose(): void {
    for (const v of this.friends.values()) {
      const { move, mate } = v.friend;
      if (!mate) continue; // (Miwa's hellos are the scene's)
      const other = this.friends.get(mate.dog.id);
      if (move !== 'sniff' || !other) {
        v.shiba.sniffAt(null);
        continue;
      }
      const a = v.shiba.noseGlobal(this.tmp);
      const b = other.shiba.noseGlobal(this.tmp2);
      v.shiba.sniffAt(a.set((a.x + b.x) / 2, (a.y + b.y) / 2).clone());
    }
  }
}

function art(kind: FindKind): Graphics {
  const g = new Graphics();
  if (kind === 'glove') return drawGlove(g);
  if (kind === 'wallet') return drawWallet(g);
  if (kind === 'ball') return drawBall(g);
  if (kind === 'biscuits') return drawBag(g);
  if (kind === 'stick') return drawStick(g);
  return drawButterfly(g, 1);
}
