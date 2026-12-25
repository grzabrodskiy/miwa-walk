import { TUNING } from './tuning';

const B = TUNING.birds;

export type BirdsState = 'pecking' | 'flying' | 'gone';

export interface BirdsTraits {
  /** How many pigeons (view only, but rolled here so a walk always looks the same). */
  count: number;
  /** Whether Miwa goes for them when she spots them (else she can't be bothered). */
  tempting: boolean;
}

/**
 * A few pigeons pecking on the pavement: a quick distraction. Miwa may lunge for
 * them (a short chase); they take off when a dog (or the owner) comes close, or at
 * a scream, and fly up and away. She can never catch one, so the chase ends as
 * soon as they're in the air: the cost is the yank, not a long detour.
 */
export class Birds {
  prevX: number;
  state: BirdsState = 'pecking';
  /** Seconds since they took off. */
  flyTime = 0;
  dir: 1 | -1 = 1;
  noticed = false;
  /** Seconds you've had them in sight ahead of her, and whether there was time to choose. */
  seen = 0;
  warned = false;
  /** One of them (the white one) takes to Miwa, if she's let after them. */
  rider = false;

  constructor(
    readonly id: number,
    public x: number,
    readonly traits: BirdsTraits,
  ) {
    this.prevX = x;
  }

  /** Off they go, away from `fromX`. Returns true if they took off just now. */
  flush(fromX: number): boolean {
    if (this.state !== 'pecking') return false;
    this.state = 'flying';
    this.dir = this.x >= fromX ? 1 : -1;
    return true;
  }

  /** Returns true on the tick they take off. */
  step(dt: number, dogX: number, ownerX: number): boolean {
    this.prevX = this.x;
    if (this.state === 'pecking') {
      const near = Math.min(Math.abs(dogX - this.x), Math.abs(ownerX - this.x));
      if (near >= B.flushRadius) return false;
      return this.flush(Math.abs(dogX - this.x) <= Math.abs(ownerX - this.x) ? dogX : ownerX);
    }
    if (this.state === 'flying') {
      this.x += this.dir * B.flySpeed * dt;
      this.flyTime += dt;
      if (this.flyTime > B.flyTime) this.state = 'gone';
    }
    return false;
  }
}
