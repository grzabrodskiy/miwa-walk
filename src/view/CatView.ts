import { Container, Graphics, Text } from 'pixi.js';
import { clamp01 } from '@/core/math';
import { Spring } from '@/core/Spring';
import type { Cat } from '@/sim/Cat';
import { TUNING } from '@/sim/tuning';
import { KittenBox } from './finds/KittenBox';
import { BUBBLE, PALETTE, UI_FONT, UI_FONT_SCALE } from './palette';

interface Coat {
  fur: number;
  furShade: number;
  stripe: number;
  light: number;
  eye: number;
  pupil: number;
  pink: number;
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
  private readonly alarm = new Spring(0, 160, 16);
  private readonly squash = new Spring(1, 300, 14);
  private wasFleeing = false;
  /** "Meow" speech bubble (unscaled, so it reads at the same size as everyone else's). */
  private readonly bubble = new Container({ label: BUBBLE });
  private readonly bubbleBg = new Graphics();
  private readonly bubbleText = new Text({
    text: '',
    style: { fontFamily: UI_FONT, fontWeight: '600', fontSize: 28 * UI_FONT_SCALE, fill: 0xf4ead8 },
  });
  private readonly bubblePop = new Spring(0, 260, 16);
  private bubbleTimer = 0;
  private nextMeow: number;
  /** She just meowed (for the sound). */
  onMeow: (() => void) | null = null;
  private meowCount: number;
  /** Her kittens, in their box in front of her. */
  box: KittenBox | null = null;

  constructor(seed: number, kittens = false) {
    // Consecutive cats on a route never share a coat.
    const C = COATS[seed % COATS.length]!;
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
        .stroke({ width: 9, color: C.fur, cap: 'round' })
        .moveTo(36, 5)
        .lineTo(44, 2)
        .stroke({ width: 9, color: C.stripe, cap: 'round' }),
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
    for (const [x, tip] of [
      [-9, -30],
      [9, -30],
    ] as const) {
      const ear = new Container({ x, y: -10 });
      ear.addChild(
        new Graphics()
          .poly([-8, 4, 8, 4, x > 0 ? 3 : -3, tip + 10])
          .fill(C.fur)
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
    const sizer = new Container({ scale: CAT_SCALE });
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
  update(cat: Cat, dogDistance: number, dt: number, toMiwa = 0): void {
    this.time += dt;
    this.box?.update(toMiwa, cat.kittensOut, cat.kittensHid, dt);
    const fleeing = cat.state !== 'sitting';
    if (fleeing && !this.wasFleeing) {
      this.squash.impulse(-6); // spring off the mark
      this.say('MEOW!', 0.9); // indignant, on the way out
    }
    if (!fleeing && this.time >= this.nextMeow) {
      const says = cat.kittensOut ? MEWS : MEOWS;
      this.say(says[this.meowCount++ % says.length]!, 1.1);
      this.onMeow?.();
      this.nextMeow = this.time + 3.2 + ((this.meowCount * 7919) % 100) / 40; // every ~3–6 s
    }
    this.updateBubble(fleeing, dt);
    this.wasFleeing = fleeing;
    this.sit.visible = !fleeing;
    this.run.visible = fleeing;

    if (!fleeing) {
      // Sitting: facing the walkway, tail-tip swish; alarm builds as a dog nears.
      this.flip.scale.x = 1;
      const near = this.box ? 0 : clamp01(1 - (dogDistance - TUNING.cats.fleeRadius) / 3);
      const alarm = this.alarm.update(near, dt);
      this.tail.rotation = Math.sin(this.time * (2 + 6 * alarm)) * (0.05 + 0.12 * alarm);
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
    this.gallop += (speed * dt) / (GALLOP_STRIDE_M + GALLOP_STRIDE_PER_MS * speed);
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
      this.bubbleBg
        .clear()
        .roundRect(-w / 2, -24, w, 48, 20)
        .fill(PALETTE.ui.panel)
        .poly([-6, 22, 8, 22, -2, 36])
        .fill(PALETTE.ui.panel);
    }
    if (this.bubbleTimer <= 0) this.bubblePop.impulse(7);
    this.bubbleTimer = seconds;
  }

  private updateBubble(fleeing: boolean, dt: number): void {
    this.bubbleTimer = Math.max(0, this.bubbleTimer - dt);
    this.bubble.scale.set(this.bubblePop.pop(this.bubbleTimer > 0 ? 1 : 0, dt));
    // Over her head: higher while sitting up, lower and trailing while she runs.
    this.bubble.position.set(fleeing ? -10 * this.flip.scale.x : 6, fleeing ? -88 : -108);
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
      .stroke({ width: 8, color: C.fur, cap: 'round' })
      .moveTo(t1.x - 8, (t1.y + t2.y) / 2 - 2)
      .lineTo(t2.x, t2.y)
      .stroke({ width: 7, color: C.stripe, cap: 'round' });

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
      .fill(C.fur)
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
