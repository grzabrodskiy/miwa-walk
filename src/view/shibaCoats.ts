import type { Graphics } from 'pixi.js';
import { lerp } from '@/core/math';
import { PALETTE } from './palette';

/** What a shiba's wearing. Everything past `tag` is optional (without `fluff`: smooth outlines). */
export interface ShibaCoat {
  fur: number;
  furShade: number;
  cream: number;
  nose: number;
  collar: number;
  tag: number;
  /** The cream in shade (far legs, the far ear). */
  creamShade?: number;
  /** A paler lid round the eyes, so they show on dark fur. */
  rim?: number;
  /** Dark-tipped fur over the back, crown and tail (sesame). */
  tips?: number;
  /** Warm tan between the dark fur and the cream: brows, cheeks, legs (black and tan). */
  points?: number;
  /** A warmer tint along the back, ears and tail (cream coats are never one flat colour). */
  tint?: number;
  /** How fluffy: ruff, cheeks, belly, tail (1 = an ordinary shiba's). */
  fluff?: number;
  /** A sleek coat with just a soft chest instead: how long its locks are (px). */
  chest?: number;
  /** Eyes this much bigger than Miwa's. */
  eye?: number;
  /** Head this much bigger for the body, one ear still flopped over. */
  puppy?: { head: number };
}

/** Miwa: red, and nobody else is. Sleek, with just a soft chest and toes. */
export const MIWA: ShibaCoat = {
  ...PALETTE.shiba,
  chest: 5,
};

/** Kuro, black and tan: "four eyes", the old name for those tan brows. */
export const KURO: ShibaCoat = {
  fur: 0x38363c,
  furShade: 0x27262b,
  cream: 0xf0e4cf,
  creamShade: 0xd3c4aa,
  nose: 0x131215,
  collar: 0xd9b84f,
  tag: 0xe9edf0,
  rim: 0xa5794c,
  points: 0xb98650,
  fluff: 1,
  eye: 1.1,
};
/** Goma, sesame: tawny with black tips. */
export const GOMA: ShibaCoat = {
  fur: 0xb58f6b,
  furShade: 0x8a6a4e,
  cream: 0xf2e5cf,
  creamShade: 0xd9c7a9,
  nose: 0x1c1817,
  collar: 0x3f5686,
  tag: 0xe9edf0,
  tips: 0x4b413c,
  fluff: 1,
  eye: 1.1,
};
/** Mochi, cream with toasted edges, and mostly fluff. */
export const MOCHI: ShibaCoat = {
  fur: 0xf3e7d2,
  furShade: 0xd8c6a8,
  cream: 0xfffcf5,
  creamShade: 0xe3d6c0,
  nose: 0x2b2220,
  collar: 0x6f9a7e,
  tag: 0xe8b64a,
  tint: 0xdfc096,
  fluff: 1.8,
  eye: 1.1,
};
/** Kinako, toasted gold (well short of Miwa's orange), and still a puppy. */
export const KINAKO: ShibaCoat = {
  fur: 0xdfbb7b,
  furShade: 0xb99459,
  cream: 0xfdf4e2,
  creamShade: 0xe0cfae,
  nose: 0x2a1f1a,
  collar: 0x7a5a92,
  tag: 0xe9edf0,
  tint: 0xc99a58,
  fluff: 0.8,
  eye: 1.25,
  puppy: { head: 1.24 },
};

/** Officer Kuma, silver sesame: a grey old hand, whiskers and all. */
export const KUMA: ShibaCoat = {
  fur: 0x8e8b8a,
  furShade: 0x6b6968,
  cream: 0xf3efe8,
  creamShade: 0xd6d1c9,
  nose: 0x1a1a1c,
  collar: 0x2c3e5e,
  tag: 0xe8b64a,
  tips: 0x45454a,
  fluff: 1.2,
  eye: 1,
};

/** A colour `t` of the way from `a` to `b` (0xRRGGBB). */
export function mixColor(a: number, b: number, t: number): number {
  const ch = (shift: number) =>
    Math.round(lerp((a >> shift) & 0xff, (b >> shift) & 0xff, t)) << shift;
  return ch(16) | ch(8) | ch(0);
}

/** The torso: centre and radii (px). */
const BODY = { y: -74, rx: 72, ry: 32 } as const;
const onBody = (deg: number, k = 1): readonly [number, number] => {
  const a = (deg * Math.PI) / 180;
  return [BODY.rx * k * Math.cos(a), BODY.y + BODY.ry * k * Math.sin(a)];
};

/** One lock of fur from (x, y), its tip `len` px off toward `deg` (screen degrees). */
export function lock(
  g: Graphics,
  x: number,
  y: number,
  deg: number,
  len: number,
  w: number,
  color: number,
): void {
  const a = (deg * Math.PI) / 180;
  const [c, s] = [Math.cos(a), Math.sin(a)];
  const at = (f: number, side: number) => [x + c * f - s * side, y + s * f + c * side] as const;
  g.moveTo(...at(0, -w))
    .quadraticCurveTo(...at(len * 0.65, -w * 0.9), ...at(len, 0))
    .quadraticCurveTo(...at(len * 0.45, w * 0.9), ...at(0, w))
    .closePath()
    .fill(color);
}

/** A colour laid over the back from neck to rump, its lower edge broken into locks. */
function overBack(g: Graphics, low: number, tooth: number, color: number): void {
  const [from, to] = [192, 330];
  g.moveTo(...onBody(from));
  for (let d = from + 6; d <= to; d += 6) g.lineTo(...onBody(d));
  // Back along the lower edge, shoulder to rump: every lock lies down and back.
  const [x0, y0] = onBody(to);
  const [x1, y1] = onBody(from);
  const n = 9;
  let [px, py] = [x0, y0];
  for (let i = 1; i <= n; i++) {
    const t = i / n;
    const x = lerp(x0, x1, t);
    const y = lerp(y0, y1, t) + low * Math.sin(Math.PI * Math.min(1, t * 1.04));
    const deep = tooth * (i % 2 ? 1 : 0.6) * Math.sin(Math.PI * Math.min(1, t + 0.05));
    g.quadraticCurveTo((px + x) / 2 + 2, (py + y) / 2 + deep * 0.4, x - 2, y + deep);
    g.lineTo(x, y);
    [px, py] = [x, y];
  }
  g.closePath().fill(color);
}

/** The torso, in its own frame (feet at y = 0, facing right). */
export function drawTorso(g: Graphics, coat: ShibaCoat): void {
  const { fur, cream, tips, points, tint, fluff } = coat;
  if (fluff === undefined) {
    g.ellipse(0, BODY.y, BODY.rx, BODY.ry).fill(fur).ellipse(6, -54, 54, 14).fill(cream);
    return;
  }
  // Fur past the outline: rump and back (lying backward), so it isn't a smooth egg.
  for (const d of [150, 163, 176, 189, 202]) {
    const [x, y] = onBody(d, 0.95);
    lock(g, x, y, d - 34, 9 + 5 * fluff, 8, fur);
  }
  g.ellipse(0, BODY.y, BODY.rx, BODY.ry).fill(fur);
  // Light from above: the flank darkens toward the belly before the cream begins.
  const low = points ?? mixColor(fur, coat.furShade, 0.28);
  g.ellipse(4, -58, 58, 15.5).fill(points ? mixColor(fur, points, 0.6) : low);
  g.ellipse(6, -53.5, 53, 12.5).fill(cream);
  // (Its top edge feathers back into the flank: long locks lying toward the tail.)
  for (const [x, y, len] of [
    [34, -61, 24],
    [16, -62.5, 20],
    [0, -61, 26],
    [-17, -61.5, 20],
    [-30, -58.5, 18],
  ] as const)
    lock(g, x, y, 187, len, 5.5, cream);
  // …and hangs below in soft locks.
  for (const [i, x] of [-34, -17, 0, 17, 33].entries())
    lock(g, x, -46 + Math.abs(x) * 0.05, 118, 5 + 5 * fluff - (i % 2) * 2, 8, cream);
  if (tint !== undefined) {
    overBack(g, 9, 5, mixColor(fur, tint, 0.3));
    overBack(g, -1, 4, mixColor(fur, tint, 0.55));
  }
  if (tips !== undefined) {
    overBack(g, 26, 8, mixColor(fur, tips, 0.24));
    overBack(g, 13, 8, mixColor(fur, tips, 0.5));
    overBack(g, 0, 6, mixColor(fur, tips, 0.78));
  }
}

/** A crescent along the tail's curl: widest in the middle, running out at both ends. */
function crescent(
  g: Graphics,
  from: number,
  to: number,
  r: number,
  w: number,
  color: number,
): void {
  const at = (t: number, k: number): readonly [number, number] => {
    const a = Math.PI * lerp(from, to, t);
    const rr = r + k * w * Math.sqrt(Math.sin(Math.PI * t));
    return [6 + rr * Math.cos(a), -20 + rr * Math.sin(a)];
  };
  const n = 18;
  g.moveTo(...at(0, 0));
  for (let i = 1; i <= n; i++) g.lineTo(...at(i / n, 0.5));
  for (let i = n - 1; i > 0; i--) g.lineTo(...at(i / n, -0.5));
  g.closePath().fill(color);
}

/** The curl of the tail, in the tail's frame. */
export function drawTail(g: Graphics, coat: ShibaCoat): void {
  const { fur, cream, tips, points, tint, fluff, puppy } = coat;
  if (fluff === undefined) {
    g.arc(6, -20, 20, Math.PI * 0.35, Math.PI * 2.05)
      .stroke({ width: 18, color: fur, cap: 'round' })
      // (The pale underside of the curl: a soft blend, not a crisp cream stripe.)
      .arc(6, -20, 20, Math.PI * 1.15, Math.PI * 1.7)
      .stroke({ width: 5, color: mixColor(fur, cream, 0.42), cap: 'round' });
    return;
  }
  const w = (puppy ? 14 : 17) + 2.5 * fluff;
  const over = tips ?? tint;
  // A few long locks lying along the outside of the curl, and a brush at the tip.
  for (const [d, len] of [
    [172, 15],
    [214, 19],
    [258, 16],
    [298, 20],
    [338, 15],
  ] as const) {
    const a = (d * Math.PI) / 180;
    const r = 20 + w / 2 - 5;
    const color = over && d > 180 ? mixColor(fur, over, tips ? 0.62 : 0.4) : fur;
    lock(
      g,
      6 + r * Math.cos(a),
      -20 + r * Math.sin(a),
      d + 76,
      len * (0.7 + 0.3 * fluff),
      6,
      color,
    );
  }
  // (Start the curl afresh: carried on from the last lock, it's stroked straight across the middle.)
  g.beginPath()
    .arc(6, -20, 20, Math.PI * 0.35, Math.PI * 2.05)
    .stroke({ width: w, color: fur, cap: 'round' });
  if (over !== undefined)
    crescent(g, 0.95, 2.05, 20 + w / 2 - 5, 11, mixColor(fur, over, tips ? 0.62 : 0.4));
  crescent(g, 1.05, 1.8, 19, 7, mixColor(points ?? fur, cream, points ? 0.25 : 0.45));
}

/** One ear, base at y = 0. A puppy's `flopped` one folds over halfway up. */
export function drawEar(
  g: Graphics,
  fur: number,
  cream: number,
  shade: number,
  flopped: boolean,
): Graphics {
  if (flopped)
    // Up to the fold, then the tip hanging forward over it.
    return g
      .moveTo(-13, 0)
      .quadraticCurveTo(-10, -13, -5, -18)
      .quadraticCurveTo(3, -22, 9, -14)
      .quadraticCurveTo(12, -8, 13, 0)
      .closePath()
      .fill(fur)
      .moveTo(-5.5, -18)
      .quadraticCurveTo(4, -23, 11, -15)
      .quadraticCurveTo(17, -8, 15.5, -1)
      .quadraticCurveTo(14, 1.5, 11, 0)
      .quadraticCurveTo(2, -6, -5.5, -18)
      .closePath()
      .fill(shade);
  // A shiba's ear: a thick, wide base, gently curved sides and a softly rounded
  // tip; the cream cup sits low inside, with a broad rim of fur round it.
  return g
    .moveTo(-13, 0)
    .quadraticCurveTo(-10, -16, -1.5, -25.5)
    .quadraticCurveTo(1.5, -28.5, 4, -25)
    .quadraticCurveTo(10.5, -13, 13, 0)
    .closePath()
    .fill(fur)
    .moveTo(-6.5, -1.5)
    .quadraticCurveTo(-4.5, -11, 0.5, -17)
    .quadraticCurveTo(5, -10, 6.5, -1.5)
    .closePath()
    .fill(cream);
}

/** Locks along the front of the chest, in profile (the chest's frame: see ShibaView.bibSide). */
export function drawRuff(g: Graphics, coat: ShibaCoat): void {
  const { cream, fluff, chest = 0 } = coat;
  const len = fluff === undefined ? chest : 7 + 5 * fluff;
  if (len <= 0) return;
  for (const d of [-34, -16, 2, 20, 38]) {
    const a = (d * Math.PI) / 180;
    const [x, y] = [-48 + 68 * Math.cos(a), -4 + 29 * Math.sin(a)];
    lock(g, x, y, d + 62, len, 7, cream);
  }
}

/** …and round the bottom of it, seen from in front. */
export function drawBib(g: Graphics, coat: ShibaCoat): void {
  const { cream, fluff, chest = 0 } = coat;
  const len = fluff === undefined ? chest : 5 + 5 * fluff;
  if (len > 0)
    for (const d of [25, 47, 69, 90, 111, 133, 155]) {
      const a = (d * Math.PI) / 180;
      lock(g, 19 * Math.cos(a), 22 * Math.sin(a), lerp(90, d, 0.6), len, 6, cream);
    }
  g.ellipse(0, 0, 22, 26).fill(cream);
}

/** The skull (a sphere: the same from any angle, so its markings must be too), round (0, 0). */
export function drawCrown(g: Graphics, coat: ShibaCoat): void {
  const { fur, tips, tint } = coat;
  const over = tips ?? tint;
  if (over === undefined) return;
  // A dark crown, down to just above the brows, in soft steps with a widow's peak.
  const steps: readonly (readonly [from: number, low: number, t: number])[] = tips
    ? [
        [16, -17, 0.24],
        [28, -22, 0.5],
        [42, -28, 0.78],
      ]
    : [[34, -24, 0.35]];
  for (const [from, low, t] of steps) {
    const a = (from * Math.PI) / 180;
    const [x, y] = [31 * Math.cos(a), -31 * Math.sin(a)];
    g.moveTo(-x, y)
      .arc(0, 0, 31, Math.PI + a, 2 * Math.PI - a)
      .quadraticCurveTo(x * 0.62, low - 5, x * 0.3, low - 4)
      .quadraticCurveTo(x * 0.1, low - 2, 0, low + 4)
      .quadraticCurveTo(-x * 0.1, low - 2, -x * 0.3, low - 4)
      .quadraticCurveTo(-x * 0.62, low - 5, -x, y)
      .fill(mixColor(fur, over, t));
  }
}

/** One cheek, round (0, 0), facing right. */
export function drawCheek(g: Graphics, coat: ShibaCoat): void {
  const { cream, points, fluff } = coat;
  if (fluff !== undefined) {
    const edge = points ?? cream;
    // Tufts swept back along the jaw.
    lock(g, -9, 1, 158, 9 + 4 * fluff, 6, edge);
    lock(g, -7, 6, 138, 8 + 4 * fluff, 6, edge);
    if (points !== undefined) g.ellipse(-1, -1, 18, 14).fill(points);
  }
  g.ellipse(0, 0, 16, 12).fill(cream);
  if (coat.puppy) g.ellipse(-4, -3, 6, 3.8).fill({ color: 0xe9a08c, alpha: 0.5 });
}

/** An open eye. */
export function drawEye(g: Graphics, coat: ShibaCoat): void {
  const { nose, rim, eye } = coat;
  const r = 4.2 * (eye ?? 1);
  if (rim !== undefined) g.ellipse(0, 0.5, r + 1.3, r + 1).fill(rim);
  g.circle(0, 0, r)
    .fill(nose)
    .circle(r * 0.36, -r * 0.36, r * 0.34)
    .fill(0xffffff);
  if (eye !== undefined)
    g.circle(-r * 0.34, r * 0.4, r * 0.18).fill({ color: 0xffffff, alpha: 0.7 });
}
