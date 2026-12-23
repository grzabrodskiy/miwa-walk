import type { SimEvent } from '@/sim/types';
import type { WalkSim } from '@/sim/WalkSim';
import type { Daylight } from '../light';
import { PX_PER_M } from '../projection';

/** The moments worth a photo: one slot each in Miwa's album, in album order. */
export const PHOTO_KINDS = [
  'together',
  'smile',
  'friend',
  'scent',
  'cat',
  'held',
  'birds',
  'scream',
  'strike',
  'flop',
  'umbrella',
  'sunset',
] as const;
export type PhotoKind = (typeof PHOTO_KINDS)[number];

export interface Moment {
  /** Written under the photo. */
  title: string;
  /** On its empty slot: how to get it. */
  hint: string;
  /** The end card shows the walk's three best (a photo that's new to the album first). */
  weight: number;
  /** From the cue to the shutter (s): when the pose is at its best. */
  delay: number;
  /** Width of the shot (px on the street; 4:3, standing on the pavement). */
  width: number;
  /** Who it's of: Miwa up close, or the two of them. */
  of: 'miwa' | 'both';
  /** Room ahead of her for what she's after (share of the width). */
  lead: number;
}

export const MOMENTS: Record<PhotoKind, Moment> = {
  together: {
    title: 'In step',
    hint: 'Stroll along nicely together',
    weight: 1,
    delay: 0,
    width: 740,
    of: 'both',
    lead: 0.03,
  },
  smile: {
    title: 'That smile',
    hint: 'Put her in a good mood',
    weight: 5,
    delay: 0.55,
    width: 470,
    of: 'miwa',
    lead: 0,
  },
  friend: {
    title: 'New friend',
    hint: 'Let her say hello to a dog',
    weight: 6,
    delay: 0.5,
    width: 580,
    of: 'miwa',
    lead: 0.12,
  },
  scent: {
    title: 'Street news',
    hint: 'Let her read a lamp post',
    weight: 3,
    delay: 0.4,
    width: 500,
    of: 'miwa',
    lead: 0.08,
  },
  cat: {
    title: 'Cat!',
    hint: 'Meet a cat she can’t resist',
    weight: 5,
    delay: 0.5,
    width: 980,
    of: 'miwa',
    lead: 0.22,
  },
  held: {
    title: 'Got you',
    hint: 'Hold her when she bolts',
    weight: 7,
    delay: 0.15,
    width: 760,
    of: 'both',
    lead: 0.05,
  },
  birds: {
    title: 'Lift-off',
    hint: 'Walk up to the pigeons',
    weight: 4,
    delay: 0.4,
    width: 860,
    of: 'miwa',
    lead: 0.16,
  },
  scream: {
    title: 'The scream',
    hint: 'You know which button',
    weight: 4,
    delay: 0.5,
    width: 470,
    of: 'miwa',
    lead: 0.02,
  },
  strike: {
    title: 'On strike',
    hint: 'Wait for her to sit and refuse',
    weight: 5,
    delay: 0.7,
    width: 480,
    of: 'miwa',
    lead: 0,
  },
  flop: {
    title: 'Pancake',
    hint: 'Stay out until she flops',
    weight: 8,
    delay: 1.3,
    width: 480,
    of: 'miwa',
    lead: 0.02,
  },
  umbrella: {
    title: 'Room for two',
    hint: 'Share your umbrella with her',
    weight: 8,
    delay: 0.9,
    width: 780,
    of: 'both',
    lead: 0,
  },
  sunset: {
    title: 'Golden hour',
    hint: 'Be out as the sun goes down',
    weight: 4,
    delay: 0,
    width: 1060,
    of: 'both',
    lead: 0.03,
  },
};

/** This long side by side without a fuss counts as strolling along (s). */
const TOGETHER_S = 9;
/** The evening's best light: this far through the clock. */
const SUNSET_AT = 0.55;
/** At least this long between two photos (s). */
const GAP_S = 1.5;

/**
 * Decides when to take a photo: listens to the walk, waits for the pose, and checks
 * she's still at it when the shutter goes. At most one photo of each kind per walk.
 */
export class PhotoSpotter {
  readonly taken = new Set<PhotoKind>();
  private pending: { kind: PhotoKind; left: number } | null = null;
  private nice = 0;
  private gap = 0;

  constructor(private readonly light: Daylight) {}

  /** A photo's on its way (the camera eases in for it). */
  get aiming(): boolean {
    return this.pending !== null;
  }

  onEvent(e: SimEvent): void {
    switch (e.type) {
      case 'behaviorStart':
        if (e.behavior === 'plant') this.cue('strike');
        else if (e.behavior === 'flop') this.cue('flop');
        break;
      case 'catSpotted':
        // The stare-down, before either of them bolts.
        if (!e.ignored) this.cue('cat');
        break;
      case 'heldFirm':
        this.cue('held');
        break;
      case 'moodShift':
        if (e.state === 'happy') this.cue('smile');
        break;
      case 'greetSniff':
        this.cue('friend');
        break;
      case 'birdsFlew':
        this.cue('birds');
        break;
      case 'scream':
        this.cue('scream');
        break;
      case 'umbrellaShare':
        this.cue('umbrella');
        break;
      default:
        break;
    }
  }

  /** Once per frame: the photo to take right now, or null. */
  update(sim: WalkSim, dt: number): PhotoKind | null {
    this.gap = Math.max(0, this.gap - dt);
    if (sim.visit || sim.won || sim.timeUp) {
      this.pending = null;
      this.nice = 0;
      return null;
    }
    const { shiba, owner } = sim;
    const calm =
      shiba.behavior === 'trot' && !shiba.recovering && !shiba.screaming && !sim.weather.raining;
    this.nice =
      calm &&
      !sim.leash.taut &&
      Math.abs(owner.actualVelocity) > 0.6 &&
      shiba.moodState !== 'grumpy'
        ? this.nice + dt
        : 0;
    if (!this.pending) {
      if (shiba.behavior === 'scent' && shiba.sniffedTarget) this.cue('scent');
      else if (
        this.light === 'evening' &&
        calm &&
        this.nice > 1.5 &&
        sim.time / sim.deadline > SUNSET_AT
      )
        this.cue('sunset');
      else if (this.nice > TOGETHER_S) this.cue('together');
    }
    const p = this.pending;
    if (!p) return null;
    p.left -= dt;
    if (p.left > 0 || this.gap > 0) return null;
    this.pending = null;
    if (!stillAtIt(p.kind, sim)) return null;
    this.taken.add(p.kind);
    this.gap = GAP_S;
    return p.kind;
  }

  private cue(kind: PhotoKind): void {
    if (this.taken.has(kind)) return;
    // Two at once: the better one.
    if (this.pending && MOMENTS[this.pending.kind].weight >= MOMENTS[kind].weight) return;
    this.pending = { kind, left: MOMENTS[kind].delay };
  }
}

/** The moment can pass while we wait for the pose: called off, cut short, gone indoors. */
function stillAtIt(kind: PhotoKind, sim: WalkSim): boolean {
  const { shiba } = sim;
  switch (kind) {
    case 'cat': {
      // (With the cat in it.)
      const { width, lead } = MOMENTS.cat;
      const ahead = (width * (0.5 + lead)) / PX_PER_M - 0.4;
      return (
        shiba.behavior === 'chase' &&
        sim.cats.some((c) => {
          const d = (c.x - shiba.x) * shiba.facing;
          return d > -0.5 && d < ahead;
        })
      );
    }
    case 'strike':
      return shiba.behavior === 'plant';
    case 'flop':
      return shiba.behavior === 'flop';
    case 'friend':
      return shiba.behavior === 'greet';
    case 'scent':
      return shiba.behavior === 'scent';
    case 'scream':
      return shiba.screaming;
    case 'umbrella':
      return sim.sharingUmbrella;
    case 'smile':
      return shiba.moodState === 'happy' && shiba.behavior === 'trot';
    default:
      return true;
  }
}

/** The walk's best `n`: what's new to the album first, then by how special it is. */
export function bestOf<T extends { kind: PhotoKind; fresh: boolean }>(
  photos: readonly T[],
  n: number,
): T[] {
  const score = (p: T) => MOMENTS[p.kind].weight + (p.fresh ? 20 : 0);
  const best = new Set([...photos].sort((a, b) => score(b) - score(a)).slice(0, n));
  return photos.filter((p) => best.has(p)); // (in the order they happened)
}
