import { TUNING } from './tuning';
import type { BehaviorId } from './types';

export interface UtilityContext {
  mood: number;
  energy: number;
  bond01: number;
}

export interface MotionContext {
  ownerVelocity: number;
  /** Owner's walking direction; "ahead" for the shiba means this way. */
  heading: 1 | -1;
  /** shiba.x - owner.x */
  offset: number;
  /** target.x - shiba.x for stimulus-driven behaviors (0 = no target). */
  toTarget: number;
  /** Where she trots relative to the owner (m, along heading): normally S.trotOffset, closer under a shared umbrella. */
  trotOffset: number;
  /** Seconds into this phase of the behavior. */
  t: number;
}

export interface BehaviorDef {
  id: BehaviorId;
  /** Cooperative behaviors don't fight the owner; the rest can be waited out, lured or pulled out of. */
  cooperative: boolean;
  /** Seconds of readable anticipation before the behavior takes effect. */
  tell: number;
  duration: readonly [number, number];
  /** Leash resistance weight: how hard this behavior is to move. */
  anchor: number;
  /** How much pulling it takes to break (0..1). */
  resolve: number;
  /** Facing relative to the owner's heading (-1 = turned around), or toward her target. */
  facing: 1 | -1 | 'target';
  /** Selection score; 0 = never chosen by the brain on its own. */
  utility(ctx: UtilityContext): number;
  /** Desired absolute velocity along the street (m/s). Relative behaviors scale by heading. */
  desiredVelocity(ctx: MotionContext): number;
}

const S = TUNING.shiba;
const SNOW = TUNING.snow;

const follow = (ctx: MotionContext, targetOffset: number, gain: number): number =>
  ctx.ownerVelocity + gain * (targetOffset - ctx.offset);

/**
 * Placeholder behavior catalog. M1 replaces the hand-written utilities with
 * response curves over drives + stimuli (cats, dogs, rain); see docs/TECH.md.
 */
export const BEHAVIORS: Record<BehaviorId, BehaviorDef> = {
  trot: {
    id: 'trot',
    cooperative: true,
    tell: 0,
    duration: [3, 7],
    anchor: 0.35,
    resolve: 0,
    facing: 1,
    utility: (c) => 1.2 + c.bond01 * 1.6 + c.mood * 0.8,
    desiredVelocity: (c) => follow(c, c.trotOffset * c.heading, S.followGain),
  },
  lured: {
    id: 'lured',
    cooperative: true,
    tell: 0,
    duration: [TUNING.treats.lureDuration, TUNING.treats.lureDuration],
    anchor: 0.2,
    resolve: 0,
    facing: 1,
    utility: () => 0,
    desiredVelocity: (c) => follow(c, 0.9 * c.heading, S.followGain * 1.5),
  },
  pullAhead: {
    id: 'pullAhead',
    cooperative: false,
    tell: 0.6,
    duration: [3, 6],
    anchor: 1.0,
    resolve: 0.5,
    facing: 1,
    utility: (c) => 0.2 + c.energy * 1.0,
    desiredVelocity: (c) => c.ownerVelocity + 1.1 * c.heading,
  },
  sniff: {
    id: 'sniff',
    cooperative: false,
    tell: 0.7,
    duration: [3, 5],
    anchor: 1.4,
    resolve: 0.4,
    facing: 1,
    utility: () => 0.8,
    desiredVelocity: () => 0,
  },
  plant: {
    id: 'plant',
    cooperative: false,
    tell: 0.9,
    duration: [6, 10],
    anchor: 3.2,
    resolve: 1.0,
    facing: 1,
    utility: (c) => 0.2 + (1 - c.mood) * 1.2,
    desiredVelocity: () => 0,
  },
  flop: {
    id: 'flop',
    cooperative: false,
    // The shiba flop: she sinks down and lies flat on the pavement, chin down, ears
    // pinned. The heaviest refusal of all, and hard to pull out of; a tired, fed-up
    // Miwa's move, so it comes late in a walk. A treat gets her up; so does waiting.
    tell: 1.0,
    duration: [8, 12],
    anchor: 4.2,
    resolve: 1.6,
    facing: 1,
    utility: (c) => (1 - c.energy) * (0.25 + (1 - c.mood) * 1.4),
    desiredVelocity: () => 0,
  },
  chase: {
    id: 'chase',
    cooperative: false,
    // Stimulus-driven only: the tell is the stalk (crouch, ears up, stare).
    tell: 0.8,
    // A cap only: she keeps after the cat while it's on screen (ends when it's gone).
    duration: [7, 9],
    // All in: she throws her weight into it and takes a lot to stop.
    anchor: 2.3,
    resolve: 1.1,
    facing: 'target',
    utility: () => 0,
    desiredVelocity: (c) => Math.sign(c.toTarget || c.heading) * TUNING.cats.chaseSpeed,
  },
  greet: {
    id: 'greet',
    cooperative: false,
    // Tell: ears up, tail going, "♡". Then she pulls over and sniffs.
    tell: 0.6,
    duration: [3.5, 4.5],
    anchor: 1.1,
    resolve: 0.4,
    facing: 'target',
    utility: () => 0,
    // Walk up to the nose spot, easing in over the last few cm so she doesn't bump noses.
    desiredVelocity: (c) =>
      Math.sign(c.toTarget) * Math.min(TUNING.dogs.approachSpeed, Math.abs(c.toTarget) * 4),
  },
  scent: {
    id: 'scent',
    cooperative: false,
    // Tell: nose up, sampling the air, "👃". Then she goes to the post and reads it.
    tell: 0.6,
    duration: [3, 4.5],
    anchor: 1.3,
    resolve: 0.45,
    facing: 'target',
    utility: () => 0,
    desiredVelocity: (c) =>
      Math.sign(c.toTarget) * Math.min(TUNING.scent.approachSpeed, Math.abs(c.toTarget) * 4),
  },
  snub: {
    id: 'snub',
    // The shiba snub: nose in the air, walks right past. Cosmetic, costs nothing.
    cooperative: true,
    tell: 0,
    duration: [1.4, 1.8],
    anchor: 0.35,
    resolve: 0,
    facing: 1,
    utility: () => 0,
    desiredVelocity: (c) => follow(c, c.trotOffset * c.heading, S.followGain),
  },
  takeCover: {
    id: 'takeCover',
    cooperative: false,
    // Tell: ears flat, a shiver, "brr!". Then she trots to the awning and sits tight.
    tell: 0.7,
    // A cap only: it ends when the rain stops (or you lure / drag her out).
    duration: [90, 90],
    anchor: 2.4,
    resolve: 0.8,
    facing: 'target',
    utility: () => 0,
    desiredVelocity: (c) =>
      Math.sign(c.toTarget) * Math.min(TUNING.rain.seekSpeed, Math.abs(c.toTarget) * 4),
  },
  shopPull: {
    id: 'shopPull',
    cooperative: false,
    // Tell: ears up, nose to the door, tail going. Then she pulls for it and waits there,
    // tail wagging, until you go in (Enter), walk her on, or she gives up.
    tell: 0.5,
    duration: [5, 5],
    anchor: 1.6,
    resolve: 0.55,
    facing: 'target',
    utility: () => 0,
    desiredVelocity: (c) =>
      Math.sign(c.toTarget) * Math.min(TUNING.shops.pullSpeed, Math.abs(c.toTarget) * 4),
  },
  zoomies: {
    id: 'zoomies',
    cooperative: false,
    // Tell: a play-bow at the snow, "❄!!". Then flat out to and fro on the end of the leash.
    tell: 0.7,
    duration: [SNOW.zoomEvery * 2, SNOW.zoomEvery * 2],
    anchor: 0.8,
    resolve: 0.6,
    facing: 1,
    utility: () => 0,
    desiredVelocity: (c) => {
      const w = (Math.PI * 2) / SNOW.zoomEvery;
      const at = SNOW.zoomAt + SNOW.zoomReach * Math.sin(w * c.t);
      const v = SNOW.zoomReach * w * Math.cos(w * c.t);
      return follow(c, at * c.heading, SNOW.zoomGain) + v * c.heading;
    },
  },
  snowDive: {
    id: 'snowDive',
    cooperative: false,
    // Tell: crouched, ears up, listening to the snow. Then up, and in, nose first.
    tell: 0.8,
    duration: [2.6, 3.2],
    anchor: 1.2,
    resolve: 0.6,
    facing: 1,
    utility: () => 0,
    desiredVelocity: (c) => {
      if (c.t < SNOW.pounceFor) return SNOW.pounceSpeed * c.heading;
      return c.t < SNOW.pounceFor + SNOW.ploughFor ? SNOW.ploughSpeed * c.heading : 0;
    },
  },
  paw: {
    id: 'paw',
    cooperative: false,
    // Tell: ears up, tail going, "🐾". Then she goes and sits down in front of somebody, and
    // up comes a paw. She's done once they've shaken it (or never got there: this long).
    tell: 0.5,
    duration: [7, 7],
    anchor: 1.1,
    resolve: 0.4,
    facing: 'target',
    utility: () => 0,
    desiredVelocity: (c) =>
      Math.sign(c.toTarget) * Math.min(TUNING.dogs.approachSpeed, Math.abs(c.toTarget) * 4),
  },
  pet: {
    id: 'pet',
    // You asked, and she's coming: nothing naughty about it.
    cooperative: true,
    // Tell: ears soft, "♡?", or (she'll duck) ears back, "…?": a treat now wins her round.
    tell: 0.4,
    // (A cap: it's over when you've finished, or walk on: see WalkSim.stepPet.)
    duration: [14, 14],
    anchor: 0.5,
    resolve: 0,
    facing: 'target',
    utility: () => 0,
    desiredVelocity: (c) =>
      Math.sign(c.toTarget) * Math.min(TUNING.dogs.approachSpeed, Math.abs(c.toTarget) * 4),
  },
  drill: {
    id: 'drill',
    // The shiba drill: paws planted, and shake, nose to tail. (Nothing to do about it but look.)
    cooperative: true,
    tell: 0,
    duration: [TUNING.drill.lasts, TUNING.drill.lasts],
    anchor: 0.5,
    resolve: 0,
    facing: 1,
    utility: () => 0,
    desiredVelocity: () => 0,
  },
  wish: {
    id: 'wish',
    // She isn't up to anything: she's trying to tell you something. (See WalkSim.stepWish.)
    cooperative: true,
    // Tell: ears up, a look at you, a thought bubble: "…".
    tell: 0.4,
    duration: [TUNING.wish.hintFor, TUNING.wish.hintFor],
    anchor: 0.35,
    resolve: 0,
    facing: 'target',
    utility: () => 0,
    desiredVelocity: (c) =>
      Math.sign(c.toTarget) * Math.min(TUNING.dogs.approachSpeed, Math.abs(c.toTarget) * 4),
  },
  pullBack: {
    id: 'pullBack',
    cooperative: false,
    tell: 0.8,
    duration: [3, 6],
    anchor: 1.3,
    resolve: 0.6,
    facing: -1,
    utility: (c) => 0.15 + (1 - c.mood) * 0.6,
    desiredVelocity: (c) => -1.2 * c.heading,
  },
};

/** What takes her on a snowy day, and what hardly does. */
export const SNOW_BEHAVIORS: readonly BehaviorId[] = ['zoomies', 'snowDive'];
export const SULKS: readonly BehaviorId[] = ['plant', 'flop', 'pullBack'];

export const SELECTABLE_BEHAVIORS: readonly BehaviorId[] = [
  'trot',
  'pullAhead',
  'sniff',
  'plant',
  'flop',
  'pullBack',
];
