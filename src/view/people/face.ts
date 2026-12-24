import type { Graphics } from 'pixi.js';
import { clamp, clamp01, lerp, smoothstep } from '@/core/math';
import { HEAD_R } from '../OwnerFacing';
import { shade } from '../palette';
import type { Look } from './cast';

const EYE = 0x2a1d18;
const LIP = 0xa65f52;
const MOUTH = 0x6e3a3a;
const BLUSH = 0xec9c8a;
const FRAME = 0x3b4048;

/** Where the head's turned to: a point X out from its midline and Z toward us, on screen. */
export class Turned {
  constructor(
    readonly c: number,
    readonly s: number,
  ) {}
  x(X: number, Z: number): number {
    return X * this.c + Z * this.s;
  }
  /** Toward us (+) or round the back. */
  z(X: number, Z: number): number {
    return Z * this.c - X * this.s;
  }
  /** Which way they face, −1..1: swings over quickly just off centre, never in one step. */
  get way(): number {
    return clamp((this.s + 0.12) / 0.1, -1, 1);
  }
  /** How much of something on side `k` of the head still shows (1) before it's gone round (0). */
  shows(k: number): number {
    return smoothstep(clamp01((0.62 - k * this.s) / 0.32));
  }
}

export interface Expression {
  blink: boolean;
  /** 0 = a small smile, 1 = delighted: mouth open, brows up. */
  joy: number;
  /** 1 = cross: brows down in the middle, and a frown (or a shout, `joy` for how loud). */
  cross?: number;
  /** The hat's been lifted this far off (px). */
  hatLift: number;
  /** A passenger's little hops (px). */
  petHop: number;
}

/** A head seen from the front, face centre at (0, y): hair, features, hat and all. */
export function drawHead(g: Graphics, look: Look, v: Turned, y: number, e: Expression): void {
  hairBehind(g, look, v, y);
  const f = faceShape(look, v);
  // Ears, then the face (its far cheek narrows as they look round, and the far ear slides
  // out of sight behind it).
  for (const k of [-1, 1] as const) {
    const x = v.x(k * (HEAD_R - 0.5) * (look.face?.width ?? 1), -7);
    g.ellipse(x, y + 1, 4.8, 7.2).fill(shade(look.skin, 0.1));
    if (look.face?.earrings !== undefined) g.circle(x, y + 10, 2.6).fill(look.face.earrings);
  }
  const j = look.face?.jaw ?? 0.5;
  const chinHalf = lerp(0.42, 0.78, j);
  g.moveTo(f.x - f.l, y - 8)
    .bezierCurveTo(f.x - f.l - 1, y - 40, f.x + f.r + 1, y - 40, f.x + f.r, y - 8)
    .bezierCurveTo(
      f.x + f.r,
      y + lerp(12, 20, j),
      f.x + f.r * chinHalf,
      y + 31,
      f.x + v.s * 4,
      y + 31,
    )
    .bezierCurveTo(f.x - f.l * chinHalf, y + 31, f.x - f.l, y + lerp(12, 20, j), f.x - f.l, y - 8)
    .fill(look.skin);
  if (look.face?.beard) beard(g, look, v, y, f);
  hairOver(g, look, v, y);
  features(g, look, v, y, e, f);
  tucked(g, look, v, y);
  hat(g, look, v, y - e.hatLift);
  if (look.headphones !== undefined) headphones(g, look.headphones, v, y);
  if (look.pet === 'sparrow') sparrow(g, v.x(4, 0), y - 47 - e.petHop - e.hatLift, v.way);
}

interface Shape {
  x: number;
  l: number;
  r: number;
}

function faceShape(look: Look, v: Turned): Shape {
  const w = 24.5 * (look.face?.width ?? 1) * (0.78 + 0.22 * v.c);
  const narrow = 1 - 0.18 * Math.abs(v.s);
  return { x: v.x(0, 6), l: v.s > 0 ? w : w * narrow, r: v.s > 0 ? w * narrow : w };
}

function hairBehind(g: Graphics, look: Look, v: Turned, y: number): void {
  const { hair, hairStyle } = look;
  const dark = shade(hair, 0.14);
  const back = -v.s * 9;
  const cap = (grow = 0) =>
    g
      .moveTo(back - 28 - grow, y - 4)
      .bezierCurveTo(
        back - 34 - grow,
        y - 58 - grow,
        back + 34 + grow,
        y - 58 - grow,
        back + 28 + grow,
        y - 4,
      )
      .bezierCurveTo(back + 27 + grow, y + 12, back + 16, y + 17, back, y + 17)
      .bezierCurveTo(back - 16, y + 17, back - 27 - grow, y + 12, back - 28 - grow, y - 4)
      .closePath()
      .fill(hair);
  switch (hairStyle) {
    case 'afro':
      for (const [a, r] of [
        [-2.9, 22],
        [-2.3, 24],
        [-1.57, 26],
        [-0.84, 24],
        [-0.24, 22],
        [0.35, 16],
        [2.8, 16],
      ] as const)
        g.circle(back + Math.cos(a) * 27, y - 14 + Math.sin(a) * 27, r).fill(hair);
      return;
    case 'tufts':
      for (const k of [-1, 1])
        for (const [dx, dy, r] of [
          [27, -8, 9],
          [33, -15, 7.5],
          [32, -2, 7],
          [27, 5, 6],
        ] as const)
          g.circle(v.x(k * dx, -4), y + dy, r).fill(shade(hair, 0.06));
      return;
    case 'balding':
      return;
    case 'bun':
      g.circle(back * 1.4, y - 53, 16).fill(dark);
      g.moveTo(back * 1.4 + 9 * Math.cos(-2.6), y - 53 + 9 * Math.sin(-2.6))
        .arc(back * 1.4, y - 53, 9, -2.6, -0.6)
        .stroke({
          width: 1.8,
          color: shade(hair, -0.12),
          cap: 'round',
        });
      break;
    case 'updo':
      // Swept up and wide, a big coil on top.
      g.ellipse(back * 1.3, y - 47, 23, 17).fill(dark);
      g.ellipse(back - 24, y - 14, 13, 19)
        .ellipse(back + 24, y - 14, 13, 19)
        .fill(hair);
      break;
    case 'topknot':
    case 'chonmage':
      g.ellipse(back * 1.4, y - 52, hairStyle === 'topknot' ? 11 : 8, 11).fill(dark);
      break;
    case 'pigtails':
      for (const k of [-1, 1]) {
        const x = v.x(k * 28, -4);
        g.moveTo(x - k * 5, y - 14)
          .bezierCurveTo(x + k * 20, y - 22, x + k * 27, y + 12, x + k * 13, y + 30)
          .bezierCurveTo(x + k * 9, y + 22, x - k * 1, y + 6, x - k * 5, y - 14)
          .fill(dark);
      }
      break;
    case 'wavy':
      for (const k of [-1, 1])
        g.moveTo(back + k * 12, y - 30)
          .bezierCurveTo(back + k * 40, y - 32, back + k * 30, y - 4, back + k * 37, y + 8)
          .bezierCurveTo(back + k * 43, y + 20, back + k * 29, y + 25, back + k * 35, y + 37)
          .bezierCurveTo(back + k * 30, y + 46, back + k * 13, y + 42, back + k * 10, y + 30)
          .closePath()
          .fill(dark);
      break;
    case 'bob':
      g.moveTo(back - 30, y - 18)
        .bezierCurveTo(back - 36, y + 4, back - 34, y + 20, back - 28, y + 25)
        .quadraticCurveTo(back, y + 30, back + 28, y + 25)
        .bezierCurveTo(back + 34, y + 20, back + 36, y + 4, back + 30, y - 18)
        .fill(dark);
      break;
    default:
  }
  cap(hairStyle === 'bob' || hairStyle === 'wavy' ? 2 : 0);
  // Behind the temples too, so nothing shows between fringe and cheek as they turn.
  g.ellipse(v.x(0, 5), y - 14, 25.5 * Math.max(1, look.face?.width ?? 1), 20).fill(hair);
}

function hairOver(g: Graphics, look: Look, v: Turned, y: number): void {
  const { hair } = look;
  // (Spikes and quiffs are squashed flat under a proper hat.)
  const hairStyle =
    look.hat &&
    look.hat !== 'headband' &&
    (look.hairStyle === 'messy' || look.hairStyle === 'quiff')
      ? 'short'
      : look.hairStyle;
  const top = v.x(0, 5);
  const W = 26 * Math.max(1, look.face?.width ?? 1);
  const light = shade(hair, -0.14);
  const shine = () =>
    g
      .moveTo(top - 16, y - 33)
      .quadraticCurveTo(top - 2, y - 41, top + 13, y - 35)
      .stroke({ width: 2.4, color: light, alpha: 0.7, cap: 'round' });
  /** The crown, down to a hairline through these points (left to right). */
  const crown = (line: readonly (readonly [number, number])[], h = 57) => {
    g.moveTo(top - W, y - 8).bezierCurveTo(top - W - 6, y - h, top + W + 6, y - h, top + W, y - 8);
    for (const [x, dy] of [...line].reverse()) g.lineTo(v.x(x, 20), y + dy);
    g.closePath().fill(hair).stroke({ width: 2, color: hair, join: 'round' });
  };
  switch (hairStyle) {
    case 'balding':
    case 'tufts':
      for (const k of [-1, 1])
        if (v.shows(k) > 0)
          g.ellipse(v.x(k * (19 + 6 * v.shows(k)), -2), y - 6, 6 * v.shows(k), 12).fill(hair);
      return;
    case 'quiff':
      crown([
        [-22, -17],
        [-10, -25],
        [8, -26],
        [22, -17],
      ]);
      g.moveTo(top - 21, y - 27)
        .bezierCurveTo(top - 30, y - 56, top - 2, y - 66, top + 24, y - 56)
        .bezierCurveTo(top + 32, y - 48, top + 24, y - 32, top + 12, y - 28)
        .bezierCurveTo(top, y - 34, top - 12, y - 30, top - 21, y - 27)
        .fill(hair);
      g.moveTo(top - 14, y - 38)
        .bezierCurveTo(top - 10, y - 50, top + 6, y - 54, top + 18, y - 49)
        .stroke({ width: 2.4, color: light, alpha: 0.7, cap: 'round' });
      return;
    case 'messy':
      crown([
        [-24, -9],
        [-19, -20],
        [-15, -12],
        [-9, -23],
        [-3, -14],
        [3, -24],
        [9, -15],
        [15, -23],
        [20, -12],
        [24, -9],
      ]);
      for (const [x, dx, h] of [
        [-17, -9, 11],
        [-6, -4, 14],
        [6, 5, 13],
        [16, 10, 9],
      ] as const) {
        // (Rooted well inside the crown, which falls away to the sides.)
        const root = y - 36 + 0.035 * x * x;
        g.poly([top + x - 9, root + 2, top + x + dx, y - 43 + 0.02 * x * x - h, top + x + 9, root])
          .fill(hair)
          .stroke({ width: 1.5, color: hair, join: 'round' });
      }
      shine();
      return;
    case 'bob':
      crown([
        [-23, -13],
        [-12, -15],
        [0, -15.5],
        [12, -15],
        [23, -13],
      ]);
      for (const k of [-1, 1]) {
        // (The far side draws in to nothing at the cheek's edge.)
        const u = v.shows(k);
        if (u > 0)
          g.moveTo(v.x(k * lerp(20, 27, u), lerp(12, 4, u)), y - 20)
            .quadraticCurveTo(
              v.x(k * lerp(20, 30, u), lerp(11, 6, u)),
              y + 6,
              v.x(k * lerp(20, 23, u), lerp(10, 8, u)),
              y + 10 + 12 * u,
            )
            .lineTo(v.x(k * 20, 10), y + 10)
            .lineTo(v.x(k * 20, 12), y - 18)
            .fill(hair);
      }
      shine();
      return;
    case 'afro':
      crown(
        [
          [-24, -10],
          [-18, -21],
          [-8, -25],
          [8, -25],
          [18, -21],
          [24, -10],
        ],
        52,
      );
      return;
    case 'chonmage':
    case 'topknot':
    case 'updo': {
      crown([
        [-24, -8],
        [-20, -21],
        [-9, -28],
        [9, -28],
        [20, -21],
        [24, -8],
      ]);
      for (const x of [-13, 0, 13])
        g.moveTo(top + x, y - 30)
          .quadraticCurveTo(top + x * 0.8, y - 40, top + x * 0.3, y - 47)
          .stroke({ width: 1.6, color: light, alpha: 0.55, cap: 'round' });
      return;
    }
    default: {
      const part = hairStyle === 'short' ? 9 : -4;
      g.moveTo(top - W, y - 8)
        .bezierCurveTo(top - W - 6, y - 57, top + W + 6, y - 57, top + W, y - 8)
        .bezierCurveTo(top + W - 2, y - 20, top + 18, y - 25, v.x(part, 20), y - 27)
        .bezierCurveTo(top - 8, y - 23, top - W + 4, y - 21, top - W, y - 8)
        .fill(hair);
      shine();
      if (hairStyle === 'pigtails')
        for (const k of [-1, 1]) g.circle(v.x(k * 27, -2), y - 15, 4.6).fill(0x6fa3a0);
    }
  }
}

function beard(g: Graphics, look: Look, v: Turned, y: number, f: Shape): void {
  const full = look.face?.beard === 'full';
  const low = full ? 41 : 31.5;
  const col = look.hair;
  g.moveTo(f.x - f.l, y - 4)
    .bezierCurveTo(f.x - f.l + 1, y + 20, f.x - f.l * 0.7, y + low, f.x + v.s * 5, y + low)
    .bezierCurveTo(f.x + f.r * 0.7, y + low, f.x + f.r - 1, y + 20, f.x + f.r, y - 4)
    .bezierCurveTo(f.x + f.r - 5, y + 8, v.x(12, 20), y + 9, v.x(0, 22), y + 9.5)
    .bezierCurveTo(v.x(-12, 20), y + 9, f.x - f.l + 5, y + 8, f.x - f.l, y - 4)
    .fill(full ? col : { color: shade(col, 0.1), alpha: 0.13 });
}

function features(g: Graphics, look: Look, v: Turned, y: number, e: Expression, f: Shape): void {
  const face = look.face ?? {};
  const nd = v.way;
  const lift = e.joy * 2.2 + (face.eyes === 'bright' || face.eyes === 'lashes' ? 2.5 : 0);
  const browCol = shade(look.hair, 0.12);
  for (const ex of [-9.8, 9.8]) {
    const k = clamp01(v.z(ex, 21) / 21);
    if (k < 0.33) continue;
    const x = v.x(ex, 21);
    const inner = -Math.sign(ex);
    // Brows.
    const bushy = face.brows === 'bushy';
    const cross = e.cross ?? 0;
    const at = (end: number) => (end === inner ? 4.4 * cross : -0.6 - 2.2 * cross);
    g.moveTo(x - 6.5 * k, y - 13.5 - lift + at(-1))
      .quadraticCurveTo(x, y - 16.5 - lift + 3 * cross, x + 6.5 * k, y - 13.5 - lift + at(1))
      .stroke({
        width: bushy ? 4.6 : face.brows === 'thin' ? 1.6 : 2.4,
        color: browCol,
        cap: 'round',
      });
    if (look.glasses === 'sun') continue;
    const ey = y - 3.5;
    if (e.blink || face.eyes === 'smiling')
      // Shut: down for a blink, up for a smile.
      g.moveTo(x - 5 * k, ey + (e.blink ? 0 : 1.5))
        .quadraticCurveTo(x, ey + (e.blink ? 3 : -4.6), x + 5 * k, ey + (e.blink ? 0 : 1.5))
        .stroke({ width: 2.4, color: EYE, cap: 'round' });
    else {
      const big = face.eyes === 'bright' || face.eyes === 'lashes' ? 1.18 : 1;
      const rx = 3.7 * big * (0.75 + 0.25 * k);
      const ry = 4.7 * big;
      g.ellipse(x, ey, rx, ry).fill(EYE);
      g.circle(x + 1.3 * k, ey - 1.8, 1.5 * big).fill(0xffffff);
      if (face.eyes === 'lashes')
        g.moveTo(x - inner * 2, ey - ry + 0.6)
          .quadraticCurveTo(x - inner * 4.6, ey - ry + 1.2, x - inner * 6.4, ey - ry + 0.4)
          .stroke({ width: 1.7, color: EYE, cap: 'round' });
      if (face.eyes === 'sleepy')
        g.rect(x - rx - 1, ey - ry - 1, rx * 2 + 2, ry * 0.75)
          .fill(look.skin)
          .moveTo(x - rx - 0.8, ey - ry * 0.35)
          .lineTo(x + rx + 0.8, ey - ry * 0.35)
          .stroke({ width: 1.7, color: EYE, cap: 'round' });
    }
    if (face.wrinkles)
      for (const w of [0, 3])
        if (v.shows(Math.sign(ex)) > 0)
          g.moveTo(x - inner * 8.5, ey + 1 + w)
            .lineTo(x - inner * 12, ey + w * 1.7)
            .stroke({
              width: 1.1,
              color: shade(look.skin, 0.2),
              alpha: v.shows(Math.sign(ex)),
              cap: 'round',
            });
  }
  // Cheeks.
  for (const bx of [-14.5, 14.5])
    if (v.z(bx, 18) > 1) {
      const round = clamp01((v.z(bx, 18) - 1) / 8);
      const x = clamp(v.x(bx, 18), f.x - f.l + 7.5, f.x + f.r - 7.5);
      g.ellipse(x, y + 8, 5.8 * (0.5 + 0.5 * round), 3.6).fill({
        color: BLUSH,
        alpha: (0.36 + 0.14 * e.joy) * round,
      });
      if (face.freckles)
        for (const [dx, dy] of [
          [-3, -1],
          [0.5, 1],
          [3.2, -1.4],
        ] as const)
          g.circle(x + dx, y + 5.5 + dy, 0.9).fill({ color: shade(look.skin, 0.3), alpha: round });
      if (face.smudge !== undefined && bx < 0)
        g.moveTo(x - 5, y + 6)
          .quadraticCurveTo(x, y + 9, x + 4, y + 5)
          .stroke({ width: 3.6, color: face.smudge, alpha: 0.85 * round, cap: 'round' });
    }
  mouth(g, look, v, y, e);
  // Nose.
  const nx = v.x(0, 26);
  const noseCol = shade(look.skin, 0.13);
  if (face.nose === 'round') g.ellipse(nx, y + 4.5, 5.6, 4.8).fill(noseCol);
  else if (face.nose === 'long')
    g.moveTo(nx - nd * 1.5, y - 5)
      .quadraticCurveTo(nx + nd * 6.5, y + 7, nx - nd * 2.5, y + 8.5)
      .stroke({ width: 2.1, color: shade(look.skin, 0.24), cap: 'round', join: 'round' });
  else if (face.nose === 'button')
    g.moveTo(nx - 3, y + 4.5)
      .quadraticCurveTo(nx, y + 7.5, nx + 3, y + 4.5)
      .stroke({ width: 1.9, color: shade(look.skin, 0.22), cap: 'round' });
  else
    g.moveTo(nx - nd, y + 0.5)
      .quadraticCurveTo(nx + nd * 3.8, y + 6.5, nx - nd * 1.5, y + 8)
      .stroke({ width: 1.9, color: shade(look.skin, 0.22), cap: 'round' });
  if (face.moustache) moustache(g, look, v, y);
  if (look.glasses) glasses(g, look, v, y);
}

function mouth(g: Graphics, look: Look, v: Turned, y: number, e: Expression): void {
  const face = look.face ?? {};
  const mx = v.x(0, 23);
  const w = 8.2 * (0.6 + 0.4 * v.c);
  const my = y + 15;
  if (e.cross) {
    // A frown; or, open, a shout.
    if (e.joy < 0.12)
      g.moveTo(mx - w * 0.9, my + 5)
        .quadraticCurveTo(mx, my - 1.5, mx + w * 0.9, my + 5)
        .stroke({ width: 2.3, color: LIP, cap: 'round' });
    else
      g.ellipse(mx, my + 5, w * 0.72, 3 + 4.5 * e.joy)
        .fill(MOUTH)
        .stroke({ width: 1.8, color: LIP });
    return;
  }
  const grin = face.mouth === 'gap' ? Math.max(0.55, e.joy) : e.joy;
  if (grin < 0.12) {
    const skew = face.mouth === 'smirk' ? 2.6 : 0;
    g.moveTo(mx - w, my + skew)
      .quadraticCurveTo(mx + skew, my + 6.5, mx + w, my - skew * 0.6)
      .stroke({ width: 2.3, color: LIP, cap: 'round' });
    return;
  }
  const d = 4 + 9 * grin;
  const W = w * (1 + 0.14 * grin);
  const shape = () =>
    g
      .moveTo(mx - W, my)
      .quadraticCurveTo(mx, my + 2.5, mx + W, my)
      .bezierCurveTo(mx + W * 0.8, my + d, mx - W * 0.8, my + d, mx - W, my)
      .closePath();
  shape().fill(MOUTH);
  // Teeth along the top (one's missing), a tongue below.
  if (d > 9) g.ellipse(mx, my + d * 0.62, W * 0.45, d * 0.13).fill(0xc98080);
  g.moveTo(mx - W * 0.86, my + 0.6)
    .quadraticCurveTo(mx, my + 3, mx + W * 0.86, my + 0.6)
    .quadraticCurveTo(mx + W * 0.6, my + 4.6, mx, my + 5)
    .quadraticCurveTo(mx - W * 0.6, my + 4.6, mx - W * 0.86, my + 0.6)
    .fill(0xfdf8ee);
  if (face.mouth === 'gap') g.rect(mx + 0.5, my + 1.8, 3, 3.6).fill(MOUTH);
  shape().stroke({ width: 1.6, color: LIP, join: 'round' });
}

function moustache(g: Graphics, look: Look, v: Turned, y: number): void {
  const x = v.x(0, 25);
  const k = 0.7 + 0.3 * v.c;
  const col = look.hair;
  switch (look.face?.moustache) {
    case 'walrus':
      g.moveTo(x, y + 8)
        .bezierCurveTo(x + 9 * k, y + 5, x + 18 * k, y + 12, x + 18 * k, y + 22)
        .bezierCurveTo(x + 12 * k, y + 21, x + 5 * k, y + 21, x, y + 17)
        .bezierCurveTo(x - 5 * k, y + 21, x - 12 * k, y + 21, x - 18 * k, y + 22)
        .bezierCurveTo(x - 18 * k, y + 12, x - 9 * k, y + 5, x, y + 8)
        .fill(col)
        .stroke({ width: 1, color: shade(col, 0.18) });
      break;
    case 'curled':
      for (const e of [-1, 1])
        g.moveTo(x, y + 11)
          .bezierCurveTo(x + e * 6 * k, y + 8, x + e * 11 * k, y + 17, x + e * 18 * k, y + 12)
          .bezierCurveTo(x + e * 22 * k, y + 8, x + e * 18 * k, y + 4, x + e * 15.5 * k, y + 7)
          .stroke({ width: 3.6, color: col, cap: 'round', join: 'round' });
      break;
    default:
      for (const e of [-1, 1])
        g.moveTo(x + e * 1.5, y + 11.5)
          .quadraticCurveTo(x + e * 7 * k, y + 10, x + e * 11.5 * k, y + 13)
          .stroke({ width: 2.2, color: col, cap: 'round' });
  }
}

/**
 * Two lenses of one size, however the head's turned (one drawn smaller for the far eye
 * reads as a mistake), a bridge between them and arms back to the ears.
 */
function glasses(g: Graphics, look: Look, v: Turned, y: number): void {
  const a = v.x(-9.8, 21);
  const b = v.x(9.8, 21);
  const ey = y - 3.5;
  if (look.glasses === 'monocle') {
    // (Always the same eye, whichever way he looks.)
    const near = -1;
    const x = Math.max(a, v.x(0, 6) - 16);
    g.circle(x, ey, 8.2)
      .stroke({ width: 1.9, color: 0xc9a657 })
      .moveTo(x + near * 7, ey + 5)
      .quadraticCurveTo(x + near * 13, y + 22, v.x(near * 12, 10), y + 40)
      .stroke({ width: 1.1, color: 0xc9a657 });
    return;
  }
  const r = Math.min(look.glasses === 'round' ? 8.2 : 9.4, (b - a) / 2 - 0.8);
  if (look.glasses === 'sun')
    for (const x of [a, b])
      g.roundRect(x - r, ey - r * 0.72, r * 2, r * 1.6, r * 0.7)
        .fill(0x23262e)
        .moveTo(x - r * 0.5, ey - r * 0.25)
        .lineTo(x + r * 0.05, ey - r * 0.4)
        .stroke({ width: 1.6, color: 0x8d95a5, cap: 'round' });
  if (look.glasses !== 'sun')
    g.circle(a, ey, r)
      .circle(b, ey, r)
      .fill({ color: 0xffffff, alpha: 0.14 })
      .circle(a, ey, r)
      .circle(b, ey, r);
  g.moveTo(a + r, ey - 1).quadraticCurveTo((a + b) / 2, ey - 3.4, b - r, ey - 1);
  // (An arm shortens to nothing as its side goes round.)
  for (const k of [-1, 1]) {
    const from = (k < 0 ? a : b) + k * r;
    const ear = v.x(k * (HEAD_R - 1), 2);
    if ((ear - from) * k > 0.3) g.moveTo(from, ey - 1).lineTo(ear, ey);
  }
  g.stroke({ width: look.glasses === 'big' ? 2.3 : 1.9, color: FRAME });
}

function tucked(g: Graphics, look: Look, v: Turned, y: number): void {
  const k = -1; // (always the same ear: it doesn't hop across as they look round)
  const x = v.x(k * 24, 6);
  if (look.tucked === 'pencil') {
    g.moveTo(x - k * 1, y - 9)
      .lineTo(x + k * 18, y - 16)
      .stroke({ width: 3.6, color: 0xd9b84f, cap: 'butt' });
    g.moveTo(x - k * 1, y - 9)
      .lineTo(x - k * 5, y - 7.6)
      .stroke({ width: 2.2, color: 0x3a3230, cap: 'round' });
  } else if (look.tucked === 'flower') {
    const up = look.hairStyle === 'updo';
    const fx = v.x(k * (up ? 21 : 23), 8);
    const fy = y - (up ? 32 : 17);
    blossom(g, fx, fy, up ? 6 : 5, look.tuckedColor ?? 0xe8dcf4);
    if (up) {
      blossom(g, fx + k * 9, fy + 9, 4.2, shade(look.tuckedColor ?? 0xe8dcf4, -0.3));
      // A hanging ornament.
      for (const d of [0, 5, 10])
        g.moveTo(fx + k * (2 + d * 0.8), fy + 10)
          .lineTo(fx + k * (2 + d * 0.8), fy + 27 - d * 0.5)
          .stroke({ width: 1.4, color: 0xd9bd62 })
          .circle(fx + k * (2 + d * 0.8), fy + 28 - d * 0.5, 2)
          .fill(0xf0e2a8);
    }
  }
}

export function blossom(g: Graphics, x: number, y: number, r: number, color: number): void {
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
    g.circle(x + Math.cos(a) * r * 0.8, y + Math.sin(a) * r * 0.8, r * 0.62).fill(color);
  }
  g.circle(x, y, r * 0.42).fill(0xe0c067);
}

function headphones(g: Graphics, color: number, v: Turned, y: number): void {
  const x = v.x(0, 0);
  g.moveTo(x - 32 * v.c, y - 6)
    .bezierCurveTo(x - 38 * v.c, y - 66, x + 38 * v.c, y - 66, x + 32 * v.c, y - 6)
    .stroke({ width: 5, color: shade(color, 0.1), cap: 'round' });
  for (const k of [-1, 1]) {
    // (The far cup narrows away round the edge.)
    const u = v.shows(k);
    if (u > 0.02)
      g.roundRect(v.x(k * 31, 0) - 6.5 * u, y - 11, 13 * u, 23, 6 * u)
        .fill(color)
        .roundRect(v.x(k * 27, 0) - 3.5 * u, y - 9, 7 * u, 19, 3.5 * u)
        .fill(0x3a3f4a);
  }
}

function sparrow(g: Graphics, x: number, y: number, d: number): void {
  g.poly([x - d * 9, y - 6, x - d * 21, y - 11, x - d * 19, y - 5]).fill(0x7a6450);
  g.ellipse(x, y - 8, 11.5, 8.5).fill(0xc6ae8e);
  g.ellipse(x - d * 3.5, y - 9, 7.5, 5.4).fill(0x8a7057);
  g.circle(x + d * 8.5, y - 15.5, 6.6).fill(0x9a7a5c);
  g.circle(x + d * 10.5, y - 13.5, 4).fill(0xf0e6d4);
  g.poly([x + d * 14, y - 17, x + d * 19.5, y - 14.8, x + d * 14, y - 13]).fill(0x3f3a36);
  g.circle(x + d * 10, y - 17, 1.4).fill(EYE);
}

function hat(g: Graphics, look: Look, v: Turned, y: number): void {
  if (!look.hat) return;
  const col = look.hatColor ?? 0x6a6f63;
  const dark = shade(col, 0.18);
  const w = Math.max(1, look.face?.width ?? 1);
  const x = v.x(0, 3);
  const peak = v.x(0, 24); // where the brow is, as they look round
  const W = 28 * w;
  switch (look.hat) {
    case 'toque':
      g.moveTo(x - 24 * w, y - 30)
        .lineTo(x - 26 * w, y - 62)
        .bezierCurveTo(x - 48, y - 70, x - 40, y - 100, x - 18, y - 92)
        .bezierCurveTo(x - 10, y - 110, x + 16, y - 109, x + 20, y - 92)
        .bezierCurveTo(x + 44, y - 98, x + 48, y - 68, x + 26 * w, y - 62)
        .lineTo(x + 24 * w, y - 30)
        .fill(col);
      for (const f of [-14, -2, 11])
        g.moveTo(x + f, y - 46)
          .quadraticCurveTo(x + f * 1.2, y - 62, x + f * 1.35, y - 78)
          .stroke({ width: 2, color: dark, alpha: 0.55, cap: 'round' });
      g.moveTo(x - 27 * w, y - 25)
        .quadraticCurveTo(peak, y - 32, x + 27 * w, y - 25)
        .lineTo(x + 26 * w, y - 43)
        .quadraticCurveTo(peak, y - 50, x - 26 * w, y - 43)
        .fill(shade(col, 0.07));
      break;
    case 'flatcap':
      g.moveTo(x - W - 3, y - 20)
        .bezierCurveTo(x - W - 13, y - 56, x + W + 13, y - 60, x + W + 3, y - 20)
        .quadraticCurveTo(x, y - 30, x - W - 3, y - 20)
        .fill(col)
        .circle(x, y - 50, 3)
        .fill(dark);
      g.moveTo(peak - 23, y - 21)
        .quadraticCurveTo(peak, y - 35, peak + 23, y - 21)
        .quadraticCurveTo(peak, y - 15, peak - 23, y - 21)
        .fill(dark);
      break;
    case 'kidcap':
      g.moveTo(x - W, y - 20)
        .bezierCurveTo(x - W - 7, y - 64, x + W + 7, y - 64, x + W, y - 20)
        .quadraticCurveTo(x, y - 28, x - W, y - 20)
        .fill(col);
      g.ellipse(peak, y - 22, 21, 5.5).fill(dark);
      break;
    case 'beanie':
      g.moveTo(x - W, y - 18)
        .bezierCurveTo(x - W - 7, y - 72, x + W + 7, y - 72, x + W, y - 18)
        .closePath()
        .fill(col);
      g.roundRect(x - W - 1, y - 28, W * 2 + 2, 13, 5).fill(dark);
      for (let i = -3; i <= 3; i++)
        g.moveTo(x + i * 8, y - 26)
          .lineTo(x + i * 8, y - 17)
          .stroke({ width: 1.4, color: shade(col, 0.3), alpha: 0.6 });
      break;
    case 'headband':
      // A hachimaki, knotted at the side.
      g.moveTo(v.x(-26 * w, 4), y - 20)
        .quadraticCurveTo(peak, y - 28, v.x(26 * w, 4), y - 20)
        .stroke({ width: 8.5, color: col, cap: 'round' });
      {
        const k = -1; // (always the same side)
        const kx = v.x(k * 27 * w, 2);
        g.poly([kx, y - 22, kx + k * 17, y - 35, kx + k * 13, y - 21])
          .poly([kx, y - 20, kx + k * 18, y - 13, kx + k * 9, y - 8])
          .fill(shade(col, 0.08))
          .circle(kx + k * 1, y - 20, 5)
          .fill(col);
      }
      break;
    case 'straw':
    case 'sunhat':
    case 'boater':
      brimmed(g, x, y, W, col, look.hat);
      break;
    case 'bowler':
      g.moveTo(x - W + 2, y - 26)
        .bezierCurveTo(x - W - 2, y - 72, x + W + 2, y - 72, x + W - 2, y - 26)
        .fill(col)
        .moveTo(x - W + 2, y - 27)
        .quadraticCurveTo(peak, y - 34, x + W - 2, y - 27)
        .lineTo(x + W - 1, y - 36)
        .quadraticCurveTo(peak, y - 43, x - W + 1, y - 36)
        .fill(dark)
        .moveTo(x - W - 10, y - 27)
        .quadraticCurveTo(peak, y - 15, x + W + 10, y - 27)
        .quadraticCurveTo(peak, y - 34, x - W - 10, y - 27)
        .fill(shade(col, -0.1))
        .moveTo(x - 14, y - 52)
        .quadraticCurveTo(x - 4, y - 59, x + 8, y - 57)
        .stroke({ width: 2.4, color: shade(col, -0.25), alpha: 0.7, cap: 'round' });
      break;
    case 'beret':
      g.moveTo(x - W + 3, y - 25)
        .bezierCurveTo(x - W - 22, y - 40, x - 20, y - 66, x + 8, y - 58)
        .bezierCurveTo(x + 32, y - 54, x + W + 6, y - 40, x + W - 2, y - 25)
        .quadraticCurveTo(peak, y - 34, x - W + 3, y - 25)
        .fill(col)
        .moveTo(x + 3, y - 58)
        .lineTo(x + 5, y - 66)
        .stroke({ width: 3, color: dark, cap: 'round' })
        .moveTo(x - W + 4, y - 25)
        .quadraticCurveTo(peak, y - 34, x + W - 3, y - 25)
        .stroke({ width: 3.4, color: dark, cap: 'round' });
      break;
    case 'kerchief':
      g.moveTo(x - W - 1, y - 14)
        .bezierCurveTo(x - W - 6, y - 62, x + W + 6, y - 62, x + W + 1, y - 14)
        .quadraticCurveTo(peak, y - 32, x - W - 1, y - 14)
        .fill(col);
      for (const [dx, dy] of [
        [-15, -34],
        [0, -42],
        [15, -35],
        [-7, -48],
        [8, -49],
      ] as const)
        g.circle(x + dx, y + dy, 1.9).fill(shade(col, -0.5));
      break;
  }
}

/** Straw hats and sun hats: a crown, a ribbon, and a brim we see a little from below. */
function brimmed(
  g: Graphics,
  x: number,
  y: number,
  W: number,
  col: number,
  kind: 'straw' | 'sunhat' | 'boater',
): void {
  const flat = kind === 'boater';
  const brim = W + (flat ? 14 : kind === 'sunhat' ? 27 : 20);
  const h = flat ? 27 : 34;
  g.ellipse(x, y - 24, brim, flat ? 6 : 10).fill(shade(col, 0.22));
  if (flat)
    g.poly([
      x - W + 1,
      y - 26,
      x + W - 1,
      y - 26,
      x + W - 3,
      y - 26 - h,
      x - W + 3,
      y - 26 - h,
    ]).fill(col);
  else
    g.moveTo(x - W + 1, y - 26)
      .bezierCurveTo(x - W + 1, y - 34 - h, x + W - 1, y - 34 - h, x + W - 1, y - 26)
      .fill(col);
  const ribbon = flat ? 0x4f9a8c : kind === 'sunhat' ? 0x6f9f9a : 0x6f7d56;
  g.rect(x - W + 1, y - 38, W * 2 - 2, 9).fill(ribbon);
  g.moveTo(x - brim, y - 26)
    .quadraticCurveTo(x, y - (flat ? 34 : 40), x + brim, y - 26)
    .quadraticCurveTo(x, y - (flat ? 22 : 18), x - brim, y - 26)
    .fill(shade(col, 0.05));
  if (!flat)
    for (const k of [0.62, 0.84])
      g.moveTo(x - brim * k, y - 27)
        .quadraticCurveTo(x, y - 40 + k * 16, x + brim * k, y - 27)
        .stroke({ width: 1.1, color: shade(col, 0.2), alpha: 0.7 });
}

/** How far the hair and hat stand above the face centre (px, unscaled). */
export function headRoom(look: Look): number {
  const hats: Partial<Record<NonNullable<Look['hat']>, number>> = {
    toque: 106,
    bowler: 62,
    beanie: 60,
    beret: 66,
    flatcap: 52,
  };
  const hair = { bun: 69, updo: 64, topknot: 63, chonmage: 63, afro: 67, quiff: 62, messy: 59 };
  const top = Math.max(
    look.hat ? (hats[look.hat] ?? 58) : 47,
    look.hat && look.hat !== 'headband' ? 0 : (hair[look.hairStyle as keyof typeof hair] ?? 47),
  );
  return top + (look.pet === 'sparrow' ? 20 : 0);
}
