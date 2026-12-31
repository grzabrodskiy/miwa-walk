import { readTime } from './reading';
import { Container, Graphics, Point, Text, type PointData } from 'pixi.js';
import { createTwoBoneSolution, solveTwoBone } from '@/core/ik';
import { clamp, clamp01, damp, lerp, sign, smoothstep } from '@/core/math';
import { Spring } from '@/core/Spring';
import type { Owner } from '@/sim/Owner';
import {
  createFootPose,
  footAt,
  soleDrop,
  STANCE,
  swingClearance,
  type FootGeometry,
  type FootPose,
} from './rig/gait';
import { legFK, sampleGait, type GaitAngles, type LegFK } from './rig/humanGait';
import { createSettleFoot, settleFeet, trackGait, worldLock } from './rig/settle';
import { StepWatch } from './rig/stepWatch';
import { OwnerFacing, type FacingPose, type FacingView } from './OwnerFacing';
import { SamuraiFacing } from './SamuraiFacing';
import { BUBBLE, PALETTE, SPEECH_FONT, UI_FONT_SCALE } from './palette';
import { BASKET_RIM, drawBasket, drawBasketFront, RIDER } from './shopItems';
import { drawKitten, MAME } from './finds/findArt';
import { drawTreat } from './treatArt';
import { drawHand } from './rig/hands';
import { Limb, type LimbShape } from './rig/limb';
import { buildSamuraiSide, SAMURAI_LIMBS } from './OwnerSamurai';
import type { OwnerId } from '@/scenes/voices';
import type { ShopKind } from '@/sim/street';

const C = PALETTE.owner;
/** Shadow-side tones and details (derived from the owner palette, kept local to the rig). */
const SKIN_SHADE = 0xdcae8e;
const LIP = 0xe08d84;
const SMILE = 0xb05f55;
const SCARF_SHADE = 0xdccdb0;
/** Cream knit gloves (matching the scarf); shade for the far hand, rib for seams. */
const GLOVE = 0xeee0c6;
const GLOVE_SHADE = 0xd8c8a9;
const GLOVE_RIB = 0xc9b893;
/** Darker teal rim around the near sleeve so the arm reads against the coat. */
const COAT_RIM = 0x1b373a;
/** The far glove's ribbing and seams (the near glove's, a step darker). */
const GLOVE_RIB_SHADE = 0xb3a27e;
/** Outline of the gloves, and the gaps between the fingers. */
const GLOVE_LINE = 0xa38f68;
/** The far sleeve's cuff (the far arm's coat is in shade). */
const FAR_SLEEVE_CUFF = 0x1e3e42;
const SPEECH_BG = 0xfbf4e6;
/** A quarter turn between profile and front/back (s). */
const TURN_S = 0.34;
/**
 * Past this |turn| (about 45°) the side rig draws her; the turntable figure covers
 * square on to three-quarters. Further round, a front-on face slid to the edge of the
 * head reads as a profile with a front eye stuck on it: the profile drawing does that
 * part of the turn properly.
 */
const TURN_SWAP = 0.5;
/** Turning round in the street (a quarter turn, s): quicker than at a door. */
const STREET_TURN_S = 0.15;
/** Umbrella: mustard canopy (red is reserved), dark shaft, wooden hook. */
const UMB_CANOPY = 0xe2ae45;
const UMB_SHADE = 0xbf8a2c;
const UMB_RIB = 0x9c6d22;
const UMB_SHAFT = 0x33373d;
const UMB_HANDLE = 0x8a5a35;
/**
 * The samurai's umbrella: a janome-gasa. Sumi-black oiled paper with a ring of cream
 * washi, a flat wide cone on many fine bamboo ribs, a dark cap over the crown, a bamboo
 * shaft and a straight rattan-wrapped grip. (No red; clear of his indigo kimono.)
 */
const WAGASA = {
  paper: 0x2a2b31,
  shade: 0x18191e,
  ring: 0xe6dcc3,
  ringShade: 0xc4b99f,
  rib: 0x4a4b54,
  under: 0x1f1d1b,
  underRib: 0x8c7650,
  cap: 0x111115,
  bamboo: 0xbea26a,
  node: 0x8d7340,
  grip: 0x3a2a1f,
  wrap: 0x6e5438,
  /** Canopy half-width (px): a wagasa is broad. */
  r: 118,
} as const;
/** Shaft length (px), canopy half-width (px, ~0.5 m) and grip (body space, in front of the chest). */
const UMBRELLA_SHAFT = 205;
const UMBRELLA_R = 104;
const UMBRELLA_GRIP = { x: 38, y: -98 } as const;
/** Shaft tipped back so the canopy centres over her head rather than her hand. */
const UMBRELLA_TILT = 0.13;
/** Extra forward tip when she holds it out over Miwa (rad). */
const SHARE_TILT = 0.42;
/** Handle: wooden grip length, crook radius (px), and the palm's distance from the wrist. */
const HANDLE_LEN = 26;
const CROOK_R = 9;
const GRIP_PALM = 11.5;
/** Mouth corner in head space (see the face profile). */
const MOUTH = { x: 33, y: -30 } as const;
const SPEECH_INK = 0x2b2f3a;

// Leg proportions (px). Standing, the leg is straight: hip = ankle + full leg length.
const THIGH = 90;
const SHIN = 90;
const LEG = THIGH + SHIN;
const FOOT: FootGeometry = { heel: 14, toe: 32, ankleHeight: 12 };
/** The middle of a shoe, ahead of the ankle (px). */
const SOLE_MID = (FOOT.toe - FOOT.heel) / 2;
const STAND_HIP = FOOT.ankleHeight + LEG - 0.5;
const HIP_SPREAD = 4;

// Real gait: stride ≈ 1.55 × leg length (Perry: ~70 cm step), cadence ≈ 1.9 steps/s.
const STRIDE_PX = 280; // body travel per full gait cycle (two steps)
/** Heel-strike reach comes from the data: ankle position at initial contact. */
const REACH_AHEAD =
  legFK(sampleGait(0, { thigh: 0, knee: 0, ankle: 0 }), THIGH, SHIN, { x: 0, y: 0, pitch: 0 }).x /
  (STRIDE_PX * STANCE);
const SWING_LIFT_PX = 17; // only used at the swing hand-off edges
/**
 * Pelvis travel per step. Real gait is ~5 cm (11 px), but on this stylised
 * figure that reads as a deep dip; 4 px keeps the rhythm without the sink.
 */
const WALK_BOB_PX = 4;
/** Legs may stretch this much at full stride (animator's stretchy IK) so the hips needn't drop. */
const LEG_STRETCH = 0.045;
/** Deliberate knee bend (px of hip drop) when bracing hard against the dog. */
const BRACE_SQUAT_PX = 10;

// Arms: two bones with an elbow.
// Human proportions: shoulder→elbow ≈ 0.17 of height, elbow→wrist ≈ 0.14; the relaxed
// hand hangs to the top of the thigh.
const UPPER_ARM = 70;
const FOREARM = 62;
const ARM = UPPER_ARM + FOREARM;
/** Wrist to the middle of the fingers. */
const PALM_LEN = 15;
/**
 * Tossing a treat (s into the gesture): hand at the pocket, wound back, let go, and
 * back to the walking swing.
 */
const TOSS = { pocket: 0.2, wind: 0.4, release: 0.5, end: 0.85 } as const;
/** The biscuit's size (× its art): big enough to read in the air at game scale. */
export const TREAT_SCALE = 1.3;
// Shoulder joints (humeral heads) sit just under the shoulder line, about mid-depth of
// the chest in profile: a strip of the straight back always shows behind the arm, so
// the sleeve never reads as the back line (which made her look hunched mid-stride).
/** Top of the basket's handle (basket space), held in the fist; pendulum length (rig units). */
const BASKET_HANDLE_TOP = 4;
const BASKET_LEN = 45;
/** A kitten that's right down in it (px). */
const RIDER_DOWN = 44;
/** Something dropped in is out of sight in this long (s). */
const DROP_S = 0.34;
const drawnFront = () => {
  const g = new Graphics();
  drawBasketFront(g);
  return g;
};
/** Rig units per metre (she's ~410 tall for 1.65 m). */
const BODY_PX_PER_M = 250;
const NEAR_SHOULDER = { x: -6, y: -126 } as const; // body space (hip at origin)
const FAR_SHOULDER = { x: -4, y: -127 } as const;
/** Her limbs: thigh 32→22 (hamstring), shin 22→15 (calf); sleeves 22→17→14. */
const WOMAN_LIMBS: Record<'nearLeg' | 'farLeg' | 'nearArm' | 'farArm', LimbShape> = {
  nearLeg: { widths: [32, 22, 15], bulge: [3, 4], color: C.pants },
  farLeg: { widths: [32, 22, 15], bulge: [3, 4], color: C.pantsShade },
  nearArm: { widths: [23, 18, 15], bulge: [1, 2], color: C.coat, rim: COAT_RIM },
  // (rimmed so the far sleeve reads as an arm, not as part of her back)
  farArm: { widths: [22, 17, 14], bulge: [1, 2], color: C.coatShade, rim: COAT_RIM },
};

/** Costume layers of the side figure, by depth (see the constructor). */
export interface SideLayers {
  /** Between the far arm and the body (a sword on the far hip). */
  behind: Container;
  torso: Container;
  /** Over the head and torso, under the near arm (a scarf end). */
  front: Container;
  /** Over the near arm's shoulder (a scarf wrap, a collar). */
  neck: Container;
}

const ARM_SWING = 0.34; // rad, far arm
const LEASH_ARM_SWING = 0.16; // rad, leash hand swings less: it's holding something
const RELAXED_ARM = 1.52; // rad below horizontal: hanging nearly straight down

export interface OwnerPoseInput {
  owner: Owner;
  /** Screen-space px moved this frame (drives the gait so feet stay planted). */
  movedPx: number;
  /** Collar position in this view's parent space. */
  collar: { x: number; y: number };
  tension: number;
  frameDt: number;
  /** Face this way instead of her walking heading (scripted moments, e.g. inside a shop). */
  facing?: -1 | 1;
  /**
   * Scripted walking the sim doesn't know about (inside a shop): her signed speed (m/s).
   * Without it the legs think she's standing while she slides, and her hips sink.
   */
  scriptedVelocity?: number;
  /** Looking down at Miwa, right in front of her. */
  lookDown?: boolean;
  /** Bent down to her, the free hand on its way (`k` 0..1) to here (global). */
  pet?: { at: PointData; k: number } | null;
}

/**
 * Bent down to stroke Miwa: hips down (px), leaning over (rad), feet apart (px), the basket
 * held back (rad), and how fast.
 */
const PET = { drop: 58, lean: 0.62, near: 24, far: -30, back: 0.5, rate: 7 } as const;

/** The samurai's bow: forward tilt (rad), time held down, time to rise, rest after (s). */
const BOW_TILT = 0.3;
const BOW_HOLD = 0.75;
const BOW_RISE = 0.45;
const BOW_COOLDOWN = 3.5;

/**
 * Placeholder rig for the owner: short asymmetric red bob, teal coat.
 *
 * Fully procedural, physically grounded locomotion:
 * - legs: distance-driven gait (heel strike, flat foot, toe push-off, swing)
 *   with two-bone IK knees and a pelvis that keeps both feet reachable;
 * - arms: two bones with elbows; the free arm swings as a pendulum opposite
 *   its leg, the leash arm swings less and reaches along the leash under
 *   tension (IK);
 * - springs for lean, hair and jolts.
 * Everything is posed in a facing-right local space; `flip` mirrors it.
 */
export class OwnerView {
  readonly root = new Container();
  private readonly flip = new Container();
  private readonly turnBox = new Container();
  private readonly facingFig: OwnerFacing;
  /** Front/back pose requested by a scripted moment (shop doors), or null for the side view. */
  private facingPose: FacingPose | null = null;
  private turnS = TURN_S;
  private shownView: 'side' | FacingView = 'side';
  /** Turntable angle: 0 = square on, ±1 = profile facing right/left. */
  private turnAngle = 1;
  /**
   * Turning round in the street: she swings round through the front view (no mirror
   * flip), the leash staying in the hand that had it (screen side, seen from the front).
   */
  private streetTurn = false;
  /** The way the side rig was last shown facing (turns out of profile start from it). */
  private shownSideFacing: 1 | -1 = 1;
  private streetLeash: -1 | 1 = 1;
  /** The pivot step she takes as she turns (facing-figure walk phase). */
  private streetTurnPhase = 0;
  /** Leash hand hand-over between figures (root space): see handPosition. */
  private readonly handRaw = new Point();
  private readonly handLast = new Point();
  private readonly handOffset = new Point();
  private handWasFacing = false;
  private handSeen = false;
  private lastFacingPose: FacingPose = {
    view: 'back',
    phase: 0,
    walk: 0,
    reach: null,
    leashSide: 1,
    blink: false,
  };
  private readonly body = new Container();
  private readonly head = new Container();
  private readonly hair = new Container();
  private readonly nearLeg: Limb;
  private readonly farLeg: Limb;
  private readonly nearShoe = new Container();
  private readonly farShoe = new Container();
  private readonly nearArm: Limb;
  private readonly farArm: Limb;
  private readonly eyes = new Container();
  private blinkClock = 0;
  /** Speech bubble (light, so her words read apart from Miwa's dark feeling bubbles). */
  private readonly speech = new Container({ label: BUBBLE });
  private readonly speechBg = new Graphics();
  private readonly speechText = new Text({
    text: '',
    style: {
      fontFamily: SPEECH_FONT,
      fontWeight: '600',
      fontSize: 30 * UI_FONT_SCALE,
      fill: SPEECH_INK,
      // Longer lines wrap onto a second line rather than stretching across the street.
      wordWrap: true,
      wordWrapWidth: 560,
      align: 'center',
      lineHeight: 34,
    },
  });
  private speechTimer = 0;
  /** Bigger bubbles on phones, where the world is drawn small (set by the scene). */
  speechScale = 1;
  private speechKey = '';
  private readonly speechAnchor = new Point();
  private readonly speechPop = new Spring(0, 260, 16);
  private time = 0;

  private cycle = 0;
  /** A foot just took weight (for footstep sounds). */
  onFootfall: (() => void) | null = null;
  /** The sole of a shoe is flat on the ground here (global): for leaving prints. */
  onStep: ((p: Point, dir: 1 | -1, side: 1 | -1) => void) | null = null;
  private readonly nearStep = new StepWatch();
  private readonly farStep = new StepWatch();
  private readonly stepPt = new Point();
  private walkWeight = 0;
  private walking = false;
  private prevSpeed = 0;
  /** Per-foot gait weight: a planted foot hands over instantly (it's already there), a lifted one blends. */
  private nearGaitW = 0;
  private farGaitW = 0;
  /** Feet while standing: world-locked, they only move by stepping (no sliding). */
  private readonly nearSettle = createSettleFoot();
  private readonly farSettle = createSettleFoot();
  private braceWeight = 0;
  private facing: 1 | -1 = 1;
  private readonly ik = createTwoBoneSolution();
  private readonly farIk = createTwoBoneSolution();
  /** Umbrella: shaft (behind the head) and canopy (over it) share one transform. */
  private readonly umbrellaShaft = new Container();
  private readonly umbrellaCanopy = new Container();
  /** Gloved fist closed around the handle (replaces the relaxed far hand while it's out). */
  private readonly umbrellaFist = new Container();
  private readonly canopyG = new Graphics();
  /** 0 = put away, 1 = raised and open. Arm rises over the first half, canopy opens over the second. */
  private readonly umbrella = new Spring(0, 40, 9);
  private umbrellaWanted = false;
  private petting = false;
  /** Holding it out over Miwa: tipped forward so it covers her too. */
  private sharing = false;
  private readonly shareTilt = new Spring(0, 30, 9);
  private readonly umbrellaSway = new Spring(0, 60, 7);
  private readonly nearFoot = createFootPose();
  private readonly farFoot = createFootPose();
  private readonly nearAngles: GaitAngles = { thigh: 0, knee: 0, ankle: 0 };
  private readonly farAngles: GaitAngles = { thigh: 0, knee: 0, ankle: 0 };
  private readonly fk: LegFK = { x: 0, y: 0, pitch: 0 };
  private readonly lean = new Spring(0, 90, 14);
  /** Shopping basket on her leash forearm: it swings as she walks and lags when she stops. */
  private readonly basket = new Container();
  private readonly basketArt = new Graphics();
  /** Things dropping into it: over its far rim, behind its near side. */
  private readonly dropping: { g: Graphics; t: number; size: number; y: number }[] = [];
  private readonly basketDrops = new Container();
  /** The kitten, riding home in it: how far up it is (px down from there), and whether it's in. */
  private readonly rider = new Graphics();
  private readonly riderUp = new Spring(RIDER_DOWN, 150, 13);
  private riding = false;
  private riderT = 0;
  private readonly basketSwing = new Spring(0, 64, 4); // a short pendulum: √(g/L) ≈ 8 rad/s
  private basketItems: readonly ShopKind[] = [];
  private lastHangX = Number.NaN;
  private readonly gripPt = new Point();
  private lastHangVX = 0;
  private readonly armAngle = new Spring(RELAXED_ARM, 140, 16);
  private readonly hairSway = new Spring(0, 60, 6);
  private lastVelocity = 0;
  private readonly scratch = new Point();
  /**
   * Tossing Miwa a treat (seconds into the gesture, −1 = not): into the pocket, a small
   * underhand swing forward, let go. (Always forward, the way she faces: a treat
   * brings Miwa to heel in front of her, so that's where it's caught, even if Miwa
   * started out behind; the treat's flight homes in on her wherever she is.)
   */
  private tossT = -1;
  /** Let go this frame: where from (her root space), until the scene takes it. */
  private tossFrom: Point | null = null;
  /** The treat in her fingers, out of the pocket until she lets go. */
  private readonly heldTreat = new Graphics();
  /** Seconds left in a bow (see bow()), and the cooldown before the next one. */
  private bowLeft = 0;
  private bowRest = 0;
  private lookDown = 0;
  /** How far down she's bent to Miwa, and how far her hand's there; the hand (body space). */
  private stoop = 0;
  private petHand = 0;
  private readonly petAt = new Point();

  private readonly samurai: boolean;

  constructor(look: OwnerId = 'woman') {
    this.samurai = look === 'samurai';
    const limbs = look === 'samurai' ? SAMURAI_LIMBS : WOMAN_LIMBS;
    this.facingFig = look === 'samurai' ? new SamuraiFacing() : new OwnerFacing();
    this.nearLeg = new Limb(THIGH, SHIN, limbs.nearLeg);
    this.farLeg = new Limb(THIGH, SHIN, limbs.farLeg);
    this.nearArm = new Limb(UPPER_ARM, FOREARM, limbs.nearArm);
    this.farArm = new Limb(UPPER_ARM, FOREARM, limbs.farArm);
    const shadow = new Graphics().ellipse(0, 0, 62, 10).fill({ color: 0x000000, alpha: 0.18 });
    this.nearLeg.root.addChild(this.nearShoe);
    this.farLeg.root.addChild(this.farShoe);
    const layers =
      look === 'samurai'
        ? buildSamuraiSide({
            nearLeg: this.nearLeg,
            farLeg: this.farLeg,
            nearArm: this.nearArm,
            farArm: this.farArm,
            nearShoe: this.nearShoe,
            farShoe: this.farShoe,
            head: this.head,
            eyes: this.eyes,
            hair: this.hair,
            umbrellaFist: this.umbrellaFist,
            foot: FOOT,
          })
        : this.buildWomanSide();

    this.body.position.set(0, -STAND_HIP);
    this.buildUmbrella();
    // A treat in the free hand's fingers, while she's tossing Miwa one: gripped in the
    // fist (drawn under the hand), poking out past the knuckles.
    this.heldTreat.visible = false;
    this.heldTreat.position.set(23, 1);
    this.heldTreat.rotation = 0.35;
    this.heldTreat.scale.set(TREAT_SCALE);
    drawTreat(this.heldTreat);
    this.farArm.end.addChildAt(this.heldTreat, 0);
    // Umbrella in the far hand: the shaft passes behind her head, the canopy sits over it.
    this.body.addChild(
      this.farArm.root,
      layers.behind,
      this.umbrellaShaft,
      this.umbrellaFist,
      layers.torso,
      this.head,
      this.umbrellaCanopy,
      layers.front,
      this.basket, // its handle loops over the forearm, which is drawn on top
      this.nearArm.root,
      layers.neck,
    );
    this.rider.visible = false;
    this.basket.addChild(this.basketArt, this.basketDrops, this.rider, drawnFront());
    this.setBasket([]);
    // Coat overlaps the tops of both legs.
    this.flip.addChild(this.farLeg.root, this.nearLeg.root, this.body);
    this.speechText.anchor.set(0.5);
    this.speech.addChild(this.speechBg, this.speechText);
    this.speech.scale.set(0);
    // Side rig and the turntable figure (front/back and the angles in between).
    this.facingFig.root.visible = false;
    this.turnBox.addChild(this.flip, this.facingFig.root);
    this.root.addChild(shadow, this.turnBox, this.speech);
  }

  /** Her art: red bob, teal coat with tie belt, knit scarf, cream gloves, ankle boots. */
  private buildWomanSide(): SideLayers {
    // Ankle boots (ankle at the origin, ground at y = ankleHeight).
    for (const [shoe, color] of [
      [this.nearShoe, C.shoe],
      [this.farShoe, 0x141418],
    ] as const) {
      const g = FOOT.ankleHeight;
      shoe.addChild(
        new Graphics()
          .moveTo(-FOOT.heel, g)
          .lineTo(FOOT.toe - 4, g)
          .quadraticCurveTo(FOOT.toe + 2, g, FOOT.toe + 1, g - 6)
          .bezierCurveTo(FOOT.toe, g - 12, FOOT.toe - 12, g - 14, 10, -6)
          .lineTo(9, -16)
          .lineTo(-10, -16)
          .quadraticCurveTo(-FOOT.heel - 2, -6, -FOOT.heel, g)
          .closePath()
          .fill(color)
          .roundRect(-FOOT.heel - 1, g - 4, FOOT.heel + FOOT.toe + 2, 4, 2)
          .fill(0x3d3d46), // sole edge
      );
    }
    // Trouser hems sit over the boot tops (drawn on the shin, so they follow it).
    for (const [leg, color] of [
      [this.nearLeg, C.pants],
      [this.farLeg, C.pantsShade],
    ] as const) {
      leg.end.addChild(new Graphics().roundRect(-10, -9.5, 12, 19, 5).fill(color));
    }

    // Gloved hands, drawn along the forearm (+x): sleeve cuff, ribbed knit glove cuff,
    // then the hand. Cream knit, a set with the scarf. Both drawn alike, a loose fist
    // with the thumb on top (the near one round the leash loop; the far one tosses Miwa
    // her treats), the far one in shade.
    this.nearArm.end.addChild(glovedHand(false));
    this.farArm.end.addChild(glovedHand(true));

    // Coat: a side-view silhouette (back, shoulder blade, waist, seat; collar, bust,
    // waist, hip) flaring to a mid-thigh hem. Hip joint at the origin, facing right.
    // The back stands tall: it slopes off the nape (no square shoulder behind the
    // neck), then runs straight down to the waist (no rounding over the shoulder
    // blades, which read as a stoop), and only then eases out over the seat to a
    // modest flare at the hem.
    const back = (g: Graphics) =>
      g
        .moveTo(-10, -147)
        .bezierCurveTo(-16, -146, -20, -141, -21, -132) // nape → shoulder line
        .bezierCurveTo(-21.5, -116, -21.5, -90, -21, -72) // straight upper back
        .bezierCurveTo(-20.5, -58, -23, -30, -27, -4) // small of the back → seat
        .lineTo(-31, 40); // back hem
    const torso = back(new Graphics())
      .bezierCurveTo(-12, 45, 12, 45, 35, 41) // hem
      .lineTo(25, -10) // front to hip
      .bezierCurveTo(24, -34, 16, -50, 17, -66) // hip → waist
      .bezierCurveTo(18, -82, 32, -88, 31, -104) // waist → bust
      .bezierCurveTo(30, -122, 22, -140, 14, -146) // bust → collar
      .bezierCurveTo(6, -150, -4, -150, -10, -147)
      .closePath()
      .fill(C.coat);
    // Shade along the back: the coat turns away from the light.
    back(torso)
      .lineTo(-21, 42)
      .bezierCurveTo(-19, -6, -15, -30, -15, -56)
      .bezierCurveTo(-16, -80, -17, -110, -16, -128)
      .bezierCurveTo(-15, -138, -13, -144, -10, -147)
      .closePath()
      .fill({ color: C.coatShade, alpha: 0.75 });
    torso
      // Front edge (placket) and toggles.
      .moveTo(13, -138)
      .bezierCurveTo(26, -118, 27, -96, 23, -86)
      .bezierCurveTo(14, -70, 14, -40, 28, 40)
      .stroke({ width: 2, color: C.coatShade })
      .circle(25, -100, 2.8)
      .circle(17, -48, 2.8)
      .circle(20, -24, 2.8)
      .fill(0x1c3a3d)
      // Tie belt cinches the waist; pocket flap on the hip.
      .poly([-21.5, -74, 17, -73, 17, -61, -21, -62])
      .fill(C.coatShade)
      .roundRect(8, -72, 9, 9, 2)
      .fill(0x1c3a3d)
      .moveTo(14, -63)
      .quadraticCurveTo(20, -50, 15, -40)
      .stroke({ width: 4, color: C.coatShade, cap: 'round' }) // belt tail
      .roundRect(-6, -12, 24, 6, 2)
      .fill(C.coatShade);

    // Chunky knit scarf: one end hanging down the front (under the near arm)…
    const scarf = new Graphics()
      .poly([8, -142, 20, -142, 26, -104, 14, -100])
      .fill(SCARF_SHADE)
      .moveTo(16, -100)
      .lineTo(15, -94)
      .moveTo(20, -101)
      .lineTo(20, -95)
      .moveTo(24, -102)
      .lineTo(25, -96)
      .stroke({ width: 2, color: SCARF_SHADE, cap: 'round' }); // fringe
    // …and wrapped at the neck, over the top of the near sleeve: the shoulder tucks
    // under it instead of standing up behind the neck as a hump.
    const scarfWrap = new Graphics()
      .roundRect(-19, -154, 38, 20, 10)
      .fill(C.scarf)
      .moveTo(-9, -152)
      .lineTo(-11, -136)
      .moveTo(1, -153)
      .lineTo(0, -135)
      .moveTo(10, -152)
      .lineTo(10, -136)
      .stroke({ width: 1.5, color: SCARF_SHADE, cap: 'round' });

    // Head in profile (head origin at the base of the neck).
    this.head.position.set(0, -140); // neck over the spine, not ahead of it
    const face = new Graphics()
      .poly([-9, 4, 9, 4, 10, -24, -8, -25])
      .fill(C.skin) // neck, upright
      .poly([-9, 4, -3, 4, -2, -24, -8, -25])
      .fill(SKIN_SHADE)
      .ellipse(2, -50, 30, 32)
      .fill(C.skin) // cranium
      // Face profile: forehead, small upturned nose, smiling lips, soft round chin, jaw.
      .moveTo(14, -78)
      .bezierCurveTo(24, -76, 30, -68, 30, -60)
      .bezierCurveTo(30, -55, 31, -52, 32, -49)
      .bezierCurveTo(34, -46, 36.5, -44, 36.5, -42)
      .bezierCurveTo(36.5, -39.5, 34.5, -38.5, 32.5, -39)
      .bezierCurveTo(33, -37, 34, -35, 33.8, -33.6)
      .lineTo(32.6, -32.2)
      .bezierCurveTo(34, -31, 34.2, -28.6, 32.6, -27.6)
      .bezierCurveTo(31.6, -25, 32.2, -21, 28.6, -19)
      .bezierCurveTo(22, -16, 12, -18, 2, -24)
      .lineTo(0, -50)
      .closePath()
      .fill(C.skin)
      // Cheek lifted by the smile.
      .ellipse(19, -37.5, 8, 5.2)
      .fill({ color: C.blush, alpha: 0.5 })
      // Lips: a soft tint, and the smile line curving back and up into a dimple.
      .ellipse(33, -33, 1.4, 1.1)
      .ellipse(32.6, -29.6, 1.8, 1.6)
      .fill({ color: LIP, alpha: 0.7 })
      .moveTo(32.8, -32)
      .quadraticCurveTo(29.6, -30.2, 27.2, -33.6)
      .stroke({ width: 1.7, color: SMILE, cap: 'round' })
      .moveTo(26.6, -35)
      .quadraticCurveTo(25.6, -33.6, 26.4, -32.2)
      .stroke({ width: 1, color: SKIN_SHADE, cap: 'round' })
      .moveTo(16, -61)
      .quadraticCurveTo(22, -64, 28, -61)
      .stroke({ width: 2.6, color: C.hairShade, cap: 'round' }) // brow
      .ellipse(-1, -40, 5, 8)
      .fill(SKIN_SHADE); // ear (mostly under the bob)
    // Almond eye with lashes; its own container so it can blink.
    this.eyes.position.set(22, -49);
    // Warm, smiling eye: big dark iris with two highlights, lashes, and a lower lid
    // pushed up by the cheek.
    this.eyes.addChild(
      new Graphics()
        .ellipse(0.4, 0, 4.8, 3.6)
        .fill(0xfbf6f0)
        .ellipse(1.7, 0.3, 3, 3.4)
        .fill(C.eye)
        .circle(2.6, -1, 1.15)
        .circle(1, 1.5, 0.55)
        .fill(0xffffff)
        .moveTo(-4.8, -0.4)
        .quadraticCurveTo(0, -5.2, 5.2, -1.6)
        .lineTo(7.6, -3.8)
        .moveTo(5.2, -1.6)
        .lineTo(7.8, -1.4)
        .stroke({ width: 2, color: C.eye, cap: 'round', join: 'round' })
        .moveTo(-3.6, 2.6)
        .quadraticCurveTo(0.6, 4.6, 4.6, 2.2)
        .stroke({ width: 1.1, color: 0xd29a7c, cap: 'round' }),
    );

    // Asymmetric bob: short at the nape, long angled strand at the front, swept fringe.
    this.hair.position.set(0, -46);
    const hair = new Graphics()
      .moveTo(30, -28)
      .bezierCurveTo(22, -54, -26, -52, -36, -16)
      .bezierCurveTo(-42, 4, -36, 22, -24, 26)
      .lineTo(-10, 18)
      .bezierCurveTo(0, 24, 8, 34, 18, 42)
      .bezierCurveTo(12, 20, 8, 2, 14, -12)
      .bezierCurveTo(22, -6, 32, -10, 36, -16)
      .bezierCurveTo(37, -22, 35, -26, 30, -28)
      .fill(C.hair)
      .moveTo(-30, -12)
      .bezierCurveTo(-30, 8, -26, 18, -20, 22)
      .stroke({ width: 5, color: C.hairShade, cap: 'round' });
    this.hair.addChild(hair);
    this.head.addChild(face, this.eyes, this.hair);
    this.drawWomanUmbrellaFist();
    return { behind: new Container(), torso, front: scarf, neck: scarfWrap };
  }

  update(p: OwnerPoseInput): void {
    const { owner, frameDt: dt } = p;
    const melt = Math.exp(-dt * 16);
    this.handOffset.set(this.handOffset.x * melt, this.handOffset.y * melt);
    const heading = p.facing ?? owner.heading;
    if (heading !== this.facing) {
      // In the street she turns round through the front view (toward us), like a real
      // body; with the umbrella up (only the side rig carries it) it's a plain swap.
      const turnRound =
        this.shownView === 'side' &&
        !this.facingPose &&
        (p.facing === undefined || p.lookDown === true) &&
        this.umbrella.value < 0.05 &&
        dt > 0;
      this.facing = heading;
      this.flip.scale.x = this.facing;
      if (turnRound) {
        this.streetTurn = true;
        this.shownView = 'front';
        this.turnAngle = -heading * TURN_SWAP;
        // Her near hand had the leash: facing right that's her right hand, which is on
        // screen-left once she's square on (and the other way round).
        this.streetLeash = heading;
        this.streetTurnPhase = 0;
      }
    }
    const f = this.facing;
    // Everything below is in local (facing-right) space.
    const sx = this.root.scale.x || 1;
    const localMoved = (p.movedPx / sx) * f;
    const collarX = ((p.collar.x - this.root.x) / sx) * f;
    const collarY = (p.collar.y - this.root.y) / (this.root.scale.y || 1);
    const pullDir = sign(collarX) || 1; // +1 = dog in front of her

    // Gait phase advances with distance (signed: dragged backward = stepping backward).
    const velocity = p.scriptedVelocity ?? owner.actualVelocity;
    const meansToWalk =
      p.scriptedVelocity !== undefined ? Math.abs(velocity) > 0.05 : owner.walking;
    const speed = Math.abs(velocity);
    // Gait while travelling. When she means to stop and is slowing, hand over to
    // braking/settle steps instead: a distance-driven swing would freeze mid-air.
    const decelerating = speed <= this.prevSpeed + 1e-4;
    this.prevSpeed = speed;
    // Turning round in the street (the front-view figure is drawn), her pivot step puts
    // her feet back under her: the hidden side rig starts again from there, rather than
    // from a foot planted where the turn began.
    if (this.streetTurn) {
      for (const [foot, x] of [
        [this.nearSettle, 10],
        [this.farSettle, -8],
      ] as const) {
        foot.x = x;
        foot.lift = 0;
        foot.pitch = 0;
        foot.t = -1;
      }
      this.walking = false;
      this.nearGaitW = this.farGaitW = 0;
    }
    const moving = this.walking
      ? speed > 0.04 && (meansToWalk || !decelerating || speed > 0.9)
      : speed > 0.1 && (meansToWalk || (speed > 0.25 && !decelerating));
    if (moving && !this.walking) this.cycle = this.bestStartPhase();
    this.walking = moving;
    const halfBefore = Math.floor(this.cycle * 2);
    this.cycle += localMoved / STRIDE_PX;
    // A foot takes weight at every half cycle (each foot's stance starts at phase 0).
    if (moving && Math.floor(this.cycle * 2) !== halfBefore) this.onFootfall?.();
    this.walkWeight = damp(this.walkWeight, moving ? 1 : 0, 10, dt);
    // Knees bend only when she's really resisting, never when idle.
    const bracing = !moving ? clamp01((p.tension - 0.4) * 2) : 0;
    this.braceWeight = damp(this.braceWeight, bracing, 6, dt);
    const w = this.walkWeight;
    const b = this.braceWeight;
    this.stoop = damp(this.stoop, p.pet ? 1 : 0, PET.rate, dt);
    const st = smoothstep(this.stoop);

    // ---- legs: driven by measured human gait data (rig/humanGait.ts).
    //  stance: foot locked to the ground (heel -> flat -> toe rockers, rig/gait.ts);
    //  pelvis: placed so each loaded knee follows the measured stance knee angle;
    //  swing: hip/knee/ankle angles straight from the data (forward kinematics).
    const pN = this.cycle;
    const pF = this.cycle + 0.5;
    footAt(pN, STRIDE_PX, SWING_LIFT_PX, this.nearFoot, REACH_AHEAD, FOOT);
    footAt(pF, STRIDE_PX, SWING_LIFT_PX, this.farFoot, REACH_AHEAD, FOOT);
    sampleGait(pN, this.nearAngles);
    sampleGait(pF, this.farAngles);

    // Standing / braced stance (lead foot toward the pull). Walking, the settle feet
    // record the drawn feet; stopped, they stay put and step to the stance one at a time.
    const nS = this.nearSettle;
    const fS = this.farSettle;
    if (moving) {
      this.nearGaitW = this.nearFoot.planted ? 1 : damp(this.nearGaitW, 1, 10, dt);
      this.farGaitW = this.farFoot.planted ? 1 : damp(this.farGaitW, 1, 10, dt);
    } else {
      this.nearGaitW = 0;
      this.farGaitW = 0;
      // Feet are world-locked: body travel slides them back in local space.
      worldLock(nS, localMoved);
      worldLock(fS, localMoved);
      const apart = p.pet ? 1 : 0;
      settleFeet(
        nS,
        fS,
        10 + pullDir * 46 * b + PET.near * apart,
        -8 - pullDir * 30 * b + PET.far * apart,
        dt,
      );
    }
    const wN = this.nearGaitW;
    const wF = this.farGaitW;
    const nearX = lerp(nS.x, HIP_SPREAD + this.nearFoot.x, wN);
    const farX = lerp(fS.x, -HIP_SPREAD + this.farFoot.x, wF);
    const nearLift = lerp(nS.lift, this.nearFoot.lift, wN);
    const farLift = lerp(fS.lift, this.farFoot.lift, wF);
    const nearPitch = lerp(nS.pitch, this.nearFoot.pitch, wN);
    const farPitch = lerp(fS.pitch, this.farFoot.pitch, wF);
    if (moving) {
      trackGait(nS, nearX, nearLift, nearPitch, this.nearFoot.planted);
      trackGait(fS, farX, farLift, farPitch, this.farFoot.planted);
    }
    for (const [step, x, lift, pitch, side] of [
      [this.nearStep, nearX, nearLift, nearPitch, 1],
      [this.farStep, farX, farLift, farPitch, -1],
    ] as const)
      if (step.landed(lift, pitch) && this.onStep && !this.facingShown)
        this.onStep(
          this.flip.toGlobal(this.stepPt.set(x + SOLE_MID, 0), this.stepPt),
          this.facing,
          side,
        );
    const nearAnkle = FOOT.ankleHeight + nearLift;
    const farAnkle = FOOT.ankleHeight + farLift;

    const reachLen = (LEG - 0.5) * (1 + LEG_STRETCH * w);
    const hipFor = (dx: number, ankle: number, span = reachLen) =>
      ankle + Math.sqrt(Math.max(0, span * span - dx * dx));
    // Centre of mass (Perry): a smooth double-humped path, lowest at each heel
    // strike (onset of double support), highest at midstance, ~5 cm (= WALK_BOB_PX) travel.
    const walkHip = STAND_HIP - 0.3 - WALK_BOB_PX * (0.5 + 0.5 * Math.cos(4 * Math.PI * pN));
    let hipH = lerp(STAND_HIP, walkHip, w);
    // Never higher than a planted (or about-to-land) foot can reach.
    hipH = Math.min(
      hipH,
      this.reachLimit(pN, this.nearFoot.planted, w, hipH, hipFor(nearX - HIP_SPREAD, nearAnkle)),
    );
    hipH = Math.min(
      hipH,
      this.reachLimit(pF, this.farFoot.planted, w, hipH, hipFor(farX + HIP_SPREAD, farAnkle)),
    );
    const hipY = -hipH + BRACE_SQUAT_PX * b + PET.drop * st;
    this.body.y = hipY;

    this.poseWalkingLeg(
      this.nearLeg,
      this.nearShoe,
      HIP_SPREAD,
      hipY,
      pN,
      nearX,
      nearAnkle,
      this.nearFoot,
      this.nearAngles,
      nearPitch,
      wN,
    );
    this.poseWalkingLeg(
      this.farLeg,
      this.farShoe,
      -HIP_SPREAD,
      hipY,
      pF,
      farX,
      farAnkle,
      this.farFoot,
      this.farAngles,
      farPitch,
      wF,
    );

    // ---- torso: lean away from the pull, brace harder, slump when exhausted;
    // a slight forward pitch at each heel strike while walking.
    const swingPhase = Math.cos(this.cycle * Math.PI * 2); // +1 when the near foot strikes
    // Upright posture: only a hint of forward lean while walking.
    let leanTarget = meansToWalk ? 0.012 + 0.006 * Math.cos(this.cycle * Math.PI * 4) : 0;
    leanTarget -= pullDir * p.tension * 0.2;
    if (owner.exhausted) leanTarget += 0.12;
    if (p.pet) leanTarget += PET.lean;
    // A small bow from the hips (the springs ease him down and back up), less on the move.
    this.bowRest = Math.max(0, this.bowRest - dt);
    this.bowLeft = Math.max(0, this.bowLeft - dt);
    const bowing = this.bowLeft > BOW_RISE && !this.facingShown;
    if (bowing) leanTarget += meansToWalk ? BOW_TILT * 0.55 : BOW_TILT;
    const rot = this.lean.update(leanTarget, dt);
    this.body.rotation = rot;
    // Head stays level (vestibular stabilization): counter the torso lean and the bob pitch,
    // with a glance down toward Miwa when she's close.
    const look = clamp01(1 - Math.abs(collarX) / 260) * 0.12;
    this.lookDown = damp(this.lookDown, p.lookDown ? 1 : 0, 6, dt);
    // (In a bow the head goes down with him, eyes lowered: no levelling.)
    const bowed = clamp01(rot / BOW_TILT) * (1 - 0.7 * st);
    this.head.rotation = owner.exhausted
      ? 0.18
      : -rot * 0.6 * (1 - bowed) + look + bowed * 0.12 + 0.2 * this.lookDown;
    // Blinks every few seconds (irregular, from a hash of time; views may vary freely).
    this.time += dt;
    this.blinkClock -= dt;
    if (this.blinkClock < -0.12)
      this.blinkClock = 2.2 + 2.6 * fract(Math.sin(this.time * 12.9898) * 43758.5);
    this.eyes.scale.y = this.blinkClock < 0 ? 0.15 : 1;
    this.updateTurn(dt);
    this.updateSpeech(dt);

    // ---- far arm: pendulum opposite its leg (forward when the near foot strikes);
    // elbow flexes more on the forward swing.
    // Arms swing further forward than back; behind her, a full swing pokes the sleeve
    // out past her back and the silhouette reads as a stoop.
    const farSwing = ARM_SWING * swingPhase * w * (swingPhase < 0 ? 0.38 : 1);
    const farUpper = Math.PI / 2 - farSwing + 0.05;
    const farElbow = 0.22 + 0.35 * Math.max(0, swingPhase) * w;
    this.farArm.upper.position.set(FAR_SHOULDER.x, FAR_SHOULDER.y);
    this.farArm.upper.rotation = farUpper;
    this.farArm.lower.position.set(
      FAR_SHOULDER.x + Math.cos(farUpper) * UPPER_ARM,
      FAR_SHOULDER.y + Math.sin(farUpper) * UPPER_ARM,
    );
    this.farArm.lower.rotation = farUpper - farElbow;
    this.updateUmbrella(meansToWalk ? w : 0, rot, farUpper, farElbow, swingPhase, dt);
    this.updateToss(farUpper, farElbow, dt);
    this.updatePet(p.pet ?? null, farUpper, farElbow, dt);

    // ---- leash arm (IK): a gentle swing when slack, reaching along the leash as it tightens.
    // Collar into body space (undo hip offset and torso rotation).
    const cx = collarX;
    const cy = collarY - hipY;
    const bodyCX = cx * Math.cos(-rot) - cy * Math.sin(-rot);
    const bodyCY = cx * Math.sin(-rot) + cy * Math.cos(-rot);
    const toCollar = Math.atan2(bodyCY - NEAR_SHOULDER.y, bodyCX - NEAR_SHOULDER.x);
    // (Bent over, it still hangs straight down, held back out of Miwa's face.)
    const relaxed = RELAXED_ARM + (PET.back - rot) * st + LEASH_ARM_SWING * swingPhase * w;
    const reach = clamp01(p.tension * 1.4 + 0.1);
    const angle = this.armAngle.update(lerp(relaxed, toCollar, reach), dt);
    // Elbow only softly bent when relaxed: a deeper bend pokes it out past her back.
    const dist = ARM * lerp(0.955, 0.985, reach);
    solveTwoBone(
      NEAR_SHOULDER.x,
      NEAR_SHOULDER.y,
      NEAR_SHOULDER.x + Math.cos(angle) * dist,
      NEAR_SHOULDER.y + Math.sin(angle) * dist,
      UPPER_ARM,
      FOREARM,
      -1, // elbow points back/down
      this.ik,
    );
    this.nearArm.set(NEAR_SHOULDER.x, NEAR_SHOULDER.y, this.ik);

    // ---- basket: its handle in her fist (with the leash), a pendulum that lags her
    // accelerations. The hand is drawn over the handle, so her fingers close round it.
    const grip = this.body.toLocal(this.scratch.set(12, 0.5), this.nearArm.end, this.gripPt);
    const hx = grip.x;
    this.basket.position.set(grip.x, grip.y - BASKET_HANDLE_TOP);
    // Accelerations of the hang point: the arm's own swing (body space) plus hers.
    const vx = Number.isNaN(this.lastHangX) ? 0 : (hx - this.lastHangX) / Math.max(dt, 1e-4);
    this.lastHangX = hx;
    const ownAccel = ((velocity - this.lastVelocity) / Math.max(dt, 1e-4)) * f * BODY_PX_PER_M;
    const ax = (vx - this.lastHangVX) / Math.max(dt, 1e-4) + ownAccel;
    this.lastHangVX = vx;
    // A pendulum pushed at its pivot: angular acceleration = pivot acceleration / length.
    this.basketSwing.impulse((ax / BASKET_LEN) * Math.min(dt, 0.05));
    const sway = Math.sin(this.cycle * Math.PI * 4) * 0.05 * w;
    // Hang plumb whatever her lean, plus the swing.
    const swing = clamp(this.basketSwing.update(sway, dt), -0.5, 0.5);
    this.basket.rotation = swing - this.body.rotation;
    this.stepDrops(dt);
    this.stepRider(dt);

    // ---- hair: reacts to acceleration (secondary motion).
    const accel = (velocity - this.lastVelocity) / Math.max(dt, 1e-4);
    this.lastVelocity = velocity;
    this.hairSway.impulse(-accel * f * 0.002);
    this.hair.rotation = this.hairSway.update(Math.sin(this.cycle * Math.PI * 4) * 0.03 * w, dt);
  }

  /**
   * Scripted front/back view (walking into or out of a shop), or null to return to
   * the side view. She turns to it with a quick squash-and-swap.
   */
  setFacingPose(pose: FacingPose | null): void {
    this.facingPose = pose;
  }

  /** How long a quarter turn to or from the door takes (null: the usual). */
  setTurnTime(seconds: number | null): void {
    this.turnS = seconds ?? TURN_S;
  }

  /** What's in her basket (shown standing out of it, in buying order). */
  setBasket(items: readonly ShopKind[], seed = 0): void {
    this.basketItems = [...items];
    this.basketArt.clear();
    drawBasket(this.basketArt, this.basketItems, 1, seed);
    this.facingFig.basket = this.basketItems;
    this.facingFig.basketSeed = seed;
  }

  /** The kitten's in the basket, looking out over the rim (`at once`: from the start); or it's out. */
  setRider(on: boolean, atOnce = false): void {
    this.riding = this.facingFig.kitten = on;
    this.riderUp.value = atOnce ? 0 : RIDER_DOWN;
    this.riderUp.velocity = 0;
    this.rider.visible = on;
  }

  private stepRider(dt: number): void {
    if (!this.riding) return;
    const t = (this.riderT += dt);
    // (Now and then it ducks down for a moment, then has another look.)
    const shy = Math.max(0, Math.sin(t * 0.7 + 1)) ** 12;
    const y = this.riderUp.update(14 * shy, dt);
    const look = clamp(1.6 * Math.sin(t * 0.9), -1, 1);
    drawKitten(this.rider.clear(), MAME, look, (t * 0.55) % 1.6 < 0.06);
    this.rider.position.set(RIDER.x, BASKET_RIM + RIDER.y + y);
    this.rider.scale.set(RIDER.k);
    this.rider.rotation = 0.05 * Math.sin(t * 1.7);
  }

  /** Just over the basket's rim, as she walks along (global). */
  basketMouth(out: Point): Point {
    return this.basket.toGlobal(this.scratch.set(0, BASKET_RIM - 14), out);
  }

  /** Something's landed in the basket (at `basketMouth`, `size` big on screen): down it goes. */
  dropInBasket(g: Graphics, size: number): void {
    const local = size / Math.max(0.01, Math.abs(this.root.scale.y));
    g.position.set(0, BASKET_RIM - 14);
    g.scale.set(local);
    g.tint = 0xffffff; // (lit with her)
    this.basketDrops.addChild(g);
    this.dropping.push({ g, t: 0, size: local, y: BASKET_RIM - 14 });
    this.basketSwing.impulse(0.7);
  }

  private stepDrops(dt: number): void {
    for (const d of [...this.dropping]) {
      d.t += dt;
      const u = clamp01(d.t / DROP_S);
      d.g.y = d.y + 38 * u * u;
      // (Only smaller once it's behind the wicker: it isn't seen to shrink.)
      d.g.scale.set(d.size * lerp(1, 0.4, smoothstep(clamp01((u - 0.25) / 0.75))));
      if (u < 1) continue;
      d.g.destroy();
      this.dropping.splice(this.dropping.indexOf(d), 1);
    }
  }

  /** Over her basket's rim (facing-figure px): where things go in. */
  basketPoint(leashSide: -1 | 1): { x: number; y: number } {
    return this.facingFig.basketPoint(leashSide);
  }

  /** Where the leash hand lifts the basket to (facing-figure px). */
  basketHold(leashSide: -1 | 1): { x: number; y: number } {
    return this.facingFig.basketHold(leashSide);
  }

  /** Is she currently shown from the front or back (not in profile)? */
  get facingShown(): boolean {
    return this.shownView !== 'side';
  }

  /**
   * Turning between profile and front/back is a real rotation: the turntable figure
   * (OwnerFacing) is swung by its turn angle, and the side rig takes over only in the
   * last stretch before profile (|turn| ≥ SWAP), where the two drawings agree.
   */
  private updateTurn(dt: number): void {
    const pose = this.facingPose;
    if (pose) {
      // Start turning from the profile she was shown in: her heading may change on this
      // very frame (in a shop, facing the window, then the shelf), and starting from
      // that would flip her round and turn her the long way.
      if (this.shownView === 'side') this.turnAngle = this.shownSideFacing * TURN_SWAP;
      this.shownView = pose.view; // (front ↔ back flips happen out of sight, inside a shop)
      this.streetTurn = false;
    }
    // Square on, unless the pose asks to be angled (browsing a shelf three-quarters on).
    const target = pose ? (pose.turn ?? 0) : this.facing;
    const step = dt / (this.streetTurn ? STREET_TURN_S : this.turnS);
    this.turnAngle += Math.max(-step, Math.min(step, target - this.turnAngle));
    if (!pose && this.shownView !== 'side' && this.turnAngle * this.facing >= TURN_SWAP) {
      this.shownView = 'side';
      this.streetTurn = false;
    }
    const facing = this.shownView !== 'side';
    if (!facing) this.shownSideFacing = this.facing;
    this.flip.visible = !facing;
    this.facingFig.root.visible = facing;
    if (facing) {
      const base: FacingPose =
        pose ??
        (this.streetTurn
          ? {
              view: 'front',
              // One pivot step through the turn (a half cycle over the ~0.25 s turn).
              phase: (this.streetTurnPhase += dt * 2),
              // (Strongest square on; the arms hang again by the hand-over to the side.)
              walk: 1 - smoothstep(clamp01((Math.abs(this.turnAngle) - 0.35) / 0.4)),
              reach: null,
              leashSide: this.streetLeash,
              blink: false,
            }
          : this.lastFacingPose);
      this.facingFig.draw({
        ...base,
        view: this.shownView as FacingView,
        turn: this.turnAngle,
        blink: this.blinkClock < 0,
        // Walking out of profile: the legs settle as she squares up.
        walk: base.walk,
      });
      if (pose) this.lastFacingPose = pose;
    }
  }

  /** Rain on/off: she raises and opens her umbrella, or closes and lowers it. */
  setRain(intensity: number, sharing = false): void {
    this.sharing = sharing;
    // Hysteresis so a drizzle at the edge of the shower doesn't make her fiddle with it.
    if (intensity > 0.35) this.umbrellaWanted = true;
    else if (intensity < 0.12) this.umbrellaWanted = false;
  }

  /** Canopy span for the rain (global coords): x0..x1 at height y. Null when not open. */
  umbrellaCover(out: { x0: number; x1: number; y: number }): boolean {
    if (this.umbrella.value < 0.8 || !this.umbrellaCanopy.visible) return false;
    const b = this.canopyG.getBounds();
    out.x0 = b.x;
    out.x1 = b.x + b.width;
    out.y = b.y + b.height * 0.35;
    return true;
  }

  private buildUmbrella(): void {
    const L = UMBRELLA_SHAFT;
    if (this.samurai) {
      // Bamboo shaft (a node every so often) and a straight grip bound in rattan.
      const W = WAGASA;
      const g = new Graphics()
        .moveTo(0, -HANDLE_LEN / 2 - 4)
        .lineTo(0, -L)
        .stroke({ width: 4.5, color: W.bamboo, cap: 'round' });
      for (const y of [-70, -128, -176]) g.roundRect(-3.2, y - 1.5, 6.4, 3, 1.2).fill(W.node);
      g.moveTo(-1, -HANDLE_LEN / 2 - 4)
        .lineTo(-1, -L + 6)
        .stroke({ width: 1.2, color: 0xffffff, alpha: 0.22 }); // sheen down the cane
      const g0 = -HANDLE_LEN / 2 - 6;
      const g1 = HANDLE_LEN / 2 + 12;
      g.roundRect(-5, g0, 10, g1 - g0, 4).fill(W.grip);
      for (let y = g0 + 4; y < g1 - 2; y += 4.5)
        g.moveTo(-5, y)
          .lineTo(5, y - 2.5)
          .stroke({ width: 1.4, color: W.wrap, cap: 'round' }); // the rattan binding
      g.roundRect(-5.5, g1 - 3, 11, 5, 2).fill(W.node); // end cap
      this.umbrellaShaft.addChild(g);
      this.umbrellaCanopy.addChild(this.canopyG);
      this.canopyG.position.set(0, -L);
      return;
    }
    // Shaft origin is the centre of her grip. Metal shaft above, a wooden handle through
    // the fist, and the crook curling back below it.
    const H0 = -HANDLE_LEN / 2;
    const H1 = HANDLE_LEN / 2;
    this.umbrellaShaft.addChild(
      new Graphics()
        .moveTo(0, H0)
        .lineTo(0, -L)
        .stroke({ width: 3.5, color: UMB_SHAFT, cap: 'round' })
        .roundRect(-4.5, H0 - 2, 9, HANDLE_LEN + 4, 3)
        .fill(UMB_HANDLE)
        .moveTo(0, H1)
        .arc(-CROOK_R, H1, CROOK_R, 0, Math.PI)
        .lineTo(-2 * CROOK_R, H1 - 5)
        .stroke({ width: 9, color: UMB_HANDLE, cap: 'round' })
        .moveTo(-1.5, H0)
        .lineTo(-1.5, H1)
        .arc(-CROOK_R, H1, CROOK_R - 1.5, 0, Math.PI * 0.6)
        .stroke({ width: 2, color: 0xb07a4c, alpha: 0.8, cap: 'round' }), // varnish highlight
    );
    this.umbrellaCanopy.addChild(this.canopyG);
    this.canopyG.position.set(0, -L);
  }

  private drawWomanUmbrellaFist(): void {
    // Fist in forearm space (x toward the fingers), like the hands in the rig. The handle
    // runs through the palm at (GRIP_PALM, 0); fingers wrap over its front.
    const g = new Graphics();
    drawHand(g, 'grip', {
      x: 3,
      y: 0,
      ux: 1,
      uy: 0,
      thumb: -1,
      skin: GLOVE_SHADE,
      line: GLOVE_LINE,
      scale: 0.98,
      cuffed: true,
    });
    g.roundRect(-8, -8, 7, 16, 4)
      .fill(0x1e3e42) // sleeve end
      .roundRect(-2, -7.5, 7, 15, 3)
      .fill(GLOVE_RIB); // ribbed cuff
    this.umbrellaFist.addChild(g);
  }

  /** Canopy at `open` (0 = furled, 1 = fully open), drawn around the shaft top (0,0). */
  private drawCanopy(open: number): void {
    if (this.samurai) {
      this.drawWagasa(open);
      return;
    }
    const g = this.canopyG.clear();
    const R = lerp(10, UMBRELLA_R, open); // half-width
    const H = lerp(70, 56, open); // apex to rim
    const top = -12; // ferrule pokes out above the dome
    const rim = top + H;
    // Dome silhouette with a scalloped hem (panels sag between the rib tips).
    const ribs = [-1, -0.55, 0, 0.55, 1].map((k) => k * R);
    g.moveTo(-R, rim).bezierCurveTo(-R, top + H * 0.15, -R * 0.45, top, 0, top);
    g.bezierCurveTo(R * 0.45, top, R, top + H * 0.15, R, rim);
    for (let i = ribs.length - 1; i > 0; i--) {
      const a = ribs[i]!;
      const b = ribs[i - 1]!;
      g.quadraticCurveTo((a + b) / 2, rim - 10 * open, b, rim);
    }
    g.fill(UMB_CANOPY);
    // Shading: the far half is darker, a light catch on the near shoulder.
    g.moveTo(-R, rim)
      .bezierCurveTo(-R, top + H * 0.15, -R * 0.45, top, 0, top)
      .lineTo(0, rim - 8 * open)
      .quadraticCurveTo(ribs[1]! * 0.5 + ribs[0]! * 0.5, rim - 10 * open, -R, rim)
      .fill({ color: UMB_SHADE, alpha: 0.55 });
    // Ribs from the crown to each tip, with the tips themselves.
    for (const x of ribs) {
      g.moveTo(0, top + 2)
        .quadraticCurveTo(x * 0.7, top + H * 0.12, x, rim)
        .stroke({ width: 1.6, color: UMB_RIB, alpha: 0.8 * open });
      g.circle(x, rim + 1, 2.4 * open).fill(UMB_SHAFT);
    }
    g.ellipse(-R * 0.35, top + H * 0.3, R * 0.22, 5 * open).fill({
      color: 0xffffff,
      alpha: 0.25 * open,
    });
    g.roundRect(-2.5, top - 9, 5, 11, 2).fill(UMB_SHAFT); // ferrule
  }

  /**
   * The janome-gasa at `open` (0 = furled, 1 = open), around the shaft top (0,0). Seen
   * from the side and a little below: a flat cone, a sliver of the ribbed underside under
   * the rim, and the cream ring as a chevron band (the ring's circle, side on).
   */
  private drawWagasa(open: number): void {
    const W = WAGASA;
    const g = this.canopyG.clear();
    const R = lerp(9, W.r, open);
    const H = lerp(84, 40, open); // apex to rim
    const top = -10;
    const rim = top + H;
    // The cone's side outline at scale f (1 = the whole canopy) about the apex: gently
    // convex, as the paper bellies between the ribs.
    const cone = (f: number, fill: number | { color: number; alpha: number }) => {
      const r = R * f;
      const b = top + H * f;
      g.moveTo(-r, b)
        .bezierCurveTo(-r * 0.72, b - H * f * 0.45, -r * 0.26, top + H * f * 0.06, 0, top)
        .bezierCurveTo(r * 0.26, top + H * f * 0.06, r * 0.72, b - H * f * 0.45, r, b)
        .quadraticCurveTo(0, b + 4 * f * open, -r, b)
        .fill(fill);
    };
    // Underside: the near half of the open rim seen from below, ribs running to the
    // runner on the shaft.
    if (open > 0.05) {
      g.ellipse(0, rim + 1, R, 9 * open).fill(W.under);
      for (let i = 1; i < 16; i++) {
        const x = R * Math.cos((i / 16) * Math.PI);
        g.moveTo(x, rim + Math.sin((i / 16) * Math.PI) * 8 * open)
          .lineTo(0, rim + 16 * open)
          .stroke({ width: 1, color: W.underRib, alpha: 0.75 * open });
      }
    }
    cone(1, W.paper);
    // The janome ring: cream band, then the dark crown over it.
    if (open > 0.05) {
      cone(0.74, W.ring);
      cone(0.5, W.paper);
    }
    // Shade: the far half sits in shadow (the cream ring a little greyer there).
    g.moveTo(-R, rim)
      .bezierCurveTo(-R * 0.72, rim - H * 0.45, -R * 0.26, top + H * 0.06, 0, top)
      .lineTo(0, rim + 4 * open)
      .quadraticCurveTo(-R * 0.5, rim + 3 * open, -R, rim)
      .fill({ color: W.shade, alpha: 0.45 });
    // Ribs: many fine bamboo ribs from the crown to the rim (spaced as a circle of them,
    // seen side on), each showing as a faint ridge and a point at the rim.
    for (let i = 1; i < 24; i++) {
      const x = R * Math.cos((i / 24) * Math.PI);
      const sag = Math.sin((i / 24) * Math.PI) * 4 * open;
      g.moveTo(0, top + 3)
        .quadraticCurveTo(x * 0.55, top + H * 0.28, x, rim + sag)
        .stroke({ width: 0.9, color: W.rib, alpha: 0.55 * open });
    }
    // The bound edge: a thin dark hem.
    g.moveTo(-R, rim)
      .quadraticCurveTo(0, rim + 8 * open, R, rim)
      .stroke({ width: 2, color: W.shade, alpha: open });
    // A soft sheen on the near shoulder of the oiled paper.
    g.moveTo(R * 0.18, top + H * 0.2)
      .quadraticCurveTo(R * 0.5, top + H * 0.38, R * 0.74, top + H * 0.68)
      .stroke({ width: 4, color: 0xffffff, alpha: 0.1 * open, cap: 'round' });
    // Crown cap (atama-gami) and the knob of the shaft through it.
    g.moveTo(-R * 0.16 - 3, top + H * 0.13)
      .quadraticCurveTo(0, top - 3, R * 0.16 + 3, top + H * 0.13)
      .quadraticCurveTo(0, top + H * 0.17, -R * 0.16 - 3, top + H * 0.13)
      .fill(W.cap);
    g.roundRect(-3, top - 9, 6, 10, 2.5).fill(W.cap);
  }

  private updateUmbrella(
    w: number,
    rot: number,
    farUpper: number,
    farElbow: number,
    swingPhase: number,
    dt: number,
  ): void {
    // (Hand back from Miwa first.)
    const wanted = this.umbrellaWanted && !this.petting && this.petHand < 0.03;
    const u = clamp01(this.umbrella.update(wanted ? 1 : 0, dt));
    const raise = smoothstep(clamp01(u / 0.55));
    const open = smoothstep(clamp01((u - 0.45) / 0.55));
    const show = raise > 0.04 && this.shownView === 'side';
    this.umbrellaShaft.visible = this.umbrellaCanopy.visible = this.umbrellaFist.visible = show;
    // Her relaxed hand becomes a fist around the handle while the umbrella is out.
    this.farArm.end.visible = !show;
    if (!show) return;

    // Arm: from the swing pose to a fist in front of the chest (IK, elbow down by her side).
    const swingHandX =
      FAR_SHOULDER.x + Math.cos(farUpper) * UPPER_ARM + Math.cos(farUpper - farElbow) * FOREARM;
    const swingHandY =
      FAR_SHOULDER.y + Math.sin(farUpper) * UPPER_ARM + Math.sin(farUpper - farElbow) * FOREARM;
    const bob = Math.sin(this.cycle * Math.PI * 4) * 2 * w;
    const hx = lerp(swingHandX, UMBRELLA_GRIP.x, raise);
    const hy = lerp(swingHandY, UMBRELLA_GRIP.y + bob, raise);
    solveTwoBone(FAR_SHOULDER.x, FAR_SHOULDER.y, hx, hy, UPPER_ARM, FOREARM, -1, this.farIk);
    this.farArm.set(FAR_SHOULDER.x, FAR_SHOULDER.y, this.farIk);

    // Shaft: upright in the world (undo the torso lean), tipped back over her head,
    // a touch forward into the rain while walking, with a little lag on each step.
    const sway = this.umbrellaSway.update(-swingPhase * 0.025 * w, dt);
    const share = this.shareTilt.update(this.sharing ? 1 : 0, dt);
    const upright = -rot - UMBRELLA_TILT + 0.05 * w + sway + SHARE_TILT * share;
    // Furled it hangs from the hand; raised it stands up.
    const angle = lerp(Math.PI * 0.95, upright, raise);
    // Fist follows the forearm; the handle passes through its palm.
    const ik = this.farIk;
    const wristX = ik.jointX + Math.cos(ik.lower) * FOREARM;
    const wristY = ik.jointY + Math.sin(ik.lower) * FOREARM;
    this.umbrellaFist.position.set(wristX, wristY);
    this.umbrellaFist.rotation = ik.lower;
    const palmX = wristX + Math.cos(ik.lower) * GRIP_PALM;
    const palmY = wristY + Math.sin(ik.lower) * GRIP_PALM;
    for (const c of [this.umbrellaShaft, this.umbrellaCanopy]) {
      c.position.set(palmX, palmY);
      c.rotation = angle;
    }
    this.drawCanopy(open);
  }

  /**
   * Toss Miwa a treat: her free hand goes to her pocket and lobs it underhand toward
   * Miwa; the scene flies it (see takeTreatToss). Turned to a door, or with the umbrella
   * up in that hand, it just leaves the hand she has free of other things.
   */
  tossTreat(): void {
    if (this.shownView !== 'side' || this.umbrella.value > 0.04) {
      this.tossT = -1;
      this.tossFrom = this.handLast.clone();
      return;
    }
    this.tossT = 0;
    this.tossFrom = null;
  }

  /** The treat leaves her hand: where (in `space`), once; false until then. */
  takeTreatToss(space: Container, out: Point): boolean {
    if (!this.tossFrom) return false;
    space.toLocal(this.tossFrom, this.root, out);
    this.tossFrom = null;
    return true;
  }

  private updateToss(farUpper: number, farElbow: number, dt: number): void {
    const t = this.tossT;
    this.heldTreat.visible = t >= TOSS.pocket && t < TOSS.release;
    if (t < 0) return;
    this.tossT += dt;
    if (this.shownView !== 'side' || this.umbrella.value > 0.04) {
      this.tossT = -1; // (interrupted: turned to a door, or the umbrella's going up)
      this.heldTreat.visible = false;
      return;
    }
    // Where the swinging hand would be, then a keyed path through the gesture (body
    // space, +x the way she faces): the pocket at her front hip, a short wind back,
    // the swing through toward Miwa and the follow-through, then back to the swing.
    const swingX =
      FAR_SHOULDER.x + Math.cos(farUpper) * UPPER_ARM + Math.cos(farUpper - farElbow) * FOREARM;
    const swingY =
      FAR_SHOULDER.y + Math.sin(farUpper) * UPPER_ARM + Math.sin(farUpper - farElbow) * FOREARM;
    const keys: readonly (readonly [number, number, number])[] = [
      [0, swingX, swingY],
      [TOSS.pocket, 14, -12],
      [TOSS.wind - 0.08, 12, -8],
      [TOSS.wind, -24, -2],
      [TOSS.release, 62, -32],
      [TOSS.release + 0.1, 70, -46],
      [TOSS.end, swingX, swingY],
    ];
    let i = 0;
    while (i < keys.length - 2 && t >= keys[i + 1]![0]) i++;
    const [t0, x0, y0] = keys[i]!;
    const [t1, x1, y1] = keys[i + 1]!;
    const k = smoothstep(clamp01((t - t0) / (t1 - t0)));
    const hx = lerp(x0, x1, k);
    const hy = lerp(y0, y1, k);
    solveTwoBone(FAR_SHOULDER.x, FAR_SHOULDER.y, hx, hy, UPPER_ARM, FOREARM, -1, this.farIk);
    this.farArm.set(FAR_SHOULDER.x, FAR_SHOULDER.y, this.farIk);
    if (t < TOSS.release && this.tossT >= TOSS.release) {
      this.tossFrom = this.root.toLocal(this.scratch.set(14, 0), this.farArm.end, new Point());
    }
    if (this.tossT >= TOSS.end) this.tossT = -1;
  }

  /** Her free hand, down on Miwa's head (or on its way there or back). */
  private updatePet(pet: OwnerPoseInput['pet'], farUpper: number, farElbow: number, dt: number) {
    // (That hand holds the umbrella: it's folded away first, then out it goes.)
    this.petting = pet !== null;
    const free = this.umbrella.value <= 0.04;
    this.petHand = damp(this.petHand, free ? (pet?.k ?? 0) : 0, 9, dt);
    const k = smoothstep(this.petHand);
    if (k < 0.004 || this.shownView !== 'side' || !free) return;
    if (pet) {
      this.body.toLocal(pet.at, undefined, this.petAt);
      // (The palm's what's on her, not the wrist.)
      const a = Math.atan2(this.petAt.y - FAR_SHOULDER.y, this.petAt.x - FAR_SHOULDER.x);
      this.petAt.x -= Math.cos(a) * PALM_LEN;
      this.petAt.y -= Math.sin(a) * PALM_LEN;
    }
    const x =
      FAR_SHOULDER.x + Math.cos(farUpper) * UPPER_ARM + Math.cos(farUpper - farElbow) * FOREARM;
    const y =
      FAR_SHOULDER.y + Math.sin(farUpper) * UPPER_ARM + Math.sin(farUpper - farElbow) * FOREARM;
    solveTwoBone(
      FAR_SHOULDER.x,
      FAR_SHOULDER.y,
      lerp(x, this.petAt.x, k),
      lerp(y, this.petAt.y, k),
      UPPER_ARM,
      FOREARM,
      -1,
      this.farIk,
    );
    this.farArm.set(FAR_SHOULDER.x, FAR_SHOULDER.y, this.farIk);
  }

  /** She's bent down to Miwa, more or less (0..1). */
  get stooped(): number {
    return this.stoop;
  }

  /** She says something: a speech bubble in front of her face, its tail at her mouth. */
  say(text: string, seconds = 1.4): void {
    this.speechText.text = text;
    if (this.speechTimer <= 0) this.speechPop.impulse(8);
    this.speechTimer = Math.max(seconds, readTime(text));
  }

  /** In the middle of saying something. */
  get talking(): boolean {
    return this.speechTimer > 0;
  }

  /** Stop talking (the bubble pops away): she's gone through a door, out of sight. */
  hush(): void {
    this.speechTimer = 0;
  }

  private updateSpeech(dt: number): void {
    this.speechTimer = Math.max(0, this.speechTimer - dt);
    const pop = this.speechPop.pop(this.speechTimer > 0 ? 1 : 0, dt);
    this.speech.scale.set(pop * this.speechScale);
    this.speech.alpha = smoothstep((pop - 0.12) / 0.4); // (closing, never a sliver at her mouth)
    if (pop <= 0) return;
    // The bubble's origin is her mouth (tracked through the walk bob and head tilt), so it
    // pops out of her mouth and the tail always points there.
    if (this.facingShown)
      this.root.toLocal(this.facingFig.mouth, this.facingFig.root, this.speechAnchor);
    else this.root.toLocal(MOUTH, this.head, this.speechAnchor);
    this.speech.position.copyFrom(this.speechAnchor);
    const key = `${this.speechText.text}|${this.facing}`;
    if (key === this.speechKey) return;
    this.speechKey = key;
    const f = this.facing;
    const w = this.speechText.width + 34;
    const h = Math.max(56, this.speechText.height + 20);
    const bottom = -46; // above the mouth, clear of the nose (grows upward when it wraps)
    const cx = f * (w / 2 + 18); // ahead of her face
    const cy = bottom - h / 2;
    const x0 = cx - f * (w / 2 - 16); // tail base, on the edge nearest her face
    const x1 = x0 + f * 20;
    this.speechBg
      .clear()
      .roundRect(cx - w / 2, bottom - h, w, h, 24)
      .fill(SPEECH_BG)
      .stroke({ width: 3, color: SPEECH_INK, alpha: 0.25 })
      .poly([x0, bottom - 4, x1, bottom - 4, f * 6, -4])
      .fill(SPEECH_BG);
    this.speechText.position.set(cx, cy);
  }

  /** Leash snapped taut: arm is yanked toward the dog, body pitches after it. */
  snapJolt(dogOnRight: boolean, intensity: number): void {
    const ahead = (dogOnRight ? 1 : -1) * this.facing > 0;
    this.armAngle.impulse((ahead ? -5 : 5) * intensity);
    this.lean.impulse((ahead ? 1.6 : -1.6) * intensity);
  }

  /**
   * A slight, respectful bow toward Miwa when she's let somebody go by (the samurai's way of
   * praising her). Ignored mid-bow and for a few seconds after, so it never nods along.
   */
  bow(): void {
    if (this.bowRest > 0) return;
    this.bowLeft = BOW_HOLD + BOW_RISE;
    this.bowRest = BOW_COOLDOWN;
  }

  /** Holding firm as she bolts: the hand snaps back toward the body, and she leans back. */
  holdFirm(dogOnRight: boolean): void {
    const ahead = (dogOnRight ? 1 : -1) * this.facing > 0;
    this.armAngle.impulse(ahead ? 6 : -6);
    this.lean.impulse(ahead ? -1.2 : 1.2);
  }

  /** Leash attach point (the near hand), in `space` coordinates. */
  /** A global point in the turntable figure's own coordinates (for its reach targets). */
  toFacingLocal(global: PointData, out: Point): Point {
    return this.facingFig.root.toLocal(global, undefined, out);
  }

  handPosition(space: Container, out: Point): Point {
    // The leash hand in her own (root) space, from whichever figure is drawn.
    const facing = this.facingShown;
    const raw = facing
      ? this.root.toLocal(this.facingFig.leashHand, this.facingFig.root, this.handRaw)
      : this.root.toLocal(this.scratch.set(0, 0), this.nearArm.end, this.handRaw);
    // Where the side and turntable figures hand over, their leash hands don't quite
    // agree: carry the difference and let it melt away, so the rope never whips.
    if (facing !== this.handWasFacing && this.handSeen) {
      this.handOffset.x += this.handLast.x - raw.x;
      this.handOffset.y += this.handLast.y - raw.y;
    }
    this.handWasFacing = facing;
    this.handSeen = true;
    this.handLast.set(raw.x + this.handOffset.x, raw.y + this.handOffset.y);
    return space.toLocal(this.handLast, this.root, out);
  }

  /**
   * When she sets off, pick the gait phase whose foot layout best matches where
   * her feet already are, so the first step starts from the real pose.
   */
  private bestStartPhase(): number {
    const probe = createFootPose();
    let best = this.cycle;
    let bestCost = Infinity;
    // A planted foot must match exactly (it can't move); a swinging one is free to travel.
    const footCost = (dx: number, f: FootPose) =>
      f.planted ? Math.abs(dx) + 40 * Math.abs(f.pitch) : 2 + 0.3 * Math.abs(dx);
    for (let i = 0; i < 256; i++) {
      const c = i / 256;
      footAt(c, STRIDE_PX, SWING_LIFT_PX, probe, REACH_AHEAD, FOOT);
      let cost = footCost(HIP_SPREAD + probe.x - this.nearSettle.x, probe);
      footAt(c + 0.5, STRIDE_PX, SWING_LIFT_PX, probe, REACH_AHEAD, FOOT);
      cost += footCost(-HIP_SPREAD + probe.x - this.farSettle.x, probe);
      if (cost < bestCost) [best, bestCost] = [c, cost];
    }
    return Math.floor(this.cycle) + best;
  }

  /** Hip limit from one foot: always when planted/standing; phased in over the last 20% of swing. */
  private reachLimit(
    phase: number,
    planted: boolean,
    w: number,
    hipH: number,
    limit: number,
  ): number {
    if (planted || w < 1e-3) return limit;
    const q = (phase - Math.floor(phase) - STANCE) / (1 - STANCE);
    return lerp(hipH, Math.min(hipH, limit), smoothstep((q - 0.8) / 0.2));
  }

  /** Stance: IK to the locked foot. Swing: data FK, blended into the ground targets at both ends. */
  private poseWalkingLeg(
    leg: Limb,
    shoe: Container,
    hipX: number,
    hipY: number,
    phase: number,
    groundX: number,
    groundAnkle: number,
    foot: FootPose,
    angles: GaitAngles,
    groundPitch: number,
    w: number,
  ): void {
    let x = groundX;
    let y = -groundAnkle;
    let pitch = groundPitch;
    if (!foot.planted) {
      const q = (phase - Math.floor(phase) - STANCE) / (1 - STANCE);
      const k = smoothstep(q / 0.2) * (1 - smoothstep((q - 0.8) / 0.2)) * w;
      legFK(angles, THIGH, SHIN, this.fk);
      x = lerp(groundX, hipX + this.fk.x, k);
      y = lerp(y, hipY + this.fk.y, k);
      pitch = lerp(pitch, this.fk.pitch * w, k);
      // The pointed swing toe must clear the pavement (no scuffing).
      y = Math.min(y, -swingClearance(q) - soleDrop(pitch, FOOT));
    }
    this.poseLeg(leg, shoe, hipX, hipY, x, y, pitch);
  }

  private poseLeg(
    leg: Limb,
    shoe: Container,
    hipX: number,
    hipY: number,
    ankleX: number,
    ankleY: number,
    pitch: number,
  ): void {
    // Stretch the bones slightly (never more than LEG_STRETCH) when the target is past reach.
    const k = Math.min(
      1 + LEG_STRETCH,
      Math.max(1, Math.hypot(ankleX - hipX, ankleY - hipY) / (LEG - 0.5)),
    );
    const s = solveTwoBone(hipX, hipY, ankleX, ankleY, THIGH * k, SHIN * k, 1, this.ik);
    leg.set(hipX, hipY, s);
    leg.upper.scale.x = k;
    leg.lower.scale.x = k;
    shoe.position.set(s.endX, s.endY);
    shoe.rotation = pitch;
  }
}

const fract = (v: number): number => v - Math.floor(v);

/**
 * The woman's gloved hand along the forearm (+x): sleeve cuff, ribbed knit glove cuff,
 * then a loose fist with the thumb over the top and finger seams. `far`: the hand on
 * her far side, in shade.
 */
function glovedHand(far: boolean): Graphics {
  const glove = far ? GLOVE_SHADE : GLOVE;
  const knit = far ? GLOVE_RIB : GLOVE_SHADE;
  const rib = far ? GLOVE_RIB_SHADE : GLOVE_RIB;
  const g = new Graphics()
    .roundRect(-2, -8.5, 8, 17, 3)
    .fill(knit) // glove cuff peeking out of the sleeve
    .moveTo(0.5, -7)
    .lineTo(0.5, 7)
    .moveTo(3.5, -7)
    .lineTo(3.5, 7)
    .stroke({ width: 1, color: rib }) // ribbing
    .roundRect(-9, -9.5, 9, 19, 5)
    .fill(COAT_RIM)
    .roundRect(-8, -8.5, 7, 17, 4)
    .fill(far ? FAR_SLEEVE_CUFF : C.coatShade); // sleeve cuff;
  drawHand(g, far ? 'relaxed' : 'grip', {
    x: 4,
    y: 0,
    ux: 1,
    uy: 0,
    thumb: -1,
    skin: glove,
    line: GLOVE_LINE,
    scale: 0.98,
    cuffed: true,
  });
  return g;
}
