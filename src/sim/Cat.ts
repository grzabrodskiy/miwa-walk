import { TUNING } from './tuning';

const K = TUNING.cats;

export type CatState = 'sitting' | 'fleeing' | 'gone';

export interface CatTraits {
  /** Whether Miwa takes the bait when she spots it (else she snubs it). */
  tempting: boolean;
  /** When a dog comes close it darts back past her instead of running on ahead. */
  runsBack: boolean;
}

/**
 * A street cat: the first distraction. It sits by the building line until a
 * dog comes too close (or a shiba screams nearby), then bolts and runs off
 * screen. Each cat can set Miwa off once (`noticed`). Traits are rolled at
 * spawn so every encounter is repeatable per seed.
 */
export class Cat {
  prevX: number;
  state: CatState = 'sitting';
  /** Seconds spent fleeing. */
  fleeTime = 0;
  dir: 1 | -1 = 1;
  noticed = false;
  /** Seconds you've had it in sight ahead of her, and whether there was time to choose. */
  seen = 0;
  warned = false;
  /** She has kittens in a box: she won't leave them, and Miwa may come and look. */
  kittens = false;
  /** The kittens have come up to see Miwa; or a scream's sent them down, for this long yet (s). */
  kittensOut = false;
  hideLeft = 0;
  /** You've said hi: she holds her ground while Miwa comes over nicely; and they've touched noses. */
  meeting = false;
  friend = false;

  constructor(
    readonly id: number,
    public x: number,
    readonly traits: CatTraits = { tempting: true, runsBack: false },
  ) {
    this.prevX = x;
  }

  get kittensHid(): boolean {
    return this.hideLeft > 0;
  }

  /** Bolts directly away from `fromX` (a scream, from afar). Returns true if it started running. */
  scare(fromX: number): boolean {
    if (this.kittens) this.hideLeft = TUNING.finds.kittensHide;
    if (this.state !== 'sitting' || this.kittens) return false;
    this.state = 'fleeing';
    this.meeting = false;
    this.dir = this.x >= fromX ? 1 : -1;
    return true;
  }

  /** Current running speed (m/s); 0 while sitting. */
  get speed(): number {
    if (this.state !== 'fleeing') return 0;
    return this.fleeTime < K.burstTime ? K.burstSpeed : K.lopeSpeed;
  }

  /**
   * Returns true on the tick the cat decides to run. `ownerX` is the camera's
   * stand-in: a fleeing cat is gone only once it has run off screen.
   */
  step(dt: number, dogX: number, ownerX: number): boolean {
    this.prevX = this.x;
    if (this.state === 'sitting') {
      if (this.kittens) {
        this.hideLeft = Math.max(0, this.hideLeft - dt);
        return false;
      }
      if (this.meeting || this.friend) return false;
      if (Math.abs(dogX - this.x) >= K.fleeRadius) return false;
      this.scare(dogX);
      if (this.traits.runsBack) this.dir = -this.dir as 1 | -1; // dart back past her
      return true;
    }
    if (this.state === 'fleeing') {
      this.x += this.dir * this.speed * dt;
      this.fleeTime += dt;
      if (Math.abs(this.x - ownerX) > K.offscreen) this.state = 'gone';
    }
    return false;
  }
}
