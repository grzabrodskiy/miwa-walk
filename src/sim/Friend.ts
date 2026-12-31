import { approach, clamp } from '@/core/math';
import type { NpcDog } from './NpcDog';
import { TUNING } from './tuning';

const F = TUNING.finds.friend;

/** The street's own shibas, one of each coat: Kuro's black, Goma sesame, Mochi cream, Kinako gold. */
export type FriendId = keyof typeof TUNING.finds.friends;
export const FRIEND_IDS = Object.keys(TUNING.finds.friends) as FriendId[];

/** The one who gets lost: she's only little. */
export const LOST_PUPPY: FriendId = 'kinako';

/** What a friend's doing in a game (sim/Play.ts), for the one who draws them. */
export type PlayMove = 'run' | 'sniff' | 'bow' | 'watch';

/** Tagging along: where she'd like to be (m), how fast that's moving, and any game afoot. */
export interface Heel {
  x: number;
  v: number;
  move: 'bow' | 'run' | null;
}

/**
 * One of Miwa's shiba friends: everyone knows them, nobody ties them up. They sit outside
 * their shop; let Miwa say hello and they trot along with her for a while, a length ahead,
 * then turn round and go home. With another friend up the street they tag along behind
 * instead, and run up to play when she gets there.
 */
export class Friend {
  x: number;
  prevX: number;
  velocity = 0;
  facing: 1 | -1 = -1;
  /** (`tagging`: a lost puppy who's coming along for the day.) */
  state: 'sitting' | 'along' | 'home' | 'following' | 'playing' | 'tagging' = 'sitting';
  /** Where they sit when they're not off somewhere (m). */
  home: number;
  /** In a game: what they're up to, and with whom. */
  move: PlayMove | null = null;
  mate: Friend | null = null;
  /** Been for a walk with her today (once is enough: then somebody else's turn). */
  walked = false;
  /** Been in a game today (one a walk, unless Miwa brings them to another). */
  played = false;
  /** Following: which way they were all going when this one set off. */
  private followWay: 1 | -1 = 1;

  constructor(
    readonly dog: NpcDog,
    readonly id: FriendId,
  ) {
    this.x = this.prevX = this.home = dog.x;
    this.played = dog.lost; // (she's in no mood for games)
  }

  /** Off after Miwa, keeping well back. */
  follow(way: 1 | -1): void {
    this.state = 'following';
    this.followWay = way;
  }

  /** `miwaX`, her velocity, and the way they're walking; `heel`: where to be, tagging along. */
  step(dt: number, miwaX: number, miwaV: number, heading: 1 | -1, heel: Heel | null = null): void {
    if (this.state === 'playing') return; // (the game moves them)
    this.prevX = this.x;
    if (this.state === 'sitting') {
      this.velocity = 0;
      this.facing = miwaX >= this.x ? 1 : -1;
      return;
    }
    let want: number;
    if (this.state === 'tagging') {
      if (!heel) return;
      this.move = heel.move;
      const off = heel.x - this.x;
      // (Near enough is near enough: she doesn't shuffle about.)
      const settled = Math.abs(off) < 0.12 && Math.abs(heel.v) < 0.05;
      // (Out in front, she lets them go by and falls in behind.)
      const waits = heel.move === null && heel.v * off < -0.05;
      want = settled || waits || heel.move === 'bow' ? 0 : heel.v + F.gain * off;
      const top = heel.move === 'run' ? TUNING.puppy.playSpeed : F.maxSpeed;
      this.go(dt, clamp(want, -top, top), F.accel);
      if (Math.abs(this.velocity) <= F.faceSpeed) this.facing = miwaX >= this.x ? 1 : -1;
      return;
    }
    if (this.state === 'along') {
      want = miwaV + F.gain * (miwaX + heading * TUNING.finds.friends[this.id].ahead - this.x);
    } else if (this.state === 'following') {
      const w = this.followWay;
      const gap = w * (miwaX - this.x);
      // (She's coming back this way: no need to follow, then.)
      if (gap < TUNING.finds.play.followGap - 1) this.state = 'home';
      want = w * Math.max(0, w * miwaV + F.gain * (gap - TUNING.finds.play.followGap));
    } else {
      const to = this.home - this.x;
      if (Math.abs(to) < 0.02 && Math.abs(this.velocity) < 0.1) {
        this.x = this.home;
        this.state = 'sitting';
        return;
      }
      want = Math.sign(to) * Math.min(F.homeSpeed, Math.abs(to) * 3);
    }
    this.go(dt, clamp(want, -F.maxSpeed, F.maxSpeed), F.accel);
    if (Math.abs(this.velocity) <= F.faceSpeed && this.state === 'along') this.facing = heading;
  }

  /** In a game: heading for `to` (null: staying put) at up to `speed`, looking `face` when still. */
  play(dt: number, move: PlayMove, to: number | null, speed: number, face: 1 | -1): void {
    this.prevX = this.x;
    this.move = move;
    const d = to === null ? 0 : to - this.x;
    // (Backing off for a bow, they keep their eyes on each other.)
    const backing = move !== 'run';
    this.go(dt, Math.sign(d) * Math.min(speed, Math.abs(d) * 4), F.playAccel, !backing);
    if (backing || Math.abs(this.velocity) <= F.faceSpeed) this.facing = face;
  }

  private go(dt: number, want: number, accel: number, turn = true): void {
    this.velocity = approach(this.velocity, want, accel * dt);
    this.x += this.velocity * dt;
    if (turn && Math.abs(this.velocity) > F.faceSpeed) this.facing = this.velocity > 0 ? 1 : -1;
  }
}
