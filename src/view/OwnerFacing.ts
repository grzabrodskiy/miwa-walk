import { Container, Graphics, Point } from 'pixi.js';
import { createTwoBoneSolution, solveTwoBone } from '@/core/ik';
import { clamp01, lerp, smoothstep } from '@/core/math';
import type { ShopKind } from '@/sim/street';
import { PALETTE } from './palette';
import { drawHand, type HandOptions, type HandPose } from './rig/hands';
import { drawBasket, drawItem } from './shopItems';

/** Most she'll lean (rad, from the ankles) toward a door she's holding. */
const MAX_LEAN = 0.09;
/** How much of an elbow bend shows on screen (the rest goes into depth). */
const ELBOW_SCREEN = 0.45;
const C = PALETTE.owner;
const SKIN_SHADE = 0xdcae8e;
const LIP = 0xe08d84;
const SMILE = 0xb05f55;
const SCARF_SHADE = 0xdccdb0;
const GLOVE = 0xeee0c6;
const GLOVE_SHADE = 0xd8c8a9;
const GLOVE_RIB = 0xc9b893;
/** Outline of her gloves, and the gaps between the fingers. */
const GLOVE_LINE = 0xa38f68;
const TOGGLE = 0x1c3a3d;
const PANTS_SHADE = 0x31344a; // the far leg: a touch darker, not black

/**
 * The owner as a turntable figure: seen from the front (walking out of a shop
 * toward the camera) or from behind (walking in), at any angle between that and
 * profile. Every part has a lateral position X and a depth Z (toward the side
 * we're looking at), and is projected with the turn angle θ:
 *
 *   screen x = X·cos θ + Z·sin θ,   depth = Z·cos θ − X·sin θ
 *
 * so as she turns the coat front swings round, the far arm and leg slip behind
 * her, her face slides to the edge and her nose comes into profile. The side rig
 * in OwnerView takes over for the last few degrees, where the two views match.
 *
 * Same proportions, palette and costume as the side rig: red bob, teal coat with
 * tie belt, knit scarf, cream gloves, ankle boots. Feet on the ground at y = 0.
 */

// Body landmarks (px above the ground), matching the side rig's body space.
export const HIP_Y = -191;
export const KNEE_Y = -101;
export const ANKLE_Y = -12;
export const HEM_Y = -149;
export const BELT_Y = -259;
export const SHOULDER_Y = -323;
export const COLLAR_Y = -341;
export const HEAD_Y = -385; // face centre
export const LEG_X = 12;
export const SHOULDER_X = 33;
/** How far the leash hand lifts the basket for something to go in (px). */
const BASKET_LIFT = 44;
const UPPER_ARM = 70;
const FOREARM = 62;
/**
 * Torso depth relative to its width: what the side rig's profile shows (~0.6), so the
 * body narrows steadily through a turn and arrives at the profile's width, instead of
 * staying square on until it snaps to the side rig.
 */
const TORSO_DEPTH = 0.6;
/**
 * Walking toward or away from us: the forward foot lands this much lower on screen
 * (nearer us) and the trailing one this much higher, and the hips bob this much (px).
 */
const STEP_REACH = 9;
const STEP_BOB = 4;
/** Crouching: how far the knees go out, and down, for each px the hips do. */
export const SQUAT_OUT = 0.36;
export const SQUAT_DOWN = 0.22;
/** Seated: how far forward the knees are (px, toward us), on a chair and in seiza. */
const SEAT_THIGH = 92;
const KNEEL_THIGH = 82;
/** Depth shown as a little drop on screen (the camera looks slightly down). */
const SEAT_DEPTH_DROP = 0.3;
export const HEAD_R = 25;
/** How far round a face is drawn on the turntable head (|turn|, ~45°). */
const FACE_TURN_MAX = 0.5;
/** Her face's midline in profile: (y below the eyes, depth) from brow to under the chin. */
const FACE_PROFILE: readonly (readonly [number, number])[] = [
  [-20, 18.5],
  [-12, 21],
  [-7, 21.5],
  [-2, 20.5],
  [1, 22],
  [7.5, 28.5],
  [10, 23],
  [12.5, 22.5],
  [15, 21.5],
  [17.5, 22.5],
  [21, 20],
  [25, 20.5],
  [28.5, 14],
  [30.5, 4],
];

export type FacingView = 'front' | 'back';

/** An arm sent somewhere: the wrist's target, and optionally just how it gets there. */
export interface Reach {
  side: -1 | 1;
  x: number;
  y: number;
  amount: number;
  /**
   * Where the elbow is and which way the hand points, `k` of the way from what the arm
   * would do by itself (holding something is a particular shape, not just a place).
   */
  bend?: { ex: number; ey: number; dx: number; dy: number; k: number };
}

export interface FacingPose {
  view: FacingView;
  /** Walk cycle phase (0..1 per two steps) and how much she's walking (0..1). */
  phase: number;
  walk: number;
  /** A hand reaching for something (the door handle / holding the door), or null. */
  reach: Reach | null;
  /** Which hand holds the leash (screen side: -1 left, 1 right). */
  leashSide: -1 | 1;
  /** Eyes shut this frame (blink). */
  blink: boolean;
  /**
   * Turn toward profile: 0 = square on, +1 = profile facing screen-right, −1 = facing
   * left. (From behind, facing right means her back swings round to the left.)
   */
  turn?: number;
  /** Head turned further than the body (same units as `turn`; the neck allows ±0.5). */
  look?: number;
  /** Head tipped down (+, looking at something in her hands) or up (−, a high shelf). */
  nod?: number;
  /** Shoulders up, hands lifted a little, palms out: "oh well" (0..1). */
  shrug?: number;
  /** Something held in the reaching hand (taken off a shelf), drawn in her fingers. */
  holding?: ShopKind | null;
  /** The reaching hand is open, palm out (a wave), rather than a relaxed mitten. */
  openHand?: boolean;
  /** The reaching hand lies flat under something (a plate, a saucer), not closed on it. */
  palmUp?: boolean;
  /** How much the reaching arm bends across the picture (a wave), not back away from us. */
  elbowFlat?: boolean | number;
  /** Seen from the front, the near arm's up in front of the collar too (fists at the chin). */
  armOverCollar?: boolean;
  /** The other hand's target, when both are busy (a two-handed grip, a guard). */
  reachOther?: Reach | null;
  /**
   * The reaching hand works in front of her body (looking at something held up, putting
   * it in the basket): seen from behind, her body hides that arm, all but the shoulder.
   */
  reachInFront?: boolean;
  /** Down on their haunches: the hips this much lower (px), knees out over the feet. */
  crouch?: number;
  /**
   * Seated: her hips this high off the floor (px). `kneel`: in seiza, shins folded
   * under her (else on a chair or sofa, shins down to the floor).
   */
  seat?: { height: number; kneel?: boolean };
}

/** The hand at FacingPose.reach, or the one at reachOther. */
export type BusyHand = 'reach' | 'other';
export interface Palm {
  x: number;
  y: number;
  angle: number;
}

export class OwnerFacing {
  readonly root = new Container();
  /** Leash hand and mouth, in root space (updated by `draw`). */
  readonly leashHand = new Point();
  /** Where the reaching hand actually is (root space; for drawing what it holds). */
  readonly reachHand = new Point();
  /** The busy hands as last drawn: to paint them again, over what's in them (handOver). */
  private readonly busy: Partial<Record<BusyHand, { pose: HandPose; hand: HandOptions }>> = {};
  private painting: BusyHand | null = null;
  /** Where the other hand is, when it reaches too (FacingPose.reachOther). */
  readonly otherHand = new Point();
  readonly mouth = new Point(0, HEAD_Y + 18);
  /** What's in the shopping basket on her leash arm. */
  basket: readonly ShopKind[] = [];
  /** The walk's seed (which bouquet is in it). */
  basketSeed = 0;
  /** …and a kitten in it. */
  kitten = false;
  /** The basket on her arm (off for a picture at home: it's been put down). */
  showBasket = true;
  /** Both arms over the body, however it's turned (hands busy in front, or on a hip). */
  protected armsInFront = false;
  /** Crouching this frame (see FacingPose.crouch). */
  protected crouch = 0;
  /** …and how far out the knees go for each px down. */
  protected get kneesOut(): number {
    return SQUAT_OUT;
  }
  /** Seated this frame (see FacingPose.seat). */
  protected seat: { height: number; kneel?: boolean } | null = null;

  private readonly g = new Graphics();
  private readonly ik = createTwoBoneSolution();
  /** Shoulder joints and where the hands hang at rest, out from the centre line. */
  protected shoulderX = SHOULDER_X;
  protected handRestX = 37;
  /** How high a stepping foot lifts (px) and how far the hips shift side to side. */
  protected stepLift = 18;
  protected swayPx = 1.5;
  // Per-draw projection.
  protected c = 1;
  protected s = 0;

  constructor() {
    this.root.addChild(this.g);
  }

  /**
   * Where the leash hand lifts the basket to, so the other hand can reach it: the
   * forearm comes up, bringing the basket from her knee to her hip (figure px).
   */
  basketHold(leashSide: -1 | 1): { x: number; y: number } {
    return { x: leashSide * (this.handRestX - 2), y: HIP_Y + 8 - BASKET_LIFT };
  }

  /**
   * Just over the lifted basket's rim, a little to its outer side (figure px, as for
   * `reach`): where her other hand goes to put something in it. Seen from behind, the
   * arm comes round in front of her (hidden) and the hand shows there, past her hip.
   */
  basketPoint(leashSide: -1 | 1): { x: number; y: number } {
    const h = this.basketHold(leashSide);
    return { x: h.x + leashSide * 6, y: h.y + 26 };
  }

  /** Screen x of a body point (lateral X, depth Z toward the viewer). */
  /** Debug: shoulder→hand distance of the last reaching arm. */
  reachProbe = 0;

  protected px(X: number, Z: number): number {
    return X * this.c + Z * this.s;
  }

  /** Depth of a body point after the turn (positive = toward the viewer). */
  protected pz(X: number, Z: number): number {
    return Z * this.c - X * this.s;
  }

  draw(pose: FacingPose): void {
    const g = this.g.clear();
    const p = this.leanIntoReach(pose);
    const front = p.view === 'front';
    const turn = Math.max(-1, Math.min(1, p.turn ?? 0));
    const th = (turn * Math.PI) / 2;
    // From behind, turning to face right swings the visible (back) surface left.
    this.c = Math.cos(th);
    this.s = (front ? 1 : -1) * Math.sin(th);
    const w = p.walk;
    const ph = Math.sin(p.phase * Math.PI * 2);
    const pc = Math.cos(p.phase * Math.PI * 2);
    // Walking bob; seated, the whole upper body comes down to the seat.
    this.seat = p.seat ?? null;
    this.crouch = this.seat ? 0 : (p.crouch ?? 0);
    const y0 = this.seat ? -this.seat.height - HIP_Y : -Math.abs(pc) * STEP_BOB * w + this.crouch;
    const sway = ph * this.swayPx * w * this.c;

    // Draw order by depth: far limbs, torso, near limbs, head.
    const near: -1 | 1 = this.pz(1, 0) >= this.pz(-1, 0) ? 1 : -1;
    const far = -near as -1 | 1;

    this.drawLeg(g, far, true, front, ph, pc, w, y0, sway);
    if (!this.armsInFront) this.drawArm(g, far, true, p, ph, w, y0);
    this.drawLeg(g, near, false, front, ph, pc, w, y0, sway);
    this.drawProps(g, front, y0, false);
    // Seen from behind, a near hand busy in front of her goes behind the torso; its
    // shoulder is put back over it.
    const tucked = !front && p.reachInFront === true && p.reach?.side === near;
    if (tucked) this.drawArm(g, near, false, p, ph, w, y0);
    this.drawTorso(g, front, y0, turn);
    this.drawProps(g, front, y0, true);
    if (this.seat) this.drawLap(g, near, front, y0);
    if (this.armsInFront) this.drawArm(g, far, true, p, ph, w, y0);
    if (tucked) {
      const a = this.armJoints;
      this.paintShoulder(g, a.sx, a.sy, a.ex, a.ey);
    } else if (!p.armOverCollar) this.drawArm(g, near, false, p, ph, w, y0);
    this.drawNeckAndScarf(g, front, y0);
    if (p.armOverCollar && !tucked) this.drawArm(g, near, false, p, ph, w, y0);
    // The head can lead the body (a glance along the shelf) and tip up or down. It's
    // drawn with its own turn, then the body's is put back.
    // Face on, never further round than three-quarters (past that a front face drawn on
    // the turntable head looks wrong: see OwnerView's TURN_SWAP); from behind, any way.
    const maxHead = front ? FACE_TURN_MAX : 1;
    const headTurn = Math.max(
      -maxHead,
      Math.min(maxHead, turn + Math.max(-0.5, Math.min(0.5, p.look ?? 0))),
    );
    const bodyC = this.c;
    const bodyS = this.s;
    const hth = (headTurn * Math.PI) / 2;
    this.c = Math.cos(hth);
    this.s = (front ? 1 : -1) * Math.sin(hth);
    // Looking down she drops her chin (the head comes forward and down a touch); a shrug
    // sinks it between the shoulders.
    const hy = HEAD_Y + y0 + 8 * (p.nod ?? 0) + 5 * (p.shrug ?? 0);
    if (front) this.drawFace(g, hy, p.blink, headTurn);
    else this.drawBackOfHead(g, hy, headTurn);
    this.mouth.set(this.px(0, 24), hy + 18);
    this.c = bodyC;
    this.s = bodyS;
  }

  /** Things worn on the body (a sword), behind the torso or over it. */
  protected drawProps(_g: Graphics, _front: boolean, _y0: number, _over: boolean): void {}

  /**
   * Holding a door that's swung past arm's length, she leans into it from the ankles
   * (as people do) rather than the arm stretching: the whole figure tips about her feet
   * just enough to bring the shoulder within reach. Returns the pose with the hand
   * target re-expressed in the leaned frame.
   */
  private leanIntoReach(p: FacingPose): FacingPose {
    const r = p.reach;
    // The target came in through root.toLocal with last frame's lean: undo that.
    const prev = this.root.rotation;
    if (!r || r.amount <= 0) {
      this.root.rotation = 0;
      return p;
    }
    const c0 = Math.cos(prev);
    const s0 = Math.sin(prev);
    const tx = r.x * c0 - r.y * s0;
    const ty = r.x * s0 + r.y * c0;
    const th = (Math.max(-1, Math.min(1, p.turn ?? 0)) * Math.PI) / 2;
    const sx = r.side * this.shoulderX * Math.cos(th);
    // (Crouching or sitting, the shoulder's come down.)
    const sy = SHOULDER_Y + 8 + (p.seat ? -p.seat.height - HIP_Y : (p.crouch ?? 0));
    const span = Math.hypot(tx - sx, ty - sy);
    const excess = Math.max(0, span - (UPPER_ARM + FOREARM) * 0.97) * clamp01(r.amount);
    const lean = Math.max(-MAX_LEAN, Math.min(MAX_LEAN, (Math.sign(tx - sx) * excess) / -sy));
    this.root.rotation = lean;
    const c1 = Math.cos(-lean);
    const s1 = Math.sin(-lean);
    return { ...p, reach: { ...r, x: tx * c1 - ty * s1, y: tx * s1 + ty * c1 } };
  }

  private drawLeg(
    g: Graphics,
    side: -1 | 1,
    isFar: boolean,
    front: boolean,
    ph: number,
    pc: number,
    w: number,
    y0: number,
    sway: number,
  ): void {
    if (this.seat) {
      this.drawSeatedLeg(g, side, isFar, front, y0);
      return;
    }
    // The swinging leg bends and its foot lifts; seen end-on a step reads as the foot
    // rising, and as she turns toward profile the stride opens up sideways.
    const k = side * ph; // >0: this leg is swinging
    const lift = Math.max(0, k) * this.stepLift * w;
    // Where the foot is fore/aft (-1 behind .. 1 ahead): a quarter cycle after the lift,
    // so it's highest mid-swing, lands ahead of her, then rolls back under her (stance).
    // (In step with the lift, the two cancelled out on screen and the step vanished.)
    const reach = -side * pc * w;
    const stride = reach * 16; // fore/aft (Z) travel of the foot
    const hx = this.px(side * LEG_X, 0) + sway;
    const fx = this.px(side * (LEG_X + 1), (front ? 1 : -1) * stride) + sway * 0.4;
    // Seen end-on, ahead is lower on screen (nearer us, from the front).
    const fy = ANKLE_Y - lift + (front ? 1 : -1) * reach * STEP_REACH * this.c;
    const squat = this.crouch;
    const kx = (hx + fx) / 2 + side * (lift * 0.25 + squat * this.kneesOut) * this.c;
    const ky = KNEE_Y + y0 - squat * (1 - SQUAT_DOWN) - lift * 0.45;
    const toe = (front ? 1 : -1) * this.s; // the toe's screen direction as she turns
    this.paintLeg(g, hx, HIP_Y + y0, kx, ky, fx, fy, isFar, front, toe, k * w);
  }

  /**
   * Seated: the thigh runs forward from the hip (toward us: it projects sideways as she
   * turns, and a little down, as the camera looks slightly down on her), then the shin
   * goes down to the floor (a chair) or folds back under her (seiza).
   */
  /** Seated, the thigh runs forward from the hip to the knee (root space). */
  protected seatedThigh(side: -1 | 1, front: boolean, y0: number) {
    const kneel = this.seat?.kneel === true;
    const dir = front ? 1 : -1;
    const kz = kneel ? KNEEL_THIGH : SEAT_THIGH;
    const hx = this.px(side * LEG_X, 0);
    const hy = HIP_Y + y0;
    const kx = this.px(side * (LEG_X + 5), dir * kz);
    const ky = (kneel ? ANKLE_Y - 14 : hy - 4) + SEAT_DEPTH_DROP * kz * this.c * dir;
    return { hx, hy, kx, ky, kz };
  }

  /**
   * Seated, the lap: what lies over the near thigh, drawn over the torso so the thigh
   * reads as coming forward out of the body (it's otherwise hidden by the skirt). Here,
   * the coat's skirt, falling over the thigh to just short of the knee.
   */
  protected drawLap(g: Graphics, side: -1 | 1, front: boolean, y0: number): void {
    const { hx, hy, kx, ky } = this.seatedThigh(side, front, y0);
    const t = 0.68;
    const ex = hx + (kx - hx) * t;
    const ey = hy + (ky - hy) * t;
    // From the hip (inside the coat's outline) and hanging a touch low at the hem.
    this.limb(g, hx, hy + 2, ex, ey + 3, this.thighHalf + 2, this.thighHalf + 5, C.coat);
    const n = Math.hypot(kx - hx, ky - hy) || 1;
    const ux = -(ky - hy) / n;
    const uy = (kx - hx) / n;
    const w = this.thighHalf + 5;
    g.moveTo(ex + ux * w, ey + 3 + uy * w)
      .lineTo(ex - ux * w, ey + 3 - uy * w)
      .stroke({ width: 2.5, color: C.coatShade, cap: 'round' }); // the hem
  }

  /** paintArm's hand is open (a wave). */
  protected handOpen = false;
  /** …or closed round the leash, or whatever it's reaching for. */
  protected handGrips = false;
  /** Which way the hand points, when not straight on from the forearm (Reach.bend). */
  protected handAim: { x: number; y: number } | null = null;
  /** Seated, the resting hand lies flat along the thigh (fingers toward the knee). */
  protected restDir: { x: number; y: number } | null = null;

  /** Half the thigh's width (seated, a resting hand lies on top of it). */
  protected thighHalf = 12;

  private drawSeatedLeg(
    g: Graphics,
    side: -1 | 1,
    isFar: boolean,
    front: boolean,
    y0: number,
  ): void {
    const seat = this.seat!;
    const dir = front ? 1 : -1;
    const drop = (z: number) => SEAT_DEPTH_DROP * z * this.c * dir;
    const { hx, hy, kx, ky, kz } = this.seatedThigh(side, front, y0);
    const fz = seat.kneel ? -12 : kz + 6;
    const fx = this.px(side * (LEG_X + 3), dir * fz);
    const fy = ANKLE_Y + (seat.kneel ? -6 : drop(fz));
    const toe = dir * this.s;
    this.paintLeg(g, hx, hy, kx, ky, fx, fy, isFar, front, toe, 0);
  }

  /**
   * Thigh, shin and foot along the posed joints (toe: the foot's screen direction;
   * step: −1..1, > 0 while this leg swings forward, < 0 while it pushes off behind).
   */
  protected paintLeg(
    g: Graphics,
    hx: number,
    hy: number,
    kx: number,
    ky: number,
    fx: number,
    fy: number,
    isFar: boolean,
    front: boolean,
    toe: number,
    _step: number,
  ): void {
    const col = isFar ? PANTS_SHADE : C.pants;
    this.limb(g, hx, hy, kx, ky, 12, 10, col);
    this.limb(g, kx, ky, fx, fy, 10, 8, col);
    // Pant hem, then an ankle boot: the shaft at the ankle, and the foot running from the
    // heel to a rounded toe in the direction she faces (square on, the toe comes toward
    // us and shows as a short, wide oval), on a sole, with a little shine on the toe.
    g.roundRect(fx - 9, fy - 6, 18, 8, 3).fill(isFar ? PANTS_SHADE : C.pantsShade);
    const shoe = isFar ? 0x141418 : C.shoe;
    const dir = Math.sign(toe) || 1;
    const len = 4 + 15 * Math.abs(toe);
    const heel = fx - dir * 7;
    const tip = fx + dir * len;
    g.roundRect(fx - 8, fy - 2, 16, 10, 4).fill(shoe); // shaft
    g.roundRect(Math.min(heel, tip), fy + 3, Math.abs(tip - heel), 11, 5.5).fill(shoe);
    const capW = 7 + 3.5 * this.c;
    g.ellipse(tip - dir * capW * 0.55, fy + 8.5, capW, 5.8).fill(shoe); // the toe
    g.moveTo(heel + dir * 1, fy + 14)
      .lineTo(tip + dir * capW * 0.3, fy + 14)
      .stroke({ width: 2.4, color: 0x0b0b0e, cap: 'round' }); // sole
    if (!isFar)
      g.ellipse(tip - dir * capW * 0.7, fy + 5.5, 3.4, 1.5).fill({ color: 0xffffff, alpha: 0.14 });
  }

  private drawArm(
    g: Graphics,
    side: -1 | 1,
    isFar: boolean,
    p: FacingPose,
    ph: number,
    w: number,
    y0: number,
  ): void {
    const front = p.view === 'front';
    const shrug = clamp01(p.shrug ?? 0);
    const sx = this.px(side * this.shoulderX, 0);
    const sy = SHOULDER_Y + 8 + y0 - 7 * shrug;
    const reach =
      p.reach && p.reach.side === side
        ? p.reach
        : p.reachOther && p.reachOther.side === side
          ? p.reachOther
          : null;
    // Arms swing opposite the legs: fore/aft in Z, foreshortened square on.
    const swing = -side * ph * w;
    let hx = this.px(side * (this.handRestX + 12 * shrug), (front ? 1 : -1) * swing * 22);
    let hy = HIP_Y + 8 + y0 - Math.abs(swing) * 8 * this.c - 26 * shrug;
    if (this.seat) {
      // Seated, a resting hand lies on top of its own thigh, a little over halfway to
      // the knee (the fist's underside just on the cloth; the elbow bends to put it there).
      const th = this.seatedThigh(side, front, y0);
      const t = this.seat.kneel ? 0.5 : 0.55;
      hx = th.hx + (th.kx - th.hx) * t;
      hy = th.hy + (th.ky - th.hy) * t - this.thighHalf * 0.5;
      if (!reach) {
        const l = Math.hypot(th.kx - th.hx, th.ky - th.hy) || 1;
        this.restDir = { x: (th.kx - th.hx) / l, y: (th.ky - th.hy) / l };
      }
    }
    if (reach) {
      const a = clamp01(reach.amount);
      hx += (reach.x - hx) * a;
      hy += (reach.y - hy) * a;
      // Never past the arm's length: a target out of reach gets a straight arm
      // pointing at it, not a stretched one.
      const span = (UPPER_ARM + FOREARM) * 0.98;
      const d = Math.hypot(hx - sx, hy - sy);
      if (d > span) {
        hx = sx + ((hx - sx) * span) / d;
        hy = sy + ((hy - sy) * span) / d;
      }
      (reach === p.reach ? this.reachHand : this.otherHand).set(hx, hy);
    }
    // Elbow: of the two ways the arm can bend, the one pointing out from her body and
    // down. (A fixed bend per arm folds the elbow into her back when she's seen from
    // behind, where the arms swap screen sides.)
    if (reach) this.reachProbe = Math.hypot(hx - sx, hy - sy); // (debug: arm span)
    const out = sx >= 0 ? 1 : -1;
    solveTwoBone(sx, sy, hx, hy, UPPER_ARM, FOREARM, 1, this.ik);
    const ax = this.ik.jointX;
    const ay = this.ik.jointY;
    solveTwoBone(sx, sy, hx, hy, UPPER_ARM, FOREARM, -1, this.ik);
    const score = (x: number, y: number) => (x - sx) * out + 0.6 * (y - sy);
    const first = score(ax, ay) >= score(this.ik.jointX, this.ik.jointY);
    // A bent arm mostly bends back, away from the viewer: seen square on, the elbow
    // sits much nearer the shoulder–hand line than a flat 2D bend would put it.
    const mx = (sx + hx) / 2;
    const my = (sy + hy) / 2;
    const k = lerp(ELBOW_SCREEN, 1, reach && reach === p.reach ? Number(p.elbowFlat ?? 0) : 0);
    let ex = mx + ((first ? ax : this.ik.jointX) - mx) * k;
    let ey = my + ((first ? ay : this.ik.jointY) - my) * k;
    this.handAim = null;
    if (reach?.bend) {
      const { bend } = reach;
      ex = lerp(ex, bend.ex, bend.k);
      ey = lerp(ey, bend.ey, bend.k);
      const fl = Math.hypot(hx - ex, hy - ey) || 1;
      this.handAim = {
        x: lerp((hx - ex) / fl, bend.dx, bend.k),
        y: lerp((hy - ey) / fl, bend.dy, bend.k),
      };
    }
    // The shopping basket hangs from the leash hand (as in profile): its handle in the
    // fist, which is drawn over it. Seen from the front it's end-on, so narrower.
    if (side === p.leashSide && this.showBasket) {
      g.save().transform(0.94, 0, 0, 0.94, hx, hy + 9 - 4); // (composes in local space)
      drawBasket(g, this.basket, 0.55 + 0.45 * Math.abs(this.s), this.basketSeed, this.kitten);
      g.restore();
    }
    this.handOpen = !!(reach && reach === p.reach && p.openHand);
    this.painting = !reach ? null : reach === p.reach ? 'reach' : 'other';
    this.handGrips =
      !(this.painting === 'reach' && p.palmUp) &&
      (side === p.leashSide || (reach !== null && reach.amount > 0.3));
    this.armJoints = { sx, sy, ex, ey };
    this.paintArm(g, sx, sy, ex, ey, hx, hy, isFar);
    this.handOpen = false;
    this.restDir = null;
    // Whatever she's taken off the shelf, standing in her fingers.
    if (reach && p.holding && reach.amount > 0.05) {
      drawItem(g, p.holding, hx, hy + 12, 0.72, 0, this.basketSeed);
    }
    if (side === p.leashSide) this.leashHand.set(hx, hy + 12);
  }

  /** Shoulder and elbow of the arm drawArm last posed. */
  private armJoints = { sx: 0, sy: 0, ex: 0, ey: 0 };

  /**
   * The top of an arm that reaches forward, seen from behind (the rest of it is hidden
   * by her body): the shoulder's round, over the torso.
   */
  protected paintShoulder(g: Graphics, sx: number, sy: number, ex: number, ey: number): void {
    const t = 0.4;
    this.limb(g, sx, sy, sx + (ex - sx) * t, sy + (ey - sy) * t, 11, 10.5, C.coat);
  }

  /** Upper arm, forearm and hand along the posed joints. */
  protected paintArm(
    g: Graphics,
    sx: number,
    sy: number,
    ex: number,
    ey: number,
    hx: number,
    hy: number,
    isFar: boolean,
  ): void {
    const sleeve = isFar ? C.coatShade : C.coat;
    if (!isFar) {
      // A darker edge first, so the near arm reads where it crosses the coat (a plate or
      // a cup held in front of her would otherwise float over a lone glove).
      this.limb(g, sx, sy, ex, ey, 12.5, 11, C.coatShade);
      this.limb(g, ex, ey, hx, hy, 11, 9.5, C.coatShade);
      g.circle(ex, ey, 11).fill(C.coatShade);
    }
    this.limb(g, sx, sy, ex, ey, 11, 9.5, sleeve);
    this.limb(g, ex, ey, hx, hy, 9.5, 8, sleeve);
    if (!isFar) g.circle(ex, ey, 9.5).fill(sleeve); // the elbow, rounded
    // The hand carries on from the forearm (hanging, it points down; raised to wave,
    // up), not stuck below the wrist whatever the arm's doing.
    const fl = Math.hypot(hx - ex, hy - ey) || 1;
    const ux = (hx - ex) / fl;
    const uy = (hy - ey) / fl;
    // The glove's ribbed cuff, coming out of the sleeve; the hand over it.
    for (const [w, thick, col] of [
      [7.6, 9.5, GLOVE_LINE],
      [6.8, 8, isFar ? GLOVE_RIB : GLOVE_SHADE],
    ] as const)
      g.moveTo(hx - ux * 3 - uy * w, hy - uy * 3 + ux * w)
        .lineTo(hx - ux * 3 + uy * w, hy - uy * 3 - ux * w)
        .stroke({ width: thick, color: col });
    const at = this.restDir ?? { x: ux, y: uy };
    const side = Math.sign(sx) || 1;
    this.paintHand(g, {
      x: hx,
      y: hy,
      ux: at.x,
      uy: at.y,
      thumb: -at.y * side > 0 ? -1 : 1, // (on the inside, toward her)
      skin: isFar ? GLOVE_SHADE : GLOVE,
      line: GLOVE_LINE,
      scale: 0.98,
      cuffed: true,
    });
  }

  /** Whichever way it's held just now. */
  protected paintHand(g: Graphics, hand: HandOptions): void {
    const pose = this.handOpen ? 'open' : this.handGrips ? 'grip' : 'relaxed';
    if (this.painting) this.busy[this.painting] = { pose, hand };
    drawHand(g, pose, hand);
  }

  /** The middle of a busy hand's palm (root space), and which way the hand points. */
  palmOf(which: BusyHand): Palm {
    const h = this.busy[which]?.hand;
    if (!h) return { x: 0, y: 0, angle: 0 };
    const l = Math.hypot(h.ux, h.uy) || 1;
    const d = (10 * (h.scale ?? 1)) / l;
    return { x: h.x + h.ux * d, y: h.y + h.uy * d, angle: Math.atan2(h.uy, h.ux) };
  }

  /**
   * A busy hand again, the very same hand in the same place, over what it's holding (drawn
   * after the figure, in its frame): its fingers close over it.
   */
  handOver(g: Graphics, which: BusyHand): void {
    const b = this.busy[which];
    if (b) drawHand(g, b.pose, b.hand);
  }

  protected drawTorso(g: Graphics, front: boolean, y0: number, turn: number): void {
    // Silhouette: an elliptical cross-section seen at angle θ.
    const k = Math.hypot(this.c, TORSO_DEPTH * this.s);
    const X = (x: number) => x * k;
    g.moveTo(X(-10), COLLAR_Y + y0)
      .bezierCurveTo(
        X(-22),
        COLLAR_Y + 2 + y0,
        X(-SHOULDER_X),
        SHOULDER_Y - 8 + y0,
        X(-SHOULDER_X),
        SHOULDER_Y + 6 + y0,
      )
      .bezierCurveTo(X(-31), -290 + y0, X(-23), -275 + y0, X(-23), BELT_Y + y0)
      .bezierCurveTo(X(-24), -235 + y0, X(-30), -215 + y0, X(-30), -195 + y0)
      .lineTo(X(-38), HEM_Y + y0)
      .bezierCurveTo(X(-14), HEM_Y + 5 + y0, X(14), HEM_Y + 5 + y0, X(38), HEM_Y + y0)
      .lineTo(X(30), -195 + y0)
      .bezierCurveTo(X(30), -215 + y0, X(24), -235 + y0, X(23), BELT_Y + y0)
      .bezierCurveTo(X(23), -275 + y0, X(31), -290 + y0, X(SHOULDER_X), SHOULDER_Y + 6 + y0)
      .bezierCurveTo(
        X(SHOULDER_X),
        SHOULDER_Y - 8 + y0,
        X(22),
        COLLAR_Y + 2 + y0,
        X(10),
        COLLAR_Y + y0,
      )
      .closePath()
      .fill(C.coat);
    // Shade: the side away from the light (screen-left) and, as she turns, the far flank.
    const shadeW = 14 + 22 * Math.abs(turn);
    const sx = turn >= 0 ? -1 : 1;
    g.moveTo(X(sx * SHOULDER_X), SHOULDER_Y + 6 + y0)
      .lineTo(X(sx * 23), BELT_Y + y0)
      .lineTo(X(sx * 30), -195 + y0)
      .lineTo(X(sx * 38), HEM_Y + y0)
      .lineTo(X(sx * 38) - sx * shadeW * 0.9, HEM_Y + 3 + y0)
      .lineTo(X(sx * 23) - sx * shadeW * 0.5, BELT_Y + y0)
      .lineTo(X(sx * SHOULDER_X) - sx * shadeW * 0.5, SHOULDER_Y + y0)
      .closePath()
      .fill({ color: C.coatShade, alpha: 0.8 });
    g.rect(X(-24), BELT_Y - 6 + y0, X(48), 12).fill(C.coatShade); // belt
    // Surface details ride round with the turn (and slip over the edge).
    const D = 22; // surface depth of the front/back centre line
    const vis = (Xs: number) => this.pz(Xs, D) > 2;
    if (front) {
      if (vis(3)) {
        const cx = this.px(4, D);
        g.moveTo(cx - 1, COLLAR_Y + 4 + y0)
          .lineTo(cx + 1, HEM_Y + 2 + y0)
          .stroke({ width: 2, color: C.coatShade });
        for (const ty of [-305, -232, -205]) g.circle(this.px(9, D), ty + y0, 3).fill(TOGGLE);
        g.roundRect(this.px(9, D), BELT_Y - 7 + y0, 9 * this.c + 3, 14, 2).fill(TOGGLE);
      }
      for (const pxl of [-19, 19]) {
        if (vis(pxl)) {
          g.roundRect(this.px(pxl, D) - 9 * this.c, -218 + y0, 18 * this.c + 1, 6, 2).fill(
            C.coatShade,
          );
        }
      }
    } else if (vis(0)) {
      const cx = this.px(0, D);
      g.moveTo(cx, COLLAR_Y + 6 + y0)
        .lineTo(cx, HEM_Y + 2 + y0)
        .stroke({ width: 2, color: C.coatShade });
      g.moveTo(cx, -180 + y0)
        .lineTo(cx, HEM_Y + 3 + y0)
        .stroke({ width: 3, color: 0x1e3e42 }); // vent
    }
  }

  protected drawNeckAndScarf(g: Graphics, front: boolean, y0: number): void {
    // A real neck: a column from inside the scarf up into the head (under the bob).
    const nk = 10 * Math.hypot(this.c, 0.9 * this.s);
    const nx = this.px(0, front ? 2 : -2);
    g.roundRect(nx - nk, HEAD_Y + 8 + y0, nk * 2, COLLAR_Y - HEAD_Y - 2, 6).fill(
      front ? C.skin : SKIN_SHADE,
    );
    // Scarf wrapped round the neck (its width follows the turn like the torso).
    const sw = 21 * Math.hypot(this.c, 0.95 * this.s);
    g.roundRect(-sw, COLLAR_Y - 14 + y0, sw * 2, 24, 11).fill(C.scarf);
    for (const kx of [-0.6, -0.2, 0.2, 0.6]) {
      g.moveTo(kx * sw, COLLAR_Y - 11 + y0).lineTo(kx * sw + 1, COLLAR_Y + 7 + y0);
    }
    g.stroke({ width: 1.5, color: SCARF_SHADE, cap: 'round' });
    // The scarf's tail hangs down her front.
    if (front && this.pz(-10, 22) > 0) {
      const tx = this.px(-10, 22);
      g.roundRect(tx - 6 * this.c - 2, COLLAR_Y + 4 + y0, 12 * this.c + 4, 52, 4).fill(C.scarf);
      g.rect(tx - 6 * this.c - 2, COLLAR_Y + 46 + y0, 12 * this.c + 4, 10).fill(SCARF_SHADE);
    }
  }

  /** Tapered limb segment with round ends. */
  protected limb(
    g: Graphics,
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    w0: number,
    w1: number,
    color: number,
  ): void {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    g.poly([
      x0 + nx * w0,
      y0 + ny * w0,
      x1 + nx * w1,
      y1 + ny * w1,
      x1 - nx * w1,
      y1 - ny * w1,
      x0 - nx * w0,
      y0 - ny * w0,
    ])
      .fill(color)
      .circle(x0, y0, w0)
      .circle(x1, y1, w1)
      .fill(color);
  }

  /** Front view of the head, turned: features ride round the skull and foreshorten. */
  protected drawFace(g: Graphics, y: number, blink: boolean, turn: number): void {
    const { c } = this;
    const sgn = Math.sign(this.s) || 1;
    const back = -this.s * 12; // the bob's mass sits behind the face
    // On the side she turns toward, the bob goes round behind her cheek: it narrows there
    // (and ends higher), so it doesn't crowd her nose and lips.
    const sgnH = Math.sign(this.s) || 1;
    const k = Math.abs(this.s);
    const hw = (side: number) => (side === sgnH ? 36 * (1 - 0.45 * k) : 36);
    const hl = (side: number) => (side === sgnH ? 1 - 0.5 * k : 1);
    const [l, r] = [hw(-1), hw(1)];
    g.moveTo(back - l, y - 6)
      .bezierCurveTo(back - l - 4, y - 52, back + r + 4, y - 52, back + r, y - 6)
      .bezierCurveTo(
        back + r,
        y + 10 * hl(1),
        back + r - 4,
        y + 20 * hl(1),
        back + r - 10,
        y + 24 * hl(1),
      )
      .lineTo(back - l + 6, y + 30 * hl(-1))
      .bezierCurveTo(back - l, y + 22 * hl(-1), back - l - 1, y + 10 * hl(-1), back - l, y - 6)
      .fill(C.hair);
    this.strand(g, y, sgn as -1 | 1); // (behind the cheek)
    // Face: the skull's front half; its outline shifts toward where she's facing.
    const fx = this.px(0, 6);
    const fw = 24 * (0.75 + 0.25 * c);
    // Turned, the cheek on the side she faces narrows (it's going round), so her
    // profile (brow, nose, lips, chin) stands past it.
    const narrow = 1 - 0.3 * Math.abs(this.s);
    const L = sgn > 0 ? fw : fw * narrow;
    const R = sgn > 0 ? fw * narrow : fw;
    g.moveTo(fx - L, y - 8)
      .bezierCurveTo(fx - L - 1, y - 40, fx + R + 1, y - 40, fx + R, y - 8)
      .bezierCurveTo(fx + R, y + 14, fx + R * 0.5, y + 30, fx + this.s * 6, y + 31)
      .bezierCurveTo(fx - L * 0.5, y + 30, fx - L, y + 14, fx - L, y - 8)
      .fill(C.skin);
    // Turned, her profile: a soft brow, a small rounded nose, lips and a neat chin.
    this.faceProfile(g, y, FACE_PROFILE, C.skin, -26, 32);
    for (const side of [-1, 1] as const) {
      if (this.pz(side * HEAD_R, 0) > -6) {
        g.ellipse(this.px(side * HEAD_R, 0), y + 2, 4 * (0.5 + 0.5 * Math.abs(this.s)), 7).fill(
          SKIN_SHADE,
        );
      }
    }
    this.strand(g, y, -sgn as -1 | 1);
    // Swept fringe across the forehead.
    // Turned, its far end reaches on back over the crown (left where it was, the bare top
    // of the forehead showed as a little skin triangle in her hair).
    const fr = this.px(0, 12);
    const bl = 22 * Math.max(0, this.s); // reach back on the left (she faces right)
    const br = 22 * Math.max(0, -this.s);
    g.moveTo(fr - 30 * c - 2 - bl, y - 20)
      .bezierCurveTo(
        fr - 28 * c - bl,
        y - 48,
        fr + 26 * c + br,
        y - 50,
        fr + 31 * c + 2 + br,
        y - 20,
      )
      .bezierCurveTo(fr + 22 * c, y - 24, fr + 6 * c, y - 30, fr - 8 * c, y - 18)
      .bezierCurveTo(fr - 14 * c, y - 24, fr - 22 * c - bl, y - 24, fr - 30 * c - 2 - bl, y - 20)
      .fill(C.hair);
    // Eyes and brows on the front of the skull: foreshortened, the far one hides.
    for (const ex of [-10, 10]) {
      const z = this.pz(ex, 21);
      if (z < 8) continue;
      const alpha = clamp01((z - 8) / 5); // (fading as it reaches the cheek's edge)
      const k = clamp01(z / 21);
      const x = this.px(ex, 21);
      g.moveTo(x - 6 * k, y - 13)
        .quadraticCurveTo(x, y - 16, x + 6 * k, y - 13)
        .stroke({ width: 2, color: C.hairShade, alpha, cap: 'round' });
      if (blink) {
        g.moveTo(x - 5 * k, y - 4)
          .quadraticCurveTo(x, y - 1, x + 5 * k, y - 4)
          .stroke({ width: 2, color: C.eye, alpha, cap: 'round' });
      } else {
        g.ellipse(x, y - 4, 3.8 * lerp(0.45, 1, k), 4.6).fill({ color: C.eye, alpha });
        g.circle(x + 1.3 * k, y - 5.8, 1.4).fill({ color: 0xffffff, alpha });
        const out = Math.sign(x - fx) || 1;
        g.moveTo(x + out * 3.5 * k, y - 7)
          .lineTo(x + out * 6.5 * k, y - 9)
          .stroke({ width: 1.6, color: C.eye, alpha, cap: 'round' });
      }
    }
    // Nose: a small curve square on; turned, its outline is in the profile, and a little
    // curve marks the nostril's wing.
    const nx = this.px(0, 26);
    if (Math.abs(turn) < 0.35) {
      g.moveTo(nx - 1, y + 2)
        .quadraticCurveTo(nx + 2, y + 7, nx - 1, y + 9)
        .stroke({ width: 1.6, color: SKIN_SHADE, cap: 'round' });
    } else {
      const k = clamp01((Math.abs(turn) - 0.35) / 0.2);
      g.moveTo(this.px(-sgn * 3.5, 23), y + 7.5)
        .quadraticCurveTo(this.px(-sgn * 1, 24), y + 10, this.px(sgn * 1.5, 25.5), y + 8.5)
        .stroke({ width: 1.4, color: SKIN_SHADE, alpha: k, cap: 'round' });
    }
    // Smile: a curve between the mouth's corners, which ride round the face (the far one
    // goes out of sight past the profile); a touch of lip colour under its middle.
    const mc = this.px(0, 23.5);
    const near = this.px(-sgn * 7, 20);
    if (this.pz(sgn * 7, 20) < 4) {
      // Only the near half shows: from its corner round to her lips at the profile.
      g.moveTo(near, y + 15)
        .quadraticCurveTo((near + mc) / 2, y + 20, mc, y + 17.5)
        .stroke({ width: 2.2, color: SMILE, cap: 'round' });
    } else {
      const far = this.px(sgn * 7, 20);
      g.moveTo(near, y + 15)
        .quadraticCurveTo(mc, y + 20.5, far, y + 15)
        .stroke({ width: 2.2, color: SMILE, cap: 'round' });
      // (Under the smile's lowest point: a quadratic's middle is a quarter of each end
      // plus half its control.)
      const lx = 0.25 * near + 0.5 * mc + 0.25 * far;
      g.ellipse(lx, y + 18.6, Math.abs(far - near) * 0.16, 1.2).fill({ color: LIP, alpha: 0.7 });
    }
    for (const bx of [-15, 15]) {
      // (The far one thins and fades as it goes round, always inside the cheek.)
      const z = this.pz(bx, 18);
      if (z <= 1) continue;
      const w = 6 * clamp01(z / 16);
      const x = Math.max(fx - L + w + 1, Math.min(fx + R - w - 1, this.px(bx, 18)));
      g.ellipse(x, y + 8, w, 3.5).fill({ color: C.blush, alpha: 0.45 * clamp01((z - 1) / 7) });
    }
  }

  /**
   * Turned, the face's own profile stands off the cheek. `prof` is the face's midline as
   * (y below the eyes, depth z) points, projected with the turn like everything else, and
   * drawn as a smooth curve through them (each the control point of a curve between the
   * midpoints either side), closed back through the middle of the head. Square on it's
   * all inside the face.
   */
  protected faceProfile(
    g: Graphics,
    y: number,
    prof: readonly (readonly [number, number])[],
    color: number,
    top: number,
    bottom: number,
  ): void {
    if (Math.abs(this.s) <= 0.2) return;
    const P = prof.map(([dy, z]) => [this.px(0, z), y + dy] as const);
    g.moveTo(this.px(0, 0), y + top).lineTo(P[0]![0], P[0]![1]);
    for (let i = 1; i < P.length - 1; i++) {
      const [ax, ay] = P[i]!;
      const [bx, by] = P[i + 1]!;
      g.quadraticCurveTo(ax, ay, (ax + bx) / 2, (ay + by) / 2);
    }
    const last = P[P.length - 1]!;
    g.lineTo(last[0], last[1])
      .lineTo(this.px(0, 0), y + bottom)
      .closePath()
      .fill(color);
  }

  /**
   * A strand framing the face. The near one lies over the cheek's edge; the far one's
   * drawn before the face and draws in behind it as she turns.
   */
  private strand(g: Graphics, y: number, side: -1 | 1): void {
    const away = clamp01((side * this.s - 0.05) / 0.55);
    const q = smoothstep(away);
    const sx = this.px(side * 27, 4) - side * 15 * q;
    const len = (side < 0 ? 30 : 22) * (1 - 0.4 * q);
    const tx = this.px(side * 27, 4) - side * 4 * q; // (its top stays up under the fringe)
    g.moveTo(tx - side * 3, y - 22)
      .bezierCurveTo(sx - side * 2, y, sx - side * 1, y + len - 8, sx, y + len)
      .lineTo(sx + side * 8, y + len)
      .bezierCurveTo(sx + side * 10, y + 6, tx + side * 8, y - 12, tx + side * 4, y - 26)
      .fill(C.hair);
  }

  /** The back of her head, turned: the near ear and a sliver of cheek come round the edge. */
  protected drawBackOfHead(g: Graphics, y: number, turn: number): void {
    const a = Math.abs(turn);
    const lead = Math.sign(turn) || 1; // the side her face is turning toward
    if (a > 0.12) {
      // The cheek and jaw come round the side of the bob: one contour, tucked under the
      // hair (drawn over it next), from the temple out over the cheekbone (and, turned
      // further, the tip of her nose) and back in along the jaw to the neck.
      const k = smoothstep(clamp01((a - 0.3) / 0.7));
      const e = 36 - 8 * a; // the bob's edge on that side (it shifts back as she turns)
      const hid = 1 - smoothstep(clamp01((a - 0.12) / 0.38)); // still under the hair
      const X = (u: number) => lead * (u - 9 * hid);
      g.moveTo(X(e - 14), y - 16)
        .bezierCurveTo(X(e - 2), y - 14, X(e + 2 + 6 * k), y - 6, X(e + 3 + 7 * k), y + 3)
        .bezierCurveTo(X(e + 3 + 9 * k), y + 7, X(e + 3 + 9 * k), y + 11, X(e + 2 + 6 * k), y + 13)
        .bezierCurveTo(
          X(e + 1 + 4 * k),
          y + 20 - 6 * hid,
          X(e - 4 + 3 * k),
          y + 27 - 9 * hid,
          X(e - 12),
          y + 31 - 9 * hid,
        )
        .lineTo(X(e - 20), y + 30 - 9 * hid)
        .lineTo(X(e - 20), y - 16)
        .closePath()
        .fill(C.skin);
      // The jaw's edge in a little shade, so the cheek reads as round.
      g.moveTo(X(e + 1 + 4 * k), y + 17)
        .bezierCurveTo(
          X(e - 1 + 3 * k),
          y + 23 - 6 * hid,
          X(e - 5 + 2 * k),
          y + 27 - 9 * hid,
          X(e - 12),
          y + 30 - 9 * hid,
        )
        .stroke({ width: 2, color: SKIN_SHADE, cap: 'round' });
    }
    // The bob from behind: round crown, short at the nape; it shifts back as she turns.
    const bx = -lead * 8 * a;
    g.moveTo(bx - 36, y - 4)
      .bezierCurveTo(bx - 40, y - 54, bx + 40, y - 54, bx + 36, y - 4)
      .bezierCurveTo(bx + 36, y + 16, bx + 30, y + 26, bx + 20, y + 27)
      .bezierCurveTo(bx + 8, y + 25, bx - 8, y + 25, bx - 20, y + 28)
      .lineTo(bx - 34, y + 32)
      .bezierCurveTo(bx - 38, y + 18, bx - 37, y + 6, bx - 36, y - 4)
      .fill(C.hair);
    g.moveTo(bx - 26, y - 26)
      .bezierCurveTo(bx - 30, y - 4, bx - 26, y + 16, bx - 20, y + 24)
      .stroke({ width: 4, color: C.hairShade, cap: 'round' });
    g.moveTo(bx - 4, y - 40)
      .bezierCurveTo(bx + 4, y - 20, bx + 4, y, bx, y + 22)
      .stroke({ width: 3, color: C.hairShade, cap: 'round' });
  }
}

/** An ellipse whose long axis (radius `along`) points along the unit vector (ux, uy). */
export function orientedEllipse(
  g: Graphics,
  cx: number,
  cy: number,
  ux: number,
  uy: number,
  across: number,
  along: number,
  color: number,
): void {
  const l = Math.hypot(ux, uy) || 1;
  const ax = ux / l;
  const ay = uy / l;
  const pts: number[] = [];
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2;
    const u = Math.cos(a) * along;
    const v = Math.sin(a) * across;
    pts.push(cx + ax * u - ay * v, cy + ay * u + ax * v);
  }
  g.poly(pts).fill(color);
}
