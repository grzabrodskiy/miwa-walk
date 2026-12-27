import { Container, Graphics, type Point as Pixel } from 'pixi.js';
import { clamp, clamp01, damp, lerp, smoothstep } from '@/core/math';
import { Spring } from '@/core/Spring';
import { HEAD_Y, type Reach } from '../OwnerFacing';
import type { StandingPerson } from './cast';
import { drawGlove, drawWallet, GLOVE_TIP, WALLET_TIP } from '../finds/findArt';
import { drawTreat } from '../treatArt';
import { headRoom } from './face';
import { drawUmbrella } from './props';
import { SpeechBubble } from './SpeechBubble';
import { StandingFigure } from './StandingFigure';
import {
  type ArmShape,
  CARRY,
  drawCamera,
  drawParrot,
  drawWare,
  GLOVE_ARMS,
  IDLE,
  UMBRELLA_ARM,
} from './wares';

/** Saying hello: hand up, a few sweeps, down again (s). */
const GREET_S = 2;
const GREET_RISE_S = 0.35;
/** The photographer's shutter, this far into it (s), and how long the flash fades. */
const SNAP_AT_S = 0.75;
const FLASH_S = 0.35;
/** How far off (m) they turn their heads to watch her, and light up as she passes. */
const WATCH_M = 3.6;
const DELIGHT_M = 2.2;
/** With the glove back: held up to look at for this long (s), then down by their side. */
const ADMIRE_S = 2.6;
/** Taking a paw: how far an arm reaches (figure px), how long that takes (s), and the lowest they'll go. */
const PAW_REACH = 122;
const PAW_REACH_S = 0.7;
const MAX_CROUCH = 108;
/** The biscuit in their hand (figure px): as big as it looks flying to Miwa. */
const BISCUIT_SIZE = 1.75;

/**
 * Somebody standing outside a shop, facing the street: they get on with what they're
 * doing, follow Miwa with their eyes as she comes by, light up and greet her their own
 * way (a wave, a tipped hat, a bow, a photograph).
 */
export class StandingView {
  readonly root = new Container();
  readonly bubble = new SpeechBubble();
  private readonly body = new Container();
  private readonly figure: StandingFigure;
  private readonly back = new Graphics();
  private readonly wareBack = new Graphics();
  private readonly ware = new Graphics();
  private readonly hands = new Graphics();
  private time: number;
  private look = 0;
  private glance = 0;
  private glanceLeft = 0;
  private blinkClock = 1;
  private greetT = -1;
  private stale = 1;
  private hops = 0;
  private joy = 0;
  private umbrella = 0;
  /** Top of their hat or hair, then of their open umbrella (figure px, up from the ground). */
  private readonly crown: number;
  private readonly canopy: number;
  private readonly brim: number;
  /** How much further out a wave goes, to show past big hair or a child's big head (px). */
  private readonly clear: number;
  /** Miwa's coming with their glove: a hand held out for it (0..1). */
  private asking = 0;
  private wanted = false;
  /** Their glove, once they have it back: dangling from that hand by its fingertips. */
  private glove: { g: Graphics; t: number; dir: 1 | -1; size: number } | null = null;
  /** Miwa's giving them her paw: where it is (global), and how far they've got (0..1). */
  private pawAt: Pixel | null = null;
  private pawK = 0;
  private crouch = 0;
  private pawArm: Arm | null = null;
  /** A biscuit for Miwa, in that hand till it's tossed to her. */
  private biscuit: Graphics | null = null;
  private readonly dangle = new Spring(0, 60, 5);
  private readonly hop = new Spring(0, 320, 15);
  private readonly start = new Spring(0, 160, 13);
  private readonly flutter = new Spring(0, 60, 9);

  constructor(
    readonly person: StandingPerson,
    /** (Everyone's clock starts somewhere else, so nobody moves in step.) */
    seed: number,
  ) {
    const { look } = person;
    this.time = person.x * 1.7 + (seed % 7);
    this.figure = new StandingFigure(look);
    const sx = look.size * (look.wide ?? 1);
    const sy = look.size * (look.tall ?? 1);
    const spread = 46 * look.build + 12 * (look.belly ?? 0);
    const shadow = new Graphics()
      .ellipse(0, 1, spread * sx, 8 * sx)
      .fill({ color: 0x000000, alpha: 0.17 });
    this.body.scale.set(sx, sy);
    // (All in the figure, so what they hold, and the arm painted over it, go wherever it goes.)
    const fig = this.figure.root;
    fig.addChildAt(this.back, 0);
    fig.addChildAt(this.wareBack, 1);
    fig.addChild(this.ware, this.hands);
    this.body.addChild(fig);
    this.root.addChild(shadow, this.body, this.bubble.root);
    const chin = -HEAD_Y - 31 - (look.stoop ?? 0);
    this.crown = chin + ((31 + headRoom(look)) * (look.head ?? 1.1)) / (look.tall ?? 1);
    this.brim = -(chin + (58 * (look.head ?? 1.1)) / (look.tall ?? 1)) + 8;
    const mane = { afro: 26, pigtails: 26, tufts: 8, wavy: 8 } as Record<string, number>;
    this.clear = (mane[look.hairStyle] ?? 0) + 30 * Math.max(0, (look.head ?? 1.1) - 1.2);
    // (Paper parasols are for sun and rain alike.)
    this.canopy = look.held === 'parasol' ? this.crown + 60 : Math.max(522, this.crown + 50);
  }

  private get child(): boolean {
    return this.person.role === 'girl' || this.person.role === 'boy';
  }

  /** Greet her, their own way. */
  wave(): void {
    if (
      this.glove ||
      this.greetT >= 0 ||
      (this.umbrella > 0.3 && this.person.look.greet === 'snap')
    )
      return;
    this.greetT = 0;
    this.hops = 0;
  }

  /** What they say goes at least this high (px): over the head of whoever's stopped by them. */
  talkOver = 0;

  /** Not pleased with her: a frown, and a fist in the air instead of a wave. */
  cross = false;

  /** Hold a hand out: that's their glove she's got. */
  askFor(wanted: boolean): void {
    this.wanted = wanted;
  }

  /** Down they go, a hand out, and take the paw (null: let go, and up again). */
  takePaw(at: Pixel | null): void {
    this.pawAt = at;
    // (Whatever they were waving, that can wait.)
    if (at && this.greetT >= 0) this.greetT = Math.max(this.greetT, GREET_S - GREET_RISE_S);
  }

  /**
   * How to get a hand under that paw: the arm (as if standing), and how far down they
   * have to go for it to reach.
   */
  private reachPaw(shoulder: Point, dt: number): void {
    this.pawK = clamp(this.pawK + (this.pawAt ? dt : -dt) / PAW_REACH_S, 0, 1);
    if (this.pawK === 0) {
      this.pawK = this.crouch = 0;
      this.pawArm = null;
      return;
    }
    if (!this.pawAt) return; // (letting go: the arm swings back from where it was)
    const { side } = this.person;
    const p = this.body.toLocal(this.pawAt);
    const aim = { x: 0.94, y: 0.34 }; // (palm up, under it)
    const x = clamp(side * p.x - aim.x * 11, shoulder.x - 6, shoulder.x + 96);
    const y = p.y + 7 - aim.y * 11;
    const out = x - shoulder.x;
    const down = Math.sqrt(PAW_REACH * PAW_REACH - out * out);
    this.crouch = clamp(y - shoulder.y - down, 0, MAX_CROUCH);
    const wrist = { x, y: y - this.crouch };
    // The elbow: a little out from the straight line, and back.
    const mid = { x: lerp(shoulder.x, x, 0.5), y: lerp(shoulder.y, wrist.y, 0.53) };
    this.pawArm = {
      elbow: { x: mid.x + 9, y: mid.y + 6 },
      wrist,
      aim: Math.atan2(aim.y, aim.x),
    };
  }

  /** Something in their fingers: the hand goes over it. */
  private underHands(g: Graphics): void {
    const { root } = this.figure;
    root.addChildAt(g, root.getChildIndex(this.hands));
  }

  /** They've brought her a biscuit. */
  bringBiscuit(): void {
    this.bring(drawTreat(new Graphics()), BISCUIT_SIZE);
  }

  /** Something in their hand, for you. */
  bring(g: Graphics, size: number): void {
    this.biscuit?.destroy();
    this.biscuit = g;
    g.scale.set(size);
    this.underHands(g);
  }

  /** …and there it goes: where from (global), or null if they haven't one. */
  tossBiscuit(out: Pixel): Pixel | null {
    if (!this.biscuit) return null;
    this.biscuit.toGlobal({ x: 0, y: 0 }, out);
    this.biscuit.destroy();
    this.biscuit = null;
    this.wanted = false;
    if (this.child) this.hop.impulse(330);
    return out;
  }

  /**
   * They have hold of it, by the fingertips: `size` is how big it was in Miwa's mouth
   * (global scale) and `dir` which way it pointed, so nothing changes as it's passed over.
   */
  takeGlove(size: number, dir: 1 | -1, kind: 'glove' | 'wallet' = 'glove'): void {
    if (this.glove) return;
    const g = kind === 'wallet' ? drawWallet(new Graphics()) : drawGlove(new Graphics());
    g.pivot.x = kind === 'wallet' ? WALLET_TIP : GLOVE_TIP;
    this.underHands(g);
    this.glove = { g, t: 0, dir, size };
    this.greetT = -1;
    this.dangle.value = 0;
    this.dangle.velocity = 0;
    if (this.child) this.hop.impulse(330);
  }

  /** The hand they wave with (global). */
  handGlobal(out: Pixel): Pixel {
    const { x, y } = this.figure.palm(this.person.side);
    return this.figure.root.toGlobal({ x, y }, out);
  }

  /** A fright (the shiba scream): shoulders up, feathers everywhere; children jump for joy. */
  startle(): void {
    this.start.impulse(9);
    this.hop.impulse(this.child ? 420 : 130);
    this.flutter.impulse(12);
  }

  /** `toMiwa`: metres from here to her (+ = to the right), or null when she's out of sight. */
  update(toMiwa: number | null, raining: boolean, bubbleScale: number, dt: number): void {
    this.time += dt;
    const t = this.time;
    const { look, side } = this.person;
    // Eyes: on Miwa when she's near, else a slow glance up or down the street.
    this.glanceLeft -= dt;
    if (this.glanceLeft <= 0) {
      this.glanceLeft = 2 + 2.5 * fract(Math.sin(t * 12.9898) * 43758.5);
      this.glance = 0.5 * (fract(Math.sin(t * 78.233) * 9631.7) - 0.5);
    }
    const near = toMiwa !== null && Math.abs(toMiwa) < WATCH_M;
    const want = near ? clamp(toMiwa / 1.6, -1, 1) * 0.36 : this.glance;
    this.look = damp(this.look, want, near ? 6 : 2.5, dt);
    const delighted = toMiwa !== null && Math.abs(toMiwa) < DELIGHT_M;
    this.joy = damp(this.joy, delighted ? 1 : 0, delighted ? 5 : 1.6, dt);
    this.blinkClock -= dt;
    if (this.blinkClock < -0.12) this.blinkClock = 2 + 3 * fract(Math.sin(t * 39.425) * 24634.6);

    const parasol = look.held === 'parasol';
    this.umbrella = damp(this.umbrella, raining && !parasol ? 1 : 0, 4, dt);
    const u = smoothstep(clamp01(this.umbrella * 1.04 - 0.02));

    // Saying hello.
    let up = 0;
    if (this.greetT >= 0) {
      this.greetT += dt;
      up =
        smoothstep(clamp01(this.greetT / GREET_RISE_S)) *
        smoothstep(clamp01((GREET_S - this.greetT) / GREET_RISE_S));
      if (this.child && this.greetT > 0.3 + this.hops * 0.42 && this.hops < 3) {
        this.hops++;
        this.hop.impulse(330); // (jumping up and down)
      }
    }
    const bow = look.greet === 'bow' ? up : 0;
    const snap = look.greet === 'snap' ? up : 0;
    const wave = look.greet ? 0 : up;
    const flash = snap > 0 ? clamp01(1 - (this.greetT - SNAP_AT_S) / FLASH_S) : 0;
    const flashing = this.greetT > SNAP_AT_S ? flash : 0;
    if (this.greetT >= GREET_S) this.greetT = -1;

    // The hand with something in it: a stick, their wares, a balloon; an umbrella in the rain.
    const { held } = look;
    const os = -side as -1 | 1;
    const carry = held ? CARRY[held] : null;
    const breathe = Math.sin(t * 1.7);
    const shrug = clamp01(this.start.update(0, dt));
    const w = Math.min(1.25, look.build) + 0.12 * (look.belly ?? 0);
    const face = HEAD_Y + 8 + (look.stoop ?? 0);
    /** One arm's shape for their build (things held at both ends don't stretch). */
    const shape = (a: ArmShape, wide = w): Arm => {
      const lift = held === 'camera' && a !== UMBRELLA_ARM ? snap * (face + 268) : 0;
      const wrist = { x: a.wrist[0] * wide, y: a.wrist[1] + breathe * 0.8 + lift };
      const elbow = a.elbow
        ? {
            x: a.elbow[0] * Math.max(1, w * 0.96),
            y: a.elbow[1] + breathe * 0.5 + lift * 0.72,
          }
        : { x: lerp(shoulder.x, wrist.x, 0.5) + 6, y: lerp(shoulder.y, wrist.y, 0.52) };
      const [ax, ay] = a.aim ?? [0, 1];
      return { elbow, wrist, aim: Math.atan2(ay, ax) };
    };
    const shoulder = { x: 28.5 * look.build, y: -315 };
    const wide = carry?.other ? 1 : w;
    const hang: ArmShape = {
      wrist: [36 * look.build + 4 + 7 * (look.belly ?? 0) + 8 * shrug, -183 - 22 * shrug],
      pose: 'relaxed',
    };
    const down = shape(hang, 1);
    const shelter = shape(UMBRELLA_ARM);
    const tip = look.greet === 'tip' ? up : 0;
    const raise = Math.max(look.greet ? 0 : up, tip);
    // (Something that takes two hands, with one of them wanted elsewhere: the other takes it.)
    const alone = carry?.alone
      ? Math.max(raise, smoothstep(this.pawK), smoothstep(clamp01(this.asking)), this.glove ? 1 : 0)
      : 0;
    let holding = carry ? shape(carry, wide) : down;
    if (carry?.alone) holding = swing(shoulder, holding, shape(carry.alone, wide), alone);
    holding = swing(shoulder, holding, shelter, u);

    // The other: helping with it, on a hip, or by their side, till there's a dog to wave at.
    const spare = carry?.other ?? (look.idle && look.idle !== 'hang' ? IDLE[look.idle] : null);
    let rest = down;
    if (spare) {
      rest = shape(spare, carry?.other ? 1 : w);
      if (held === 'guitar') rest.wrist.y += Math.sin(t * (5 + 4 * this.joy)) * 8;
      // (Nothing to help with once it's been put by for the umbrella.)
      if (carry?.other) rest = swing(shoulder, rest, down, u);
    }
    const out = 12 * (w - 1) + this.clear;
    const sweep = Math.sin(this.greetT * 11);
    const hello: Arm =
      tip > 0
        ? {
            // By the brim, finger and thumb.
            elbow: { x: 74, y: this.brim + 40 - 14 * liftOff(this.greetT) },
            wrist: { x: 56, y: this.brim - 20 * liftOff(this.greetT) },
            aim: Math.atan2(-0.5, -0.86),
          }
        : this.cross
          ? {
              elbow: { x: 70, y: -304 },
              wrist: { x: 60 + 5 * sweep, y: -364 + 9 * Math.abs(sweep) },
              aim: -Math.PI / 2 - 0.1 + 0.1 * sweep,
            }
          : {
              elbow: { x: 76 + out * 0.8, y: -322 },
              wrist: { x: 80 + out + 13 * sweep, y: -384 + 4 * Math.abs(sweep) },
              aim: -Math.PI / 2 + 0.12 + 0.34 * sweep,
            };
    let free = swing(shoulder, rest, hello, raise);
    // A hand held out for the glove; with it back, up for a good look, then by their side.
    const { glove } = this;
    this.asking = damp(this.asking, this.wanted && !glove ? 1 : 0, 7, dt);
    const give = shape(GLOVE_ARMS.ask, 1);
    if (glove) {
      glove.t += dt;
      const lifted = smoothstep(clamp01((glove.t - 0.12) / 0.45));
      const lowered = smoothstep(clamp01((glove.t - ADMIRE_S) / 0.6));
      const show = swing(shoulder, give, shape(GLOVE_ARMS.show, w), lifted);
      free = swing(shoulder, show, shape(GLOVE_ARMS.keep, w), lowered);
    } else if (this.asking > 0.01) free = swing(shoulder, free, give, smoothstep(this.asking));

    // Miwa's paw: a hand under it, and down to her height.
    this.reachPaw(shoulder, dt);
    const taking = smoothstep(this.pawK);
    if (this.pawArm) free = swing(shoulder, free, this.pawArm, taking);
    const low = this.crouch * taking;

    const fig = this.figure;
    fig.hold[os] = u > 0.5 ? 'grip' : (((alone > 0.4 && carry?.alone) || carry)?.pose ?? 'relaxed');
    fig.hold[side] = spare && raise < 0.3 && u < 0.5 ? spare.pose : tip > 0.7 ? 'grip' : 'relaxed';
    if (glove || (this.cross && raise > 0.3)) fig.hold[side] = 'grip';
    if (taking > 0.3) fig.hold[side] = 'relaxed';
    fig.expression.joy =
      Math.max(this.joy * 0.9, up * 0.9, taking, glove && glove.t < 4 ? 1 : 0) *
      (snap > 0 ? 0.5 : 1);
    fig.expression.cross = this.cross ? 1 : 0;
    if (this.cross) fig.expression.joy = up * (0.55 + 0.45 * Math.sin(this.greetT * 9)); // (shouting)
    fig.expression.hatLift = tip * 20 * liftOff(this.greetT);
    const flap = clamp01(Math.abs(this.flutter.update(0, dt)) * 2);
    fig.expression.petHop = 16 * flap + 3 * Math.max(0, Math.sin(t * 2.2)) ** 6;
    const beat = look.headphones !== undefined ? 0.22 * Math.max(0, Math.sin(t * 5.6)) : 0;
    const nod = near ? 0.35 * (1 - Math.min(1, Math.abs(toMiwa) / WATCH_M)) : 0;
    // Idling, every other frame is plenty (they're the most detailed things on the street);
    // greeting, frightened or opening an umbrella, every one.
    this.stale += dt;
    const busy =
      (glove !== null && glove.t < 4.5) ||
      this.asking > 0.02 ||
      this.pawK > 0 ||
      up > 0 ||
      flap > 0.02 ||
      shrug > 0.02 ||
      (u > 0 && u < 1);
    const due = busy || this.stale > 1 / 45;
    if (due) this.stale = 0;
    if (due)
      fig.draw({
        view: 'front',
        phase: 0,
        walk: 0,
        turn: this.look * 0.4 * (1 - snap),
        look: this.look * 0.6 * (1 - snap),
        nod: nod + beat + bow * 1.9 + 0.5 * taking,
        crouch: low,
        reach: reachFor(side, free, low),
        openHand: wave > 0.25 && !this.cross,
        elbowFlat: 1,
        leashSide: side,
        blink: this.blinkClock < 0 || bow > 0.7,
        shrug: shrug + breathe * 0.016,
        reachOther: reachFor(os, holding, low),
      });

    if (due) this.drawProps(u, os, wide, snap, flashing, flap, tip, low, alone);
    if (glove) this.placeGlove(glove, dt);
    if (this.biscuit) this.biscuit.position.copyFrom(fig.palm(side));
    if (glove && due) fig.drawArmOver(this.hands, side); // (fingers over it)

    // A bow folds them forward: from the front, everything above the waist comes down.
    const hop = Math.max(0, this.hop.update(0, dt));
    this.body.y = -hop;
    const sy = look.size * (look.tall ?? 1);
    this.body.scale.y = sy * (1 - 0.055 * bow);
    // They shift their weight a little; nobody stands like a post.
    this.body.rotation =
      0.007 * Math.sin(t * 0.7) + (held === 'guitar' ? 0.012 * Math.sin(t * 2.5) : 0);
    // (Crouching, what they say stays up where the owner's head isn't in the way.)
    this.bubble.root.y = (0.25 * low - lerp(this.crown + 8, this.canopy + 16, u)) * sy;
    this.bubble.root.y = Math.min(this.bubble.root.y, -this.talkOver);
    this.bubble.update(bubbleScale, dt);
  }

  /** In the fist by the fingertips, the cuff hanging down and swinging as the arm moves. */
  private placeGlove(h: { g: Graphics; dir: 1 | -1; size: number }, dt: number): void {
    const { side } = this.person;
    const p = this.figure.palm(side);
    // (Off from flat, as it was in her mouth, down to hanging, a swing or two past it.)
    const hung = this.dangle.update(1, dt);
    h.g.position.set(p.x, p.y);
    h.g.rotation = (-h.dir * hung * Math.PI) / 2;
    const parent = Math.abs(this.root.scale.y);
    h.g.scale.set(
      (h.dir * h.size) / (this.body.scale.x * parent),
      h.size / (this.body.scale.y * parent),
    );
  }

  private drawProps(
    u: number,
    os: -1 | 1,
    wide: number,
    snap: number,
    flash: number,
    flap: number,
    tip: number,
    low: number,
    alone: number,
  ): void {
    const { look, side } = this.person;
    const { held } = look;
    const fig = this.figure;
    const back = this.back.clear();
    const ware = this.ware.clear();
    this.wareBack.clear();
    this.hands.clear();
    // (What they're wearing and holding comes down with them; a stick stays on the ground.)
    const grounded = held === 'cane';
    back.y = low;
    ware.y = this.wareBack.y = grounded ? 0 : low;
    const at = fig.palm(os);
    const palm = { x: at.x, y: at.y - (grounded ? 0 : low) };
    if (held) {
      const carry = CARRY[held];
      const p = carry.at ? { x: os * carry.at[0] * wide, y: carry.at[1] } : palm;
      if (carry.alone && alone > 0) {
        const to = carry.alone.at;
        p.x = lerp(p.x, to ? os * to[0] * wide : palm.x, alone);
        p.y = lerp(p.y, to ? to[1] : palm.y, alone);
      }
      if (held === 'camera')
        drawCamera(ware, lerp(p.y, HEAD_Y + 8 + (look.stoop ?? 0), snap), flash);
      else drawWare(this.wareBack, ware, held, { ...p, side: os, t: this.time, joy: this.joy });
      if (alone > 0.4 ? carry.alone?.over : carry.over) fig.drawArmOver(this.hands, os);
      if (carry.other && u < 0.9) fig.drawArmOver(this.hands, side);
    }
    if (tip > 0.6) fig.drawArmOver(this.hands, side);
    // Whatever they had is put by while the umbrella's up.
    this.ware.alpha = this.wareBack.alpha = clamp01(1 - 1.6 * u);
    if (look.pet === 'parrot') drawParrot(back, -os * 31 * look.build, -332, os, this.time, flap);
    if (u > 0.02)
      drawUmbrella(back, palm.x, palm.y, { x: os * 14, y: -this.canopy }, look.umbrella, u);
  }
}

interface Point {
  x: number;
  y: number;
}

/** An arm, in figure px with +x outward (so left and right are the same). */
interface Arm {
  elbow: Point;
  wrist: Point;
  /** Which way the hand points (rad; 0 = outward, down is positive). */
  aim: number;
}

/**
 * From one shape to another the way arms move: turning at the shoulder and the elbow, not
 * sliding the hand along a line and letting the elbow catch up.
 */
function swing(shoulder: Point, a: Arm, b: Arm, t: number): Arm {
  if (t <= 0) return a;
  if (t >= 1) return b;
  const bone = (a0: Point, a1: Point, b0: Point, b1: Point) => {
    const angle = turn(
      Math.atan2(a1.y - a0.y, a1.x - a0.x),
      Math.atan2(b1.y - b0.y, b1.x - b0.x),
      t,
    );
    const length = lerp(
      Math.hypot(a1.x - a0.x, a1.y - a0.y),
      Math.hypot(b1.x - b0.x, b1.y - b0.y),
      t,
    );
    return { x: Math.cos(angle) * length, y: Math.sin(angle) * length };
  };
  const upper = bone(shoulder, a.elbow, shoulder, b.elbow);
  const fore = bone(a.elbow, a.wrist, b.elbow, b.wrist);
  const elbow = { x: shoulder.x + upper.x, y: shoulder.y + upper.y };
  return {
    elbow,
    wrist: { x: elbow.x + fore.x, y: elbow.y + fore.y },
    aim: turn(a.aim, b.aim, t),
  };
}

/** Between two angles, always by way of outward (0), never back through the body. */
const turn = (a: number, b: number, t: number) => lerp(wrap(a), wrap(b), t);
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

const reachFor = (side: -1 | 1, a: Arm, low = 0): Reach => ({
  side,
  x: side * a.wrist.x,
  y: a.wrist.y + low,
  amount: 1,
  bend: {
    ex: side * a.elbow.x,
    ey: a.elbow.y + low,
    dx: side * Math.cos(a.aim),
    dy: Math.sin(a.aim),
    k: 1,
  },
});

/** The hat's off between a beat after the hand reaches it and a beat before it goes back. */
const liftOff = (t: number) =>
  smoothstep(clamp01((t - 0.4) / 0.25)) * smoothstep(clamp01((GREET_S - 0.45 - t) / 0.25));

const fract = (v: number) => v - Math.floor(v);
