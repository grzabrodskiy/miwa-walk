import { Container, Graphics } from 'pixi.js';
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
import { Limb } from '../rig/limb';
import type { Look } from './cast';
import { drawUmbrella } from './props';
import { SpeechBubble } from './SpeechBubble';

// The side rig's proportions (OwnerView).
const THIGH = 90;
const SHIN = 90;
const LEG = THIGH + SHIN;
const FOOT = { heel: 14, toe: 32, ankleHeight: 12 };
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
const WAVE_S = 1.5;
const GRIP = { x: 38, y: -98 };

/** Somebody walking by, in profile: the owner's measured gait, dressed as `look`. */
export class WalkerView {
  readonly root = new Container();
  readonly bubble = new SpeechBubble();
  private readonly flip = new Container();
  private readonly body = new Container();
  private readonly head = new Container();
  private readonly nearLeg: Limb;
  private readonly farLeg: Limb;
  private readonly nearShoe = new Container();
  private readonly farShoe = new Container();
  private readonly nearArm: Limb;
  private readonly farArm: Limb;
  private readonly eye = new Container();
  private readonly bag = new Graphics();
  private readonly cane = new Graphics();
  private readonly canopy = new Graphics();
  private readonly ik = createTwoBoneSolution();
  private readonly foot = createFootPose();
  private readonly angles: GaitAngles = { thigh: 0, knee: 0, ankle: 0 };
  private readonly fk: LegFK = { x: 0, y: 0, pitch: 0 };
  private cycle = 0;
  private time = 0;
  private umbrella = 0;
  private waveT = -1;
  private nod = 0;
  private readonly stride: number;

  constructor(
    readonly look: Look,
    /** The way they're going (+1 = right). */
    readonly dir: -1 | 1,
  ) {
    const top = look.top;
    const rim = shade(top, 0.28);
    const skirt = look.hem > -149;
    const w = skirt ? 0.74 : 1.04;
    const leg = (color: number) => ({
      widths: [32 * w, 22 * w, 16 * w] as const,
      bulge: [3, 4] as const,
      color,
    });
    this.nearLeg = new Limb(THIGH, SHIN, leg(look.legs));
    this.farLeg = new Limb(THIGH, SHIN, leg(shade(look.legs, 0.18)));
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
    for (const [arm, skin] of [
      [this.nearArm, look.skin],
      [this.farArm, shade(look.skin, 0.1)],
    ] as const)
      arm.end.addChild(
        new Graphics()
          .roundRect(-5, -8 * b, 8, 16 * b, 4)
          .fill(rim)
          .ellipse(11, 0, 10, 7.5)
          .fill(skin)
          .ellipse(9, -6, 6, 3)
          .fill(shade(skin, 0.06)),
      );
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
          .fill(shade(look.shoe, 0.4)),
      );
    this.body.y = -STAND_HIP;
    this.buildHead();
    this.buildBag();
    const pack = new Graphics();
    if (look.backpack !== undefined)
      pack
        .roundRect(-52, -136, 36, 78, 13)
        .fill(look.backpack)
        .roundRect(-56, -98, 18, 34, 8)
        .fill(shade(look.backpack, 0.16));
    this.body.addChild(
      this.farArm.root,
      this.canopy,
      pack,
      this.buildTorso(),
      this.head,
      this.bag,
      this.nearArm.root,
    );
    if (look.backpack !== undefined)
      this.body.addChildAt(
        new Graphics()
          .moveTo(-14, -142)
          .bezierCurveTo(12, -136, 16, -106, -14, -78)
          .stroke({ width: 6, color: shade(look.backpack, 0.2) }),
        this.body.getChildIndex(this.head) + 1,
      );
    this.flip.addChild(this.farLeg.root, this.nearLeg.root, this.cane, this.body);
    this.flip.scale.set(dir * look.size, look.size);
    const shadow = new Graphics()
      .ellipse(0, 1, 58 * look.size, 9 * look.size)
      .fill({ color: 0x000000, alpha: 0.17 });
    this.root.addChild(shadow, this.flip, this.bubble.root);
    this.stride = STRIDE_PX * (look.pace !== undefined && look.pace < 0.9 ? 0.72 : 1);
  }

  private buildTorso(): Graphics {
    const { top, build: b, hem } = this.look;
    const h = hem + STAND_HIP; // the hem, in body space (hip at 0)
    const flare = h > 40 ? 34 : 25;
    const X = (x: number) => x * b;
    const back = (g: Graphics) =>
      g
        .moveTo(X(-10), -147)
        .bezierCurveTo(X(-16), -146, X(-20), -141, X(-21), -132)
        .bezierCurveTo(X(-21.5), -116, X(-21.5), -90, X(-21), -72)
        .bezierCurveTo(X(-21), -58, X(-23), -30, X(-flare), h);
    const g = back(new Graphics())
      .quadraticCurveTo(0, h + 5, X(flare), h)
      .bezierCurveTo(X(24), -34, X(20), -50, X(20), -66)
      .bezierCurveTo(X(21), -82, X(28), -90, X(27), -106)
      .bezierCurveTo(X(26), -124, X(20), -140, X(14), -146)
      .bezierCurveTo(X(6), -150, X(-4), -150, X(-10), -147)
      .fill(top);
    back(g)
      .lineTo(X(-flare + 12), h)
      .bezierCurveTo(X(-14), -30, X(-14), -60, X(-15), -128)
      .closePath()
      .fill({ color: shade(top, 0.2), alpha: 0.75 });
    g.moveTo(X(13), -140)
      .bezierCurveTo(X(24), -116, X(20), -84, X(16), -66)
      .lineTo(X(flare - 8), h)
      .stroke({ width: 2, color: shade(top, 0.24) });
    g.roundRect(X(-13), -153, X(28), 13, 6).fill(shade(top, -0.18)); // collar
    return g;
  }

  private buildHead(): void {
    const { look } = this;
    const { skin, hair } = look;
    const dark = shade(skin, 0.12);
    this.head.position.set(0, -140);
    const behind = new Graphics();
    if (look.hairStyle === 'long')
      behind
        .moveTo(-8, -80)
        .bezierCurveTo(-38, -80, -40, -44, -36, -20)
        .bezierCurveTo(-35, 0, -36, 14, -28, 26)
        .bezierCurveTo(-18, 22, -10, 6, -6, -20)
        .closePath()
        .fill(shade(hair, 0.12));
    if (look.hairStyle === 'bun') behind.circle(-31, -62, 14).fill(shade(hair, 0.1));
    const face = new Graphics()
      .poly([-9, 4, 9, 4, 10, -24, -8, -25])
      .fill(dark)
      .ellipse(2, -50, 30, 32)
      .fill(skin)
      .moveTo(14, -78)
      .bezierCurveTo(24, -76, 30, -68, 30, -60)
      .bezierCurveTo(30, -55, 31, -52, 32, -49)
      .bezierCurveTo(35, -46, 38, -43.5, 38, -41.5)
      .bezierCurveTo(37.5, -39, 34.5, -38.5, 32.5, -38.5)
      .bezierCurveTo(33.4, -36, 34, -35, 33.6, -33.4)
      .lineTo(32.4, -32)
      .bezierCurveTo(33.8, -31, 34, -28.6, 32.4, -27.6)
      .bezierCurveTo(31.6, -25, 32.2, -21, 28.6, -19)
      .bezierCurveTo(22, -16, 12, -18, 2, -24)
      .lineTo(0, -50)
      .fill(skin)
      .ellipse(18, -37, 7, 4.6)
      .fill({ color: 0xec9c8a, alpha: 0.4 })
      .moveTo(32.6, -31.8)
      .quadraticCurveTo(28.6, -29.4, 25.6, -33.4)
      .stroke({ width: 1.9, color: 0xa65f52, cap: 'round' })
      .moveTo(16, -60.5)
      .quadraticCurveTo(22, -63.5, 28, -60.5)
      .stroke({ width: 2.4, color: shade(hair, 0.1), cap: 'round' });
    const hairG = new Graphics();
    hairG
      .moveTo(30, -63)
      .bezierCurveTo(28, -92, -32, -96, -33, -52)
      .bezierCurveTo(-33, -38, -27, -28, -17, -25)
      .bezierCurveTo(-13, -32, -12, -38, -11, -44)
      .bezierCurveTo(-4, -50, 2, -56, 5, -64)
      .bezierCurveTo(14, -64, 23, -67, 30, -63)
      .fill(hair)
      .moveTo(-22, -70)
      .bezierCurveTo(-10, -84, 8, -85, 19, -76)
      .stroke({ width: 2.6, color: shade(hair, -0.14), alpha: 0.7, cap: 'round' });
    hairG.ellipse(-4, -44, 4.6, 7.5).fill(dark); // ear
    if (look.hat === 'beanie') {
      const c = look.hatColor ?? 0x5f7d78;
      hairG
        .moveTo(32, -64)
        .bezierCurveTo(30, -104, -36, -104, -35, -58)
        .closePath()
        .fill(c)
        .poly([-37, -64, 33, -72, 34, -60, -36, -51])
        .fill(shade(c, 0.18));
    }
    this.eye.position.set(22, -49);
    this.eye.addChild(
      new Graphics().ellipse(1, 0, 3, 3.9).fill(0x2a1d18).circle(2, -1.4, 1.1).fill(0xffffff),
    );
    this.head.addChild(behind, face, this.eye, hairG);
    if (look.glasses)
      this.head.addChild(
        new Graphics()
          .ellipse(23, -49, 7, 7.6)
          .moveTo(16, -50)
          .lineTo(-3, -49)
          .stroke({ width: 1.8, color: 0x3b4048 }),
      );
  }

  /** What hangs from the near hand (origin at the grip). */
  private buildBag(): void {
    const { held } = this.look;
    if (held === 'briefcase')
      this.bag
        .roundRect(-7, 0, 14, 9, 4)
        .stroke({ width: 3.5, color: 0x3a2f2a })
        .roundRect(-31, 8, 62, 42, 5)
        .fill(0x5a4638)
        .rect(-31, 22, 62, 3)
        .fill(0x45352b)
        .roundRect(-4, 20, 8, 7, 2)
        .fill(0xc9a657);
    else if (held === 'tote')
      this.bag
        .moveTo(-13, 24)
        .quadraticCurveTo(0, -22, 13, 24)
        .stroke({ width: 3.5, color: 0xd8cdb6 })
        .poly([-21, 22, 21, 22, 25, 70, -25, 70])
        .fill(0xe9e0cc)
        .circle(0, 46, 9)
        .fill(0x7d9a6a);
  }

  wave(): void {
    if (this.waveT < 0 && this.umbrella < 0.3) this.waveT = 0;
  }

  /** `movedPx`: ground covered this frame (screen px at this scale). `near`: 0..1, by Miwa. */
  update(movedPx: number, near: number, raining: boolean, bubbleScale: number, dt: number): void {
    const { look } = this;
    this.time += dt;
    this.cycle += Math.abs(movedPx) / look.size / this.stride;
    const p = this.cycle;
    const hip = STAND_HIP - 0.3 - BOB_PX * (0.5 + 0.5 * Math.cos(4 * Math.PI * p));
    // Never higher than a planted foot can reach.
    const reach = (phase: number, hx: number) => {
      footAt(phase, this.stride, SWING_LIFT_PX, this.foot, REACH_AHEAD, FOOT);
      if (!this.foot.planted) return Infinity;
      const dx = hx + this.foot.x - hx;
      const span = (LEG - 0.5) * STRETCH;
      return FOOT.ankleHeight + this.foot.lift + Math.sqrt(span * span - dx * dx);
    };
    const hipH = Math.min(hip, reach(p, HIP_SPREAD), reach(p + 0.5, -HIP_SPREAD));
    this.leg(this.nearLeg, this.nearShoe, HIP_SPREAD, -hipH, p, this.foot);
    this.leg(this.farLeg, this.farShoe, -HIP_SPREAD, -hipH, p + 0.5, this.foot);
    this.body.y = -hipH;

    const swing = Math.cos(p * Math.PI * 2);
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
    if (look.held === 'cane') this.poseCane(hipH);
    else {
      const wx = NEAR_SHOULDER.x + Math.cos(na) * UPPER_ARM + Math.cos(na - 0.1) * (FOREARM + 11);
      const wy = NEAR_SHOULDER.y + Math.sin(na) * UPPER_ARM + Math.sin(na - 0.1) * (FOREARM + 11);
      this.bag.position.set(wx, wy);
      this.bag.rotation = -this.body.rotation + 0.05 * Math.sin(p * Math.PI * 2 - 0.6);
    }

    // Far arm: swings, waves at Miwa, or holds the umbrella up.
    this.umbrella = damp(this.umbrella, raining ? 1 : 0, 4, dt);
    const u = smoothstep(clamp01(this.umbrella * 1.04 - 0.02));
    const fa = Math.PI / 2 - ARM_SWING * swing * (swing < 0 ? 0.38 : 1) + 0.05;
    const fe = 0.22 + 0.35 * Math.max(0, swing);
    let hx = FAR_SHOULDER.x + Math.cos(fa) * UPPER_ARM + Math.cos(fa - fe) * FOREARM;
    let hy = FAR_SHOULDER.y + Math.sin(fa) * UPPER_ARM + Math.sin(fa - fe) * FOREARM;
    if (this.waveT >= 0) {
      this.waveT += dt;
      const k =
        smoothstep(clamp01(this.waveT / 0.35)) * smoothstep(clamp01((WAVE_S - this.waveT) / 0.35));
      hx = lerp(hx, 90 + 9 * Math.sin(this.waveT * 12), k);
      hy = lerp(hy, -172, k);
      if (this.waveT >= WAVE_S) this.waveT = -1;
    }
    hx = lerp(hx, GRIP.x, u);
    hy = lerp(hy, GRIP.y, u);
    this.farArm.set(
      FAR_SHOULDER.x,
      FAR_SHOULDER.y,
      solveTwoBone(FAR_SHOULDER.x, FAR_SHOULDER.y, hx, hy, UPPER_ARM, FOREARM, -1, this.ik),
    );
    this.canopy.clear();
    if (u > 0.02) drawUmbrella(this.canopy, hx + 7, hy - 6, { x: 8, y: -330 }, look.umbrella, u);
    this.bubble.root.y = -lerp(444, 542, u) * look.size; // (over the umbrella, if it's up)
    this.bubble.update(bubbleScale, dt);
  }

  private armFK(arm: Limb, at: { x: number; y: number }, upper: number, elbow: number): void {
    arm.upper.position.set(at.x, at.y);
    arm.upper.rotation = upper;
    arm.lower.position.set(at.x + Math.cos(upper) * UPPER_ARM, at.y + Math.sin(upper) * UPPER_ARM);
    arm.lower.rotation = upper - elbow;
  }

  /** The stick's foot moves like a foot: planted while the far leg is, then swung on. */
  private poseCane(hipH: number): void {
    footAt(this.cycle + 0.5, this.stride, 8, this.foot, 0.55, FOOT);
    const fx = 34 + this.foot.x;
    const fy = this.foot.planted ? 0 : -Math.min(12, this.foot.lift);
    // The hand rides above it, in reach.
    const hx = 30 + this.foot.x * 0.28;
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

  private leg(leg: Limb, shoe: Container, hx: number, hy: number, phase: number, f: FootPose) {
    footAt(phase, this.stride, SWING_LIFT_PX, f, REACH_AHEAD, FOOT);
    let x = hx + f.x;
    let y = -(FOOT.ankleHeight + f.lift);
    let pitch = f.pitch;
    if (!f.planted) {
      const q = (phase - Math.floor(phase) - STANCE) / (1 - STANCE);
      const k = smoothstep(q / 0.2) * (1 - smoothstep((q - 0.8) / 0.2)) * (this.stride / STRIDE_PX);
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
