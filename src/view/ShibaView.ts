import { Container, Graphics, Point, Text, type PointData } from 'pixi.js';
import { clamp, clamp01, damp, lerp, smoothstep } from '@/core/math';
import { Spring } from '@/core/Spring';
import { TUNING } from '@/sim/tuning';
import type { FindKind } from '@/sim/Finds';
import type { WishId } from '@/sim/Wish';
import type { Shiba } from '@/sim/Shiba';
import type { BehaviorId, Feeling, MoodState, RecoverKind, SimEvent } from '@/sim/types';
import { PX_PER_M } from './projection';
import { messageBox, speechBox } from './messageBox';
import { BUBBLE, PALETTE, UI_FONT, UI_FONT_SCALE } from './palette';
import {
  Gait,
  makeLegs,
  restU,
  solveLeg,
  type LegJoints,
  type LegState,
  type Vec,
} from './rig/shibaLegs';
import {
  drawBib,
  drawCheek,
  drawCrown,
  drawEar,
  drawEye,
  drawRuff,
  drawTail,
  drawTorso,
  MIWA,
  mixColor,
  type ShibaCoat,
} from './shibaCoats';

/** What the rig reads of a shiba: Miwa's sim, or somebody driving another one. */
export type ShibaState = Pick<
  Shiba,
  | 'behavior'
  | 'phase'
  | 'x'
  | 'targetX'
  | 'actualVelocity'
  | 'facing'
  | 'mood'
  | 'moodState'
  | 'heelLeft'
  | 'focused'
  | 'misbehaving'
  | 'screaming'
  | 'recoverKind'
> &
  Partial<Pick<Shiba, 'snowy'>>;

/** Where she holds things: the front of her muzzle, from the neck pivot (px). */
const MOUTH = { u: 57, y: 3 } as const;
/** A paw held out: where (px from her middle, and up), and the wrist's bend. */
const PAW_OUT = { u: 86, lift: 58, flex: -0.42 } as const;
/** Half the leg track (px): how far left/right the legs sit when she faces the camera. */
const LEG_V = 16;
/** Fastest body turn (rad/s) standing still and at a run (a 180° turn: ~0.7 s … ~0.3 s). */
const TURN_RATE_STILL = 4.5;
const TURN_RATE_RUN = 12;
/** Torso width / length, for its silhouette when seen head-on. */
const BODY_WIDTH_RATIO = 0.4;
/** Head turned this much (rad) toward the camera in profile: a classic 3/4 illustration cheat. */
const HEAD_CHEAT = 0.3;
/** Emote bubble height above her feet: clears the ears even with her head thrown back. */
const EMOTE_Y = -218;
/** Ears sit this far either side of the skull's midline. */
const EAR_V = 13;

interface Leg {
  g: Graphics;
  state: LegState;
  /** Depth: + = camera side when facing right. */
  v: number;
  joints: LegJoints;
}

/** A head part at (u forward, v toward camera, y) from the neck pivot, with its surface normal (nu, nv). */
interface HeadPart {
  g: Container;
  u: number;
  v: number;
  y: number;
  nu: number;
  nv: number;
  z: number;
  /** Width/length ratio for forward-pointing ellipsoids (muzzle); 0 = flat surface feature. */
  stretch: number;
  /** An eye or a brow: the far one peeps round the bridge of her nose in a three-quarter view. */
  peeps?: boolean;
  lit?: Graphics;
  shade?: Graphics;
}

/** How much of its sideways tilt keeps the far eye hidden (1: till she's nearly face-on). */
const FAR_EYE = 0.45;

/** Hip joint (pose pivot): sitting tilts the body up around this point. */
const HIP = { x: -42, y: -56 } as const;
/** Body tilt (rad, nose up) and hip drop (px) at full sit; front paws stay on the ground. */
const SIT_TILT = 0.5;
const SIT_DROP = 42;
/** Body drop (px) at a full crouch (sit = -1). */
const CROUCH_PX = 60;
/** Pose leg angles (rad, + = paws back) become paw offsets along the ground at this reach. */
const LEG_REACH = 60;

/** A scripted pose over her own (see setScript). */
export interface ShibaScript {
  sit?: number;
  /** Head pitch (+ nose down, − chin up), ears (+ pricked, − back), tail. */
  head?: number;
  ears?: number;
  tail?: number;
  /** Head turned this far (rad) from where her body faces: a glance. */
  look?: number;
  /** Nose working (sniffing). */
  snuffle?: boolean;
  /** Tail wag: 0 none, 0.5 an easy wag, 1 a happy blur. */
  wag?: number;
  /** Eyes shut (asleep, or blissed out). */
  sleep?: boolean;
  /** Down in the mouth (0..1): brows up in the middle, corners turned down. */
  sad?: number;
  /** Jaw open (0..1): a howl, a yawn. */
  jaw?: number;
  /** A play-bow (0..1): elbows down, rump and tail up, looking at whoever it's for. */
  bow?: number;
  /** Nose-first in the snow (0..1): rump and tail in the air. */
  dig?: number;
  /** A front paw held out (0..1), and how far up or down it's being shaken (px, + up). */
  paw?: number;
  shake?: number;
  /** Leaning out of reach of a hand (0..1): head drawn right back into her ruff. */
  duck?: number;
}

/** A play-bow, all the way down. */
const BOW: Pose = {
  sit: 0,
  body: 0.4,
  head: -0.5,
  ears: 0.3,
  frontLegs: -0.75,
  backLegs: 0,
  tail: -0.35,
};

/** Nose down in the snow, right up to the eyes. */
const DIG: Pose = {
  sit: 0,
  body: 0.42,
  head: 0.55,
  ears: -0.15,
  frontLegs: -0.7,
  backLegs: 0,
  tail: -0.4,
};

/** Where something can sit on her head (see `wear`): facing right, from the neck pivot. */
const WEAR_AT = {
  cap: { u: 27, v: 0, y: -45, nu: 1, nv: 0, z: 3.45, stretch: 0.8 },
  nose: { u: 57, v: 0, y: -12, nu: 1, nv: 0, z: 5.5, stretch: 0.85 },
  tongue: { u: 57, v: 0, y: 1, nu: 1, nv: 0, z: 6, stretch: 0.8 },
  ear: { u: 17, v: 21, y: -43, nu: 0.45, nv: 0.89, z: 3.4, stretch: 0 },
  bridge: { u: 42, v: 0, y: -27, nu: 1, nv: 0, z: 3.6, stretch: 0.6 },
  lensNear: { u: 34, v: 13, y: -26, nu: 0.55, nv: 0.83, z: 3.7, stretch: 0 },
  lensFar: { u: 34, v: -13, y: -26, nu: 0.55, nv: -0.83, z: 3.7, stretch: 0 },
  armNear: { u: 20, v: 24, y: -28, nu: 0, nv: 1, z: 3.5, stretch: 0 },
  armFar: { u: 20, v: -24, y: -28, nu: 0, nv: -1, z: 3.5, stretch: 0 },
} as const;
export type WearSpot = keyof typeof WEAR_AT;

/** Drops the muzzle and all that's on it below the skull (and the ear beyond), in order. */
const BEHIND_SKULL = 10;

interface Pose {
  /** 0 = standing, 1 = sitting on her haunches. */
  sit: number;
  body: number;
  head: number;
  ears: number;
  frontLegs: number;
  backLegs: number;
  tail: number;
}

const POSE_KEYS = ['sit', 'body', 'head', 'ears', 'frontLegs', 'backLegs', 'tail'] as const;
const NEUTRAL: Pose = { sit: 0, body: 0, head: 0, ears: 0, frontLegs: 0, backLegs: 0, tail: 0 };

/** Target poses per behavior while active. Tells override ears/head for readability. */
const ACTIVE_POSES: Record<BehaviorId, Partial<Pose>> = {
  trot: {},
  // The drill: braced on four planted paws, a little low, chin tucked.
  drill: { sit: -0.25, head: 0.14, frontLegs: -0.18, backLegs: 0.2 },
  lured: { head: -0.25, ears: 0.15 },
  pullAhead: { body: 0.1, head: 0.12, ears: 0.25, backLegs: 0.2 },
  sniff: { head: 0.6, body: 0.08, ears: 0.1 },
  // The full stop: a sit-down strike. Chin up, ears back, not moving.
  plant: { sit: 1, head: 0.3, ears: -0.6, tail: 0.25 },
  // The flop: belly flat on the pavement, front legs out ahead, hind legs splayed out
  // behind, chin down, ears pinned. A pancake of refusal.
  flop: { sit: -0.8, frontLegs: -1.4, backLegs: 1.0, head: 0.42, ears: -0.8, tail: 0.35 },
  pullBack: { body: 0.06, head: 0.1, ears: -0.2 },
  // Full sprint at the cat: stretched out, head low and forward, ears pricked.
  chase: { body: 0.12, head: 0.05, ears: 0.5, backLegs: 0.3, frontLegs: -0.15 },
  // Saying hi: nose down toward the other dog, ears soft, tail going (see wag).
  greet: { head: 0.3, ears: 0.2, body: 0.04 },
  // The snub: chin up, ears back a touch, walking right past.
  snub: { head: -0.4, ears: -0.25, tail: 0.1 },
  // Hurrying out of the rain: ears pinned, head tucked, tail down. Sits tight once under cover.
  takeCover: { ears: -0.7, head: 0.2, body: 0.05, tail: 0.3 },
  // Wants into that shop: ears up, nose leading, leaning into the harness.
  shopPull: { ears: 0.45, head: -0.1, body: 0.1, backLegs: 0.2 },
  // Reading the post: nose down at its foot, ears forward, tail up and busy.
  scent: { head: 0.62, ears: 0.3, body: 0.07, tail: -0.15 },
  // Flat out: low and level, ears blown back, tail streaming.
  zoomies: { body: 0.1, sit: -0.12, head: -0.02, ears: -0.55, backLegs: 0.25, tail: 0.2 },
  // (Nose-first into it, step by step: see SnowView.)
  snowDive: {},
  // (Sitting nicely, paw up: the scene's script.)
  paw: { ears: 0.3, head: -0.15 },
  pet: { ears: 0.1, head: -0.2 },
  // (Each wish has a pose of its own: the scene's script.)
  wish: { ears: 0.3 },
};

const TELL_POSES: Record<BehaviorId, Partial<Pose>> = {
  trot: {},
  drill: {},
  lured: {},
  pullAhead: { ears: 0.35, body: 0.05 },
  sniff: { head: 0.25, ears: 0.15 },
  plant: { ears: -0.45, sit: 0.18, head: 0.08 },
  // Sinking: shoulders drop, head hangs, ears go back. (The sigh is the glyph.)
  flop: { ears: -0.55, sit: -0.25, head: 0.35, tail: 0.2 },
  pullBack: { head: -0.2, ears: -0.15 },
  // The stalk: crouched, ears up and forward, locked on.
  chase: { ears: 0.55, sit: -0.12, head: 0.12, body: 0.05, tail: -0.2 },
  // Spotted a friend: perks up, head high, leaning in.
  greet: { ears: 0.45, head: -0.15, body: 0.04 },
  snub: {},
  // Rain on her back: ears flatten, she hunches (the "brr!" bubble is the glyph).
  takeCover: { ears: -0.65, head: 0.15, sit: -0.08 },
  // Caught the smell: head snaps up and round toward the door, ears pricked.
  shopPull: { ears: 0.6, head: -0.25, body: 0.03 },
  // A scent on the air: nose up and sampling, ears pricked toward the post.
  scent: { head: -0.38, ears: 0.55, body: 0.02, tail: -0.1 },
  // (A play-bow: see SnowView.)
  zoomies: { ears: 0.3 },
  // Somebody to say hello to!
  paw: { ears: 0.5, head: -0.2, body: 0.02 },
  // Me? Ears soft, a look up at you (or, not in the mood, ears back: see `wary`).
  pet: { ears: 0.15, head: -0.3 },
  // Um. Listen…
  wish: { ears: 0.5, head: -0.25 },
  // There's something under there: crouched, ears right up, staring at the spot.
  snowDive: { ears: 0.7, sit: -0.25, head: 0.3, tail: -0.3 },
};

/** At a scent spot (m): close enough that she's reading it, not walking to it. */
export const SCENT_AT = TUNING.scent.readAt;
/**
 * Recover beats (over the trot pose): proud = a glance up at you, ears soft; smug = nose in
 * the air, tail high (praised too much); huff = chin
 * up and away, ears back; content = relaxed, ears easy; deflated = head and tail drop;
 * shake = getting up from a strike (the shake does the rest).
 */
const RECOVER_POSES: Record<RecoverKind, Partial<Pose>> = {
  proud: { head: -0.32, ears: 0.15 },
  smug: { head: -0.5, ears: 0.35, tail: -0.2 },
  huff: { head: -0.4, ears: -0.55, tail: 0.15 },
  content: { head: -0.08, ears: 0.25 },
  deflated: { head: 0.28, ears: -0.4, tail: 0.3 },
  shake: { ears: -0.1 },
};
const RECOVER_GLYPHS: Record<
  RecoverKind,
  { glyph: string; color: number; seconds: number } | null
> = {
  proud: null,
  smug: null,
  huff: { glyph: 'hmph', color: 0xe08a3d, seconds: 1.1 },
  content: { glyph: '😋', color: 0x8fc6a8, seconds: 1.0 },
  deflated: { glyph: '…', color: 0xc9c1b6, seconds: 1.0 },
  shake: { glyph: '~', color: 0xc9c1b6, seconds: 0.8 },
};

/** How far her head may lead her body in a turn (rad). */
const NECK_TURN = 0.7;

/**
 * `target` (an angle) unwrapped to the turn from `from` that she'd make: the short way,
 * or for a half turn (within ~20° of one), the way that swings her face past the camera.
 */
function nearestTurn(target: number, from: number): number {
  let d = target - from;
  d -= Math.PI * 2 * Math.round(d / (Math.PI * 2)); // (−π, π]
  if (Math.abs(Math.abs(d) - Math.PI) < 0.35) {
    const mid = from + d / 2;
    if (Math.cos(mid - Math.PI / 2) < 0) d -= Math.sign(d) * Math.PI * 2;
  }
  return from + d;
}

/** Mood on the trot (added over it): perky when happy, a droop when grumpy. */
const MOOD_POSES: Record<MoodState, Partial<Pose>> = {
  happy: { ears: 0.35, head: -0.12, tail: -0.2, body: -0.03 },
  okay: {},
  grumpy: { ears: -0.7, head: 0.3, tail: 0.45, body: 0.03 },
};
/** Her bubble as her mood turns (none going back to okay). */
const MOOD_GLYPHS: Record<MoodState, { glyph: string; color: number } | null> = {
  happy: { glyph: '♪♪', color: 0xf2c46b },
  okay: null,
  grumpy: { glyph: '😤', color: 0x7d8fa6 },
};

/** Length of the post-rain shake-off (s). */
const SHAKE_S = 0.8;
/** The drill: how fast she goes (Hz), how long each part of her takes, and how far apart they start (of the whole). */
const DRILL_HZ = 6.5;
const DRILL_PART = 0.62;
const DRILL_LAG = 0.19;
/** The leap after take-off pigeons: how long, how high (px). */
const JUMP_S = 0.5;
const JUMP_PX = 46;

/** Pause between the owner speaking and Miwa's answer (s). */
const ANSWER_DELAY_S = 0.35;
/** Catching a treat: the whole snap-and-chew (s), the snap (s), chews per second. */
const CHEW_S = 0.75;
const CHEW_SNAP_S = 0.1;
const CHEW_HZ = 6;

/** What she says when she ignores a distraction (rotates so it rarely repeats). */
const IGNORE_LINES = ['ignore', 'whatever', 'no care', 'meh', 'nope'] as const;

/** Reaction bubbles: every distraction gets a readable feeling (glyph + colour + body beat). */
const REACTIONS: Record<Exclude<Feeling, 'ignore'>, { glyph: string; color: number }> = {
  love: { glyph: '♡', color: 0xe9a3c3 },
  curious: { glyph: '?', color: 0x8fc6a8 },
  excited: { glyph: '!!', color: 0x7fb2e5 },
  wary: { glyph: 'grr', color: 0xd9a55a },
  startled: { glyph: '?!', color: 0xe0a24a },
  wet: { glyph: '😖 brr!', color: 0x8fb3d9 },
  nope: { glyph: 'nope', color: 0xe08a3d },
};

/** Her face when the rain starts (she hates it) and when it stops (all smiles). */
const RAIN_FACES = { start: '😖', stop: '😄' } as const;

/** What she makes of each surprise. */
const FIND_GLYPHS: Record<FindKind, { glyph: string; color: number }> = {
  glove: { glyph: '✨!', color: 0xf2c46b },
  wallet: { glyph: '✨!', color: 0xf2c46b },
  biscuits: { glyph: '😋', color: 0xf2c46b },
  ball: { glyph: '✨!!', color: 0xc9da5c },
  stick: { glyph: '✨!!', color: 0xe3b778 },
  butterfly: { glyph: '✨?', color: 0x9fd0ee },
  kittens: { glyph: '♡ ♡', color: 0xe9a3c3 },
  pigeon: { glyph: '…?!', color: 0xc9c1b6 },
  friend: { glyph: '♡♪', color: 0xe9a3c3 },
  puppy: { glyph: '♡!', color: 0xe9a3c3 },
};

/** You'd like to stroke her: she would, she'd rather not; and how she takes it, by her mood. */
const PET_ASK = { yes: { glyph: '♡?', color: 0xe9a3c3 }, no: { glyph: '…?', color: 0xe08a3d } };
const PET_GLYPHS: Record<MoodState, string> = { happy: '♡♡', okay: '…♡', grumpy: '…fine' };
/** Her head, ducking: this far back and down (px). */
const DUCK = { back: 27, down: 21 } as const;
/** Where a hand goes on her head (u along it, y up): it strokes from her brow back to her ruff. */
const STROKE = { from: { u: 27, y: -47 }, to: { u: -4, y: -42 }, rise: 6 } as const;

/** What's on her mind: said a little more plainly each time (thought, rather than said). */
const WISH_COLOR = 0xb9a7e6;
const WISH_COME_TRUE = '♡♡!!';
const WISH_THOUGHTS: Record<WishId, readonly [string, string, string]> = {
  stroke: ['…', '…♡', '✋♡?'],
  howl: ['…', 'aw…', 'awoo?'],
  sit: ['…', 'ahh…', 'sit?'],
  stick: ['…', 'but…', 'stick!'],
};

/** Zoomies with no snow about: it's the puppy who started it. */
const ROMP = { glyph: '♪!!', color: 0xf2c46b };

/** Accessibility "assist tells": a glyph per intent, so tells never rely on animation alone. */
const TELL_GLYPHS: Partial<Record<BehaviorId, { glyph: string; color: number }>> = {
  pullAhead: { glyph: '!', color: 0xf2b544 },
  sniff: { glyph: '?', color: 0x8fc6a8 },
  plant: { glyph: '…', color: 0xe0533d },
  flop: { glyph: '😩', color: 0xc9a0dc },
  pullBack: { glyph: '!?', color: 0xe08a3d },
  chase: { glyph: '!!', color: 0x7fb2e5 },
  shopPull: { glyph: '♡!', color: 0xf2a65a },
  scent: { glyph: '👃', color: 0xd8c97a },
  zoomies: { glyph: '❄!!', color: 0x8fc3ec },
  snowDive: { glyph: '❄?', color: 0x8fc3ec },
  paw: { glyph: '🐾!', color: 0xe9a3c3 },
};

/**
 * Placeholder rig for the shiba (red coat, cream urajiro markings).
 * Springs on every joint give the organic overshoot that sells "alive".
 */
export class ShibaView {
  readonly root = new Container();
  /** Body pose; pivots at the hip. Children are depth-sorted parts (see `project`). */
  private readonly pose = new Container({ sortableChildren: true });
  private readonly shadow = new Graphics();
  private readonly bodyG = new Graphics();
  /** Chest fur seen head-on: a cream shield under the chin. */
  private readonly bib = new Graphics();
  /**
   * The same chest fur in profile: a crescent along the front of the chest (its edge
   * is the body's own outline), running down into the cream belly, under the near
   * front leg, so it reads as fur on the body rather than a patch stuck on it.
   */
  private readonly bibSide = new Graphics();
  /** Neck pivot: nods; holds the 2.5D head parts. */
  private readonly head = new Container({ sortableChildren: true });
  private readonly headParts: HeadPart[] = [];
  private readonly eyesOpen: Graphics[] = [];
  private readonly eyesShut: Graphics[] = [];
  private mouth!: HeadPart;
  /** The line of her mouth, and her two brows. */
  private lips!: HeadPart;
  private readonly brows: HeadPart[] = [];
  private noseG!: Container;
  private ignoreCount = 0;
  private wetness = 0;
  private script: ShibaScript | null = null;
  private yawOverride: number | null = null;
  private depthWalk = 0;
  private offering: Leg | null = null;
  /** She's coming to be stroked, but she'll duck. */
  private wary = false;
  private shakeT = 0;
  /** …of so long, this hard (a proper drill: 1). */
  private shakeFor = SHAKE_S;
  private shakeHard = 1;
  /** Little marks flying off her as she goes. */
  private readonly shakeG = new Graphics();
  /** A paw just landed (for footstep sounds). */
  onFootfall: (() => void) | null = null;
  /** A leap up after pigeons as they take off: seconds into it (−1 = on the ground). */
  private jumpT = -1;
  private jumpWanted = false;
  private jumpPx: number = JUMP_PX;
  private airborne = false;
  private pendingAnswer: { glyph: string; color: number; seconds: number; delay: number } | null =
    null;
  private sniffTarget: PointData | null = null;
  private carrying: HeadPart | null = null;
  private readonly worn = new Map<WearSpot, HeadPart>();
  /** Stuck on her side (the one toward us when she faces right). */
  private flank: Container | null = null;
  /** A paw just came down here (global; `side`: 1 nearer us, −1 the far one): for prints. */
  readonly onPawDown: ((p: Point, side: number) => void)[] = [];
  /** The scent ahead comes with something lying there: a brighter tell. */
  private onto = false;
  /** A treat in the air: her eyes and nose follow it in (global point). */
  private treatTarget: PointData | null = null;
  /** ...and her jaw opens for it as it comes in (0..1). */
  private treatOpen = 0;
  /** Counting down from the catch: the snap, then a few chews. */
  private chewT = 0;
  private readonly tmp = new Point();
  private readonly ears: HeadPart[] = [];
  private readonly tail = new Container();
  private readonly legs: Leg[] = [];
  private readonly legVs: number[] = [];
  private lastScale = 1;
  private readonly collar = new Container();
  private readonly emote = new Container({ label: BUBBLE });
  private readonly emoteText: Text;
  private readonly emoteBubble = new Graphics();

  private gait = 0;
  private readonly gaitModel = new Gait();
  private time = 0;
  private readonly springs = {
    sit: new Spring(0, 70, 13),
    body: new Spring(0, 120, 14),
    head: new Spring(0, 140, 12),
    ears: new Spring(0, 260, 10),
    frontLegs: new Spring(0, 160, 16),
    backLegs: new Spring(0, 160, 16),
    tail: new Spring(0, 120, 8),
    duck: new Spring(0, 190, 17),
    /** Body yaw: 0 = facing right, π = facing left; always turns toward the camera. */
    yaw: new Spring(0, 120, 21),
    /** Head yaw leads the body (she looks where she's going first). */
    headYaw: new Spring(0, 320, 34),
    emote: new Spring(0, 300, 18),
    /** Jaw opening for the scream (0..1). */
    mouth: new Spring(0, 260, 20),
    sad: new Spring(0, 90, 19),
    paw: new Spring(0, 130, 17),
  };
  private emoteTimer = 0;
  private emoteKey = '';
  private readonly creamShade: number;
  private throat: Container | null = null;
  private readonly scratch = new Point();

  constructor(private readonly coat: ShibaCoat = MIWA) {
    this.creamShade = coat.creamShade ?? 0xe6d3b6;
    this.shadow.ellipse(0, 0, 72, 11).fill({ color: 0x000000, alpha: 0.18 });

    // Legs: near pair (camera side when facing right) then far pair; jointed, see shibaLegs.
    makeLegs(0, 0).forEach((state, i) => {
      const g = new Graphics();
      this.pose.addChild(g);
      const joints: LegJoints = {
        top: { u: 0, y: 0 },
        mid: { u: 0, y: 0 },
        low: { u: 0, y: 0 },
        paw: { u: 0, y: 0 },
      };
      this.legs.push({ g, state, v: i < 2 ? LEG_V : -LEG_V, joints });
      this.legVs.push(i < 2 ? LEG_V : -LEG_V);
    });

    this.tail.position.set(-60, -92);
    const curl = new Graphics();
    drawTail(curl, this.coat);
    this.tail.addChild(curl);

    // Torso: an ellipsoid, so it narrows to its real width (not to zero) when seen head-on.
    drawTorso(this.bodyG, this.coat);
    drawBib(this.bib, this.coat);
    this.bib.y = -70;
    // (Torso ellipse: centre (0, −74), radii 72 × 32. In bibSide's frame, origin (48, −70).)
    const edge = (deg: number) => {
      const a = (deg * Math.PI) / 180;
      return [-48 + 72 * Math.cos(a), -4 + 32 * Math.sin(a)] as const;
    };
    const side = this.bibSide;
    drawRuff(side, this.coat);
    const [x0, y0] = edge(-62);
    side.moveTo(-20, -34).lineTo(x0, y0);
    for (let d = -55; d <= 76; d += 7) side.lineTo(...edge(d));
    side
      .bezierCurveTo(-26, 18, 4, 10, 2, -8) // back up the inside of the chest…
      .bezierCurveTo(0, -20, -10, -30, -20, -34) // …to the throat under the jaw
      .fill(this.coat.cream);
    side.y = -70;

    this.collar.position.set(48, -96);
    this.collar.addChild(
      new Graphics()
        .roundRect(-7, -18, 14, 36, 7)
        .fill(this.coat.collar)
        .circle(4, 20, 6)
        .fill(this.coat.tag),
    );

    this.head.position.set(46, -92);
    this.buildHead();
    this.head.scale.set(this.coat.puppy?.head ?? 1);

    this.pose.addChild(
      this.tail,
      this.bodyG,
      this.bibSide,
      this.bib,
      this.collar,
      this.head,
      this.shakeG,
    );
    this.shakeG.zIndex = 200;
    this.pose.pivot.set(HIP.x, HIP.y);
    this.pose.position.set(HIP.x, HIP.y);

    this.emote.position.set(30, EMOTE_Y);
    this.emoteText = new Text({
      text: '',
      style: {
        fontFamily: UI_FONT,
        fontSize: 34 * UI_FONT_SCALE,
        fontWeight: '600',
        fill: PALETTE.ui.text,
      },
    });
    this.emoteText.anchor.set(0.5);
    this.emote.addChild(this.emoteBubble, this.emoteText);
    this.emote.scale.set(0);

    this.root.addChild(this.shadow, this.pose, this.emote);
  }

  /** Face a scripted direction (rad; 0 = right, π = left, π/2 = camera, −π/2 = away), or null. */
  setYawOverride(yaw: number | null): void {
    this.yawOverride = yaw;
  }

  /**
   * A scripted pose over her own (in a shop: sniffing the shelves, sitting, watching
   * the owner), or null. Unset fields keep what her behavior wants.
   */
  setScript(script: ShibaScript | null): void {
    this.script = script;
  }

  /** Walking toward/away from the camera at this speed (m/s): legs go, no x travel. */
  setDepthWalk(speed: number): void {
    this.depthWalk = speed;
  }

  /** 0..1: how much rain is falling on her (0 under an awning). Drives the shiver. */
  setWetness(w: number): void {
    this.wetness = w;
  }

  update(shiba: ShibaState, movedPx: number, frameDt: number): void {
    const dt = frameDt;
    this.time += dt;
    // Braced behaviors skid instead of stepping: legs hold the pose, dust sells the slide.
    const skidding = this.isSkidding(shiba);
    const speed = skidding
      ? 0
      : clamp01(Math.max(Math.abs(shiba.actualVelocity), this.depthWalk) / 1.4);

    const target: Pose = {
      ...NEUTRAL,
      ...(shiba.phase === 'tell' ? TELL_POSES[shiba.behavior] : ACTIVE_POSES[shiba.behavior]),
    };
    if (shiba.behavior === 'pet' && this.wary) target.ears = -0.5;
    if (shiba.behavior === 'takeCover' && shiba.phase !== 'tell' && speed < 0.15) {
      target.sit = 1; // made it under the awning: sits tight
      target.head = 0.05;
    }
    if (shiba.behavior === 'shopPull' && shiba.phase !== 'tell' && speed < 0.15) {
      // At the door: sits up pretty, looking at it, tail going (please?).
      target.sit = 0.8;
      target.head = -0.2;
      target.ears = 0.5;
    }
    // Her mood, worn on the trot: perky when happy (ears up, tail high), a droop when
    // grumpy (ears back, head low, tail down). At heel (praised, or a treat) she
    // keeps glancing up at you: that's what "attentive" looks like.
    const trotting = shiba.behavior === 'trot' && !shiba.recoverKind;
    if (trotting) {
      const mood = MOOD_POSES[shiba.moodState];
      for (const k of Object.keys(mood) as (keyof Pose)[]) target[k] += mood[k] ?? 0;
      if (shiba.heelLeft > 0) {
        const glance = 0.5 + 0.5 * Math.sin(this.time * 2.2);
        target.head += -0.5 * glance;
        target.ears += 0.2;
      }
    }
    // The recover beat: how she takes the end of a strike, over her trot.
    const rk = shiba.recoverKind;
    if (rk && !shiba.screaming) Object.assign(target, RECOVER_POSES[rk]);
    if (shiba.screaming) {
      // The scream: chest up, head thrown back, ears pinned, jaw wide.
      target.head = -0.6;
      target.ears = -0.75;
      target.body = -0.06;
      target.sit = 0;
    }
    const sc = this.script;
    const asleep = sc?.sleep === true || (this.shakeT > 0 && this.shakeHard >= 1);
    for (const e of this.eyesOpen) e.visible = !asleep;
    for (const e of this.eyesShut) e.visible = asleep;
    if (sc) {
      for (const k of ['sit', 'head', 'ears', 'tail'] as const) {
        const v = sc[k];
        if (v !== undefined) target[k] = v;
      }
      if (sc.bow) for (const k of POSE_KEYS) target[k] = lerp(target[k], BOW[k], sc.bow);
      if (sc.dig) for (const k of POSE_KEYS) target[k] = lerp(target[k], DIG[k], sc.dig);
    }
    const duck = this.springs.duck.update(sc?.duck ?? 0, dt);
    target.body -= 0.2 * duck;
    const happy = !shiba.misbehaving && shiba.moodState !== 'grumpy' && shiba.mood > 0.5;
    const eager =
      shiba.behavior === 'lured' ||
      shiba.behavior === 'greet' ||
      shiba.behavior === 'paw' ||
      (shiba.behavior === 'pet' && !this.wary) ||
      shiba.behavior === 'shopPull' ||
      rk === 'proud' ||
      rk === 'content' ||
      (shiba.focused && shiba.behavior === 'trot'); // (eyes on your pocket)
    const sulking = rk === 'huff' || rk === 'deflated'; // (no wag: she's not having it)
    const wagRate = sc?.wag ?? ((happy || eager) && !sulking ? (eager ? 1 : 0.5) : 0);
    const wag =
      wagRate > 0
        ? Math.sin(this.time * lerp(12, 22, clamp01(wagRate * 2 - 1))) *
          0.18 *
          Math.min(1, wagRate * 2)
        : 0;

    const s = this.springs;
    // Turning: yaw toward the target side, always swinging the face past the camera.
    // Scripted turns (doorways) override the facing: +π/2 faces the camera, −π/2 faces away.
    // The short way round (a quarter turn is a quarter turn, never three), except a half
    // turn, which always swings her face past the camera (through +π/2).
    const yawTarget = nearestTurn(
      this.yawOverride ?? (shiba.facing > 0 ? 0 : Math.PI),
      s.yaw.value,
    );
    // Her feet have to shuffle round as she turns: slow (or standing) she can't spin
    // faster than they step; at a run she wheels round quickly. (Moving at all counts:
    // along the street, toward or away from the camera, or across a shop.)
    const turnSpeed = Math.max(
      Math.abs(shiba.actualVelocity),
      this.depthWalk,
      Math.abs(movedPx) / Math.max(dt, 1e-6) / PX_PER_M,
    );
    const prevYaw = s.yaw.value;
    s.yaw.update(yawTarget, dt);
    const maxTurn =
      lerp(TURN_RATE_STILL, TURN_RATE_RUN, clamp01(turnSpeed / 2)) *
      (this.gaitModel.blocked
        ? lerp(0.25, 1, clamp01(turnSpeed / 0.8)) // (wait for a paw; not at a run)
        : 1) *
      dt;
    if (Math.abs(s.yaw.value - prevYaw) > maxTurn) {
      s.yaw.value = prevYaw + Math.sign(s.yaw.value - prevYaw) * maxTurn;
      s.yaw.velocity = Math.sign(s.yaw.velocity) * Math.min(Math.abs(s.yaw.velocity), maxTurn / dt);
    }
    const yaw = s.yaw.value;
    // The head leads a turn, but only as far as a neck goes: it never faces one way
    // while her body faces another.
    // (A scripted glance turns the head alone, as far as the neck goes.)
    s.headYaw.update(yawTarget + (sc?.look ?? 0), dt);
    if (Math.abs(s.headYaw.value - yaw) > NECK_TURN) {
      s.headYaw.value = yaw + Math.sign(s.headYaw.value - yaw) * NECK_TURN;
      s.headYaw.velocity = s.yaw.velocity;
    }
    const headYaw = s.headYaw.value;
    const cy = Math.cos(yaw);
    const sy = Math.sin(yaw);
    const flipSign = cy >= 0 ? 1 : -1;

    // Negative "sit" is a crouch (the stalk): body lowers, legs fold a little.
    const sitRaw = s.sit.update(target.sit, dt);
    const sit = Math.max(0, sitRaw);
    const crouchPx = Math.max(0, -sitRaw) * CROUCH_PX;
    const tilt = -SIT_TILT * sit;
    // Pitch happens in the body's own plane: it reads as a rotation only in profile.
    // Out in the rain she shivers; when it stops she shakes off nose to tail.
    this.shakeT = Math.max(0, this.shakeT - dt);
    // Head first, then her shoulders and back, then the tail: each a bit behind the last.
    const at = this.shakeT > 0 ? 1 - this.shakeT / this.shakeFor : -1;
    const wave = (part: number): number => {
      const u = (at - part * DRILL_LAG) / DRILL_PART;
      if (at < 0 || u <= 0 || u >= 1) return 0;
      const swing = Math.sin((this.time - part * 0.05) * Math.PI * 2 * DRILL_HZ);
      return swing * Math.sin(u * Math.PI) ** 0.6 * this.shakeHard;
    };
    const [headShake, bodyShake, tailShake] = [wave(0), wave(1), wave(2)];
    const shake = bodyShake * 0.035;
    const shiver = Math.sin(this.time * 61) * 0.012 * this.wetness;
    // The leap: up off all fours, nose high at take-off, levelling as she comes down.
    if (this.jumpWanted) {
      if (shiba.behavior === 'chase' && this.jumpT < 0 && sit < 0.05) this.hop(JUMP_PX);
      this.jumpWanted = false;
    }
    let jumpY = 0;
    let jumpPitch = 0;
    if (this.jumpT >= 0) {
      const u = this.jumpT / JUMP_S;
      jumpY = Math.sin(Math.PI * u) * this.jumpPx;
      jumpPitch = -0.45 * (this.jumpPx / JUMP_PX) * Math.sin(Math.PI * u) * (1.2 - u);
      this.jumpT += dt;
      if (this.jumpT >= JUMP_S) {
        this.jumpT = -1;
        s.body.impulse(1.6); // landing: the chest drops onto the front paws
      }
    }
    const bodyPitch = s.body.update(target.body, dt) + jumpPitch;
    this.pose.rotation = (bodyPitch + tilt + shake + shiver) * cy;
    this.pose.pivot.x = HIP.x * cy;
    this.pose.x = HIP.x * cy;
    // Caught a treat: a snap (jaw open as it arrives), then a few quick chews.
    this.chewT = Math.max(0, this.chewT - dt);
    const chewing = this.chewT > 0 ? CHEW_S - this.chewT : -1;
    // (Open as it comes in; the catch snaps the jaw shut, then the chews.)
    const chewOpen =
      chewing < 0
        ? this.treatOpen
        : chewing < CHEW_SNAP_S
          ? 0
          : 0.3 * Math.max(0, Math.sin((chewing - CHEW_SNAP_S) * Math.PI * 2 * CHEW_HZ));
    const open = clamp01(
      s.mouth.update(shiba.screaming ? 1 : Math.max(chewOpen, sc?.jaw ?? 0), dt),
    );
    const nod =
      s.head.update(this.sniffPitch(cy) ?? target.head, dt) +
      (this.sniffTarget || sc?.snuffle ? Math.sin(this.time * 19) * 0.045 : 0) + // snuffling
      Math.sin(this.gait * 2) * 0.03 * speed +
      Math.sin(this.time * 52) * 0.035 * open; // a full-body yell trembles
    const ear = s.ears.update(target.ears, dt) - headShake * 1.25;
    this.tail.rotation = (s.tail.update(target.tail, dt) + wag + tailShake * 1.05) * cy;

    // ---- 2.5D projection of every part: screen x = u·cos − v·sin, depth = u·sin + v·cos.
    this.bodyG.scale.x = flipSign * Math.hypot(cy, BODY_WIDTH_RATIO * sy);
    // (Her coat goes one way and then the other round her: from the side, it swells and tucks.)
    this.bodyG.scale.y = 1 + bodyShake * 0.11;
    this.bodyG.skew.x = bodyShake * 0.17;
    this.bodyG.zIndex = 0;
    // Chest fur: the crescent in profile, the shield as she turns to face the camera.
    // (A short crossfade, only mid-turn: held part-way, the two half-transparent shapes
    // read as a ghost over her chest and legs.)
    const facingCam = smoothstep(clamp01((sy - 0.62) / 0.12));
    this.bib.x = 48 * cy;
    this.bib.scale.x = flipSign * lerp(1, 1.15, sy);
    this.bib.alpha = facingCam;
    this.bib.visible = facingCam > 0.01;
    // (Head-on, over the tops of the front legs; sitting, they're further out in front.)
    this.bib.zIndex = 48 * sy + 1 + 13 * sit; // (under her collar)
    this.bibSide.x = 48 * cy;
    this.bibSide.scale.x = flipSign * Math.max(Math.abs(cy), 0.3);
    this.bibSide.alpha = 1 - facingCam;
    this.bibSide.visible = facingCam < 0.99 && sy > -0.6;
    // Part of the torso's surface: over the body, under the near front leg.
    this.bibSide.zIndex = 0.5;
    this.tail.x = -60 * cy;
    this.tail.scale.x = flipSign * Math.max(Math.abs(cy), 0.55);
    this.tail.zIndex = -60 * sy - 6;
    this.collar.x = 48 * cy;
    this.collar.rotation = -0.35 * cy;
    const wide = Math.max(Math.abs(cy), 0.35);
    this.collar.scale.x = flipSign * wide;
    if (this.throat) this.throat.scale.x = 1 / wide;
    // (Her shoulders take her head with them, and her coat her bib and collar.)
    const sway = bodyShake * 7;
    this.bibSide.x += sway * 0.6;
    this.collar.x += sway;
    this.head.x = (46 - DUCK.back * duck) * cy + sway;
    this.head.y = -92 + DUCK.down * duck + Math.abs(headShake) * 5;
    this.head.rotation = (nod + headShake * 0.3) * cy;
    this.head.zIndex = 46 * sy + 20;
    this.collar.zIndex = this.head.zIndex - 0.5;
    // Sitting, the chest is in front and the forelegs come down from under it (their
    // tops drawn over the cream read as orange chevrons on her chest).
    if (sit > 0.45) this.bibSide.zIndex = this.collar.zIndex - 0.5;
    this.shadow.scale.x = Math.hypot(cy, 0.45 * sy);
    this.poseHead(headYaw + headShake * 0.95, ear);
    this.drawShake(cy, Math.abs(headShake), Math.abs(bodyShake), Math.abs(tailShake));
    const sad = clamp01(s.sad.update(sc?.sad ?? 0, dt));
    this.lips.g.scale.y = 1 - 2.1 * sad;
    for (const { g } of this.brows)
      // (up at the nose end)
      g.rotation = 0.65 * sad * clamp((g.x - this.noseG.x) / 8, -1, 1);
    this.mouth.g.scale.y = open;
    this.mouth.g.visible &&= open > 0.04;

    // Legs: paws planted on the ground while they bear weight (see rig/shibaLegs.ts).
    const front = s.frontLegs.update(target.frontLegs, dt);
    const back = s.backLegs.update(target.backLegs, dt);
    // Ground travel in her own frame. Root-local px; along her body by the way she's
    // drawn (mid-turn the sim's facing has already flipped while she hasn't).
    const rootScale = Math.max(0.1, this.root.scale.x);
    const screenDx = skidding ? 0 : movedPx / rootScale;
    const along = Math.abs(cy) > 0.3 ? Math.sign(cy) : shiba.facing;
    const depthPx = this.depthWalk * PX_PER_M * dt;
    const forwardPx = screenDx * along + depthPx * Math.abs(sy);
    const groundSpeed = Math.abs(shiba.actualVelocity) + this.depthWalk;
    const bodyAngle = bodyPitch + tilt + shake + shiver;
    const breathe = 1 + Math.sin(this.time * 3.2) * 0.012;
    // Body bob: lowest as the paws take weight (twice a cycle).
    const moveAmt = skidding ? 0 : clamp01(groundSpeed / 0.6);
    const bob = (0.5 + 0.5 * Math.cos(this.gaitModel.phase * Math.PI * 4)) * 3 * moveAmt;
    const poseY = HIP.y + SIT_DROP * sit + crouchPx - bob - jumpY;
    // Sitting: front paws under the (raised) shoulders, hind paws forward under the haunch.
    const shoulderU = (u: number) => HIP.x + (u + 6 - HIP.x) * Math.cos(tilt) + 10 * Math.sin(tilt);
    const rest = this.legs.map(({ state: l }) => {
      const base = l.front
        ? lerp(restU(true, l.u), shoulderU(l.u), sit)
        : lerp(restU(false, l.u), l.u + 22, sit);
      return base - Math.sin(l.front ? front : back) * LEG_REACH;
    });
    const swinging = this.legs.map((l) => l.state.swing >= 0);
    this.gaitModel.step(
      this.legs.map((l) => l.state),
      {
        forwardPx,
        speed: groundSpeed,
        dt,
        hold: skidding || (sit > 0.05 && target.sit > 0.05) || jumpY > 0, // (getting up on the move, she steps)
        rest,
        pin: {
          screenDx,
          depthPx,
          yaw,
          v: this.legVs,
          rescale: this.lastScale / rootScale,
          fast: groundSpeed > 1.2,
        },
      },
    );
    // A paw just landed (one tick per frame, however many touched down together).
    if (this.legs.some((l, i) => swinging[i] && l.state.swing < 0)) this.onFootfall?.();
    const landed = this.legs.filter((l, i) => swinging[i] && l.state.swing < 0);
    if (jumpY > 0 || this.airborne) {
      // Airborne: every paw leaves the ground with her, legs folding up under her (and
      // planted again, flat, the moment she lands).
      const k = jumpY / JUMP_PX;
      for (const { state: l } of this.legs) {
        if (l.swing >= 0) continue; // (a paw mid-step keeps its own arc)
        l.lift = jumpY * 0.8;
        l.flex = 0.75 * k;
      }
      this.airborne = jumpY > 0;
    }
    this.shadow.scale.y = 1 - 0.35 * (jumpY / JUMP_PX);
    this.shadow.alpha = 1 - 0.4 * (jumpY / JUMP_PX);
    this.lastScale = rootScale;
    this.gait = this.gaitModel.phase * Math.PI * 2;
    // Root frame → the body's frame (which pitches about the hip when she sits).
    // (The pitch she's drawn with: the pose turns by angle·cos(yaw) in mirrored space,
    // i.e. by angle·|cos(yaw)| in her own frame. It only reads as a rotation in profile.)
    const pitchSeen = bodyAngle * Math.abs(cy);
    const ca = Math.cos(pitchSeen);
    const sa = Math.sin(pitchSeen);
    const toLocal = (p: Vec): Vec => {
      const du = p.u - HIP.x;
      const dy = p.y - poseY;
      return { u: HIP.x + du * ca + dy * sa, y: HIP.y + (-du * sa + dy * ca) / breathe };
    };
    const offered = this.offerPaw(sc, cy, sit, dt);
    for (const leg of this.legs) {
      const j =
        leg === offered
          ? this.solveOffered(leg, toLocal, sit, sc?.shake ?? 0)
          : solveLeg(leg.state, toLocal, sit, leg.joints);
      const z = leg.state.u * sy + leg.v * cy;
      leg.g.zIndex = z;
      this.drawLeg(leg, j, cy, sy, z > 0);
    }
    this.pose.y = poseY;
    this.pose.scale.y = breathe;
    if (this.onPawDown.length)
      for (const { joints, v } of landed) {
        const at = this.pose.toGlobal(
          this.scratch.set(joints.paw.u * cy - v * sy, joints.paw.y),
          this.tmp,
        );
        const side = Math.sign(v * cy) || 1;
        for (const f of this.onPawDown) f(at, side);
      }
    if (this.flank) {
      this.flank.x = -22 * cy;
      this.flank.scale.x = Math.max(0, cy);
      this.flank.zIndex = 0.6;
    }

    this.emoteTimer = Math.max(0, this.emoteTimer - dt);
    const pa = this.pendingAnswer;
    if (pa && (pa.delay -= dt) <= 0) {
      this.showEmote(pa.glyph, pa.color, pa.seconds);
      this.pendingAnswer = null;
    }
    const romp = shiba.behavior === 'zoomies' && !shiba.snowy;
    const ask = shiba.behavior === 'pet' ? PET_ASK[this.wary ? 'no' : 'yes'] : null;
    const tell =
      shiba.phase !== 'tell' ? undefined : (ask ?? (romp ? ROMP : TELL_GLYPHS[shiba.behavior]));
    if (tell && this.onto && shiba.behavior === 'scent') this.showEmote('👃 ✨', 0xf2c46b, 0.1);
    else if (tell) this.showEmote(tell.glyph, tell.color, 0.1);
    const emote = s.emote.pop(this.emoteTimer > 0 ? 1 : 0, dt);
    this.emote.scale.set(emote);
    this.emote.alpha = smoothstep((emote - 0.12) / 0.4); // (closing, no speck left over)
    // (Being stroked, on the side away from you, or you'd be in front of it.)
    const away = shiba.behavior === 'pet' && shiba.facing > 0;
    this.emote.x = damp(this.emote.x, away ? -50 : 30, 9, dt);
    this.emote.y = EMOTE_Y + Math.sin(this.time * 6) * 3;
  }

  onEvent(e: SimEvent): void {
    switch (e.type) {
      // The owner speaks first (her bubble); Miwa's answer follows a beat later.
      case 'praise':
        this.springs.ears.impulse(3);
        this.answer(e.spoiled ? '♛' : '♥', e.spoiled ? 0xf2c46b : PALETTE.ui.bond, 1.6);
        break;
      case 'moodShift': {
        const m = MOOD_GLYPHS[e.state];
        const thrilled = this.emoteTimer > 0 && this.emoteKey.startsWith(WISH_COME_TRUE);
        if (m && !thrilled) this.answer(m.glyph, m.color, 1.5);
        if (e.state === 'happy') this.springs.ears.impulse(4);
        if (e.state === 'grumpy') this.springs.head.impulse(2);
        break;
      }
      case 'petStart':
        this.wary = e.ducks;
        break;
      case 'petGiven':
        this.wary = e.ducks;
        if (e.ducks) this.showEmote(REACTIONS.nope.glyph, REACTIONS.nope.color, 1.4);
        else this.showEmote(PET_GLYPHS[e.mood], 0xe9a3c3, 1.8);
        break;
      case 'petNo':
        this.showEmote(REACTIONS.nope.glyph, REACTIONS.nope.color, 0.9);
        this.springs.head.impulse(-2.5);
        this.springs.ears.impulse(-4);
        break;
      case 'petEnd':
        if (e.ducks) this.showEmote('hmph', 0xe08a3d, 0.9);
        break;
      case 'wishHint':
        this.showEmote(WISH_THOUGHTS[e.wish][e.level - 1]!, WISH_COLOR, 2.6, true);
        break;
      case 'wishNo':
        // (The treat's caught, the stroke's over: and then a look. No.)
        this.pendingAnswer = {
          glyph: e.tried === 'treat' ? 'yum. no.' : '…no',
          color: WISH_COLOR,
          seconds: 1.5,
          delay: e.tried === 'scream' ? TUNING.scream.duration + 0.2 : 1.3,
        };
        break;
      case 'wishGranted':
        this.pendingAnswer = null;
        this.showEmote(WISH_COME_TRUE, 0xe9a3c3, 2);
        this.springs.ears.impulse(4);
        if (e.wish === 'howl') this.hop(JUMP_PX * 0.8);
        break;
      case 'scream':
        this.yell('AAAA!', e.duration);
        break;
      // Rain: she hates it starting (at once: it's on her too) and is all smiles when it
      // stops, after the owner's line (and after her shake, if she's soaked).
      case 'rainStart':
        this.showEmote(RAIN_FACES.start, REACTIONS.wet.color, 1.6);
        this.springs.ears.impulse(-5);
        break;
      case 'rainStop':
        this.answer(RAIN_FACES.stop, 0xf2b544, 1.6);
        break;
      case 'shakeOff':
        this.startShake(TUNING.drill.lasts, 1);
        if (this.pendingAnswer)
          this.pendingAnswer.delay = Math.max(this.pendingAnswer.delay, this.shakeFor);
        break;
      case 'birdsFlew':
        this.jumpWanted = true; // (if she's lunging for them, she leaps after them)
        break;
      case 'shopExit':
        if (e.fed) this.answer('♥', PALETTE.ui.treat, 1.4);
        break;
      case 'treat':
        // Ears up at the rustle of the pocket; the "♥" comes with the catch (catchTreat).
        this.springs.ears.impulse(3);
        break;
      case 'metAgain':
        this.springs.ears.impulse(3); // (and so does this)
        break;
      case 'heldFirm':
        this.springs.body.impulse(-1.5);
        break;
      case 'doorRefused':
        // Still no: a look away from the door, and she says so.
        this.showEmote(REACTIONS.nope.glyph, REACTIONS.nope.color, 1.3);
        this.springs.head.impulse(-3);
        this.springs.ears.impulse(-4);
        break;
      case 'recover': {
        // (Called back, the owner speaks first and she answers "♪": no second bubble.)
        const r = RECOVER_GLYPHS[e.kind];
        if (r) this.showEmote(r.glyph, r.color, r.seconds);
        if (e.kind === 'shake') this.startShake(SHAKE_S, 0.6); // (up she gets, and shakes it off)
        if (e.kind === 'huff') this.springs.head.impulse(-3);
        if (e.kind === 'proud') this.springs.ears.impulse(3);
        break;
      }
      case 'reaction':
        this.react(e.feeling);
        break;
      case 'scentSpotted':
        this.onto = e.find !== null;
        break;
      case 'find': {
        const r = FIND_GLYPHS[e.kind];
        this.showEmote(r.glyph, r.color, 1.6);
        this.springs.ears.impulse(4);
        break;
      }
      case 'findEnd':
        if (e.how === 'returned') this.answer('♥', PALETTE.ui.treat, 1.4);
        else if (e.how === 'kept') this.showEmote('♪', 0xf2c46b, 1.6);
        break;
      case 'theftEnd':
        if (e.how === 'paid') this.answer('♥', PALETTE.ui.treat, 1.4);
        else this.showEmote('♪♪', 0xf2c46b, 1.8);
        break;
      case 'greetSniff':
        this.showEmote('♡', 0xe9a3c3, 1.4);
        this.springs.ears.impulse(3);
        break;
    }
  }

  /** Her reply to something the owner said, after a conversational beat. */
  private answer(glyph: string, color: number, seconds: number): void {
    this.pendingAnswer = { glyph, color, seconds, delay: ANSWER_DELAY_S };
  }

  /** Bubble plus a small body beat that sells the feeling. */
  private react(feeling: Feeling): void {
    const s = this.springs;
    if (feeling === 'ignore') {
      this.showEmote(IGNORE_LINES[this.ignoreCount++ % IGNORE_LINES.length]!, 0xc9c1b6, 1.5);
      s.head.impulse(-2.5); // nose goes up
      return;
    }
    const r = REACTIONS[feeling];
    this.showEmote(r.glyph, r.color, 1.4);
    if (feeling === 'love') s.ears.impulse(3);
    else if (feeling === 'curious') s.head.impulse(1.5);
    else if (feeling === 'excited') s.ears.impulse(4);
    else if (feeling === 'wary') s.ears.impulse(-5);
    else s.body.impulse(-1.2); // startled: a little flinch
  }

  /** Nose position in global (screen) space, for lining up a nose-to-nose sniff. */
  noseGlobal(out: Point): Point {
    return this.noseG.getGlobalPosition(out);
  }

  /** Just in front of her teeth (global), and the middle of her back. */
  mouthGlobal(out: Point): Point {
    const c = Math.sign(Math.cos(this.springs.headYaw.value)) || 1;
    return this.head.toGlobal(this.scratch.set(MOUTH.u * c, MOUTH.y), out);
  }

  backGlobal(out: Point): Point {
    return this.pose.toGlobal(this.scratch.set(-16 * Math.cos(this.springs.yaw.value), -102), out);
  }

  /** Something in her mouth (null: nothing): it turns and nods with her head. */
  carry(item: Container | null): void {
    if (this.carrying) this.takeOff(this.carrying);
    this.carrying = item
      ? this.putOn({ g: item, u: MOUTH.u, v: 0, y: MOUTH.y, nu: 1, nv: 0, z: 4.5, stretch: 0.8 })
      : null;
  }

  /** Something on her nose, behind her ear, round her eyes (null: nothing there). */
  wear(spot: WearSpot, item: Container | null): void {
    const was = this.worn.get(spot);
    if (was) this.takeOff(was);
    this.worn.delete(spot);
    if (item) this.worn.set(spot, this.putOn({ g: item, ...WEAR_AT[spot] }));
  }

  /** What's there now, if anything. */
  wearing(spot: WearSpot): Container | null {
    return this.worn.get(spot)?.g ?? null;
  }

  /** Something stuck on her side (null: nothing). */
  stickOnSide(item: Container | null): void {
    if (this.flank) this.pose.removeChild(this.flank);
    this.flank = item;
    if (!item) return;
    item.position.set(-22, -80);
    this.pose.addChild(item);
  }

  private putOn(p: HeadPart): HeadPart {
    this.head.addChild(p.g);
    this.headParts.push(p);
    // (In place at once: not a frame at the neck first.)
    this.poseHead(this.springs.headYaw.value, this.springs.ears.value);
    return p;
  }
  private takeOff(p: HeadPart): void {
    this.head.removeChild(p.g);
    this.headParts.splice(this.headParts.indexOf(p), 1);
  }

  /** A bite of what she's holding: a dip of the head and a few chews. */
  munch(): void {
    this.chewT = CHEW_S;
    this.springs.head.impulse(1.8);
  }

  /** Up off all fours, this high (px). */
  hop(height: number): void {
    if (this.jumpT >= 0) return;
    this.jumpT = 0;
    this.jumpPx = height;
  }

  /** A quick shake of the head: off with whatever's on it. */
  shakeHead(): void {
    this.springs.head.impulse(5);
    this.springs.ears.impulse(-6);
  }

  /** Ah… ah… choo: the head snaps down, ears flying. */
  sneeze(): void {
    this.springs.head.impulse(9);
    this.springs.ears.impulse(-8);
    this.springs.body.impulse(1.4);
    this.showEmote('achoo!', 0xf2c46b, 1.1);
  }

  /** Here, take it: chin up, holding it out. */
  offer(): void {
    this.springs.head.impulse(-3);
  }

  /** A bubble of hers. */
  say(glyph: string, color: number, seconds: number): void {
    this.showEmote(glyph, color, seconds);
  }

  /** Aim her nose at this global point (null = stop). */
  sniffAt(p: PointData | null): void {
    this.sniffTarget = p;
  }

  /**
   * A treat's on its way (global point; null once it's caught or gone): she follows
   * it in with her nose.
   */
  watchTreat(p: PointData | null, open = 0): void {
    this.treatTarget = p;
    this.treatOpen = p ? open : 0;
  }

  /** Snapped it out of the air: the jaw shuts on it, a few chews, ears up, and a "♥". */
  catchTreat(): void {
    this.treatTarget = null;
    this.treatOpen = 0;
    this.chewT = CHEW_S;
    this.springs.head.impulse(2.5); // the snap: head dips with the catch
    this.springs.ears.impulse(4);
    // (Unless she was hoping for something else: that's on its way.)
    if (this.pendingAnswer?.color !== WISH_COLOR) this.answer('♥', PALETTE.ui.treat, 1.2);
  }

  /** Head pitch that points her nose at the treat or sniff target (profile only), or null. */
  private sniffPitch(cy: number): number | null {
    const target = this.treatTarget ?? this.sniffTarget;
    if (!target || Math.abs(cy) < 0.5) return null;
    const p = this.head.parent!.toLocal(target, undefined, this.tmp);
    const sign = Math.sign(cy);
    const dx = (p.x - this.head.x) * sign;
    const dy = p.y - this.head.y;
    const nx = this.noseG.x * sign;
    const ny = this.noseG.y;
    return clamp(Math.atan2(dy, dx) - Math.atan2(ny, nx), -0.7, 0.8);
  }

  /** Which front leg she's holding out, if any (the one nearer us as she started; it stays that one). */
  private offerPaw(sc: ShibaScript | null, cy: number, sit: number, dt: number): Leg | null {
    const s = this.springs.paw;
    const up = s.update(sit > 0.6 ? (sc?.paw ?? 0) : 0, dt);
    if (up < 0.01) {
      s.snap(Math.max(0, up));
      this.offering = null;
    } else this.offering ??= this.legs.find((l) => l.state.front && l.v * cy > 0) ?? null;
    return this.offering;
  }

  /** …up off the ground and out in front of her, wrist bent, toes to whoever it's for. */
  private solveOffered(leg: Leg, toLocal: (p: Vec) => Vec, sit: number, shake: number): LegJoints {
    const up = this.springs.paw.value;
    const l = leg.state;
    const { footU, lift, flex } = l;
    // (By way of in front of her: it comes up in an arc, not along a line.)
    l.footU = lerp(footU, PAW_OUT.u, up);
    l.lift = lerp(lift, PAW_OUT.lift + shake, up);
    l.flex = lerp(flex, PAW_OUT.flex, up);
    const j = solveLeg(l, toLocal, sit, leg.joints);
    Object.assign(l, { footU, lift, flex }); // (the ground it goes back to is still there)
    return j;
  }

  /**
   * The top of her head (global): `k` 0 at her brow, 1 back at her ruff, along the fur;
   * `off` px above it. (Where it is when she isn't ducking: that's where a hand goes.)
   */
  strokePoint(k: number, off: number, out: Point): Point {
    const { from, to, rise } = STROKE;
    const psi = this.springs.headYaw.value;
    const u = lerp(from.u, to.u, k);
    const y = lerp(from.y, to.y, k) - rise * Math.sin(Math.PI * k) - off;
    return this.head.toGlobal({ x: u * Math.cos(psi), y }, out);
  }

  /** Is this (global) on her? (`pad` px more all round, for a thumb.) */
  hit(global: PointData, pad: number): boolean {
    const p = this.root.toLocal(global, undefined, this.tmp);
    return Math.abs(p.x) < 100 + pad && p.y > -160 - pad && p.y < 12 + pad;
  }

  /** The paw she's holding out (global), or null; and how far up it is. */
  offeredPaw(out: Point): Point | null {
    const leg = this.offering;
    if (!leg) return null;
    const yaw = this.springs.yaw.value;
    const { paw } = leg.joints;
    return leg.g.toGlobal({ x: paw.u * Math.cos(yaw) - leg.v * Math.sin(yaw), y: paw.y }, out);
  }

  get pawUp(): number {
    return this.springs.paw.value;
  }

  /** One leg, from its solved joints, projected through the body's yaw. */
  private drawLeg(leg: Leg, j: LegJoints, cy: number, sy: number, lit: boolean): void {
    const fur = lit ? this.coat.fur : this.coat.furShade;
    const cream = lit ? this.coat.cream : this.creamShade;
    const x = (p: Vec) => p.u * cy - leg.v * sy;
    const g = leg.g.clear();
    const bone = (a: Vec, b: Vec, ra: number, rb: number, color: number) => {
      const ax = x(a);
      const bx = x(b);
      const len = Math.hypot(bx - ax, b.y - a.y) || 1e-6;
      const nx = -(b.y - a.y) / len;
      const ny = (bx - ax) / len;
      g.poly([
        ax + nx * ra,
        a.y + ny * ra,
        bx + nx * rb,
        b.y + ny * rb,
        bx - nx * rb,
        b.y - ny * rb,
        ax - nx * ra,
        a.y - ny * ra,
      ])
        .fill(color)
        .circle(ax, a.y, ra)
        .fill(color)
        .circle(bx, b.y, rb)
        .fill(color);
    };
    const pawW = 9 * Math.max(Math.abs(cy), 0.75);
    const along = (a: Vec, b: Vec, t: number): Vec => ({
      u: lerp(a.u, b.u, t),
      y: lerp(a.y, b.y, t),
    });
    if (leg.state.front) {
      bone(j.top, j.mid, 9, 7.5, fur); // upper arm, up into the chest
      bone(j.mid, j.low, 7, 6, fur); // forearm
      // The chest's paler fur fades on down the front of the leg: a soft, narrow blend
      // (a crisp cream line read as a painted stripe). The outside stays red.
      const fwd = (p: Vec, d: number): Vec => ({ u: p.u + d, y: p.y });
      const { points } = this.coat;
      const pale = points
        ? lit
          ? points
          : mixColor(fur, points, 0.55)
        : mixColor(fur, cream, 0.4);
      bone(fwd(j.top, 4.5), fwd(j.mid, 4), 3.6, 3.1, pale);
      bone(fwd(j.mid, 3.8), fwd(j.low, 3.4), 2.9, 2.6, pale);
      // Cream sock from low on the forearm down (urajiro).
      if (points) bone(along(j.mid, j.low, 0.35), j.low, 6.7, 6, pale);
      bone(along(j.mid, j.low, points ? 0.68 : 0.55), j.low, 6.6, 6, cream);
      bone(j.low, j.paw, 6, 6, cream); // pastern
    } else {
      bone(j.top, j.mid, 13, 8.5, fur); // thigh: the haunch
      bone(j.mid, j.low, 7.5, 6, fur); // gaskin
      const { points } = this.coat;
      if (points)
        bone(along(j.mid, j.low, 0.45), j.low, 6.8, 6, lit ? points : mixColor(fur, points, 0.55));
      bone(along(j.mid, j.low, points ? 0.82 : 0.7), j.low, 6.6, 6, cream);
      bone(j.low, j.paw, 6, 6, cream); // metatarsus
    }
    // Paw: an oval on the ground, toes toward where she faces.
    const px = x(j.paw) + 2.5 * cy;
    g.ellipse(px, j.paw.y + 0.5, pawW, 5.2).fill(cream);
    if (this.coat.fluff === undefined && !this.coat.chest) return;
    const toe = mixColor(cream, this.coat.nose, lit ? 0.22 : 0.3);
    for (const k of [0.15, 0.62])
      g.moveTo(px + pawW * k * Math.sign(cy || 1), j.paw.y + 0.6)
        .lineTo(px + pawW * (k + 0.08) * Math.sign(cy || 1), j.paw.y + 4)
        .stroke({ width: 1.3, color: toe, cap: 'round' });
  }

  private scentPlanted(shiba: ShibaState): boolean {
    const to = shiba.targetX! - shiba.x;
    const v = shiba.actualVelocity;
    return Math.abs(to) < 0.03 || (Math.abs(v) > 0.05 && Math.sign(v) !== Math.sign(to));
  }

  isSkidding(shiba: ShibaState): boolean {
    return (
      shiba.phase === 'active' &&
      (shiba.behavior === 'plant' ||
        shiba.behavior === 'flop' ||
        shiba.behavior === 'sniff' ||
        // Reading a post: paws planted once she's stopped at it, or dragged off it; she
        // walks while easing in (else her feet would slide).
        (shiba.behavior === 'scent' && shiba.targetX !== null && this.scentPlanted(shiba)))
    );
  }

  /** Where dust comes from while skidding (local x, facing right): her bottom when sitting, paws otherwise. */
  skidPoints(shiba: ShibaState): readonly number[] {
    return shiba.behavior === 'plant' ? SIT_SKID : PAW_SKID;
  }

  /** Leash attach point, in `space` coordinates. */
  /** Something worn at the neck (a scarf), drawn in the collar's frame, over it. */
  wearAtCollar(item: Container): void {
    this.collar.addChild(item);
  }

  /** …at the throat, `forward` px from the collar's middle: it keeps its width as she turns. */
  wearAtThroat(item: Container, forward: number): void {
    item.x = forward;
    this.throat = item;
    this.collar.addChild(item);
  }

  collarPosition(space: Container, out: Point): Point {
    return space.toLocal(this.scratch.set(0, -14), this.collar, out);
  }

  /** Head parts placed on a sphere-ish skull, so the face turns rather than flattens. */
  private buildHead(): void {
    const part = (
      g: Container,
      u: number,
      v: number,
      y: number,
      nu: number,
      nv: number,
      z: number,
      stretch = 0,
    ) => {
      const p: HeadPart = { g, u, v, y, nu, nv, z, stretch };
      this.head.addChild(g);
      this.headParts.push(p);
      return p;
    };
    for (const v of [EAR_V, -EAR_V]) {
      const g = new Container();
      const { fur, furShade, cream, tint, puppy } = this.coat;
      const flopped = puppy !== undefined && v > 0;
      const fold = mixColor(fur, tint ?? furShade, 0.6);
      const lit = drawEar(new Graphics(), fur, cream, fold, flopped);
      const shade = drawEar(new Graphics(), furShade, this.creamShade, furShade, flopped);
      g.addChild(shade, lit);
      const p = part(g, 19, v, -42, 0, 0, 0);
      p.lit = lit;
      p.shade = shade;
      this.ears.push(p);
    }
    // Skull: a sphere keeps its width from any angle.
    part(new Graphics().circle(0, 0, 31).fill(this.coat.fur), 20, 0, -20, 0, 0, 0);
    const crown = new Graphics();
    drawCrown(crown, this.coat);
    part(crown, 20, 0, -20, 0, 0, 0.5);
    for (const side of [1, -1]) {
      const cheek = new Graphics();
      drawCheek(cheek, this.coat);
      part(cheek, 22, 14 * side, -6, 0.3, 0.95 * side, 1); // cheek (urajiro)
      const brow = part(
        new Graphics().ellipse(0, 0, 5, 3).fill(this.coat.points ?? this.coat.cream),
        31,
        12 * side,
        -36,
        0.55,
        0.83 * side,
        3,
      );
      brow.peeps = true;
      this.brows.push(brow);
      // The eye, open (a bright dot) or shut (a soft curve: asleep).
      const open = new Graphics();
      drawEye(open, this.coat);
      const shut = new Graphics()
        .moveTo(-4.6, -0.6)
        .quadraticCurveTo(0, 3.2, 4.6, -0.6)
        .stroke({ width: 2.4, color: this.coat.nose, cap: 'round' });
      shut.visible = false;
      this.eyesOpen.push(open);
      this.eyesShut.push(shut);
      part(
        new Container({ children: [open, shut] }),
        33,
        12 * side,
        -27,
        0.55,
        0.83 * side,
        3,
      ).peeps = true; // eye
    }
    // Open mouth (scream): sits on the jaw under the muzzle; hidden while closed.
    this.mouth = part(
      new Graphics().ellipse(0, 0, 11, 10).fill(0x5a2323).ellipse(1, 5, 7, 4).fill(0xe58b8b),
      50,
      0,
      4,
      1,
      0,
      2.5,
      0.7,
    );
    // Muzzle: an ellipsoid pointing forward; foreshortens as she faces the camera.
    part(new Graphics().ellipse(0, 0, 22, 14).fill(this.coat.cream), 42, 0, -6, 1, 0, 2, 13 / 22);
    this.lips = part(
      new Graphics()
        .moveTo(-6, -2)
        .quadraticCurveTo(0, 2, 6, -2)
        .stroke({ width: 2, color: this.coat.nose, cap: 'round' }),
      50,
      0,
      4,
      1,
      0,
      4,
      0.45,
    );
    this.noseG = part(
      new Graphics().ellipse(0, 0, 6.5, 5).fill(this.coat.nose),
      61,
      0,
      -13,
      1,
      0,
      5,
      1,
    ).g;
  }

  /** Project head parts for head yaw ψ (plus a slight 3/4 cheat toward the camera in profile). */
  private poseHead(headYaw: number, ear: number): void {
    const psi = headYaw + HEAD_CHEAT * Math.cos(headYaw);
    const c = Math.cos(psi);
    const sn = Math.sin(psi);
    const flip = c >= 0 ? 1 : -1;
    for (const p of this.headParts) {
      p.g.position.set(p.u * c - p.v * sn, p.y);
      const depth = p.u * sn + p.v * c;
      if (p.nu !== 0 || p.nv !== 0) {
        // Surface feature: visible while its normal faces the camera, foreshortened by that.
        // (The far eye and brow come round sooner than that; both widen from nothing as they
        // come into view, and narrow away as she turns her back.)
        const far = p.peeps === true && p.nv * c < 0;
        const facing = p.nu * sn + p.nv * c * (far ? FAR_EYE : 1);
        const peep =
          far || (p.peeps && sn < 0) ? smoothstep(clamp01(facing / (far ? 0.18 : 0.4))) : 1;
        // (What sticks out in front — muzzle, nose, whatever's on or in them — is still
        // there when she looks away: behind the skull, with its tip past her cheek.)
        const solid = p.stretch > 0;
        p.g.visible = solid || (p.peeps ? peep > 0.02 : facing > 0.12);
        const across =
          p.stretch > 0 ? Math.hypot(c, p.stretch * sn) : clamp01(Math.max(0.35, facing)) * peep;
        p.g.scale.x = flip * across;
        p.g.zIndex = solid && facing < 0 ? p.z - BEHIND_SKULL : p.z;
      } else if (p.lit) {
        // Ears: in front of the skull on the camera side, behind it otherwise.
        p.g.zIndex = depth > 4 ? 0.5 : -1;
        p.lit.visible = depth > 0;
        p.shade!.visible = !p.lit.visible;
        // Fore/aft (pricked/laid back) is a tilt in the head's own side plane: full in
        // profile, edge-on (nothing) square to the camera, so it's scaled by c (which
        // also mirrors it facing left, with no pop as she passes face-on). Seen from in
        // front, both ears splay outward from the midline (each to its own side: the
        // v > 0 ear is the one on screen-left when facing the camera), more when laid back.
        const splay = (0.15 + 0.35 * Math.max(0, -ear)) * sn;
        p.g.rotation = ear * c + (p.v > 0 ? -splay : splay);
        // Each ear's cup faces forward and a little out to its own side: turned away
        // from the camera (the far ear in a three-quarter view) it's seen more edge-on,
        // so it narrows, instead of standing full-width like a cut-out.
        const cup = 0.7 * sn + (p.v > 0 ? 0.7 : -0.7) * c;
        // (Full width in profile and face-on, as drawn; only the turned-away ear narrows.)
        p.g.scale.x = flip * clamp(0.6 + (0.4 * cup) / 0.7, 0.62, 1);
      } else {
        p.g.zIndex = 0; // skull
      }
    }
  }

  private startShake(seconds: number, hard: number): void {
    this.shakeT = this.shakeFor = seconds;
    this.shakeHard = hard;
  }

  /** The drill's too quick to see properly: a few short arcs off whichever end is going. */
  private drawShake(cy: number, head: number, body: number, tail: number): void {
    const g = this.shakeG.clear();
    if (this.shakeT <= 0 || this.shakeHard < 1 || Math.abs(cy) < 0.5) return;
    const flip = Math.sign(cy);
    const arc = (u: number, y: number, r: number, from: number, k: number) => {
      if (k < 0.25) return;
      const a = flip > 0 ? from : Math.PI - from - 0.7;
      g.moveTo(u * flip + Math.cos(a) * r, y + Math.sin(a) * r)
        .arc(u * flip, y, r, a, a + 0.7)
        .stroke({ width: 4, color: 0xffffff, alpha: Math.min(1, 1.1 * k), cap: 'round' });
    };
    arc(66, -112, 58 + 6 * head, -2.5, head);
    arc(66, -112, 58 + 6 * head, -0.75, head);
    arc(-4, -74, 60 + 6 * body, -2.0, body);
    arc(-72, -104, 46 + 6 * tail, -2.9, tail);
    arc(-72, -104, 46 + 6 * tail, -1.4, tail);
  }

  /** A scream, put her own way. (The pose comes from the state's `screaming`.) */
  yell(text: string, seconds: number): void {
    this.showEmote(text, 0xe0533d, seconds);
    this.springs.ears.impulse(-5);
    this.springs.head.impulse(-3);
  }

  /** (`thought`: a cloud with little bubbles down to her, not something she's said.) */
  private showEmote(glyph: string, color: number, seconds: number, thought = false): void {
    const key = `${glyph}:${color}:${thought}`;
    if (this.emoteKey !== key) {
      this.emoteKey = key;
      this.emoteText.text = glyph;
      const w = Math.max(56, this.emoteText.width + 28);
      const tail = thought ? null : { x0: -10, x1: 10, x: -6, y: 44 };
      speechBox(this.emoteBubble.clear(), { x: -w / 2, y: -30, w, h: 60 }, tail);
      if (thought)
        for (const [x, y, r] of THOUGHT_TRAIL)
          messageBox(this.emoteBubble, x - r, y - r, r * 2, r * 2, r);
      if (this.emoteTimer <= 0) this.springs.emote.impulse(8);
    }
    this.emoteText.style.fill = color;
    this.emoteTimer = Math.max(this.emoteTimer, seconds);
  }
}

/** The bubbles down from a thought to her head. */
const THOUGHT_TRAIL = [
  [-8, 42, 7],
  [-18, 57, 4.5],
] as const;
const SIT_SKID = [HIP.x - 6, 40] as const; // seat and front paws
const PAW_SKID = [-40, 40] as const;
