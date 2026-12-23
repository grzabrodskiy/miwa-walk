import { approach, clamp } from '@/core/math';
import type { NpcDog } from './NpcDog';
import { TUNING } from './tuning';

const F = TUNING.finds.friend;

/**
 * Kuro, the street's own black shiba: everyone knows him, nobody ties him up. He sits
 * outside his shop; let Miwa say hello and he trots along with her for a while, a length
 * ahead, then turns round and goes home.
 */
export class Friend {
  x: number;
  prevX: number;
  velocity = 0;
  facing: 1 | -1 = -1;
  state: 'sitting' | 'along' | 'home' = 'sitting';

  constructor(readonly dog: NpcDog) {
    this.x = this.prevX = dog.x;
  }

  /** `miwaX`, her velocity, and the way they're walking. */
  step(dt: number, miwaX: number, miwaV: number, heading: 1 | -1): void {
    this.prevX = this.x;
    if (this.state === 'sitting') {
      this.velocity = 0;
      this.facing = miwaX >= this.x ? 1 : -1;
      return;
    }
    let want: number;
    if (this.state === 'along') {
      want = miwaV + F.gain * (miwaX + heading * F.ahead - this.x);
    } else {
      const to = this.dog.x - this.x;
      if (Math.abs(to) < 0.02 && Math.abs(this.velocity) < 0.1) {
        this.x = this.dog.x;
        this.state = 'sitting';
        return;
      }
      want = Math.sign(to) * Math.min(F.homeSpeed, Math.abs(to) * 3);
    }
    this.velocity = approach(this.velocity, clamp(want, -F.maxSpeed, F.maxSpeed), F.accel * dt);
    this.x += this.velocity * dt;
    if (Math.abs(this.velocity) > F.faceSpeed) this.facing = this.velocity > 0 ? 1 : -1;
    else if (this.state === 'along') this.facing = heading;
  }
}
