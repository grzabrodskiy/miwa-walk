import { Container, Graphics } from 'pixi.js';
import { Spring } from '@/core/Spring';

/** Half as wide as it is, and how high its rim is (px at the wall). */
const W = 60;
const RIM = 38;
const POT = 0x8d9aa0;
const POT_DARK = 0x74828a;
const POT_LIGHT = 0xa9b5ba;
const SNOW = 0xf4f8fc;
const LEAF = 0x7fa07a;
const LEAF_DARK = 0x64855f;
const LAVENDER = [0x9a86c4, 0xb3a2d6, 0x8571b0] as const;

/**
 * A stone trough of lavender outside a shop: just big enough to hide behind, if you're a
 * medium-sized dog and very shy. `back` goes behind the dog, `front` over it.
 */
export class Planter {
  readonly back = new Container();
  readonly front = new Container();
  private readonly sprigs: { g: Graphics; lean: number; k: number }[] = [];
  private readonly sway = new Spring(0, 90, 6);
  private time = 0;

  constructor(snowy = false) {
    const shadow = new Graphics().ellipse(4, 1, W + 14, 9).fill({ color: 0x000000, alpha: 0.18 });
    this.back.addChild(shadow);
    // Behind the dog all along it; in front only at the ends, so there's a gap to peek through.
    for (let i = 0; i < 10; i++) this.sprig(this.back, -50 + i * 11, 44 + ((i * 13) % 17), i);
    const pot = new Graphics()
      .poly([-W, -RIM, W, -RIM, W - 7, 3, -W + 7, 3])
      .fill(POT)
      .poly([-W, -RIM, -W + 12, -RIM, -W + 17, 3, -W + 7, 3])
      .fill(POT_LIGHT)
      .poly([W - 14, -RIM, W, -RIM, W - 7, 3, W - 19, 3])
      .fill(POT_DARK)
      .roundRect(-W - 5, -RIM - 5, W * 2 + 10, 13, 4)
      .fill(POT_LIGHT)
      .rect(-W - 3, -RIM + 5, W * 2 + 6, 3)
      .fill({ color: POT_DARK, alpha: 0.7 });
    for (const [x, y] of [
      [-26, -20],
      [6, -12],
      [24, -24],
      [-8, -6],
    ] as const)
      pot.ellipse(x, y, 3, 1.6).fill({ color: POT_DARK, alpha: 0.6 });
    if (snowy) {
      // (A white lid along the rim, in soft lumps.)
      pot.roundRect(-W - 6, -RIM - 7, W * 2 + 12, 7, 3.5).fill(SNOW);
      for (const [x, r] of [
        [-49, 6],
        [36, 4],
        [50, 6],
      ] as const)
        pot.ellipse(x, -RIM - 6, r * 2, r).fill(SNOW);
    }
    this.front.addChild(pot);
    for (const [x, h, i] of [
      [-54, 26, 1],
      [-44, 15, 2],
      [34, 13, 3],
      [44, 20, 4],
      [54, 27, 5],
    ] as const)
      this.sprig(this.front, x, h, i);
  }

  /** Something's moving in there. */
  rustle(): void {
    this.sway.impulse(5);
  }

  update(dt: number): void {
    this.time += dt;
    const s = this.sway.update(0, dt);
    for (const { g, lean, k } of this.sprigs)
      g.rotation = lean + 0.03 * Math.sin(this.time * 1.3 + k) + s * 0.35 * Math.cos(k * 2.3);
  }

  private sprig(into: Container, x: number, h: number, i: number): void {
    const g = new Graphics();
    g.moveTo(0, 4)
      .lineTo(0, -h)
      .stroke({ width: 2.5, color: i % 2 ? LEAF : LEAF_DARK, cap: 'round' });
    for (const s of [-1, 1])
      g.moveTo(0, -h * 0.1)
        .quadraticCurveTo(s * 6, -h * 0.3, s * 7, -h * 0.55)
        .stroke({ width: 2.5, color: s > 0 ? LEAF : LEAF_DARK, cap: 'round' });
    for (let k = 0; k < 4; k++)
      g.ellipse(k % 2 ? 1.6 : -1.6, -h - 1 - k * 4.4, 3.4 - k * 0.45, 3).fill(
        LAVENDER[(i + k) % 3]!,
      );
    g.position.set(x, -RIM);
    const lean = x / 260;
    g.rotation = lean;
    into.addChild(g);
    this.sprigs.push({ g, lean, k: i });
  }
}
