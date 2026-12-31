import { Container, Graphics, Text } from 'pixi.js';
import { UI_FONT } from '../palette';

/** Hand-knitted, mustard, with a teal cuff: somebody will want it back. */
const WOOL = 0xe0b94e;
const WOOL_SHADE = 0xb8923a;
const CUFF = 0x4f8a86;
const CUFF_LIGHT = 0x7fb3ad;

/** Its fingertips, from the middle: where somebody taking it gets hold of it. */
export const GLOVE_TIP = 16;
/** A glove lying flat, centred on (0, 0), about 46 × 26 px, fingers to the right. */
export function drawGlove(g: Graphics): Graphics {
  const finger = (y: number, x1: number, y1: number) =>
    g.moveTo(4, y).lineTo(x1, y1).stroke({ width: 7, color: WOOL, cap: 'round' });
  g.moveTo(-4, 6).lineTo(6, 13).stroke({ width: 7.5, color: WOOL_SHADE, cap: 'round' }); // thumb
  finger(-7, 18, -10);
  finger(-2.5, 22, -4);
  finger(2, 22, 2);
  finger(6, 18, 7);
  g.roundRect(-11, -11, 20, 21, 7).fill(WOOL);
  g.moveTo(8, -4.6).lineTo(14, -6.4).moveTo(9, 0).lineTo(16, -0.8).moveTo(8, 4.4).lineTo(14, 4.6);
  g.stroke({ width: 1.3, color: WOOL_SHADE, cap: 'round' });
  for (const x of [-6, -1, 4])
    g.moveTo(x - 1.5, -5)
      .lineTo(x + 1, -2)
      .lineTo(x + 3.5, -5);
  g.stroke({ width: 1.4, color: WOOL_SHADE, cap: 'round', join: 'round' });
  g.roundRect(-23, -10, 13, 19, 4).fill(CUFF);
  for (const x of [-19.5, -15.5]) g.moveTo(x, -8).lineTo(x, 7);
  return g.stroke({ width: 1.6, color: CUFF_LIGHT, cap: 'round' });
}

/** Brown leather, a corner of a photo showing: centred on (0, 0), about 40 × 28 px. */
export const WALLET_TIP = 15;
export function drawWallet(g: Graphics): Graphics {
  g.roundRect(-8, -20, 17, 16, 1.5).fill(0xf6efe0); // (the photo, peeping out)
  g.roundRect(-5.5, -17.5, 12, 10, 1).fill(0x9fc0c4);
  g.circle(0.5, -11.5, 3.4).fill(0xe6b48d);
  g.roundRect(-20, -13, 40, 27, 5).fill(0x6e4a30);
  g.roundRect(-20, -13, 40, 23, 5).fill(0x8a5f3e);
  g.roundRect(-17, -10, 34, 17, 3).stroke({ width: 1.3, color: 0xc79a6b, alpha: 0.9 });
  g.roundRect(9, -4, 13, 9, 3).fill(0x6e4a30);
  return g.circle(14.5, 0.5, 2.2).fill(0xf2c46b);
}

/** A tennis ball, 10 px round, well loved. */
export const BALL_R = 10;
export function drawBall(g: Graphics): Graphics {
  return g
    .circle(0, 0, BALL_R)
    .fill(0xa9bb45)
    .circle(-0.8, -1, BALL_R - 1.4)
    .fill(0xc9da5c)
    .arc(-12, 1, 11, -0.72, 0.55)
    .stroke({ width: 1.9, color: 0xf6f8e2, cap: 'round' })
    .moveTo(4.4, -8.1)
    .bezierCurveTo(1, -3, 1.6, 3, 5.6, 7.4)
    .stroke({ width: 1.9, color: 0xf6f8e2, cap: 'round' });
}

/** A very good stick, `STICK_L` px long, with a twig and two leaves still on it. */
export const STICK_L = 150;
export function drawStick(g: Graphics): Graphics {
  const BARK = 0x8a6442;
  const DARK = 0x67482f;
  const run = (dy: number) =>
    g.moveTo(-STICK_L / 2, 3 + dy).bezierCurveTo(-34, -5 + dy, 18, 6 + dy, STICK_L / 2, -3 + dy);
  g.moveTo(30, 2).quadraticCurveTo(42, -10, 50, -21);
  g.stroke({ width: 5, color: DARK, cap: 'round' });
  run(1.2).stroke({ width: 11, color: DARK, cap: 'round' });
  run(-0.6).stroke({ width: 7.5, color: BARK, cap: 'round' });
  g.moveTo(-54, -1).lineTo(-36, -3).moveTo(-18, -2).lineTo(2, -0.5).moveTo(52, -2).lineTo(64, -3);
  g.stroke({ width: 1.8, color: 0xb08a62, cap: 'round' });
  g.circle(-STICK_L / 2 - 1, 3, 3.4).fill(0xd9bb8c); // (where it snapped off)
  for (const [x, y, a] of [
    [52, -24, -0.5],
    [45, -14, 0.5],
  ] as const) {
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const at = (u: number, v: number) => [x + u * c - v * s, y + u * s + v * c] as const;
    g.moveTo(...at(0, 0))
      .quadraticCurveTo(...at(7, -7), ...at(17, 0))
      .quadraticCurveTo(...at(7, 6), ...at(0, 0))
      .fill(0x7fa05a);
  }
  return g;
}

/** A paper bag of dog biscuits on its side, spilling; about 58 × 34 px, foot at y = 0. */
export function drawBag(g: Graphics): Graphics {
  const bone = (x: number, y: number) =>
    g
      .roundRect(x - 5, y - 2, 10, 4, 2)
      .fill(0xd2a464)
      .circle(x - 5, y - 1.8, 2.8)
      .circle(x - 5, y + 1.8, 2.8)
      .circle(x + 5, y - 1.8, 2.8)
      .circle(x + 5, y + 1.8, 2.8)
      .fill(0xd2a464);
  g.poly([-30, -26, 10, -30, 14, -2, -30, 0]).fill(0xcbb693); // the bag
  g.poly([-30, -26, -22, -27, -22, 0, -30, 0]).fill(0xb7a17d); // its folded bottom
  g.poly([10, -30, 15, -27, 18, -5, 14, -2]).fill(0x8d7a5b); // dark inside
  g.moveTo(-14, -26).lineTo(-12, -14).moveTo(0, -28).lineTo(-2, -20);
  g.stroke({ width: 1.4, color: 0xa9946f, cap: 'round' });
  // A paw print, so you know who they're for.
  g.ellipse(-5, -10, 4.6, 3.8).fill(0x6f5f4a);
  for (const [x, y] of [
    [-10.5, -14],
    [-7, -17],
    [-2.6, -17],
    [0.8, -14],
  ] as const)
    g.circle(x, y, 1.8).fill(0x6f5f4a);
  bone(19, -5);
  bone(27, -4);
  return g;
}

/**
 * A blue butterfly, body at the origin, seen from a little above. `open` 0 (wings up,
 * together) .. 1 (flat out); drawn each frame.
 */
export function drawButterfly(g: Graphics, open: number): Graphics {
  const w = 0.16 + 0.84 * open;
  for (const s of [-1, 1] as const) {
    const lift = (1 - open) * 9;
    const x = (v: number) => s * v * w;
    g.moveTo(0, -2)
      .bezierCurveTo(x(6), -18 - lift, x(24), -21 - lift, x(21), -7 - lift * 0.6)
      .bezierCurveTo(x(19), 0 - lift * 0.3, x(8), 1, 0, 1)
      .fill(s < 0 ? 0x5f9fd0 : 0x7db8e4)
      .moveTo(0, 0)
      .bezierCurveTo(x(9), 0, x(17), 4 - lift * 0.4, x(13), 11 - lift * 0.4)
      .bezierCurveTo(x(8), 15 - lift * 0.3, x(2), 8, 0, 3)
      .fill(s < 0 ? 0x86bfe0 : 0xa6d6ee)
      .circle(x(16), -12 - lift * 0.8, 2.4)
      .circle(x(10), 7 - lift * 0.3, 1.8)
      .fill(0xf5f3dc);
  }
  return g
    .moveTo(0, -6)
    .lineTo(-4, -13)
    .moveTo(0, -6)
    .lineTo(4, -13)
    .stroke({ width: 1.2, color: 0x35405a, cap: 'round' })
    .roundRect(-1.8, -7, 3.6, 14, 1.8)
    .fill(0x35405a);
}

/** The kittens' cardboard box, standing on y = 0, `BOX.w` wide. */
export const BOX = { w: 104, h: 44 } as const;
const CARD = 0xc6ab80;
const CARD_DARK = 0x9f8560;
export function drawBoxBack(g: Graphics): Graphics {
  const { w, h } = BOX;
  return g
    .ellipse(0, 1, w * 0.56, 7)
    .fill({ color: 0x000000, alpha: 0.16 })
    .poly([-w / 2 + 5, -h - 9, w / 2 - 5, -h - 9, w / 2 - 2, -4, -w / 2 + 2, -4])
    .fill(CARD_DARK);
}
export function drawBoxFront(g: Graphics): Graphics {
  const { w, h } = BOX;
  g.poly([-w / 2, -h, w / 2, -h, w / 2 - 3, 0, -w / 2 + 3, 0]).fill(CARD);
  // The front flap folded down, the side ones out.
  g.poly([-w / 2, -h, w / 2, -h, w / 2 - 5, -h + 13, -w / 2 + 5, -h + 13]).fill(0xd6be97);
  g.poly([-w / 2, -h, -w / 2 - 17, -h + 13, -w / 2 - 15, -h + 17, -w / 2 + 1, -h + 8]).fill(CARD);
  g.poly([w / 2, -h, w / 2 + 17, -h + 13, w / 2 + 15, -h + 17, w / 2 - 1, -h + 8]).fill(CARD);
  // A fish on the side: the finest sardines, once.
  return g
    .ellipse(-3, -15, 12, 5.5)
    .fill(0x7d9aa8)
    .poly([7, -15, 17, -21, 17, -9])
    .fill(0x7d9aa8)
    .circle(-9, -16.2, 1.3)
    .fill(0xf4efe2);
}

export interface KittenCoat {
  fur: number;
  shade: number;
  light: number;
  stripe?: number;
  /** One ear, and the fur round it. */
  patch?: number;
}
/** The one that got lost: white, with one black ear. */
export const MAME: KittenCoat = {
  fur: 0xf6f3ec,
  shade: 0xd9d3c8,
  light: 0xffffff,
  patch: 0x2f3036,
};
/** (No gingers: those belong to Miwa.) */
export const KITTENS: readonly KittenCoat[] = [
  { fur: 0x9a9fa8, shade: 0x777c85, light: 0xece8e0, stripe: 0x666b74 },
  { fur: 0x33343a, shade: 0x232428, light: 0xf2efe8 },
  { fur: 0xefe6d6, shade: 0xd3c7b2, light: 0xffffff, stripe: 0xcbbb9f },
];

/**
 * A kitten from the paws up, holding on to the rim (at y = 0): `look` −1..1 is which way
 * it's looking, `blink` shuts its eyes.
 */
export function drawKitten(g: Graphics, C: KittenCoat, look: number, blink: boolean): Graphics {
  const x = look * 2.4;
  for (const s of [-1, 1] as const)
    g.poly([s * 4 + x * 0.4, -30, s * 14 + x * 0.4, -29, s * 13 + x * 0.4, -42])
      .fill(s > 0 ? (C.patch ?? C.fur) : C.fur)
      .poly([s * 6.5 + x * 0.4, -31, s * 12 + x * 0.4, -30, s * 11.6 + x * 0.4, -37.5])
      .fill(0xe6b3b5);
  g.ellipse(0, -3, 11, 11).fill(C.shade); // chest, down in the box
  g.ellipse(0, -21, 15.5, 13.5).fill(C.fur);
  if (C.patch !== undefined) g.ellipse(9 + x * 0.5, -28.5, 6.2, 5).fill(C.patch);
  if (C.stripe !== undefined) {
    for (const d of [-4.5, 0, 4.5]) g.moveTo(d + x * 0.7, -33.5).lineTo(d * 0.7 + x * 0.7, -28);
    g.stroke({ width: 2.2, color: C.stripe, cap: 'round' });
  }
  g.ellipse(x * 1.2, -15.5, 7.5, 5).fill(C.light);
  for (const s of [-1, 1] as const) {
    const ex = s * 6.4 + x;
    if (blink)
      g.moveTo(ex - 3, -21.5)
        .quadraticCurveTo(ex, -19.5, ex + 3, -21.5)
        .stroke({ width: 1.8, color: 0x2a2b30, cap: 'round' });
    else
      g.ellipse(ex, -22, 3.7, 4.3)
        .fill(0x9fc7dd)
        .ellipse(ex + look, -22, 2.5, 3.5)
        .fill(0x1e1f24)
        .circle(ex + look - 0.8, -23.6, 1.1)
        .fill(0xffffff);
  }
  g.poly([x * 1.3 - 1.8, -18, x * 1.3 + 1.8, -18, x * 1.3, -15.8]).fill(0xd996a0);
  // Two paws over the rim.
  for (const s of [-1, 1] as const) g.ellipse(s * 8.5, 1, 5, 4.2).fill(C.light);
  return g;
}

/** Mame in mid-leap, off to the right (`dir` 1) or the left: her middle at (0, 0), about 70 px long. */
export function drawLeap(g: Graphics, dir: 1 | -1): Graphics {
  const C = MAME;
  const x = (v: number) => v * dir;
  const line = (w: number, color: number, ...p: readonly [number, number][]) => {
    p.forEach(([u, v], i) => (i ? g.lineTo(x(u), v) : g.moveTo(x(u), v)));
    g.stroke({ width: w, color, cap: 'round', join: 'round' });
  };
  // Far legs, tail, then all of her stretched out over the near ones.
  line(6, C.shade, [10, 2], [21, 10], [27, 8]);
  line(6, C.shade, [-12, 3], [-23, 11], [-28, 16]);
  g.moveTo(x(-15), -3)
    .bezierCurveTo(x(-26), -6, x(-30), -16, x(-27), -24)
    .stroke({ width: 6, color: C.patch!, cap: 'round' });
  line(21, C.fur, [-9, 0], [9, -4]);
  line(6.5, C.fur, [12, 3], [24, 5], [31, 2]);
  line(7, C.fur, [-13, 5], [-20, 14], [-28, 11]);
  // Head: big, ears back a little, eyes on where she's going.
  for (const [u, far] of [
    [13, true],
    [24, false],
  ] as const)
    g.poly([x(u - 5), -20, x(u - 3), -36, x(u + 6), -24]).fill(far ? C.fur : C.patch!);
  g.ellipse(x(19), -14, 14.5, 13).fill(C.fur);
  g.ellipse(x(23), -21.5, 6, 4.4).fill(C.patch!);
  g.ellipse(x(27), -9.5, 6, 4.6).fill(C.light);
  for (const u of [17, 27])
    g.ellipse(x(u), -14.5, 2.7, 3.7)
      .fill(0x1e1f24)
      .circle(x(u + 0.6), -16, 1)
      .fill(0xffffff);
  return g.circle(x(31.5), -11, 1.6).fill(0xd996a0);
}

/** Taped to a lamp post, drawn by somebody about seven; its middle at (0, 0), about 84 × 112 px. */
export function drawPoster(): Container {
  const c = new Container();
  const paper = new Graphics()
    .poly([-41, -55, 43, -57, 42, 56, -43, 54])
    .fill({ color: 0x000000, alpha: 0.18 })
    .poly([-42, -57, 41, -58, 40, 53, -44, 52])
    .fill(0xfbf6e8)
    .rect(-14, -64, 28, 11)
    .rect(-14, 47, 28, 11)
    .fill({ color: 0xe9d9a2, alpha: 0.9 });
  const text = (what: string, size: number, y: number, color: number) => {
    const t = new Text({
      text: what,
      style: { fontFamily: UI_FONT, fontSize: size, fontWeight: '700', fill: color },
    });
    t.anchor.set(0.5);
    t.position.set(-1, y);
    return t;
  };
  const cat = drawKitten(
    // (On sky-blue crayon: a white kitten on white paper wouldn't show.)
    new Graphics().roundRect(-31, -46, 62, 55, 9).fill(0x9cc4d6),
    MAME,
    0,
    false,
  );
  cat.position.set(-1, 20);
  c.addChild(paper, text('LOST', 22, -42, 0x3f5686), cat, text('Mame', 17, 41, 0x3f5686));
  return c;
}

/** A trail of `n` very small paw prints, `gap` px apart, off to the right. */
export function drawPaws(g: Graphics, n: number, gap: number, snowy: boolean): Graphics {
  const ink = { color: snowy ? 0x8fa9bf : 0x3d4a55, alpha: snowy ? 0.95 : 0.62 };
  for (let i = 0; i < n; i++) {
    const x = i * gap;
    const y = i % 2 ? 6 : -6;
    g.ellipse(x, y, 5.2, 4.4).fill(ink);
    for (const [u, v] of [
      [3.5, -5.4],
      [7.6, -2.2],
      [7.6, 2.4],
      [3.5, 5.4],
    ] as const)
      g.circle(x + u, y + v * 0.8, 2).fill(ink);
  }
  return g;
}
