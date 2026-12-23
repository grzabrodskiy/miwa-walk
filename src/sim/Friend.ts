import { approach, clamp } from '@/core/math';
import type { NpcDog } from './NpcDog';
import { TUNING } from './tuning';

const F = TUNING.finds.friend;

/** The street's own shibas, one of each coat: Kuro's black, Goma sesame, Mochi cream, Kinako gold. */
export type FriendId = keyof typeof TUNING.finds.friends;
export const FRIEND_IDS = Object.keys(TUNING.finds.friends) as FriendId[];

/**
 * One of Miwa's shiba friends: everyone knows them, nobody ties them up. They sit outside
 * their shop; let Miwa say hello and they trot along with her for a while, a length ahead,
 * then turn round and go home.
 */
export class Friend {
  x: number;
  prevX: number;
  velocity = 0;
  facing: 1 | -1 = -1;
  state: 'sitting' | 'along' | 'home' = 'sitting';

  constructor(
    readonly dog: NpcDog,
    readonly id: FriendId,
  ) {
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
      want = miwaV + F.gain * (miwaX + heading * TUNING.finds.friends[this.id].ahead - this.x);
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
