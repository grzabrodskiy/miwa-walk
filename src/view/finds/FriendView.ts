import { type Container, Graphics } from 'pixi.js';
import { clamp, clamp01, damp, lerp } from '@/core/math';
import type { Friend, FriendId, PlayMove } from '@/sim/Friend';
import { TUNING } from '@/sim/tuning';
import { laneScale, laneY, PX_PER_M } from '../projection';
import { GOMA, KINAKO, KURO, MOCHI, type ShibaCoat } from '../shibaCoats';
import { type ShibaScript, ShibaView } from '../ShibaView';

/** They sit by the wall like the other dogs, and trot along just inside Miwa's line. */
const SITS = 0.15;
const TROTS = 0.6;
/** They play between the two: clear of the wall, and of Miwa as they tear past her. */
const PLAYS = 0.35;
/** The bell rings at most this often (s): a jingle, not an alarm. */
const RING_EVERY = 0.2;

/** What a friend's body says at each point of a game. */
const PLAY_POSES: Record<PlayMove, ShibaScript> = {
  // (Flat out, ears back.)
  run: { ears: -0.35, head: -0.05, tail: 0.1 },
  sniff: { ears: 0.2 },
  bow: { bow: 1, wag: 1.4 },
  watch: { ears: 0.5, head: -0.05 },
};

/** All by herself: small, ears down, tail under; till somebody comes. */
const LOST: ShibaScript = { sit: 1, head: 0.62, ears: -1, tail: 0.75, wag: 0, sad: 1 };
const FOUND: ShibaScript = { sit: 0, head: -0.15, ears: 0.35, wag: 1.2 };
/** She has a little cry this often (s). */
const CRY_EVERY = 2.6;

interface Look {
  coat: ShibaCoat;
  /** What sets them apart besides the coat: at the throat, middle at x = 0. */
  wear?: (g: Graphics) => void;
  /** Tail going: on their own, and with company. */
  wag: readonly [number, number];
  /** Stands about this long (s) before sitting down, when the others stop. */
  patience: number;
  /** Joining in when Miwa screams: what it sounds like, and for how long (s). */
  yell: readonly [string, number];
}

export const FRIEND_LOOKS: Record<FriendId, Look> = {
  kuro: { coat: KURO, wag: [0.4, 0.9], patience: 1.6, yell: ['AAAH!', 1.3] },
  goma: { coat: GOMA, wear: bandana, wag: [0.3, 0.7], patience: 2.4, yell: ['AROOO!', 1.6] },
  mochi: { coat: MOCHI, wear: bell, wag: [0.4, 0.8], patience: 0.8, yell: ['awooo~', 1.5] },
  kinako: { coat: KINAKO, wear: bow, wag: [0.9, 1.4], patience: 3, yell: ['aaa!', 0.9] },
};

/** A bandana, the point down the chest. */
function neckerchief(g: Graphics, cloth: number, edge: number): void {
  g.moveTo(-15, 2)
    .quadraticCurveTo(0, 9, 15, 2)
    .quadraticCurveTo(11, 24, 0, 37)
    .quadraticCurveTo(-11, 24, -15, 2)
    .fill(cloth)
    .stroke({ width: 3, color: cloth, join: 'round' });
  g.moveTo(-15, 2).quadraticCurveTo(0, 9, 15, 2).stroke({ width: 2, color: edge, cap: 'round' });
}

/** Miwa's own, for bringing the kitten home: leaf green, with a cream paw print. */
export function miwasBandana(): Graphics {
  const g = new Graphics();
  neckerchief(g, 0x4f8a63, 0x79b08a);
  g.ellipse(0, 20, 4.6, 3.9).fill(0xfbf3df);
  for (const [x, y] of [
    [-5.4, 15.8],
    [-1.9, 13],
    [1.9, 13],
    [5.4, 15.8],
  ] as const)
    g.circle(x, y, 1.8).fill(0xfbf3df);
  return g;
}

/** Goma's: indigo, spotted. */
function bandana(g: Graphics): void {
  neckerchief(g, 0x3f5686, 0x5b74a8);
  for (const [x, y] of [
    [-8, 11],
    [1, 13],
    [9, 10],
    [-3, 21],
    [5, 21],
    [0, 29],
  ] as const)
    g.circle(x, y, 1.7).fill(0xeef0f4);
}

/** Mochi's: a little gold bell (it swings from the collar: see `swingBell`). */
function bell(g: Graphics): void {
  g.circle(0, 23, 8)
    .fill(0xe8b64a)
    .circle(-2.5, 20, 2.2)
    .fill(0xf7dc93)
    .rect(-7, 23.5, 14, 1.8)
    .fill(0xb98a2c)
    .circle(0, 27.4, 1.7)
    .fill(0x6d4f16);
}

/** Kinako's: a plum bow, a bit big for a puppy. */
function bow(g: Graphics): void {
  for (const s of [-1, 1]) {
    // A tail, then the loop over it.
    g.poly([s * 1, 20, s * 11, 34, s * 4, 36]).fill(0x634678);
    g.moveTo(0, 19)
      .bezierCurveTo(s * 6, 5, s * 21, 5, s * 19, 18)
      .bezierCurveTo(s * 21, 31, s * 7, 31, 0, 19)
      .fill(0x8d6ca6);
    g.moveTo(s * 5, 18.5)
      .lineTo(s * 12, 17)
      .stroke({ width: 2, color: 0x634678, cap: 'round' });
  }
  g.roundRect(-4.5, 13.5, 9, 11, 4).fill(0x7a5a92);
}

/** One of them, dressed, to pose for a picture. */
export function palShiba(id: FriendId): ShibaView {
  const look = FRIEND_LOOKS[id];
  const view = new ShibaView(look.coat);
  if (look.wear) {
    const g = new Graphics();
    look.wear(g);
    view.wearAtThroat(g, 6);
  }
  return view;
}

/** …keeping still for it (returns their animation). */
export const holdStill =
  (view: ShibaView, lying = false) =>
  (dt: number): void =>
    view.update(
      {
        behavior: lying ? 'flop' : 'trot',
        phase: 'active',
        x: 0,
        targetX: null,
        actualVelocity: 0,
        facing: -1,
        mood: 0.9,
        moodState: 'happy',
        heelLeft: 0,
        focused: false,
        misbehaving: false,
        screaming: false,
        recoverKind: null,
      },
      0,
      dt,
    );

/** Sitting nicely for their portrait. */
export function palView(id: FriendId): Container {
  const view = palShiba(id);
  view.setScript({ sit: 1, head: -0.15, ears: 0.45, tail: 0.5, wag: 0 });
  view.setYawOverride(Math.PI - 0.5);
  const tick = holdStill(view);
  for (let i = 0; i < 90; i++) tick(1 / 60);
  return view.root;
}

/** One of Miwa's shiba friends: a shiba like her, in another coat, driven by `Friend`. */
export class FriendView {
  readonly shiba: ShibaView;
  private readonly look: Look;
  private lane: number;
  private lastX = NaN;
  private still = 0;
  private screamT = 0;
  private move: PlayMove | null = null;
  private cryT = 1;
  /** Mochi's bell: how far it's swung (rad), how fast, and since it last rang (s). */
  private readonly bell: Graphics | null = null;
  private swing = 0;
  private swingV = 0;
  private rangT = 0;
  private lastV = 0;

  constructor(
    readonly friend: Friend,
    parent: Container,
    /** The bell rings, this hard (0..1). */
    private readonly ring: (hard: number) => void,
  ) {
    this.look = FRIEND_LOOKS[friend.id];
    this.shiba = new ShibaView(this.look.coat);
    if (this.look.wear) {
      const g = new Graphics();
      this.look.wear(g);
      this.shiba.wearAtThroat(g, 6);
      if (this.look.wear === bell) {
        this.bell = g;
        // Every paw that lands gives it a knock, one way and then the other.
        this.shiba.onFootfall = () => {
          const knock = 2 + 3 * clamp01(Math.abs(friend.velocity) / 3);
          this.swingV += this.swingV >= 0 ? knock : -knock;
        };
      }
    }
    parent.addChild(this.shiba.root);
    this.lane = friend.state === 'sitting' ? SITS : TROTS;
  }

  destroy(): void {
    this.shiba.root.destroy({ children: true });
  }

  /** They know this one. Everybody! */
  joinIn(): void {
    const [text, seconds] = this.look.yell;
    this.screamT = seconds;
    this.shiba.yell(text, seconds);
  }

  /** Down in a play-bow: "Come on, then!" */
  bow(): void {
    this.shiba.say('♪!', 0xf2c46b, 1.1);
  }

  /** Swinging from the collar; the clapper rings it at the ends of a good swing. */
  private swingBell(dt: number): void {
    if (!this.bell) return;
    const { velocity } = this.friend;
    this.swingV -= clamp((velocity - this.lastV) * 1.6, -4, 4); // (left behind by a start, on by a stop)
    this.lastV = velocity;
    const was = this.swingV;
    this.swingV += (-190 * this.swing - 5 * this.swingV) * dt;
    this.swing = clamp(this.swing + this.swingV * dt, -0.6, 0.6);
    this.bell.rotation = this.swing;
    this.rangT += dt;
    const turned = was > 0 !== this.swingV > 0;
    if (!turned || Math.abs(this.swing) < 0.09 || this.rangT < RING_EVERY) return;
    this.rangT = 0;
    this.ring(clamp01(Math.abs(this.swing) / 0.45));
  }

  /** `x` in street px; `miwaX` in metres; `along`: keeping Miwa company; `waiting`: she's in a shop. */
  update(
    f: { alpha: number; dt: number },
    miwaX: number,
    along: boolean,
    waiting: boolean,
    put: (root: Container, x: number, y: number, z: number, size: number) => void,
  ): void {
    const { friend, shiba } = this;
    const x = lerp(friend.prevX, friend.x, f.alpha) * PX_PER_M;
    // Out from the wall to trot along; back to it as they get home.
    const nearHome = Math.abs(friend.x - friend.home) < 1.3;
    const playing = friend.state === 'playing';
    const lane =
      friend.state === 'sitting' || (friend.state === 'home' && nearHome)
        ? SITS
        : playing || friend.state === 'following'
          ? PLAYS
          : TROTS;
    const speed = Math.abs(friend.velocity);
    if (f.dt > 0) this.lane = damp(this.lane, lane, 2.2 * clamp01(speed), f.dt);
    const size = TUNING.finds.friends[friend.id].size;
    put(shiba.root, x, laneY(this.lane), 10 + this.lane * 10, laneScale(this.lane) * size);
    if (f.dt <= 0) return;
    this.still = speed < 0.05 ? this.still + f.dt : 0;
    this.screamT = Math.max(0, this.screamT - f.dt);
    // Sitting till she comes close; along with her, they sit if everyone stops for long.
    const near = Math.abs(miwaX - friend.x) < 2.2;
    const sit =
      friend.state === 'sitting'
        ? !near
        : !playing && this.still > (waiting ? 0.7 : this.look.patience);
    const script: ShibaScript = { wag: this.look.wag[near || along || playing ? 1 : 0] };
    if (sit) script.sit = 1;
    if (friend.dog.lost) {
      Object.assign(script, near ? FOUND : LOST);
      if (!near && (this.cryT -= f.dt) <= 0) {
        this.cryT = CRY_EVERY;
        shiba.say('…?', 0xb9c4cf, 1.2);
      }
    }
    if (playing) Object.assign(script, PLAY_POSES[friend.move ?? 'watch']);
    else if (friend.move) Object.assign(script, PLAY_POSES[friend.move]);
    // Out of the bow with a bounce, and the other one's up for it.
    if (this.move !== friend.move) {
      if (this.move === 'bow') shiba.hop(26);
      else if (this.move === 'watch' && friend.move === 'run') shiba.hop(16);
      this.move = friend.move;
    }
    shiba.setScript(script);
    this.swingBell(f.dt);
    const moved = Number.isNaN(this.lastX) ? 0 : x - this.lastX;
    this.lastX = x;
    shiba.update(
      {
        behavior: 'trot',
        phase: 'active',
        x: friend.x,
        targetX: null,
        actualVelocity: friend.velocity,
        facing: friend.facing,
        mood: 0.9,
        moodState: 'happy',
        heelLeft: 0,
        focused: false,
        misbehaving: false,
        screaming: this.screamT > 0,
        recoverKind: null,
      },
      moved,
      f.dt,
    );
  }
}
