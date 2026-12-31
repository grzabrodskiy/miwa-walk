import type { Graphics } from 'pixi.js';
import { clamp01, lerp, smoothstep } from '@/core/math';
import { PALETTE, shade } from '../palette';

/** As hazy as the skyline it's standing in: a shade off the houses in front of it. */
const GIANT = 0x93abbf;
const GLOW = 0xbfeaf5;
/** Where its spines are, and how big: up its back from the shoulders. */
const SPINES = [
  [150, 262, 62],
  [122, 180, 60],
  [96, 116, 52],
  [70, 62, 42],
  [47, 21, 30],
  [27, -9, 19],
] as const;

/** One of those jagged plates, its root at (x, y), leaning back. */
function spine(g: Graphics, x: number, y: number, s: number): Graphics {
  const p = [
    -0.45, 0.3, -0.28, -0.25, -0.05, -0.2, 0.22, -0.95, 0.36, -0.4, 0.78, -0.55, 0.6, -0.02,
  ];
  p.push(0.92, 0.12, 0.4, 0.5);
  return g.poly(p.map((v, i) => (i % 2 ? y : x) + v * s));
}

/** Its head and shoulders, looking left; (0, 0) is just behind the eye. */
export function drawGiant(g: Graphics): void {
  for (const [x, y, s] of SPINES) spine(g, x, y, s).fill(GIANT);
  g.moveTo(-6, -31)
    .bezierCurveTo(-22, -34, -34, -25, -42, -17)
    .bezierCurveTo(-58, -15, -72, -8, -74, 2)
    .lineTo(-70, 9)
    .lineTo(-44, 9) // (its mouth, not quite shut)
    .lineTo(-68, 16)
    .bezierCurveTo(-62, 28, -40, 30, -26, 32)
    .bezierCurveTo(-18, 62, -46, 96, -62, 140)
    .bezierCurveTo(-92, 230, -96, 380, -90, 620)
    .lineTo(250, 620)
    .bezierCurveTo(230, 420, 170, 250, 112, 136)
    .bezierCurveTo(80, 70, 46, 12, 22, -14)
    .bezierCurveTo(14, -25, 4, -31, -6, -31)
    .fill(GIANT);
  // A brow, and a little arm.
  g.poly([-34, -22, -20, -29, -14, -20, -28, -17]).fill(shade(GIANT, 0.12));
  g.moveTo(-48, 150)
    .bezierCurveTo(-84, 168, -96, 186, -116, 172)
    .stroke({ width: 22, color: GIANT, cap: 'round' });
}

/** A light going up its spines, bottom to top (`u`: 0..1). */
export function drawGiantGlow(g: Graphics, u: number): void {
  SPINES.forEach(([x, y, s], i) => {
    const k = 1 - Math.abs(u * (SPINES.length + 2) - 1 - i) / 1.6;
    if (k > 0) spine(g, x, y, s * 0.86).fill({ color: GLOW, alpha: 0.6 * k });
  });
}

/** Seen from a little below; `t` runs its lights. */
export function drawSaucer(g: Graphics, t: number): void {
  g.ellipse(0, -7, 19, 14).fill(0xcfdbe4);
  g.ellipse(-6, -12, 6, 4).fill({ color: 0xffffff, alpha: 0.7 });
  g.ellipse(0, 0, 46, 9).fill(0x9aa8b6);
  g.ellipse(0, -2, 45, 6.5).fill(0xb5c1cc);
  g.ellipse(0, 4, 20, 4).fill(0x7f8d9c);
  for (const [i, x] of [-28, -10, 10, 28].entries()) {
    const on = Math.floor(t * 5) % 4 === i;
    g.circle(x, 3.4, 2.4).fill(on ? 0xfff3b8 : 0x8391a0);
  }
}

const FUR = 0x7d7c80;
const FUR_FAR = shade(FUR, 0.13);

/**
 * Walking to the right, feet at y = 0, about 330 px tall. `phase`: a step is half a turn;
 * `look` (0..1): a glance this way, over the shoulder.
 */
export function drawShaggy(g: Graphics, phase: number, look: number): void {
  const swing = Math.sin(phase);
  const bob = Math.abs(Math.cos(phase)) * 5;
  const hip = { x: -4, y: -148 - bob };
  const chest = { x: 14, y: -262 - bob };
  const limb = (
    x: number,
    y: number,
    a: number,
    bend: number,
    [l1, l2]: readonly [number, number],
    w: number,
    color: number,
  ): { x: number; y: number } => {
    const kx = x + Math.sin(a) * l1;
    const ky = y + Math.cos(a) * l1;
    const ex = kx + Math.sin(a + bend) * l2;
    const ey = ky + Math.cos(a + bend) * l2;
    g.moveTo(x, y).lineTo(kx, ky).lineTo(ex, ey);
    g.stroke({ width: w, color, cap: 'round', join: 'round' });
    // (Fur hanging off the back of it.)
    for (const k of [0.3, 0.6, 0.9]) {
      const fx = lerp(kx, ex, k) - w * 0.4;
      const fy = lerp(ky, ey, k);
      g.poly([fx, fy - 9, fx - 7, fy + 9, fx + 8, fy + 5]).fill(color);
    }
    return { x: ex, y: ey };
  };
  const leg = (s: number, color: number) => {
    const foot = limb(hip.x, hip.y, 0.42 * s, -0.22 - 0.3 * Math.max(0, -s), [74, 72], 40, color);
    g.roundRect(foot.x - 14, foot.y + 4, 50, 17, 8).fill(color);
  };
  const arm = (s: number, color: number) =>
    limb(chest.x - 2, chest.y + 8, 0.5 * s, 0.3, [80, 78], 27, color);
  arm(swing, FUR_FAR);
  leg(-swing, FUR_FAR);
  leg(swing, FUR);
  // Back and belly, and no neck to speak of.
  g.moveTo(hip.x - 30, hip.y + 14)
    .bezierCurveTo(hip.x - 48, hip.y - 50, chest.x - 58, chest.y + 40, chest.x - 40, chest.y - 8)
    .bezierCurveTo(chest.x - 24, chest.y - 34, chest.x + 30, chest.y - 30, chest.x + 38, chest.y)
    .bezierCurveTo(chest.x + 48, chest.y + 50, hip.x + 44, hip.y - 40, hip.x + 30, hip.y + 14)
    .fill(FUR);
  for (let k = 0; k < 6; k++) {
    const y = lerp(chest.y, hip.y, k / 5);
    const x = lerp(chest.x - 44, hip.x - 36, k / 5);
    g.poly([x + 6, y - 10, x - 7, y + 8, x + 12, y + 8]).fill(FUR);
  }
  const hx = chest.x + 20 - 4 * look;
  const hy = chest.y - 38;
  g.moveTo(hx - 28, hy + 26)
    .bezierCurveTo(hx - 34, hy - 12, hx - 14, hy - 40, hx - 2, hy - 38) // (a pointed crown)
    .bezierCurveTo(hx + 16, hy - 32, hx + 27, hy - 8, hx + 24, hy + 12)
    .bezierCurveTo(hx + 20, hy + 30, hx, hy + 38, hx - 28, hy + 26)
    .fill(FUR);
  // The face: at its edge going by, round to us as it looks.
  const fx = hx + lerp(17, 3, look);
  g.ellipse(fx, hy + 3, lerp(6, 14, look), 16).fill(shade(FUR, -0.22));
  g.ellipse(fx, hy - 6, lerp(6, 15, look), 4).fill(FUR);
  for (const s of look > 0.4 ? [-1, 1] : [1])
    g.circle(fx + s * 6 * look, hy - 1, 2.2).fill(0x2b2624);
  arm(-swing, shade(FUR, -0.05));
}

/** Head and one thin shoulder, leaning out to the right; (0, 0) is the middle of the face. */
export function drawVisitor(g: Graphics, blink: number): void {
  const skin = 0xa3b0a2;
  g.moveTo(-4, 26)
    .bezierCurveTo(-6, 56, -14, 66, -40, 74)
    .stroke({ width: 13, color: shade(skin, 0.16), cap: 'round' });
  g.moveTo(-30, 76)
    .lineTo(-34, 200)
    .stroke({ width: 26, color: shade(skin, 0.16), cap: 'round' });
  g.moveTo(0, 36)
    .bezierCurveTo(-14, 34, -33, 4, -31, -14)
    .bezierCurveTo(-29, -40, -14, -48, 0, -48)
    .bezierCurveTo(14, -48, 29, -40, 31, -14)
    .bezierCurveTo(33, 4, 14, 34, 0, 36)
    .fill(skin);
  g.ellipse(-8, -30, 13, 9).fill({ color: 0xffffff, alpha: 0.16 });
  const open = 1 - blink;
  for (const s of [-1, 1]) {
    g.moveTo(s * 3, 6)
      .bezierCurveTo(s * 5, lerp(6, -10, open), s * 19, lerp(2, -18, open), s * 26, -10)
      .bezierCurveTo(s * 25, lerp(-6, 4, open), s * 13, lerp(4, 13, open), s * 3, 6)
      .fill(0x17191f);
    if (open > 0.6) g.circle(s * 16 - 3, -7, 2.4).fill({ color: 0xffffff, alpha: 0.85 });
  }
  g.moveTo(-4, 23)
    .lineTo(4, 23)
    .stroke({ width: 1.6, color: shade(skin, 0.35), cap: 'round' });
}

/** Its hand, up from below (0..1) and waving: three long fingers. */
export function drawVisitorHand(g: Graphics, up: number, t: number): void {
  if (up <= 0.02) return;
  const skin = 0xa3b0a2;
  const wave = 0.38 * Math.sin(t * 7) * up;
  const [wx, wy] = [46, lerp(112, 34, up)];
  g.moveTo(-24, 104)
    .quadraticCurveTo(26, 122, wx, wy)
    .stroke({ width: 9, color: shade(skin, 0.1), cap: 'round' });
  for (const [a, len] of [
    [-0.42, 24],
    [0, 29],
    [0.42, 24],
  ] as const) {
    const at = a + wave;
    g.moveTo(wx, wy)
      .lineTo(wx + Math.sin(at) * len, wy - Math.cos(at) * len)
      .stroke({ width: 6, color: skin, cap: 'round' });
  }
  g.circle(wx, wy, 7).fill(skin);
}

/** A drain in the gutter. */
export function drawDrain(g: Graphics): void {
  g.roundRect(-52, -10, 104, 24, 5).fill(shade(PALETTE.road, -0.12));
  g.roundRect(-47, -7, 94, 18, 3).fill(0x24252b);
  for (let x = -40; x <= 40; x += 16)
    if (Math.abs(x - 8) > 9) g.rect(x - 2, -7, 4, 18).fill(shade(PALETTE.road, -0.05));
}

/** Out of the drain, this far (0..1), feeling about. */
export function drawTentacle(g: Graphics, out: number, t: number, wave = 0): void {
  if (out <= 0.02) return;
  const skin = 0x7f9a92;
  let x = 8;
  let y = 3;
  let a = -Math.PI / 2 + 0.25 * Math.sin(t * 1.3) + 0.2 * wave * Math.sin(t * 6);
  const n = 26;
  for (let i = 0; i < n * out; i++) {
    const u = i / n;
    const r = lerp(8.5, 2.4, u / Math.max(out, 0.3));
    g.circle(x, y, Math.max(1.6, r)).fill(skin);
    if (i % 3 === 1) g.circle(x + Math.sin(a) * r * 0.55, y, r * 0.34).fill(0xd3ddcf);
    a += 0.03 + 0.24 * u * u * (1.5 + Math.sin(t * 2.1)) + 0.03 * Math.sin(t * 1.7 + i * 0.5);
    x += Math.cos(a) * 4.6;
    y += Math.sin(a) * 4.6;
  }
  // (The rim, in front of where it comes out.)
  g.roundRect(-12, 7, 40, 7, 3).fill(shade(PALETTE.road, -0.12));
}

const WING = 0x4d465a;

/** Crouched on a roof (feet at y = 0); wings opening (0..1), one beat of them at `flap` (−1..1). */
export function drawWings(g: Graphics, open: number, flap: number): void {
  for (const s of [-1, 1]) {
    const reach = lerp(25, 118, open);
    const tip = lerp(4, -76 - 34 * flap, open);
    g.moveTo(s * 5, -50)
      .bezierCurveTo(s * 22, -62 - 20 * open, s * reach * 0.8, tip - 12 * open, s * reach, tip)
      .bezierCurveTo(
        s * reach * 0.86,
        lerp(6, tip + 40, open),
        s * reach * 0.6,
        -4,
        s * reach * 0.55,
        0,
      )
      .bezierCurveTo(s * 18, -8 * open, s * 10, 0, s * 4, -2)
      .fill(s < 0 ? WING : shade(WING, 0.1));
  }
  g.ellipse(0, -28, 13, 28).fill(shade(WING, 0.2));
  g.ellipse(0, -52, 14, 12).fill(shade(WING, 0.14));
  for (const s of [-1, 1])
    g.moveTo(s * 5, -61)
      .quadraticCurveTo(s * 9, -72, s * 15, -73)
      .stroke({ width: 2, color: shade(WING, 0.14), cap: 'round' });
}

export function drawWingsEyes(g: Graphics, open: number): void {
  if (open <= 0.05) return;
  for (const s of [-1, 1]) {
    g.ellipse(s * 5.6, -53, 6, 6 * open).fill({ color: 0xf6c65a, alpha: 0.28 });
    g.ellipse(s * 5.6, -53, 3.6, 3.6 * open).fill(0xffd977);
  }
}

/** One enormous bare foot, pressed into the snow, heading down the screen. `side`: which. */
export function drawPrint(g: Graphics, x: number, y: number, side: 1 | -1): void {
  const deep = 0xa3b6d0;
  // Heel, along the outside of the arch, the ball, and five toes.
  const foot = (dy: number, grow: number, color: number) => {
    g.ellipse(x - side, y - 15 + dy, 11 + grow, 7.5 + grow).fill(color);
    g.ellipse(x - side * 5, y - 5 + dy, 9 + grow, 11 + grow).fill(color);
    g.ellipse(x, y + 5 + dy, 18 + grow, 8.5 + grow).fill(color);
    for (let k = 0; k < 5; k++)
      g.ellipse(
        x + side * (15.5 - k * 8.4),
        y + 18.5 - k * 1.3 + dy,
        (k ? 3.7 - k * 0.2 : 5.6) + grow,
        (k ? 3 : 4.2) + grow * 0.6,
      ).fill(color);
  };
  foot(2.2, 1.6, 0xffffff);
  foot(0, 0, deep);
}

/** In, and out again: 0 → 1 over `rise`, 1 till `end`, back to 0 over `fall`. */
export const inAndOut = (t: number, rise: number, end: number, fall: number): number =>
  smoothstep(clamp01(t / rise)) * smoothstep(clamp01((end + fall - t) / fall));
