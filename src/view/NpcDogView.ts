import { Container, Graphics, Point, Text, type PointData } from 'pixi.js';
import { clamp, clamp01, smoothstep } from '@/core/math';
import { Spring } from '@/core/Spring';
import type { DogReply, NpcDog } from '@/sim/NpcDog';
import { BREED_LOOKS, COLLARS, type BreedLook, type DogCoat } from './dogBreeds';
import { Planter } from './Planter';
import { BUBBLE, PALETTE, UI_FONT, UI_FONT_SCALE } from './palette';

const POST_X = -80;
const POST_RING_Y = -52;
const LEASH_COLOR = 0x4a5a6a;
const NOSE_INK = 0x1e1f24;
/** Answering the shiba scream: how long each takes (s). */
const REPLY_S: Record<DogReply, number> = { join: 0, howl: 1.7, yap: 0.8, startle: 2 };
/** Behind the planter: how much flatter it sits, and how much lower the head goes (px). */
const COWER_FLAT = 0.3;
const COWER_HEAD = 14;
const MUNCH_S = 0.9;
/** Hiding, it's this far back from where it'll sit (px); it lands this far out in front. */
const BEHIND = 26;
const OUT_Y = 20;
const HOP_OUT_S = 0.46;
const HOP_OUT_UP = 46;
/** Propped up this much behind the planter, so its eyes clear the rim (px). */
const PROPPED = 8;
/** Startled: this long bolt upright, then the head tilts. */
const JUMP_S = 0.45;

/**
 * A dog tied to a post outside a shop, drawn from its breed's proportions and
 * one of its coats. Friendly dogs thump their tail and get up to say hi (and
 * lean in to meet Miwa nose to nose); yappy ones bounce and yap as she passes.
 */
export class NpcDogView {
  readonly root = new Container();
  private readonly flip = new Container();
  private readonly body = new Container();
  private readonly head = new Container();
  private readonly tail = new Container();
  private readonly nose = new Graphics();
  private readonly mouth = new Graphics();
  private readonly leash = new Graphics();
  private readonly bubble = new Container({ label: BUBBLE });
  private readonly bubbleText: Text;
  private readonly bubbleBg = new Graphics();
  private readonly shadow = new Graphics();
  /** Answering her scream. */
  private reply: { how: DogReply; t: number } | null = null;
  /** It's heard her scream: from now on it keeps an eye on her. */
  private heard = false;
  /** Where the leash clips on (body space); follows the neck as the head moves. */
  private readonly collar = new Point();
  private readonly neck = new Graphics();
  private neckBase: PointData = { x: 0, y: 0 };
  private neckW = 20;
  private coatColor = 0;
  private collarColor = 0;
  private readonly bodyLen: number;
  private time: number;
  private bubbleTimer = 0;
  private sniffTarget: PointData | null = null;
  private readonly tmp = new Point();
  private readonly rise = new Spring(0, 120, 14);
  private readonly hop = new Spring(0, 400, 18);
  private readonly bark = new Spring(0, 300, 16);
  private readonly bubbleScale = new Spring(0, 260, 16);
  private readonly pitch = new Spring(0, 140, 18);
  /** Neck reach: the head moves down/forward to meet a smaller dog's nose. */
  private readonly reachX = new Spring(0, 140, 18);
  private readonly reachY = new Spring(0, 140, 18);
  private readonly headBase = new Point();
  /** A shy one's hiding place, how far down behind it it is (1: just the eyes showing), a bite. */
  private readonly planter: Planter | null = null;
  private readonly cower = new Spring(1, 150, 15);
  private munch = 0;
  /** Hopping out from behind it, into the street: 0…1. */
  private out = 0;

  /** `free`: not tied up (a friend at home, off the street): no post, no leash. */
  constructor(
    private readonly dog: NpcDog,
    opts: { free?: boolean; snowy?: boolean } = {},
  ) {
    const look = BREED_LOOKS[dog.breed];
    const coat = look.coats[dog.id % look.coats.length]!;
    this.time = dog.id * 2.3;
    this.bodyLen = look.body;

    const post = new Graphics()
      .ellipse(POST_X, 0, 14, 4)
      .fill({ color: 0x000000, alpha: 0.18 })
      .roundRect(POST_X - 6, -74, 12, 74, 5)
      .fill(0x5d6670)
      .roundRect(POST_X - 6, -74, 12, 10, 5)
      .fill(0x7b858f)
      .circle(POST_X + 6, POST_RING_Y, 5)
      .stroke({ width: 3, color: 0x9aa3ac });
    const shadow = this.shadow
      .ellipse(6 * look.body, 0, 46 * look.body * dog.size, 8 * dog.size)
      .fill({ color: 0x000000, alpha: 0.16 });

    this.buildDog(look, coat, COLLARS[dog.id % COLLARS.length]!);
    this.headBase.copyFrom(this.head.position);
    this.flip.addChild(this.body);
    this.flip.scale.set(dog.size);

    this.bubbleText = new Text({
      text: 'yap!',
      style: {
        fontFamily: UI_FONT,
        fontWeight: '600',
        fontSize: 30 * UI_FONT_SCALE,
        fill: 0xf4ead8,
      },
    });
    this.bubbleText.anchor.set(0.5);
    this.bubble.addChild(this.bubbleBg, this.bubbleText);
    this.bubble.y = (this.head.y - 60) * dog.size - 30;
    this.bubble.scale.set(0);

    post.visible = this.leash.visible = !opts.free && !dog.shy;
    this.root.addChild(shadow, post, this.leash, this.flip, this.bubble);
    if (dog.shy) {
      this.planter = new Planter(opts.snowy);
      this.root.addChildAt(this.planter.back, 0);
      this.root.addChildAt(this.planter.front, this.root.getChildIndex(this.bubble));
    }
  }

  /**
   * A sitting dog's foreleg: straight down from the chest to the ground, broad at the
   * elbow and narrowing to the wrist, then a paw set a little forward, toes marked.
   */
  private foreleg(
    g: Graphics,
    x: number,
    top: number,
    color: number,
    paw: number,
    near: boolean,
    C: DogCoat,
  ): void {
    const w0 = near ? 7.5 : 6.5;
    const w1 = near ? 5 : 4.5;
    const wy = -9; // the wrist
    g.poly([x - w0, top, x + w0, top, x + w1 + 1, wy, x - w1 + 1, wy]).fill(color);
    g.circle(x, top, w0).fill(color); // the elbow, rounded into the chest
    g.roundRect(x - w1 + 1, wy - 6, w1 * 2, 10, w1).fill(paw); // the pastern
    g.ellipse(x + 5, -4.5, 9.5, 5).fill(paw); // the paw, toes forward
    if (near) this.toes(g, x + 5, -4.5, C);
  }

  /** Two short creases between the toes at the front of a paw. */
  private toes(g: Graphics, x: number, y: number, C: DogCoat): void {
    g.moveTo(x + 3, y - 1)
      .lineTo(x + 5, y + 4)
      .moveTo(x + 6.5, y - 2)
      .lineTo(x + 8, y + 3)
      .stroke({ width: 1.2, color: C.shade, alpha: 0.7, cap: 'round' });
  }

  /** Sitting dog facing right, hip on the ground at the origin. */
  private buildDog(L: BreedLook, C: DogCoat, collarColor: number): void {
    const F = L.fluff;
    const legH = 40 * L.legs;
    const hx = -8 - 16 * (L.body - 1); // haunch centre
    const hr = 26 * F;
    const cx = 16 + 12 * (L.body - 1); // chest centre
    const cry = 30 * F * (0.7 + 0.3 * L.legs);
    const ccy = -(legH + cry * 0.55);
    const chestTop = ccy - cry;
    const headR = 20 * L.head;

    // Tail first (behind everything).
    const curly = L.tail === 'curl' || L.tail === 'pom';
    this.tail.position.set(hx - hr * 0.7, curly ? -hr * 1.5 : -18);
    const t = new Graphics();
    switch (L.tail) {
      case 'curl':
        t.moveTo(0, 0)
          .bezierCurveTo(-4, -30, 26, -34, 18, -10)
          .stroke({ width: 11, color: C.coat, cap: 'round' });
        break;
      case 'pom':
        t.circle(4, -12, 14 * F)
          .fill(C.coat)
          .circle(14, -8, 10 * F)
          .fill(C.light);
        break;
      case 'plume':
        t.moveTo(0, 0)
          .quadraticCurveTo(-30, 14, -48, 4)
          .stroke({ width: 14, color: C.coat, cap: 'round' })
          .moveTo(-40, 8)
          .lineTo(-48, 4)
          .stroke({ width: 12, color: C.light, cap: 'round' });
        break;
      case 'straight':
        t.moveTo(0, 0)
          .quadraticCurveTo(-26, 4, -40, -8)
          .stroke({ width: 10, color: C.coat, cap: 'round' });
        break;
      case 'whip':
        t.moveTo(0, 0)
          .quadraticCurveTo(-30, 8, -46, -6)
          .stroke({ width: 6, color: C.coat, cap: 'round' });
        break;
    }
    this.tail.addChild(t);

    const torso = new Graphics()
      .ellipse(hx, -hr, hr * (0.85 + 0.15 * L.body), hr) // haunch
      .fill(C.coat);
    if (C.saddle !== undefined) {
      torso.ellipse(hx + 4, -hr * 1.35, hr * 0.85, hr * 0.55).fill(C.saddle);
    }
    // The near hind foot, folded under the haunch: hock at the back, the foot lying
    // forward along the ground to a paw with its toes.
    const hw = hr * (0.85 + 0.15 * L.body);
    torso
      .roundRect(hx - hw * 0.55, -13, hw * 1.35, 13, 6.5)
      .fill(C.shade)
      .ellipse(hx + hw * 0.78, -5, 9, 5.5)
      .fill(C.light);
    this.toes(torso, hx + hw * 0.78, -5, C);
    this.foreleg(torso, cx - 3, ccy + cry * 0.35, C.shade, C.shade, false, C); // far
    torso.ellipse(cx, ccy, 19 * F, cry).fill(C.coat); // chest, upright
    if (C.saddle !== undefined)
      torso.ellipse(cx - 10, ccy - cry * 0.3, 9 * F, cry * 0.55).fill(C.saddle);
    torso.ellipse(cx + 7, ccy + 2, 11 * F, cry * 0.75).fill(C.light);
    this.foreleg(torso, cx + 10, ccy + cry * 0.4, C.coat, C.light, true, C); // near
    this.neckBase = { x: cx + 1, y: chestTop + 10 };
    this.neckW = 24 * F;
    this.coatColor = C.coat;
    this.collarColor = collarColor;

    this.head.position.set(cx + 12, chestTop - headR * 0.85);
    const ear = (front: boolean): Graphics => {
      const x = front ? -2 : -10;
      const color = C.ear ?? (front ? C.coat : C.shade);
      const g = new Graphics();
      const top = -headR * 0.6;
      switch (L.ears) {
        case 'prick':
          return g.poly([x - 8, top + 6, x + 7, top + 6, x - 1, top - 22]).fill(color);
        case 'bigPrick':
          return g.poly([x - 12, top + 8, x + 9, top + 6, x - 4, top - 30]).fill(color);
        case 'tipped':
          return g
            .poly([x - 8, top + 6, x + 7, top + 6, x, top - 10])
            .fill(color)
            .poly([x - 3, top - 8, x + 4, top - 10, x + 10, top - 1])
            .fill(color);
        case 'flop':
          return g.ellipse(x - 4, 4, 9, 17).fill(front ? (C.ear ?? C.shade) : color);
        case 'longFlop':
          return g.ellipse(x - 4, 10, 10, 24).fill(front ? (C.ear ?? C.shade) : color);
      }
    };
    const sx = headR * 0.3; // muzzle root
    const sl = 30 * L.snout;
    const sd = 14 + 3 * L.snout;
    const eyeX = headR * 0.42;
    const eyeY = -headR * 0.3;
    const face = new Graphics()
      .circle(0, 0, headR)
      .fill(C.coat)
      .roundRect(sx - 4, -2, sl + 4, sd, sd / 2)
      .fill(C.mask ?? C.light);
    if (C.eye !== undefined) face.circle(eyeX, eyeY, 4.4).fill(C.eye);
    face
      .ellipse(eyeX, eyeY, 3.2, 3.8)
      .fill(NOSE_INK)
      .circle(eyeX + 1, eyeY - 1.4, 1.2)
      .fill(0xffffff);
    this.mouth
      .roundRect(sx + sl * 0.3, sd - 4, Math.max(12, sl * 0.6), 9, 4)
      .fill(0x3a2a2e)
      .roundRect(sx + sl * 0.4, sd, Math.max(8, sl * 0.35), 5, 2)
      .fill(0xe8a6ad);
    this.mouth.visible = false;
    this.nose.circle(0, 0, 5).fill(NOSE_INK).circle(-1.5, -1.5, 1.4).fill(0x6b6c72);
    this.nose.position.set(sx + sl, 3);
    this.head.addChild(ear(false), face, this.mouth, this.nose, ear(true));
    this.body.addChild(this.tail, torso, this.neck, this.head);
  }

  /** Neck from the chest to wherever the head is now, with the collar riding on it. */
  private drawNeck(): void {
    const b = this.neckBase;
    const h = this.head.position;
    const at = (t: number) => ({ x: b.x + (h.x - b.x) * t, y: b.y + (h.y - b.y) * t });
    const c0 = at(0.42);
    const c1 = at(0.62);
    this.neck
      .clear()
      .moveTo(b.x, b.y)
      .lineTo(h.x, h.y)
      .stroke({ width: this.neckW, color: this.coatColor, cap: 'round' })
      .moveTo(c0.x, c0.y)
      .lineTo(c1.x, c1.y)
      .stroke({ width: this.neckW + 3, color: this.collarColor, cap: 'butt' });
    const c = at(0.52);
    this.collar.set(c.x, c.y + this.neckW * 0.4);
  }

  onBark(): void {
    this.bark.impulse(9);
    this.hop.impulse(-7);
    this.say(this.dog.id % 2 ? 'yap!' : 'yip!', 0.7);
  }

  /** Miwa's screamed: howl along, yap back, or jump and wonder what that was. */
  onScream(how: DogReply): void {
    this.reply = { how, t: 0 };
    this.heard = true;
    if (how === 'howl') this.say('awooo!', REPLY_S.howl - 0.2);
    else if (how === 'yap') this.onBark();
    else {
      this.hop.impulse(-6);
      this.say('!', JUMP_S);
    }
  }

  private say(text: string, seconds: number): void {
    this.bubbleTimer = seconds;
    this.bubbleScale.impulse(6);
    if (this.bubbleText.text === text && this.bubbleBg.width > 1) return;
    this.bubbleText.text = text;
    const w = Math.max(48, this.bubbleText.width + 28);
    this.bubbleBg
      .clear()
      .roundRect(-w / 2, -26, w, 52, 22)
      .fill(PALETTE.ui.panel)
      .poly([-8, 24, 8, 24, -4, 38])
      .fill(PALETTE.ui.panel);
  }

  /** How far into its answer (0..1 each): head thrown back; bolt upright; head on one side. */
  private stepReply(dt: number): { howl: number; jump: number; tilt: number } {
    const r = this.reply;
    const none = { howl: 0, jump: 0, tilt: 0 };
    if (!r) return none;
    const before = r.t;
    r.t += dt;
    const T = REPLY_S[r.how];
    if (r.t >= T) {
      this.reply = null;
      return none;
    }
    const pulse = (from: number, to: number, ease: number) =>
      smoothstep(clamp01((r.t - from) / ease)) * smoothstep(clamp01((to - r.t) / ease));
    if (r.how === 'howl') return { ...none, howl: pulse(0, T, 0.3) };
    if (r.how === 'yap') {
      if (before < 0.38 && r.t >= 0.38) this.onBark(); // (and another thing!)
      return none;
    }
    if (before < JUMP_S && r.t >= JUMP_S) this.say('?', 1.2);
    return { howl: 0, jump: pulse(0, JUMP_S + 0.2, 0.1), tilt: pulse(JUMP_S, T, 0.22) };
  }

  /** Somebody's stopped, and nobody's cross. Is that a… */
  onWaited(): void {
    this.say('…', 1.6);
  }

  /** It is! Snapped up from behind the planter, and a good long chew. */
  catchTreat(): void {
    this.munch = MUNCH_S;
    this.hop.impulse(-3);
    this.planter?.rustle();
    this.say('!', 0.8);
  }

  /** Up it comes, all at once. */
  onOut(): void {
    this.out = Math.max(this.out, 1e-3);
    this.planter?.rustle();
    this.say('♡', 1.6);
  }

  /** Where a treat's caught (global). */
  mouthGlobal(out: Point): Point {
    return this.nose.toGlobal({ x: 0, y: 8 }, out);
  }

  /** Nose position in global (screen) space, for lining up a nose-to-nose sniff. */
  noseGlobal(out: Point): Point {
    return this.nose.getGlobalPosition(out);
  }

  /** Lean in and aim the nose at this global point (null = stop sniffing). */
  sniffAt(p: PointData | null): void {
    this.sniffTarget = p;
  }

  /**
   * Middled behind the planter while it hides; then over the top, feet off the ground all
   * the way, to land in front of it.
   */
  private hopOut(cower: number, face: number, dt: number): void {
    if (!this.planter) return;
    const before = this.out;
    if (before > 0) this.out = Math.min(1, before + dt / HOP_OUT_S);
    const u = smoothstep(this.out);
    this.flip.x = -face * BEHIND * (1 - u);
    this.flip.y = OUT_Y * u - HOP_OUT_UP * 4 * this.out * (1 - this.out);
    this.shadow.position.set(this.flip.x, OUT_Y * u);
    this.shadow.alpha = u;
    if (before < 0.5 && this.out >= 0.5) {
      this.root.setChildIndex(this.planter.front, 1); // (it's over: now the flowers are behind)
      this.planter.rustle();
    }
    if (before < 1 && this.out >= 1) this.hop.impulse(3);
    // Only its eyes over the rim, however it's sitting.
    this.body.pivot.y = PROPPED * clamp01(cower);
  }

  /** `shibaDx`: Miwa's x minus this dog's, in m. */
  update(shibaDx: number, greeting: boolean, dt: number): void {
    this.time += dt;
    const size = this.dog.size;
    const near = clamp01(1 - (Math.abs(shibaDx) - 0.6) / 2.4);
    // Look at Miwa once she's around; otherwise face the street (right).
    const face = near > 0.2 || this.heard ? Math.sign(shibaDx) || 1 : 1;
    this.flip.scale.x = face * size;

    const friendly = this.dog.temperament === 'friendly';
    const { shy } = this.dog;
    // Hiding: down behind the planter, up for a peek now and then, down again quick.
    const peek = 0.3 * clamp01(3 * Math.sin(this.time * 1.5) - 1.6);
    this.munch = Math.max(0, this.munch - dt);
    const cower = this.planter
      ? this.cower.update(shy ? (this.munch > 0 ? 0.72 : 1 - peek) : 0, dt)
      : 0;
    this.planter?.update(dt);
    this.hopOut(cower, face, dt);
    const rise = this.rise.update(friendly && !shy ? (greeting ? 1 : near * 0.4) : 0, dt);
    const { howl, jump, tilt } = this.stepReply(dt);
    const hop = this.hop.update(0, dt);
    const bark = this.bark.update(0, dt);

    // Nose-to-nose: pitch the head so the nose points at the meeting point, then reach the
    // neck down/forward for whatever pitch alone can't cover (a big dog bending to a small one).
    let pitchTarget = greeting ? 0.15 : 0;
    let reachXT = 0;
    let reachYT = 0;
    const sniffing = this.sniffTarget !== null && !this.reply;
    if (this.sniffTarget && !this.reply) {
      const p = this.body.toLocal(this.sniffTarget, undefined, this.tmp);
      const hb = this.headBase;
      const n = this.nose.position;
      pitchTarget = clamp(Math.atan2(p.y - hb.y, p.x - hb.x) - Math.atan2(n.y, n.x), -0.6, 0.9);
      const c = Math.cos(pitchTarget);
      const sn = Math.sin(pitchTarget);
      reachXT = clamp(p.x - (hb.x + c * n.x - sn * n.y), -24, 34);
      reachYT = clamp(p.y - (hb.y + sn * n.x + c * n.y), -16, 50);
    }
    const pitch = this.pitch.update(pitchTarget, dt);
    const reachX = this.reachX.update(reachXT, dt);
    const reachY = this.reachY.update(reachYT, dt);
    this.head.position.set(this.headBase.x + reachX, this.headBase.y + reachY);
    const lean = reachX * 0.5 + reachY * 0.2;

    // Perking up: the chest lifts, tipping back about the haunch, which stays sat on the
    // ground (lifting the whole body left the dog hovering over its shadow).
    this.body.y = hop * 3;
    this.body.x = lean * 0.4;
    this.body.rotation = -rise * 0.1 + lean * 0.002 - jump * 0.09 - howl * 0.06;
    const snuffle = sniffing ? Math.sin(this.time * 17) * 0.05 : 0; // quick sniffing nods
    this.head.rotation =
      pitch -
      bark * 0.05 +
      snuffle +
      (sniffing ? 0 : Math.sin(this.time * 1.3) * 0.03) -
      howl * (0.85 + Math.sin(this.time * 38) * 0.025) - // nose to the sky, warbling
      jump * 0.18 +
      tilt * 0.34 +
      (this.munch > 0 ? Math.sin(this.time * 26) * 0.05 : 0);
    this.mouth.visible =
      Math.abs(bark) > 0.6 || howl > 0.5 || (this.munch > 0 && Math.sin(this.time * 26) > 0);
    if (this.planter) {
      // Squashed down on its haunches, feet where they were; the head's still a head.
      const flat = 1 - COWER_FLAT * cower;
      this.body.scale.y = flat;
      this.head.scale.y = 1 / flat;
      this.head.y += COWER_HEAD * cower;
      this.head.rotation -= 0.16 * cower; // (nose up, to see over)
      this.body.x += shy ? 0.9 * Math.sin(this.time * 47) * clamp01(near * 2) : 0; // (all a-tremble)
    }
    const keen = Math.max(near, rise);
    const wagRate = friendly ? 6 + 18 * keen : 14;
    const wagAmp = shy ? 0 : friendly ? 0.08 + 0.35 * keen : 0.25 * clamp01(Math.abs(bark));
    this.tail.rotation = Math.sin(this.time * wagRate) * wagAmp;
    if (this.planter) this.tail.scale.x = 1 - 0.75 * clamp01(cower); // (tucked under)

    this.drawNeck();
    // Tie-out leash: collar to post, a light sag that tightens as the dog leans away.
    const cx = (this.collar.x + this.body.x) * face * size;
    const cy = (this.collar.y + this.body.y) * size;
    const px = POST_X + 6;
    const span = Math.abs(cx - px);
    const sag = Math.max(4, 40 - span * 0.25);
    this.leash
      .clear()
      .moveTo(px, POST_RING_Y)
      .quadraticCurveTo((px + cx) / 2, Math.max(POST_RING_Y, cy) + sag, cx, cy)
      .stroke({ width: 3, color: LEASH_COLOR, cap: 'round' });

    this.bubbleTimer = Math.max(0, this.bubbleTimer - dt);
    const bs = this.bubbleScale.pop(this.bubbleTimer > 0 ? 1 : 0, dt);
    this.bubble.scale.set(Math.max(0, bs));
    this.bubble.x = 20 * face * this.bodyLen;
  }
}
