import { type Container, Graphics } from 'pixi.js';
import { clamp01, damp, lerp } from '@/core/math';
import type { Friend, FriendId } from '@/sim/Friend';
import { TUNING } from '@/sim/tuning';
import { laneScale, laneY, PX_PER_M } from '../projection';
import { GOMA, KINAKO, KURO, MOCHI, type ShibaCoat } from '../shibaCoats';
import { ShibaView } from '../ShibaView';

/** They sit by the wall like the other dogs, and trot along just inside Miwa's line. */
const SITS = 0.15;
const TROTS = 0.6;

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

/** Goma's: indigo, spotted, the point down the chest. */
function bandana(g: Graphics): void {
  const cloth = 0x3f5686;
  g.moveTo(-15, 2)
    .quadraticCurveTo(0, 9, 15, 2)
    .quadraticCurveTo(11, 24, 0, 37)
    .quadraticCurveTo(-11, 24, -15, 2)
    .fill(cloth)
    .stroke({ width: 3, color: cloth, join: 'round' });
  g.moveTo(-15, 2)
    .quadraticCurveTo(0, 9, 15, 2)
    .stroke({ width: 2, color: 0x5b74a8, cap: 'round' });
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

/** Mochi's: a little gold bell. */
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

/** One of Miwa's shiba friends: a shiba like her, in another coat, driven by `Friend`. */
export class FriendView {
  readonly shiba: ShibaView;
  private readonly look: Look;
  private lane: number;
  private lastX = NaN;
  private still = 0;
  private screamT = 0;

  constructor(
    readonly friend: Friend,
    parent: Container,
  ) {
    this.look = FRIEND_LOOKS[friend.id];
    this.shiba = new ShibaView(this.look.coat);
    if (this.look.wear) {
      const g = new Graphics();
      this.look.wear(g);
      this.shiba.wearAtThroat(g, 6);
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
    const nearHome = Math.abs(friend.x - friend.dog.x) < 1.3;
    const lane = friend.state === 'sitting' || (friend.state === 'home' && nearHome) ? SITS : TROTS;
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
      friend.state === 'sitting' ? !near : this.still > (waiting ? 0.7 : this.look.patience);
    shiba.setScript({ ...(sit ? { sit: 1 } : {}), wag: this.look.wag[near || along ? 1 : 0] });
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
