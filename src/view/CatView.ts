import { Container, Graphics } from 'pixi.js';
import { clamp01, damp, lerp, smoothstep } from '@/core/math';
import { createTwoBoneSolution, solveTwoBone } from '@/core/ik';
import { Spring } from '@/core/Spring';
import type { Cat } from '@/sim/Cat';
import { TUNING } from '@/sim/tuning';
import { KittenBox } from './finds/KittenBox';
import { boxText, speechBox } from './messageBox';
import { BUBBLE } from './palette';
import { PX_PER_M } from './projection';

interface Coat {
  fur: number;
  furShade: number;
  stripe: number;
  light: number;
  eye: number;
  pupil: number;
  pink: number;
  /** One ear, and its tail, if they're another colour. */
  patch?: number;
}

const PUPIL = 0x1e1f24;
const PINK = 0xe6b3b5;
/** Street-cat coats. No gingers: red/orange is reserved for Miwa and the owner's hair. */
const COATS: readonly Coat[] = [
  // gray tabby
  {
    fur: 0x8d929b,
    furShade: 0x6c717a,
    stripe: 0x5b6069,
    light: 0xe4e0d8,
    eye: 0xc9d65b,
    pupil: PUPIL,
    pink: PINK,
  },
  // black
  {
    fur: 0x2c2d33,
    furShade: 0x1d1e22,
    stripe: 0x24252a,
    light: 0x3a3b42,
    eye: 0xd9c94a,
    pupil: PUPIL,
    pink: 0x6b5157,
  },
  // white, blue eyes
  {
    fur: 0xf1eee8,
    furShade: 0xd5d0c7,
    stripe: 0xe4dfd6,
    light: 0xffffff,
    eye: 0x86bde6,
    pupil: PUPIL,
    pink: PINK,
  },
  // tuxedo
  {
    fur: 0x2a2b30,
    furShade: 0x1b1c20,
    stripe: 0x2a2b30,
    light: 0xf2efe8,
    eye: 0x9fd16a,
    pupil: PUPIL,
    pink: PINK,
  },
  // brown tabby
  {
    fur: 0x8b7b67,
    furShade: 0x6c5e4e,
    stripe: 0x4e4439,
    light: 0xe2d8c6,
    eye: 0xb7cf5a,
    pupil: PUPIL,
    pink: PINK,
  },
  // cream with dark points
  {
    fur: 0xeadfca,
    furShade: 0xcdbfa5,
    stripe: 0x6f5f52,
    light: 0xf7f1e6,
    eye: 0x7fb6e3,
    pupil: PUPIL,
    pink: PINK,
  },
];

/** The one who was lost, and lives here now: white, one black ear, a black tail. */
const MAME: Coat = {
  fur: 0xf4f1ea,
  furShade: 0xd8d2c7,
  stripe: 0xebe6dc,
  light: 0xffffff,
  eye: 0x8cc48a,
  pupil: PUPIL,
  pink: PINK,
  patch: 0x2f3036,
};
/** A kitten's size, to a cat's; and its head, to its size. */
const TINY = 0.52;
const BIG_HEAD = 1.32;

/** How many sorts of cat there are (by `seed`). */
export const CAT_COATS = COATS.length;

const CAT_SCALE = 1.2;

/**
 * Placeholder street cat. Sitting: tail-tip swish, ears flatten and pupils
 * widen as a dog gets close (its own tell that it's about to bolt).
 * Fleeing: a stretched gallop that carries it off screen.
 */
/** Gallop stride length (m) = base + per (m/s) of speed: ~1.8 m at a full sprint. */
const GALLOP_STRIDE_M = 0.55;
const GALLOP_STRIDE_PER_MS = 0.16;
const TAU = Math.PI * 2;

/** What a sitting cat says (rotates; each cat starts at a different line). */
const MEOWS = ['Meow', 'Mew', 'Mrrp?', 'Meow~', 'Mrow'] as const;

/** One who likes dogs: in passing, on the way over, and once they've touched noses. */
const HELLOS = ['Prrp?', 'Mrrp!', 'Prrrp', 'Mew?'] as const;
const PURRS = ['Purrr…', 'Prrrr', 'Purr purr'] as const;

/** Walking: a stride (m), how much of it each paw's on the ground, and how high it's lifted (px). */
const WALK_STRIDE_M = 0.36;
const STANCE = 0.64;
const PAW_LIFT = 7;
/** A leg's two halves (px), and how high it starts. */
const LEG = [16, 16.5] as const;
const HIP_Y = -27;
/** Near and far, fore and hind: a cat's walk goes hind, fore, then the other side. */
const FEET = { hindNear: 0, foreNear: 0.25, hindFar: 0.5, foreFar: 0.75 } as const;

/** …and her kittens, once they're up. */
const MEWS = ['Mew!', 'Mew mew!', 'Mee!', 'Purrr…'] as const;

export class CatView {
  readonly root = new Container();
  private readonly flip = new Container();
  private readonly sit = new Container();
  private readonly run = new Container();
  private readonly tail = new Container();
  private readonly ears: Container[] = [];
  private readonly pupils: Graphics[] = [];
  private readonly runG = new Graphics();
  private coat!: Coat;
  private time: number;
  private gallop = 0;
  private stride = 0;
  /** Up on her feet (0..1), tail up (0..1), and where she was (m). */
  private stood = 0;
  private tailUp = 0;
  private lastX = Number.NaN;
  private facing: 1 | -1 = 1;
  private readonly ik = createTwoBoneSolution();
  private readonly alarm = new Spring(0, 160, 16);
  private readonly squash = new Spring(1, 300, 14);
  private wasFleeing = false;
  /** "Meow" speech bubble (unscaled, so it reads at the same size as everyone else's). */
  private readonly bubble = new Container({ label: BUBBLE });
  private readonly bubbleBg = new Graphics();
  private readonly bubbleText = boxText();
  private readonly bubblePop = new Spring(0, 260, 16);
  private bubbleTimer = 0;
  private nextMeow: number;
  /** She just meowed (for the sound). */
  onMeow: (() => void) | null = null;
  private meowCount: number;
  /** Her kittens, in their box in front of her. */
  box: KittenBox | null = null;

  /** How big it is, to a grown cat. */
  private readonly size: number;

  /** `grown`: it's Mame, this grown up (0..1). */
  constructor(seed: number, kittens = false, grown: number | null = null) {
    this.size = lerp(TINY, 1, grown ?? 1);
    // Consecutive cats on a route never share a coat.
    const C = grown === null ? COATS[seed % COATS.length]! : MAME;
    const tail = C.patch ?? C.fur;
    this.time = seed * 1.7; // desync idle loops between cats
    this.meowCount = seed;
    this.nextMeow = this.time + 0.5 + (seed % 5) * 0.3; // first meow soon after she appears
    const shadow = new Graphics().ellipse(0, 0, 40, 7).fill({ color: 0x000000, alpha: 0.16 });

    // ---- sitting pose (facing right)
    this.tail.position.set(-22, -6);
    this.tail.addChild(
      new Graphics()
        .moveTo(0, 0)
        .bezierCurveTo(-10, 8, 20, 10, 44, 2)
        .stroke({ width: 9, color: tail, cap: 'round' })
        .moveTo(36, 5)
        .lineTo(44, 2)
        .stroke({ width: 9, color: C.patch ?? C.stripe, cap: 'round' }),
    );
    const body = new Graphics()
      .ellipse(-6, -24, 24, 24)
      .fill(C.fur)
      .arc(-6, -24, 17, Math.PI * 0.9, Math.PI * 1.4)
      .stroke({ width: 4, color: C.stripe })
      .arc(-6, -24, 10, Math.PI * 0.95, Math.PI * 1.35)
      .stroke({ width: 4, color: C.stripe })
      .ellipse(10, -36, 15, 24)
      .fill(C.fur)
      .ellipse(13, -32, 9, 17)
      .fill(C.light)
      .roundRect(5, -26, 9, 26, 4)
      .fill(C.furShade)
      .roundRect(15, -26, 9, 26, 4)
      .fill(C.fur)
      .roundRect(15, -7, 10, 7, 3)
      .fill(C.light);
    const head = new Container({ x: 15, y: -66 });
    head.scale.set(lerp(BIG_HEAD, 1, grown ?? 1));
    for (const [x, tip] of [
      [-9, -30],
      [9, -30],
    ] as const) {
      const ear = new Container({ x, y: -10 });
      ear.addChild(
        new Graphics()
          .poly([-8, 4, 8, 4, x > 0 ? 3 : -3, tip + 10])
          .fill(x > 0 ? tail : C.fur)
          .poly([-4, 2, 4, 2, x > 0 ? 2 : -2, tip + 16])
          .fill(C.pink),
      );
      this.ears.push(ear);
    }
    const face = new Graphics()
      .circle(0, 0, 17)
      .fill(C.fur)
      .moveTo(-6, -15)
      .lineTo(-4, -9)
      .moveTo(0, -16)
      .lineTo(0, -10)
      .moveTo(6, -15)
      .lineTo(4, -9)
      .stroke({ width: 2.5, color: C.stripe, cap: 'round' })
      .ellipse(2, 7, 9, 6)
      .fill(C.light)
      .poly([-1, 3, 5, 3, 2, 6])
      .fill(C.pink)
      .ellipse(-6, -2, 3.6, 4.4)
      .fill(C.eye)
      .ellipse(9, -2, 3.6, 4.4)
      .fill(C.eye);
    if (C.patch !== undefined) face.ellipse(9, -10.5, 6.5, 4.6).fill(C.patch);
    head.addChild(this.ears[0]!, this.ears[1]!, face);
    for (const x of [-6, 9]) {
      const p = new Graphics().roundRect(-1, -3.2, 2, 6.4, 1).fill(C.pupil);
      p.position.set(x, -2);
      head.addChild(p);
      this.pupils.push(p);
    }
    this.sit.addChild(this.tail, body, head);

    // ---- running pose: a procedural rotary gallop, redrawn each frame (see drawGallop).
    this.coat = C;
    this.run.addChild(this.runG);
    this.run.visible = false;

    this.flip.addChild(this.sit, this.run);
    // Drawn small for convenience; a street cat is ~60% of a shiba's size.
    const sizer = new Container({ scale: CAT_SCALE * this.size });
    sizer.addChild(shadow, this.flip);
    this.bubbleText.anchor.set(0.5);
    this.bubble.addChild(this.bubbleBg, this.bubbleText);
    this.bubble.scale.set(0);
    this.root.addChild(sizer, this.bubble);
    if (kittens) {
      // (She sits behind and to the far side, keeping an eye on them.)
      sizer.x = 46;
      this.box = new KittenBox();
      this.box.root.x = -26;
      this.root.addChildAt(this.box.root, 1);
    }
  }

  /** `dogDistance`: metres to Miwa (drives the cat's own alarm tell). */
  update(cat: Cat, dogDistance: number, dt: number, toMiwa = 0, x = cat.x): void {
    this.time += dt;
    const moved = Number.isNaN(this.lastX) ? 0 : x - this.lastX;
    this.lastX = x;
    this.box?.update(toMiwa, cat.kittensOut, cat.kittensHid, dt);
    const fleeing = cat.state === 'fleeing';
    const likes = !this.box && (cat.traits.friendly === true || cat.friend || cat.meeting);
    if (fleeing && !this.wasFleeing) {
      this.squash.impulse(-6); // spring off the mark
      this.say('MEOW!', 0.9); // indignant, on the way out
    }
    if (!fleeing && this.time >= this.nextMeow) {
      const says = cat.kittensOut ? MEWS : cat.friend ? PURRS : likes ? HELLOS : MEOWS;
      this.say(says[this.meowCount++ % says.length]!, 1.1);
      this.onMeow?.();
      this.nextMeow = this.time + 3.2 + ((this.meowCount * 7919) % 100) / 40; // every ~3–6 s
    }
    this.updateBubble(cat.state, dt);
    this.wasFleeing = fleeing;
    // Up on her feet and over to Miwa: every paw stays put while it's down.
    this.stood = clamp01(this.stood + (cat.state === 'coming' ? dt : -dt) / 0.16);
    const walking = !fleeing && (cat.state === 'coming' || this.stood > 0);
    this.sit.visible = !fleeing && !walking;
    this.run.visible = fleeing || walking;
    this.tailUp = damp(this.tailUp, likes ? 1 : 0, 5, dt);
    if (walking) {
      if (cat.state === 'coming') this.facing = cat.dir;
      this.flip.scale.set(this.facing, 1);
      this.stride += (moved * this.facing) / (WALK_STRIDE_M * this.size);
      this.drawWalk(this.stride - Math.floor(this.stride), smoothstep(this.stood));
      return;
    }

    if (!fleeing) {
      // Sitting: facing the walkway, tail-tip swish; alarm builds as a dog nears.
      if (likes && Math.abs(toMiwa) > 0.15) this.facing = toMiwa > 0 ? 1 : -1; // (to see her)
      this.flip.scale.x = this.box ? 1 : this.facing;
      const near = this.box || likes ? 0 : clamp01(1 - (dogDistance - TUNING.cats.fleeRadius) / 3);
      const alarm = this.alarm.update(near, dt);
      // (A cat's tail straight up: she's pleased to see you.)
      this.tail.rotation =
        Math.sin(this.time * (2 + 6 * alarm)) * (0.05 + 0.12 * alarm + 0.05 * this.tailUp) -
        1.95 * smoothstep(this.tailUp);
      for (const [i, ear] of this.ears.entries()) ear.rotation = (i === 0 ? -1 : 1) * 0.6 * alarm;
      for (const p of this.pupils) p.scale.x = 1 + 1.6 * alarm; // pupils dilate
      this.root.alpha = 1;
      this.flip.y = 0;
      this.flip.scale.y = 1;
      return;
    }

    // Fleeing: gallop away until it's off screen. The stride is driven by distance
    // covered (longer strides at speed), so paws never skate.
    this.flip.scale.x = cat.dir;
    const speed = cat.speed;
    this.gallop += (speed * dt) / ((GALLOP_STRIDE_M + GALLOP_STRIDE_PER_MS * speed) * this.size);
    this.drawGallop(this.gallop - Math.floor(this.gallop), clamp01(speed / TUNING.cats.burstSpeed));
    const s = this.squash.update(1, dt);
    this.flip.scale.y = s;
    this.flip.y = 0;
    this.root.alpha = 1;
  }

  private say(text: string, seconds: number): void {
    if (this.bubbleText.text !== text) {
      this.bubbleText.text = text;
      const w = this.bubbleText.width + 26;
      speechBox(
        this.bubbleBg.clear(),
        { x: -w / 2, y: -24, w, h: 48 },
        { x0: -6, x1: 8, x: -2, y: 36 },
      );
    }
    if (this.bubbleTimer <= 0) this.bubblePop.impulse(7);
    this.bubbleTimer = seconds;
  }

  private updateBubble(state: Cat['state'], dt: number): void {
    this.bubbleTimer = Math.max(0, this.bubbleTimer - dt);
    this.bubble.scale.set(this.bubblePop.pop(this.bubbleTimer > 0 ? 1 : 0, dt));
    // Over her head: higher while sitting up, lower and trailing while she runs.
    // (On her way over, clear of her head and her tail.)
    const { x: way } = this.flip.scale;
    // (The box is as big whoever's talking: it stays its own height over a smaller head.)
    const over = (y: number) => y * this.size - 36 * (1 - this.size);
    if (state === 'coming') this.bubble.position.set(34 * way, over(-142));
    else if (state === 'fleeing') this.bubble.position.set(-10 * way, over(-88));
    else this.bubble.position.set(6 * way, over(-108));
  }

  /**
   * A walk at phase p, tail up, facing right with the ground at y = 0. While a paw's down it goes back
   * exactly as fast as she goes forward. `up`: rising from her haunches (0) to her feet (1).
   */
  private drawWalk(p: number, up: number): void {
    const C = this.coat;
    const g = this.runG.clear();
    const reach = ((WALK_STRIDE_M * STANCE * PX_PER_M) / CAT_SCALE / 2) * up;
    const bob = Math.sin(p * TAU * 2) * 0.8;
    const S = { x: 17, y: HIP_Y + bob };
    const H = { x: -17, y: lerp(-15, HIP_Y, up) - bob };
    const leg = (root: { x: number; y: number }, off: number, bend: 1 | -1, color: number) => {
      const q = (p + off) % 1;
      const down = q < STANCE;
      const u = down ? q / STANCE : (q - STANCE) / (1 - STANCE);
      const x = root.x + (down ? lerp(reach, -reach, u) : lerp(-reach, reach, smoothstep(u)));
      const y = -3.5 - (down ? 0 : PAW_LIFT * Math.sin(Math.PI * u) * up);
      const k = solveTwoBone(root.x, root.y, x, y, ...LEG, bend, this.ik);
      g.moveTo(root.x, root.y)
        .lineTo(k.jointX, k.jointY)
        .lineTo(k.endX, k.endY)
        .stroke({ width: 7.5, color, cap: 'round', join: 'round' })
        .ellipse(k.endX + 2, k.endY + 0.5, 5.5, 3.6)
        .fill(color);
    };
    leg(S, FEET.foreFar, -1, C.furShade);
    leg(H, FEET.hindFar, 1, C.furShade);
    // Tail: straight up, with a curl at the tip.
    const sway = Math.sin(this.time * 3) * 3;
    const tip = { x: H.x - 13 + sway, y: H.y - 52 };
    g.moveTo(H.x - 7, H.y - 5)
      .bezierCurveTo(H.x - 22, H.y - 14, H.x - 17, H.y - 34, tip.x, tip.y)
      .stroke({ width: 8, color: C.patch ?? C.fur, cap: 'round' })
      .moveTo(tip.x - 1, tip.y + 6)
      .quadraticCurveTo(tip.x, tip.y - 4, tip.x + 7, tip.y - 5)
      .stroke({ width: 7, color: C.patch ?? C.stripe, cap: 'round' });
    // Back and belly.
    g.moveTo(H.x, H.y - 3)
      .quadraticCurveTo(0, HIP_Y - 5, S.x, S.y - 3)
      .stroke({ width: 23, color: C.fur, cap: 'round' })
      .moveTo(H.x + 5, H.y + 6)
      .quadraticCurveTo(0, HIP_Y + 8, S.x - 2, S.y + 5)
      .stroke({ width: 7, color: C.light, cap: 'round' });
    for (const x of [-10, -1, 8]) g.moveTo(x, HIP_Y - 13).lineTo(x + 1.5, HIP_Y - 5);
    g.stroke({ width: 3.5, color: C.stripe, cap: 'round' });
    // Head: up and level, ears forward.
    const hx = S.x + 17;
    const hy = -50 + bob * 0.4;
    g.moveTo(S.x + 2, S.y - 4)
      .lineTo(hx - 3, hy + 5)
      .stroke({ width: 15, color: C.fur, cap: 'round' })
      .poly([hx - 11, hy - 6, hx - 8, hy - 24, hx + 1, hy - 11])
      .fill(C.fur)
      .poly([hx + 1, hy - 11, hx + 7, hy - 24, hx + 10, hy - 6])
      .fill(C.patch ?? C.fur)
      .poly([hx + 3, hy - 11, hx + 6.5, hy - 19, hx + 8, hy - 8])
      .fill(C.pink)
      .circle(hx, hy, 14)
      .fill(C.fur)
      .ellipse(hx + 8, hy + 5, 7.5, 5.5)
      .fill(C.light)
      .ellipse(hx + 5, hy - 2, 3.4, 4)
      .fill(C.eye)
      .roundRect(hx + 4.4, hy - 5, 2, 6, 1)
      .fill(C.pupil)
      .circle(hx + 14.5, hy + 3, 1.7)
      .fill(C.pink);
    leg(S, FEET.foreNear, -1, C.fur);
    leg(H, FEET.hindNear, 1, C.fur);
  }

  /**
   * Rotary gallop at phase p (0 = fully extended: forelegs reaching, hind legs
   * stretched back, spine long and in flight; 0.5 = gathered: legs crossed under
   * the arched back). Facing right, ground at y = 0.
   */
  private drawGallop(p: number, intensity: number): void {
    const C = this.coat;
    const g = this.runG.clear();
    const ext = 0.5 + 0.5 * Math.cos(TAU * p); // 1 extended … 0 gathered
    const half = 22 + 10 * ext * intensity; // half spine length
    const midY = -27 - 7 * ext * intensity; // flight peaks at full extension
    const arch = 17 * (1 - ext) * intensity; // back arches as it gathers
    const S = { x: half, y: midY + 2 }; // shoulders
    const H = { x: -half, y: midY + 1 }; // hips
    const amp = 0.45 + 0.5 * intensity;

    // Leg: two segments from a root, angles measured from straight down (+ = forward).
    const leg = (
      rx: number,
      ry: number,
      a1: number,
      a2: number,
      l1: number,
      l2: number,
      w: number,
      color: number,
    ) => {
      const kx = rx + Math.sin(a1) * l1;
      const ky = ry + Math.cos(a1) * l1;
      const px = kx + Math.sin(a2) * l2;
      const py = ky + Math.cos(a2) * l2;
      g.moveTo(rx, ry)
        .lineTo(kx, ky)
        .lineTo(px, py)
        .stroke({ width: w, color, cap: 'round', join: 'round' })
        .circle(px, py, w * 0.55)
        .fill(color);
    };
    // Front: reach forward at 0, swept back at 0.5; paws curl back on the forward swing.
    const front = (off: number, color: number) => {
      const q = p + off;
      const a = amp * 1.0 * Math.cos(TAU * q);
      const swing = Math.max(0, -Math.sin(TAU * q)); // moving forward
      leg(S.x - 2, S.y + 6, a, a - 1.5 * swing * amp - 0.1, 15, 15, 7, color);
    };
    // Hind: stretched back at 0, swung forward under the belly at 0.5; the hock folds on the swing.
    const hind = (off: number, color: number) => {
      const q = p + off;
      const a = -amp * 1.05 * Math.cos(TAU * q);
      const swing = Math.max(0, Math.sin(TAU * q));
      leg(H.x + 2, H.y + 6, a + 0.35, a - 0.45 - 1.2 * swing * amp, 15, 19, 8, color);
    };

    // Far legs first (shaded), lead legs a touch ahead in phase.
    front(0.07, C.furShade);
    hind(0.07, C.furShade);

    // Tail streams back, waving a beat behind the body.
    const tw = (k: number) => Math.sin(TAU * p - k) * (3 + 7 * intensity);
    const t1 = { x: H.x - 20, y: H.y - 6 + tw(1) };
    const t2 = { x: H.x - 44, y: H.y - 10 + tw(2) };
    g.moveTo(H.x - 4, H.y - 4)
      .quadraticCurveTo(t1.x, t1.y, t2.x, t2.y)
      .stroke({ width: 8, color: C.patch ?? C.fur, cap: 'round' })
      .moveTo(t1.x - 8, (t1.y + t2.y) / 2 - 2)
      .lineTo(t2.x, t2.y)
      .stroke({ width: 7, color: C.patch ?? C.stripe, cap: 'round' });

    // Body: a flexing spine (hips → arched back → shoulders), belly underneath.
    const cx = 0;
    const cy = midY - arch;
    g.moveTo(H.x, H.y)
      .quadraticCurveTo(cx, cy, S.x, S.y)
      .stroke({ width: 25, color: C.fur, cap: 'round' })
      .moveTo(H.x + 6, H.y + 8)
      .quadraticCurveTo(cx, cy + 12, S.x - 4, S.y + 8)
      .stroke({ width: 9, color: C.light, cap: 'round' })
      .circle(H.x, H.y, 14)
      .fill(C.fur);
    // Tabby stripes across the back, following the spine.
    for (const t of [0.3, 0.5, 0.7]) {
      const bx = (1 - t) * (1 - t) * H.x + 2 * (1 - t) * t * cx + t * t * S.x;
      const by = (1 - t) * (1 - t) * H.y + 2 * (1 - t) * t * cy + t * t * S.y;
      g.moveTo(bx - 2, by - 12).lineTo(bx + 1, by - 3);
    }
    g.stroke({ width: 3.5, color: C.stripe, cap: 'round' });

    // Head: held level and forward (stabilised against the bounce), ears pinned back.
    const hx = S.x + 15;
    const hy = -38 - 3 * ext * intensity;
    g.poly([hx - 9, hy - 6, hx - 2, hy - 20, hx + 3, hy - 7])
      .fill(C.patch ?? C.fur)
      .moveTo(S.x - 2, S.y - 2)
      .lineTo(hx - 2, hy + 2)
      .stroke({ width: 16, color: C.fur, cap: 'round' })
      .circle(hx, hy, 13)
      .fill(C.fur)
      .ellipse(hx + 8, hy + 4, 7, 5)
      .fill(C.light)
      .ellipse(hx + 4, hy - 3, 3, 3.4)
      .fill(C.eye)
      .circle(hx + 4.6, hy - 3, 1.5)
      .fill(C.pupil)
      .circle(hx + 14, hy + 2.5, 1.6)
      .fill(C.pink);

    // Near legs on top.
    front(0, C.fur);
    hind(0, C.fur);
  }
}
