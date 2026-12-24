import { Container, Graphics, Point } from 'pixi.js';
import { createTwoBoneSolution, solveTwoBone } from '@/core/ik';
import { clamp01, damp, lerp, smoothstep } from '@/core/math';
import { shade } from '../palette';
import {
  createFootPose,
  footAt,
  type FootPose,
  soleDrop,
  STANCE,
  swingClearance,
} from '../rig/gait';
import { type GaitAngles, legFK, type LegFK, sampleGait } from '../rig/humanGait';
import { drawHand, type HandPose } from '../rig/hands';
import { Limb } from '../rig/limb';
import { createSettleFoot, settleFeet, trackGait, worldLock } from '../rig/settle';
import { StepWatch } from '../rig/stepWatch';
import type { Look } from './cast';
import { headRoom } from './face';
import { parcels, profileBag, profileHead, profilePack, profileTorso } from './profile';
import { drawUmbrella } from './props';
import { SpeechBubble } from './SpeechBubble';

// The side rig's proportions (OwnerView).
const THIGH = 90;
const SHIN = 90;
const LEG = THIGH + SHIN;
const FOOT = { heel: 14, toe: 32, ankleHeight: 12 };
/** The middle of a shoe, ahead of the ankle (px). */
const SOLE_MID = (FOOT.toe - FOOT.heel) / 2;
const STAND_HIP = FOOT.ankleHeight + LEG - 0.5;
const HIP_SPREAD = 4;
const STRIDE_PX = 280;
const SWING_LIFT_PX = 17;
const BOB_PX = 4;
const STRETCH = 1.045;
const REACH_AHEAD =
  legFK(sampleGait(0, { thigh: 0, knee: 0, ankle: 0 }), THIGH, SHIN, { x: 0, y: 0, pitch: 0 }).x /
  (STRIDE_PX * STANCE);
const UPPER_ARM = 70;
const FOREARM = 62;
const NEAR_SHOULDER = { x: -6, y: -126 };
const FAR_SHOULDER = { x: -4, y: -127 };
const ARM_SWING = 0.34;
const WAVE_S = 1.9;
const GRIP = { x: 38, y: -98 };

/** Somebody walking by, in profile: the owner's measured gait, dressed as `look`. */
export class WalkerView {
  readonly root = new Container();
  readonly bubble = new SpeechBubble();
  /** A shoe's flat on the ground here (global): for leaving prints. */
  onStep: ((p: Point, who: WalkerView, side: 1 | -1) => void) | null = null;
  private readonly nearStep = new StepWatch();
  private readonly farStep = new StepWatch();
  private readonly stepPt = new Point();
  private readonly flip = new Container();
  private readonly body = new Container();
  private readonly head = new Container();
  private readonly nearLeg: Limb;
  private readonly farLeg: Limb;
  private readonly nearShoe = new Container();
  private readonly farShoe = new Container();
  private readonly nearArm: Limb;
  private readonly farArm: Limb;
  private readonly farHand = {} as Record<HandPose, Graphics>;
  private readonly eye: Container;
  private readonly grin: Graphics;
  private readonly tie = new Graphics();
  /** Kimono sleeves, if they've a pair. */
  private readonly sleeves: { arm: Limb; g: Graphics; color: number; rim: number }[] = [];
  private readonly bag = new Graphics();
  private readonly cane = new Graphics();
  private readonly canopy = new Graphics();
  private readonly ik = createTwoBoneSolution();
  private readonly foot = createFootPose();
  private readonly farFoot = createFootPose();
  /** Where the feet are drawn: they stop, and set off again, from there. */
  private readonly nearSettle = createSettleFoot();
  private readonly farSettle = createSettleFoot();
  private nearGaitW = 1;
  private farGaitW = 1;
  private walking = true;
  /** How much they're walking (0 standing .. 1), for the swing of the arms. */
  private walkW = 1;
  /** The stick's foot (null: in step). */
  private caneX: number | null = null;
  private readonly angles: GaitAngles = { thigh: 0, knee: 0, ankle: 0 };
  private readonly fk: LegFK = { x: 0, y: 0, pitch: 0 };
  private readonly lastCane = { x: 34, y: 0 };
  private cycle = 0;
  private time = 0;
  private umbrella = 0;
  private waveT = -1;
  private joy = 0;
  private nod = 0;
  private readonly stride: number;
  /** Top of the hat or hair, up from the hip (px). */
  private readonly crown: number;

  constructor(
    readonly look: Look,
    /** The way they're going (+1 = right). */
    readonly dir: -1 | 1,
  ) {
    // (A jacket has sleeves of its own.)
    const top = look.over?.kind === 'suit' ? look.over.color : look.top;
    const rim = shade(top, 0.22);
    const skirt = look.hem > -149;
    const w = skirt ? 0.74 : 1.04;
    const leg = (color: number) => ({
      widths: [32 * w, 22 * w, 16 * w] as const,
      bulge: [3, 4] as const,
      color,
      lowerColor: look.shorts ? (color === look.legs ? look.skin : shade(look.skin, 0.16)) : color,
    });
    this.nearLeg = new Limb(THIGH, SHIN, leg(look.legs));
    this.farLeg = new Limb(THIGH, SHIN, leg(shade(look.legs, 0.18)));
    for (const [l, far] of [
      [this.nearLeg, 0],
      [this.farLeg, 0.16],
    ] as const) {
      const tone = (c: number) => (far ? shade(c, far) : c);
      if (look.shorts)
        l.lower.addChild(
          new Graphics().roundRect(4, -13.5, 10, 28, 4).fill(tone(shade(look.legs, 0.14))),
        );
      if (look.footwear === 'boots')
        l.lower.addChild(
          new Graphics()
            .roundRect(50, -11, 46, 22, 6)
            .fill(tone(look.shoe))
            .roundRect(48, -12.5, 9, 25, 3)
            .fill(tone(shade(look.shoe, -0.16))),
        );
    }
    const b = look.build;
    this.nearArm = new Limb(UPPER_ARM, FOREARM, {
      widths: [23 * b, 19 * b, 16 * b],
      bulge: [1, 2],
      color: top,
      rim,
    });
    this.farArm = new Limb(UPPER_ARM, FOREARM, {
      widths: [22 * b, 18 * b, 15 * b],
      bulge: [1, 2],
      color: shade(top, 0.18),
      rim,
    });
    // (No ring round the elbow, where the forearm's outline crosses the upper arm.)
    for (const [arm, r, c] of [
      [this.nearArm, 9.5 * b + 2.2, top],
      [this.farArm, 9 * b + 2.2, shade(top, 0.18)],
    ] as const)
      arm.lower.addChildAt(
        new Graphics().circle(-1.5, 0, r).fill(c),
        arm.lower.children.length - 1,
      );
    // Hands: swinging free, closed round a bag or a stick, or open to wave. (Along the
    // forearm, +x; the thumb's in front.)
    const line = shade(look.skin, 0.36);
    const hand = (pose: HandPose, skin: number) => {
      const g = new Graphics();
      drawHand(g, pose, {
        x: 1,
        y: 0,
        ux: 1,
        uy: 0,
        thumb: -1,
        skin,
        line,
        scale: 1.05,
        cuffed: true,
      });
      return g
        .roundRect(-6, -8.8 * b, 8, 17.6 * b, 3.5)
        .fill(look.over?.kind === 'suit' ? look.top : rim);
    };
    this.nearArm.end.addChild(
      hand(look.held && look.held !== 'parcels' ? 'grip' : 'relaxed', look.skin),
    );
    const farSkin = shade(look.skin, 0.1);
    for (const pose of ['relaxed', 'open', 'grip'] as const) {
      this.farHand[pose] = hand(pose, farSkin);
      this.farArm.end.addChild(this.farHand[pose]);
    }
    if (look.hanging)
      for (const [arm, color] of [
        [this.nearArm, top],
        [this.farArm, shade(top, 0.18)],
      ] as const) {
        const g = new Graphics();
        arm.lower.addChildAt(g, 0);
        this.sleeves.push({ arm, g, color, rim });
      }
    this.nearLeg.root.addChild(this.nearShoe);
    this.farLeg.root.addChild(this.farShoe);
    for (const [shoe, color] of [
      [this.nearShoe, look.shoe],
      [this.farShoe, shade(look.shoe, 0.2)],
    ] as const)
      shoe.addChild(
        new Graphics()
          .moveTo(-FOOT.heel, 12)
          .lineTo(FOOT.toe - 4, 12)
          .quadraticCurveTo(FOOT.toe + 2, 12, FOOT.toe, 6)
          .bezierCurveTo(FOOT.toe - 2, 0, 16, -1, 9, -6)
          .lineTo(-10, -7)
          .quadraticCurveTo(-FOOT.heel - 2, 0, -FOOT.heel, 12)
          .fill(color)
          .rect(-FOOT.heel, 9.5, FOOT.heel + FOOT.toe - 2, 2.5)
          .fill(look.footwear === 'trainers' ? 0xf6f3ea : shade(look.shoe, 0.4)),
      );
    this.body.y = -STAND_HIP;
    const head = profileHead(look);
    this.eye = head.eye;
    this.grin = head.grin;
    this.head.position.set(0, -140 + (look.stoop ?? 0));
    this.head.scale.set(look.head ?? 1);
    this.head.addChild(head.root);
    profileBag(this.bag, look);
    this.body.addChild(
      this.farArm.root,
      this.canopy,
      profilePack(look),
      profileTorso(look, look.hem + STAND_HIP),
      this.tie,
      this.head,
      this.bag,
      this.nearArm.root,
    );
    if (look.backpack !== undefined || look.carries)
      this.body.addChildAt(
        new Graphics()
          .moveTo(-14, -142)
          .bezierCurveTo(12, -136, 16, -106, -14, -78)
          .stroke({ width: 6, color: shade(look.backpack ?? 0x5a4f6a, 0.2) }),
        this.body.getChildIndex(this.head) + 1,
      );
    this.flip.addChild(this.farLeg.root, this.nearLeg.root, this.cane, this.body);
    this.flip.scale.set(dir * look.size, look.size);
    const shadow = new Graphics()
      .ellipse(0, 1, 58 * look.size, 9 * look.size)
      .fill({ color: 0x000000, alpha: 0.17 });
    this.root.addChild(shadow, this.flip, this.bubble.root);
    this.crown = 140 + 50 * (look.head ?? 1) + headRoom(look) * (look.head ?? 1);
    this.stride = STRIDE_PX * (look.pace !== undefined && look.pace < 0.9 ? 0.72 : 1);
  }

  wave(): void {
    // (Arms full of boxes, a smile and a nod have to do.)
    if (this.waveT < 0 && this.umbrella < 0.3 && this.look.held !== 'parcels') this.waveT = 0;
  }

  /**
   * `movedPx`: ground covered this frame (screen px at this scale). `near`: 0..1, by Miwa.
   * `going`: they mean to walk on (pulling up, the feet step together instead).
   */
  update(
    movedPx: number,
    near: number,
    going: boolean,
    raining: boolean,
    bubbleScale: number,
    dt: number,
  ): void {
    const { look } = this;
    this.time += dt;
    const local = Math.abs(movedPx) / look.size;
    const speed = local / Math.max(dt, 1e-4);
    const moving = speed > 4 && (going || speed > 190);
    if (moving && !this.walking) this.cycle = this.bestStartPhase();
    this.walking = moving;
    this.cycle += local / this.stride;
    this.walkW = damp(this.walkW, moving ? 1 : 0, 9, dt);
    const w = this.walkW;
    const p = this.cycle;
    footAt(p, this.stride, SWING_LIFT_PX, this.foot, REACH_AHEAD, FOOT);
    footAt(p + 0.5, this.stride, SWING_LIFT_PX, this.farFoot, REACH_AHEAD, FOOT);
    const nS = this.nearSettle;
    const fS = this.farSettle;
    if (moving) {
      this.nearGaitW = this.foot.planted ? 1 : damp(this.nearGaitW, 1, 10, dt);
      this.farGaitW = this.farFoot.planted ? 1 : damp(this.farGaitW, 1, 10, dt);
      for (const [s, f, hx, k] of [
        [nS, this.foot, HIP_SPREAD, this.nearGaitW],
        [fS, this.farFoot, -HIP_SPREAD, this.farGaitW],
      ] as const)
        trackGait(
          s,
          lerp(s.x, hx + f.x, k),
          lerp(s.lift, f.lift, k),
          lerp(s.pitch, f.pitch, k),
          f.planted,
        );
    } else {
      this.nearGaitW = this.farGaitW = 0;
      worldLock(nS, local);
      worldLock(fS, local);
      settleFeet(nS, fS, 11, -9, dt);
    }
    if (this.onStep)
      for (const [step, s, side] of [
        [this.nearStep, nS, 1],
        [this.farStep, fS, -1],
      ] as const)
        if (step.landed(s.lift, s.pitch))
          this.onStep(
            this.flip.toGlobal(this.stepPt.set(s.x + SOLE_MID, 0), this.stepPt),
            this,
            side,
          );
    const walkHip = STAND_HIP - 0.3 - BOB_PX * (0.5 + 0.5 * Math.cos(4 * Math.PI * p));
    const hip = lerp(STAND_HIP - 0.3, walkHip, w);
    // Never higher than a planted foot can reach.
    const reach = (s: { x: number; lift: number }, f: FootPose, hx: number) => {
      if (moving && !f.planted) return Infinity;
      const dx = s.x - hx;
      const span = (LEG - 0.5) * STRETCH;
      return FOOT.ankleHeight + s.lift + Math.sqrt(Math.max(0, span * span - dx * dx));
    };
    const hipH = Math.min(
      hip,
      reach(nS, this.foot, HIP_SPREAD),
      reach(fS, this.farFoot, -HIP_SPREAD),
    );
    this.leg(this.nearLeg, this.nearShoe, HIP_SPREAD, -hipH, p, this.foot, nS, this.nearGaitW);
    this.leg(
      this.farLeg,
      this.farShoe,
      -HIP_SPREAD,
      -hipH,
      p + 0.5,
      this.farFoot,
      fS,
      this.farGaitW,
    );
    this.body.y = -hipH;

    const swing = w * Math.cos(p * Math.PI * 2);
    this.body.rotation = (look.pace ?? 1) < 0.9 ? 0.09 : 0.014 + 0.006 * Math.cos(p * Math.PI * 4);
    // They look down at Miwa as she comes by.
    this.nod = damp(this.nod, near, 5, dt);
    this.head.rotation = -this.body.rotation * 0.6 + 0.2 * this.nod;
    const blink = this.time % 3.7 < 0.12;
    this.eye.scale.y = blink ? 0.15 : 1;

    // Near arm: swings (less with something in it); a stick is planted each stride.
    const loaded = look.held !== undefined;
    const na = Math.PI / 2 + (loaded ? 0.12 : ARM_SWING) * swing * (swing < 0 ? 1 : 0.5);
    this.armFK(this.nearArm, NEAR_SHOULDER, na, loaded ? 0.1 : 0.22);
    if (look.held === 'cane') this.poseCane(hipH, local, dt);
    else if (look.held === 'parcels') this.poseParcels(p);
    else {
      const wx = NEAR_SHOULDER.x + Math.cos(na) * UPPER_ARM + Math.cos(na - 0.1) * (FOREARM + 11);
      const wy = NEAR_SHOULDER.y + Math.sin(na) * UPPER_ARM + Math.sin(na - 0.1) * (FOREARM + 11);
      this.bag.position.set(wx, wy);
      this.bag.rotation = -this.body.rotation + 0.05 * Math.sin(p * Math.PI * 2 - 0.6);
    }

    // Far arm: swings, waves at Miwa, or holds the umbrella up.
    // (No hand to spare for one, with a tower of boxes.)
    const dry = raining && look.held !== 'parcels';
    this.umbrella = damp(this.umbrella, dry ? 1 : 0, 4, dt);
    const u = smoothstep(clamp01(this.umbrella * 1.04 - 0.02));
    // (With a stick in the other, this one keeps quietly to the side; so does a wide sleeve.)
    const calm = look.held === 'cane' ? 0.3 : look.hanging ? 0.4 : 1;
    const fa = Math.PI / 2 - calm * ARM_SWING * swing * (swing < 0 ? 0.38 : 1) + 0.05;
    const fe = calm * (0.22 + 0.35 * Math.max(0, swing));
    let hx = FAR_SHOULDER.x + Math.cos(fa) * UPPER_ARM + Math.cos(fa - fe) * FOREARM;
    let hy = FAR_SHOULDER.y + Math.sin(fa) * UPPER_ARM + Math.sin(fa - fe) * FOREARM;
    let k = 0;
    if (this.waveT >= 0) {
      this.waveT += dt;
      k =
        smoothstep(clamp01(this.waveT / 0.35)) * smoothstep(clamp01((WAVE_S - this.waveT) / 0.35));
      // A wave; or, for some, a quiet word into the sleeve.
      const secret = look.greet === 'whisper';
      hx = lerp(hx, secret ? 38 : 90 + 9 * Math.sin(this.waveT * 12), k);
      hy = lerp(hy, secret ? -146 : -172, k);
      if (this.waveT >= WAVE_S) this.waveT = -1;
    }
    this.joy = damp(this.joy, Math.max(near, k), 6, dt);
    this.grin.alpha = look.toast || look.greet === 'whisper' ? 0 : smoothstep(this.joy);
    const pose: HandPose =
      u > 0.3 || (k > 0.1 && look.greet === 'whisper')
        ? 'grip'
        : this.waveT > 0.25 && this.waveT < WAVE_S - 0.2
          ? 'open'
          : 'relaxed';
    for (const p of ['relaxed', 'open', 'grip'] as const) this.farHand[p].visible = p === pose;
    if (look.held === 'parcels') {
      // The other hand's under the boxes too.
      hx = lerp(62, hx, k);
      hy = lerp(-52, hy, k);
    }
    hx = lerp(hx, GRIP.x, u);
    hy = lerp(hy, GRIP.y, u);
    this.farArm.set(
      FAR_SHOULDER.x,
      FAR_SHOULDER.y,
      solveTwoBone(FAR_SHOULDER.x, FAR_SHOULDER.y, hx, hy, UPPER_ARM, FOREARM, -1, this.ik),
    );
    if (look.neck === 'tie') this.drawTie(p);
    if (look.hanging) for (const s of this.sleeves) this.drawSleeve(s, look.hanging);
    this.canopy.clear();
    if (u > 0.02)
      drawUmbrella(
        this.canopy,
        hx + 7,
        hy - 6,
        { x: 8, y: -Math.max(330, this.crown + 26) },
        look.umbrella,
        u,
      );
    this.bubble.root.y =
      -(STAND_HIP + lerp(this.crown + 10, Math.max(350, this.crown + 46), u)) * look.size; // (over the umbrella, if it's up)
    this.bubble.update(bubbleScale, dt);
  }

  private armFK(arm: Limb, at: { x: number; y: number }, upper: number, elbow: number): void {
    arm.upper.position.set(at.x, at.y);
    arm.upper.rotation = upper;
    arm.lower.position.set(at.x + Math.cos(upper) * UPPER_ARM, at.y + Math.sin(upper) * UPPER_ARM);
    arm.lower.rotation = upper - elbow;
  }

  /** A bag of cloth under the forearm. It hangs: with the arm down, along it, not out behind. */
  private drawSleeve(s: (typeof this.sleeves)[number], deep: number): void {
    const r = s.arm.lower.rotation;
    // Partly held out square to the forearm (its cut), partly straight down (its weight).
    const dx = deep * 0.7 * Math.sin(r);
    const dy = deep * (0.5 + 0.7 * Math.cos(r));
    s.g
      .clear()
      .moveTo(0, -6)
      .lineTo(57, -6)
      .lineTo(57 + dx, 2 + dy)
      .quadraticCurveTo(30 + dx * 1.15, 6 + dy * 1.15, 6 + dx, 2 + dy)
      .quadraticCurveTo(-6 + dx * 0.4, dy * 0.7, -8, 4)
      .closePath()
      .fill(s.color)
      .stroke({ width: 2, color: s.rim, join: 'round' })
      .moveTo(57, 0)
      .lineTo(57 + dx, dy)
      .stroke({ width: 3.4, color: 0xfbf8f2 });
  }

  /** Both forearms out flat under a tower of boxes, the top swaying a beat behind his steps. */
  private poseParcels(p: number): void {
    const bob = Math.sin(p * Math.PI * 4) * 1.5;
    const hx = 58;
    const hy = -62 + bob;
    solveTwoBone(NEAR_SHOULDER.x, NEAR_SHOULDER.y, hx, hy, UPPER_ARM, FOREARM, -1, this.ik);
    this.nearArm.set(NEAR_SHOULDER.x, NEAR_SHOULDER.y, this.ik);
    this.bag.clear().position.set(0, 0);
    parcels(this.bag, 66, hy - 8, 1.1 * Math.sin(p * Math.PI * 4 - 1.1));
  }

  /** A loose tie streaming back over the shoulder: he's late. */
  private drawTie(p: number): void {
    const { look } = this;
    const c = look.neckColor ?? 0x7fb0b8;
    const g = this.tie.clear();
    const hurry = (look.pace ?? 1) > 1.3;
    if (!hurry) {
      const w = Math.sin(p * Math.PI * 4) * 1.5;
      g.poly([14, -146, 21, -143, 30 + w, -98, 24 + w, -88, 18 + w, -98]).fill(c);
      return;
    }
    const f = (u: number) => Math.sin(this.time * 13 - u * 4) * 7 * u;
    g.moveTo(17, -145)
      .bezierCurveTo(0, -146 + f(0.3), -24, -150 + f(0.6), -52, -144 + f(1))
      .lineTo(-60, -136 + f(1.1))
      .lineTo(-50, -131 + f(1))
      .bezierCurveTo(-24, -139 + f(0.6), 0, -137 + f(0.3), 17, -139)
      .fill(c)
      .stroke({ width: 1.2, color: shade(c, 0.25) });
  }

  /** The stick's foot moves like a foot: planted while the far leg is, then swung on. */
  private poseCane(hipH: number, local: number, dt: number): void {
    const f = footAt(this.cycle + 0.5, this.stride, 8, this.foot, 0.55, FOOT);
    let fx = 34 + f.x;
    let fy = f.planted ? 0 : -Math.min(12, f.lift);
    // Standing, it stays where it's planted (set down first, if it was swinging); setting
    // off, it catches up with the feet the next time it's lifted.
    if (!this.walking || this.caneX !== null) {
      const from = (this.caneX ?? this.lastCane.x) - local;
      const swung = this.walking && !f.planted;
      const x = swung ? damp(from, fx, 14, dt) : from;
      fy = swung ? fy : this.lastCane.y * 0.75;
      this.caneX = swung && Math.abs(x - fx) < 1 ? null : x;
      fx = x;
    }
    this.lastCane.x = fx;
    this.lastCane.y = fy;
    // The hand rides above it, in reach.
    const hx = 30 + (fx - 34) * 0.28;
    const hy = -22;
    solveTwoBone(NEAR_SHOULDER.x, NEAR_SHOULDER.y, hx, hy, UPPER_ARM, FOREARM, -1, this.ik);
    this.nearArm.set(NEAR_SHOULDER.x, NEAR_SHOULDER.y, this.ik);
    const r = this.body.rotation;
    const gx = hx + 10;
    const gy = hy + 6;
    const wx = gx * Math.cos(r) - gy * Math.sin(r);
    const wy = gx * Math.sin(r) + gy * Math.cos(r) - hipH;
    this.cane
      .clear()
      .moveTo(fx, fy - 2)
      .lineTo(wx, wy)
      .stroke({ width: 5, color: 0x6b4e38, cap: 'round' })
      .moveTo(wx - 9, wy - 1)
      .quadraticCurveTo(wx, wy - 7, wx + 9, wy)
      .stroke({ width: 7, color: 0x57402f, cap: 'round' });
  }

  /** Setting off again: the point in the stride that fits where the feet are. */
  private bestStartPhase(): number {
    let best = this.cycle;
    let bestCost = Infinity;
    const cost = (dx: number, f: FootPose) =>
      f.planted ? Math.abs(dx) + 40 * Math.abs(f.pitch) : 2 + 0.3 * Math.abs(dx);
    for (let i = 0; i < 128; i++) {
      const c = i / 128;
      const f = footAt(c, this.stride, SWING_LIFT_PX, this.foot, REACH_AHEAD, FOOT);
      let sum = cost(HIP_SPREAD + f.x - this.nearSettle.x, f);
      footAt(c + 0.5, this.stride, SWING_LIFT_PX, f, REACH_AHEAD, FOOT);
      sum += cost(-HIP_SPREAD + f.x - this.farSettle.x, f);
      if (sum < bestCost) [best, bestCost] = [c, sum];
    }
    return Math.floor(this.cycle) + best;
  }

  private leg(
    leg: Limb,
    shoe: Container,
    hx: number,
    hy: number,
    phase: number,
    f: FootPose,
    at: { x: number; lift: number; pitch: number },
    w: number,
  ) {
    let { x, pitch } = at;
    let y = -(FOOT.ankleHeight + at.lift);
    if (this.walking && !f.planted) {
      const q = (phase - Math.floor(phase) - STANCE) / (1 - STANCE);
      const k =
        smoothstep(q / 0.2) * (1 - smoothstep((q - 0.8) / 0.2)) * (this.stride / STRIDE_PX) * w;
      legFK(sampleGait(phase, this.angles), THIGH, SHIN, this.fk);
      x = lerp(x, hx + this.fk.x, k);
      y = lerp(y, hy + this.fk.y, k);
      pitch = lerp(pitch, this.fk.pitch, k);
      y = Math.min(y, -swingClearance(q) - soleDrop(pitch, FOOT));
    }
    const k = Math.min(STRETCH, Math.max(1, Math.hypot(x - hx, y - hy) / (LEG - 0.5)));
    const s = solveTwoBone(hx, hy, x, y, THIGH * k, SHIN * k, 1, this.ik);
    leg.set(hx, hy, s);
    leg.upper.scale.x = leg.lower.scale.x = k;
    shoe.position.set(s.endX, s.endY);
    shoe.rotation = pitch;
  }
}
