import { approach } from '@/core/math';
import { PACE_ACCEL } from './giveWay';
import { type WalkerRole, WALKER_PACE } from './people';
import { TUNING } from './tuning';
import type { HelloGift } from './types';

/** How gently they pull up for a chat (m/s²). */
const PULL_UP = 2.2;

/**
 * Somebody walking by, the other way. They mind the shop doors, and if you say hi they stop for a
 * moment, and Miwa goes to say hello. (What they look like is up to the view.)
 */
export class Passer {
  prevX: number;
  readonly pace: number;
  v: number;
  /** You've said hi: they stop here (m), and stay till she's done with them. */
  stopAt: number | null = null;
  met = false;

  constructor(
    /** The `n`th today. */
    readonly n: number,
    readonly role: WalkerRole,
    public x: number,
    readonly dir: -1 | 1,
    readonly gift: HelloGift,
  ) {
    this.prevX = x;
    this.v = this.pace = WALKER_PACE[role];
  }

  /** Hey! They come on part of the way to her (at `dogX`), and stop. */
  hail(dogX: number): void {
    if (this.stopAt !== null) return;
    const brake = (this.v * this.v) / (2 * PULL_UP);
    const between = (dogX - this.x) * this.dir - TUNING.hello.passer.gap;
    this.stopAt = this.x + this.dir * Math.max(brake, between * 0.4);
  }

  /** On their way again. */
  goOn(): void {
    this.stopAt = null;
  }

  /** `want`: how fast they'd go, for whatever's in the way. */
  step(dt: number, want: number): void {
    this.prevX = this.x;
    if (this.stopAt === null) {
      this.v = approach(this.v, want, PACE_ACCEL * dt);
      this.x += this.dir * this.v * dt;
      return;
    }
    const left = (this.stopAt - this.x) * this.dir;
    this.v = Math.min(
      approach(this.v, this.pace, PACE_ACCEL * dt),
      Math.sqrt(2 * PULL_UP * Math.max(0, left)),
    );
    if (left < 0.004) [this.x, this.v] = [this.stopAt, 0];
    else this.x += this.dir * Math.min(left, this.v * dt);
  }
}
