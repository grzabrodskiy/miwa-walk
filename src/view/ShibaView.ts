import { Container, Graphics, Point, Text, type PointData } from 'pixi.js';
import { clamp, clamp01, lerp } from '@/core/math';
import { Spring } from '@/core/Spring';
import type { Shiba } from '@/sim/Shiba';
import type { BehaviorId, Feeling, SimEvent } from '@/sim/types';
import { PX_PER_M } from './projection';
import { PALETTE, UI_FONT, UI_FONT_SCALE } from './palette';

const C = PALETTE.shiba;
const STRIDE_PX = 110;

/** Half the leg track (px): how far left/right the legs sit when she faces the camera. */
const LEG_V = 16;
/** Torso width / length, for its silhouette when seen head-on. */
const BODY_WIDTH_RATIO = 0.4;
/** Head turned this much (rad) toward the camera in profile: a classic 3/4 illustration cheat. */
const HEAD_CHEAT = 0.3;
/** Emote bubble height above her feet: clears the ears even with her head thrown back. */
const EMOTE_Y = -218;
/** Ears sit this far either side of the skull's midline. */
const EAR_V = 13;

interface Leg {
  c: Container;
  lit: Graphics;
  shade: Graphics;
  u: number;
  v: number;
  front: boolean;
  pair: 0 | 1;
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
  lit?: Graphics;
  shade?: Graphics;
}

/** Hip joint (pose pivot): sitting tilts the body up around this point. */
const HIP = { x: -42, y: -56 } as const;
/** Body tilt (rad, nose up) and hip drop (px) at full sit; front paws stay on the ground. */
const SIT_TILT = 0.5;
const SIT_DROP = 42;
/** Body drop (px) at a full crouch (sit = -1), and leg length for folding the legs to match. */
const CROUCH_PX = 60;
const LEG_PX = 60;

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

const NEUTRAL: Pose = { sit: 0, body: 0, head: 0, ears: 0, frontLegs: 0, backLegs: 0, tail: 0 };

/** Target poses per behavior while active. Tells override ears/head for readability. */
const ACTIVE_POSES: Record<BehaviorId, Partial<Pose>> = {
  trot: {},
  lured: { head: -0.25, ears: 0.15 },
  pullAhead: { body: 0.1, head: 0.12, ears: 0.25, backLegs: 0.2 },
  sniff: { head: 0.6, body: 0.08, ears: 0.1 },
  // The full stop: a sit-down strike. Chin up, ears back, not moving.
  plant: { sit: 1, head: 0.3, ears: -0.6, tail: 0.25 },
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
};

const TELL_POSES: Record<BehaviorId, Partial<Pose>> = {
  trot: {},
  lured: {},
  pullAhead: { ears: 0.35, body: 0.05 },
  sniff: { head: 0.25, ears: 0.15 },
  plant: { ears: -0.45, sit: 0.18, head: 0.08 },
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
};

/** Length of the post-rain shake-off (s). */
const SHAKE_S = 0.8;

/** Pause between the owner speaking and Miwa's answer (s). */
const ANSWER_DELAY_S = 0.35;

/** What she says when she ignores a distraction (rotates so it rarely repeats). */
const IGNORE_LINES = ['ignore', 'whatever', 'no care', 'meh', 'nope'] as const;

/** Reaction bubbles: every distraction gets a readable feeling (glyph + colour + body beat). */
const REACTIONS: Record<Exclude<Feeling, 'ignore'>, { glyph: string; color: number }> = {
  love: { glyph: '♡', color: 0xe9a3c3 },
  curious: { glyph: '?', color: 0x8fc6a8 },
  excited: { glyph: '!!', color: 0x7fb2e5 },
  wary: { glyph: 'grr', color: 0xd9a55a },
  startled: { glyph: '?!', color: 0xe0a24a },
  wet: { glyph: 'brr!', color: 0x8fb3d9 },
  nope: { glyph: 'nope', color: 0xe08a3d },
};

/** Accessibility "assist tells": a glyph per intent, so tells never rely on animation alone. */
const TELL_GLYPHS: Partial<Record<BehaviorId, { glyph: string; color: number }>> = {
  pullAhead: { glyph: '!', color: 0xf2b544 },
  sniff: { glyph: '?', color: 0x8fc6a8 },
  plant: { glyph: '…', color: 0xe0533d },
  pullBack: { glyph: '!?', color: 0xe08a3d },
  chase: { glyph: '!!', color: 0x7fb2e5 },
  shopPull: { glyph: '♡!', color: 0xf2a65a },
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
  private readonly bib = new Graphics();
  /** Neck pivot: nods; holds the 2.5D head parts. */
  private readonly head = new Container({ sortableChildren: true });
  private readonly headParts: HeadPart[] = [];
  private mouth!: HeadPart;
  private noseG!: Container;
  private ignoreCount = 0;
  private wetness = 0;
  private yawOverride: number | null = null;
  private depthWalk = 0;
  private shakeT = 0;
  private pendingAnswer: { glyph: string; color: number; seconds: number; delay: number } | null =
    null;
  private sniffTarget: PointData | null = null;
  private readonly tmp = new Point();
  private readonly ears: HeadPart[] = [];
  private readonly tail = new Container();
  private readonly legs: Leg[] = [];
  private readonly collar = new Container();
  private readonly emote = new Container();
  private readonly emoteText: Text;
  private readonly emoteBubble = new Graphics();

  private gait = 0;
  private time = 0;
  private readonly springs = {
    sit: new Spring(0, 70, 13),
    body: new Spring(0, 120, 14),
    head: new Spring(0, 140, 12),
    ears: new Spring(0, 260, 10),
    frontLegs: new Spring(0, 160, 16),
    backLegs: new Spring(0, 160, 16),
    tail: new Spring(0, 120, 8),
    /** Body yaw: 0 = facing right, π = facing left; always turns toward the camera. */
    yaw: new Spring(0, 120, 21),
    /** Head yaw leads the body (she looks where she's going first). */
    headYaw: new Spring(0, 320, 34),
    emote: new Spring(0, 300, 18),
    /** Jaw opening for the scream (0..1). */
    mouth: new Spring(0, 260, 20),
  };
  private emoteTimer = 0;
  private emoteKey = '';
  private readonly scratch = new Point();

  constructor() {
    this.shadow.ellipse(0, 0, 72, 11).fill({ color: 0x000000, alpha: 0.18 });

    // Legs: [u (along body), front, gait pair, v (depth: + = camera side when facing right)].
    const legSpecs: [number, boolean, 0 | 1, number][] = [
      [46, true, 1, LEG_V],
      [-38, false, 0, LEG_V],
      [36, true, 0, -LEG_V],
      [-48, false, 1, -LEG_V],
    ];
    for (const [u, front, pair, v] of legSpecs) {
      const c = new Container({ x: u, y: -54 });
      const drawLeg = (fur: number, sock: number) =>
        new Graphics()
          .roundRect(-8, -6, 16, 60, 8)
          .fill(fur)
          .roundRect(-8, 30, 16, 24, 8)
          .fill(sock);
      const lit = drawLeg(C.fur, C.cream);
      const shade = drawLeg(C.furShade, 0xe6d3b6);
      c.addChild(shade, lit);
      this.pose.addChild(c);
      this.legs.push({ c, lit, shade, u, v, front, pair });
    }

    this.tail.position.set(-60, -92);
    this.tail.addChild(
      new Graphics()
        .arc(6, -20, 20, Math.PI * 0.35, Math.PI * 2.05)
        .stroke({ width: 18, color: C.fur, cap: 'round' })
        .arc(6, -20, 20, Math.PI * 1.1, Math.PI * 1.75)
        .stroke({ width: 7, color: C.cream, cap: 'round' }),
    );

    // Torso: an ellipsoid, so it narrows to its real width (not to zero) when seen head-on.
    this.bodyG.ellipse(0, -74, 72, 32).fill(C.fur).ellipse(6, -54, 54, 14).fill(C.cream);
    this.bib.ellipse(0, 0, 22, 26).fill(C.cream);
    this.bib.y = -70;

    this.collar.position.set(48, -96);
    this.collar.addChild(
      new Graphics().roundRect(-7, -18, 14, 36, 7).fill(C.collar).circle(4, 20, 6).fill(C.tag),
    );

    this.head.position.set(46, -92);
    this.buildHead();

    this.pose.addChild(this.tail, this.bodyG, this.bib, this.collar, this.head);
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

  /** Walking toward/away from the camera at this speed (m/s): legs go, no x travel. */
  setDepthWalk(speed: number): void {
    this.depthWalk = speed;
  }

  /** 0..1: how much rain is falling on her (0 under an awning). Drives the shiver. */
  setWetness(w: number): void {
    this.wetness = w;
  }

  update(shiba: Shiba, movedPx: number, frameDt: number): void {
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
    if (shiba.screaming) {
      // The scream: chest up, head thrown back, ears pinned, jaw wide.
      target.head = -0.6;
      target.ears = -0.75;
      target.body = -0.06;
      target.sit = 0;
    }
    const happy = !shiba.misbehaving && shiba.mood > 0.5;
    const eager =
      shiba.behavior === 'lured' || shiba.behavior === 'greet' || shiba.behavior === 'shopPull';
    const wag = happy || eager ? Math.sin(this.time * (eager ? 22 : 12)) * 0.18 : 0;

    const s = this.springs;
    // Turning: yaw toward the target side, always swinging the face past the camera.
    // Scripted turns (doorways) override the facing: +π/2 faces the camera, −π/2 faces away.
    const yawTarget = this.yawOverride ?? (shiba.facing > 0 ? 0 : Math.PI);
    const yaw = s.yaw.update(yawTarget, dt);
    const headYaw = s.headYaw.update(yawTarget, dt);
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
    const shake =
      this.shakeT > 0
        ? Math.sin(this.time * 46) * 0.09 * Math.sin((this.shakeT / SHAKE_S) * Math.PI)
        : 0;
    const shiver = Math.sin(this.time * 61) * 0.012 * this.wetness;
    this.pose.rotation = (s.body.update(target.body, dt) + tilt + shake + shiver) * cy;
    this.pose.pivot.x = HIP.x * cy;
    this.pose.x = HIP.x * cy;
    const open = clamp01(s.mouth.update(shiba.screaming ? 1 : 0, dt));
    const nod =
      s.head.update(this.sniffPitch(cy) ?? target.head, dt) +
      (this.sniffTarget ? Math.sin(this.time * 19) * 0.045 : 0) + // snuffling
      Math.sin(this.gait * 2) * 0.03 * speed +
      Math.sin(this.time * 52) * 0.035 * open; // a full-body yell trembles
    const ear = s.ears.update(target.ears, dt) + shake * 2.5;
    this.tail.rotation = (s.tail.update(target.tail, dt) + wag) * cy;

    // ---- 2.5D projection of every part: screen x = u·cos − v·sin, depth = u·sin + v·cos.
    this.bodyG.scale.x = flipSign * Math.hypot(cy, BODY_WIDTH_RATIO * sy);
    this.bodyG.zIndex = 0;
    this.bib.x = 48 * cy;
    this.bib.scale.x = flipSign * lerp(1, 1.15, sy);
    // Chest fur hangs over the tops of the front legs from every angle.
    this.bib.zIndex = 48 * sy + LEG_V * Math.abs(cy) + 1;
    this.tail.x = -60 * cy;
    this.tail.scale.x = flipSign * Math.max(Math.abs(cy), 0.55);
    this.tail.zIndex = -60 * sy - 6;
    this.collar.x = 48 * cy;
    this.collar.rotation = -0.35 * cy;
    this.collar.scale.x = flipSign * Math.max(Math.abs(cy), 0.35);
    this.head.x = 46 * cy;
    this.head.rotation = nod * cy;
    this.head.zIndex = 46 * sy + 20;
    this.collar.zIndex = this.head.zIndex - 0.5;
    this.shadow.scale.x = Math.hypot(cy, 0.45 * sy);
    this.poseHead(headYaw, ear);
    this.mouth.g.scale.y = open;
    this.mouth.g.visible &&= open > 0.04;

    // Signed by facing so walking backward cycles the legs backward.
    if (!skidding) this.gait += ((movedPx * shiba.facing) / STRIDE_PX) * Math.PI * 2;
    this.gait += ((this.depthWalk * PX_PER_M * dt) / STRIDE_PX) * Math.PI * 2; // into/out of a doorway
    const swing = Math.sin(this.gait) * 0.55 * speed;
    const front = s.frontLegs.update(target.frontLegs, dt);
    const back = s.backLegs.update(target.backLegs, dt);
    // Sitting: front legs counter-rotate to stay vertical; hind legs fold flat along the ground.
    const frontSit = -tilt;
    const backSit = (-Math.PI / 2 - tilt) * sit;
    for (const leg of this.legs) {
      const phi =
        (leg.front ? front + frontSit : back + backSit) + (leg.pair === 0 ? swing : -swing);
      // A leg swings in the body's plane: foreshorten that swing by the yaw.
      leg.c.rotation = Math.atan2(cy * Math.sin(phi), Math.cos(phi));
      leg.c.scale.y = Math.hypot(cy * Math.sin(phi), Math.cos(phi)) * (1 - crouchPx / LEG_PX);
      leg.c.x = leg.u * cy - leg.v * sy;
      const z = leg.u * sy + leg.v * cy;
      leg.c.zIndex = z;
      // Lit on the camera side, shaded on the far side.
      leg.lit.visible = z > 0;
      leg.shade.visible = !leg.lit.visible;
    }
    this.pose.y = HIP.y + SIT_DROP * sit + crouchPx - Math.abs(Math.cos(this.gait)) * 4 * speed;
    this.pose.scale.y = 1 + Math.sin(this.time * 3.2) * 0.012;

    this.emoteTimer = Math.max(0, this.emoteTimer - dt);
    const pa = this.pendingAnswer;
    if (pa && (pa.delay -= dt) <= 0) {
      this.showEmote(pa.glyph, pa.color, pa.seconds);
      this.pendingAnswer = null;
    }
    const tell = shiba.phase === 'tell' ? TELL_GLYPHS[shiba.behavior] : undefined;
    if (tell) this.showEmote(tell.glyph, tell.color, 0.1);
    this.emote.scale.set(Math.max(0, s.emote.update(this.emoteTimer > 0 ? 1 : 0, dt)));
    this.emote.y = EMOTE_Y + Math.sin(this.time * 6) * 3;
  }

  onEvent(e: SimEvent): void {
    switch (e.type) {
      // The owner speaks first (her bubble); Miwa's answer follows a beat later.
      case 'call':
        this.answer(e.success ? '♪' : '…', e.success ? 0x8fc6a8 : 0xc9c1b6, 1.0);
        break;
      case 'praise':
        this.answer('♥', PALETTE.ui.bond, 1.2);
        break;
      case 'scream':
        this.showEmote('AAAA!', 0xe0533d, e.duration);
        this.springs.ears.impulse(-5);
        this.springs.head.impulse(-3);
        break;
      case 'shakeOff':
        this.shakeT = SHAKE_S;
        this.showEmote('~', 0x8fb3d9, 0.9);
        break;
      case 'shopExit':
        if (e.gift === 'biscuit') this.showEmote('♥', PALETTE.ui.treat, 1.2);
        break;
      case 'treat':
        this.answer('♥', PALETTE.ui.treat, 1.2);
        this.springs.ears.impulse(4);
        break;
      case 'tug':
        if (e.effective) this.springs.body.impulse(-1.5);
        break;
      case 'behaviorEnd':
        if (e.reason === 'tugged') this.showEmote('#', 0xe0533d, 0.9);
        break;
      case 'reaction':
        this.react(e.feeling);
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

  /** Aim her nose at this global point (null = stop). */
  sniffAt(p: PointData | null): void {
    this.sniffTarget = p;
  }

  /** Head pitch that points her nose at the sniff target (profile only), or null. */
  private sniffPitch(cy: number): number | null {
    if (!this.sniffTarget || Math.abs(cy) < 0.5) return null;
    const p = this.head.parent!.toLocal(this.sniffTarget, undefined, this.tmp);
    const sign = Math.sign(cy);
    const dx = (p.x - this.head.x) * sign;
    const dy = p.y - this.head.y;
    const nx = this.noseG.x * sign;
    const ny = this.noseG.y;
    return clamp(Math.atan2(dy, dx) - Math.atan2(ny, nx), -0.7, 0.8);
  }

  isSkidding(shiba: Shiba): boolean {
    return shiba.phase === 'active' && (shiba.behavior === 'plant' || shiba.behavior === 'sniff');
  }

  /** Where dust comes from while skidding (local x, facing right): her bottom when sitting, paws otherwise. */
  skidPoints(shiba: Shiba): readonly number[] {
    return shiba.behavior === 'plant' ? SIT_SKID : PAW_SKID;
  }

  /** Leash attach point, in `space` coordinates. */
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
      const lit = new Graphics()
        .poly([-11, 0, 11, 0, 1, -28])
        .fill(C.fur)
        .poly([-5, -2, 6, -2, 1, -18])
        .fill(C.cream);
      const shade = new Graphics()
        .poly([-11, 0, 11, 0, 1, -28])
        .fill(C.furShade)
        .poly([-5, -2, 6, -2, 1, -18])
        .fill(0xe6d3b6);
      g.addChild(shade, lit);
      const p = part(g, 19, v, -42, 0, 0, 0);
      p.lit = lit;
      p.shade = shade;
      this.ears.push(p);
    }
    // Skull: a sphere keeps its width from any angle.
    part(new Graphics().circle(0, 0, 31).fill(C.fur), 20, 0, -20, 0, 0, 0);
    for (const side of [1, -1]) {
      part(
        new Graphics().ellipse(0, 0, 16, 12).fill(C.cream),
        22,
        14 * side,
        -6,
        0.3,
        0.95 * side,
        1,
      ); // cheek (urajiro)
      part(
        new Graphics().ellipse(0, 0, 5, 3).fill(C.cream),
        31,
        12 * side,
        -36,
        0.55,
        0.83 * side,
        3,
      ); // brow
      part(
        new Graphics().circle(0, 0, 4.2).fill(C.nose).circle(1.5, -1.5, 1.4).fill(0xffffff),
        33,
        12 * side,
        -27,
        0.55,
        0.83 * side,
        3,
      ); // eye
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
    part(new Graphics().ellipse(0, 0, 22, 14).fill(C.cream), 42, 0, -6, 1, 0, 2, 13 / 22);
    part(
      new Graphics()
        .moveTo(-6, -2)
        .quadraticCurveTo(0, 2, 6, -2)
        .stroke({ width: 2, color: C.nose, cap: 'round' }),
      50,
      0,
      4,
      1,
      0,
      4,
      0.45,
    );
    this.noseG = part(new Graphics().ellipse(0, 0, 6.5, 5).fill(C.nose), 61, 0, -13, 1, 0, 5, 1).g;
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
        const facing = p.nu * sn + p.nv * c;
        p.g.visible = facing > 0.12;
        const across =
          p.stretch > 0 ? Math.hypot(c, p.stretch * sn) : clamp01(Math.max(0.35, facing));
        p.g.scale.x = flip * across;
        p.g.zIndex = p.z;
      } else if (p.lit) {
        // Ears: in front of the skull on the camera side, behind it otherwise.
        p.g.zIndex = depth > 4 ? 0.5 : -1;
        p.lit.visible = depth > 0;
        p.shade!.visible = !p.lit.visible;
        p.g.rotation = (ear + (p.v > 0 ? -0.15 : 0.15) * sn) * flip;
      } else {
        p.g.zIndex = 0; // skull
      }
    }
  }

  private showEmote(glyph: string, color: number, seconds: number): void {
    const key = `${glyph}:${color}`;
    if (this.emoteKey !== key) {
      this.emoteKey = key;
      this.emoteText.text = glyph;
      const w = Math.max(56, this.emoteText.width + 28);
      this.emoteBubble
        .clear()
        .roundRect(-w / 2, -30, w, 60, 26)
        .fill(PALETTE.ui.panel)
        .poly([-10, 28, 10, 28, -6, 44])
        .fill(PALETTE.ui.panel)
        .roundRect(-w / 2, -30, w, 60, 26)
        .stroke({ width: 3, color, alpha: 0.9 });
      if (this.emoteTimer <= 0) this.springs.emote.impulse(8);
    }
    this.emoteText.style.fill = color;
    this.emoteTimer = Math.max(this.emoteTimer, seconds);
  }
}

const SIT_SKID = [HIP.x - 6, 40] as const; // seat and front paws
const PAW_SKID = [-40, 40] as const;
