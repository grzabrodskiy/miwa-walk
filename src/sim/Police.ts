import { approach, clamp } from '@/core/math';
import { TUNING } from './tuning';

const P = TUNING.police;

/**
 * Officer Kuma of the Shiba police, after somebody who walked out of a shop without paying:
 * trots up, stops them, and writes a ticket. Stand still and take it; or a treat, and Kuma saw
 * nothing; or make a run for it.
 */
export class Officer {
  x: number;
  prevX: number;
  velocity = 0;
  facing: 1 | -1;
  state: 'coming' | 'stop' | 'chasing' | 'leaving' = 'coming';
  /** In this state so long (s). */
  t = 0;
  /** Where the owner was stopped, once she has (m). */
  spot: number | null = null;
  /** …and hasn't let go of the way she was going yet: it doesn't count as running off. */
  holding = true;
  /** Which way is off home: away from them. */
  private home: 1 | -1;

  /** `side`: which side of Miwa they come up on. */
  constructor(
    x: number,
    private readonly side: 1 | -1,
  ) {
    this.x = this.prevX = x;
    this.facing = -side as 1 | -1;
    this.home = side;
  }

  go(state: Officer['state'], miwaX = this.x - this.home): void {
    this.home = this.x >= miwaX ? 1 : -1;
    this.state = state;
    this.t = 0;
  }

  /** Right there in front of her. */
  near(miwaX: number): boolean {
    return Math.abs(this.x - (miwaX + this.side * P.stand)) < 0.25;
  }

  step(dt: number, miwaX: number, miwaV: number, ownerX: number): void {
    this.prevX = this.x;
    this.t += dt;
    let want: number;
    if (this.state === 'leaving') want = this.home * P.speed;
    else if (this.state === 'chasing') {
      // (Hard on their heels, but never quite…)
      const way = ownerX >= (this.spot ?? ownerX) ? 1 : -1;
      const off =
        Math.min(ownerX, miwaX) * (way > 0 ? 1 : 0) + Math.max(ownerX, miwaX) * (way > 0 ? 0 : 1);
      want = clamp(3 * (off - way * P.stand - this.x), -P.speed, P.speed);
    } else {
      const off = miwaX + this.side * P.stand - this.x;
      want = Math.abs(off) < 0.06 ? 0 : clamp(miwaV + 3 * off, -P.speed, P.speed);
    }
    this.velocity = approach(this.velocity, want, P.accel * dt);
    this.x += this.velocity * dt;
    if (Math.abs(this.velocity) > 0.15) this.facing = this.velocity > 0 ? 1 : -1;
    else if (this.state !== 'leaving') this.facing = miwaX >= this.x ? 1 : -1;
  }
}
