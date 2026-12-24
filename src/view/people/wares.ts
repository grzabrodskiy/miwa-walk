import type { Graphics } from 'pixi.js';
import { shade } from '../palette';
import type { HandPose } from '../rig/hands';
import type { Held } from './cast';
import { blossom } from './face';

/** One arm's part in it: wrist, elbow, and which way the hand points (px; +x = outward). */
export interface ArmShape {
  wrist: readonly [number, number];
  elbow?: readonly [number, number];
  aim?: readonly [number, number];
  pose: HandPose;
}

export interface Carry extends ArmShape {
  /** Where the thing itself is, if it isn't in the palm. */
  at?: readonly [number, number];
  /** The arm goes over the thing, not under it. */
  over: boolean;
  /** The other arm's part, when it isn't waving. */
  other?: ArmShape;
  /** With the other hand busy, how this one manages alone (`at`: in the palm, if not said). */
  alone?: ArmShape & Pick<Carry, 'at' | 'over'>;
}

// The ways people hold things. On the flat of a hand, held out at the side…
const PALM = {
  wrist: [62, -258],
  elbow: [41, -246],
  aim: [1, -0.12],
  pose: 'relaxed',
  over: false,
} as const;
// …hugged in the crook of an arm, the forearm across the front of it…
const HUG = {
  wrist: [31, -238],
  elbow: [50, -251],
  aim: [-1, 0.06],
  pose: 'relaxed',
  over: true,
} as const;
// …upright in a fist at the side…
const STICK = {
  wrist: [55, -260],
  elbow: [41, -243],
  aim: [1, -0.15],
  pose: 'grip',
  over: true,
} as const;
// …hanging from a straight arm.
const HANG = { wrist: [47, -192], pose: 'grip', over: true } as const;
/** At both ends, a hand each. */
const both = (wrist: ArmShape['wrist'], elbow: ArmShape['wrist'], at: ArmShape['wrist']): Carry => {
  const arm = { wrist, elbow, aim: [-1, 0.04], pose: 'grip' } as const;
  return { ...arm, at, over: true, other: arm };
};

export const CARRY: Record<Held, Carry> = {
  baguettes: { ...HUG, at: [20, -230] },
  bouquet: { ...HUG, wrist: [27, -238], at: [17, -228] },
  biscuits: { ...HUG, at: [23, -222] },
  books: { ...HUG, wrist: [26, -224], elbow: [49, -241], at: [20, -244] },
  cake: PALM,
  coffee: PALM,
  ramen: PALM,
  cheese: { ...PALM, wrist: [60, -250] },
  // (One-handed, on the hip in the crook of an arm.)
  crate: {
    ...both([57, -213], [52, -262], [0, -214]),
    alone: {
      wrist: [47, -211],
      elbow: [65, -258],
      aim: [-1, 0.16],
      pose: 'relaxed',
      at: [36, -214],
      over: true,
    },
  },
  // (One-handed, as a waiter does.)
  teatray: { ...both([60, -240], [49, -272], [0, -234]), alone: PALM },
  camera: both([45, -268], [49, -232], [0, -268]),
  paintbrush: STICK,
  gelato: STICK,
  fan: { ...STICK, wrist: [54, -266] },
  balloon: STICK,
  net: { ...STICK, wrist: [54, -246], elbow: [40, -250] },
  parasol: { ...STICK, wrist: [37, -258], elbow: [46, -244], aim: [-1, -0.12] },
  // Held up against the chest, for everyone to see.
  vinyl: { ...HUG, wrist: [31, -227], elbow: [50, -243], at: [18, -224] },
  puppet: { ...STICK, wrist: [56, -292], elbow: [48, -250], aim: [0.5, 0.86] },
  bento: { ...HANG, wrist: [46, -206] },
  wateringcan: HANG,
  cane: HANG,
  // Fretting from under the neck, the other forearm over the body to strum.
  guitar: {
    wrist: [57, -258],
    elbow: [45, -236],
    aim: [0.12, -1],
    pose: 'grip',
    over: true,
    other: { wrist: [31, -247], elbow: [53, -262], aim: [-0.92, 0.4], pose: 'relaxed' },
  },
  briefcase: HANG,
  tote: HANG,
  parcels: HANG,
  strappedbooks: HANG,
};

/** What a free hand does with itself. */
export const IDLE: Record<'hip' | 'strap' | 'clasp', ArmShape> = {
  hip: { wrist: [40, -249], elbow: [65, -270], aim: [-0.42, 0.9], pose: 'relaxed' },
  strap: { wrist: [25, -272], elbow: [60, -254], aim: [-0.75, -0.66], pose: 'grip' },
  clasp: { wrist: [27, -244], elbow: [47, -258], aim: [-1, 0.1], pose: 'relaxed' },
};

/** Getting a glove back: a hand held out low for it, up for a look, down by their side. */
export const GLOVE_ARMS: Record<'ask' | 'show' | 'keep', ArmShape> = {
  ask: { wrist: [76, -205], elbow: [59, -259], aim: [0.75, 0.66], pose: 'relaxed' },
  show: { wrist: [70, -286], elbow: [54, -243], aim: [0.9, -0.42], pose: 'grip' },
  keep: { wrist: [47, -196], elbow: [44, -254], aim: [0.1, 1], pose: 'grip' },
};

/** Holding an umbrella up. */
export const UMBRELLA_ARM: ArmShape = {
  wrist: [42, -284],
  elbow: [45, -248],
  aim: [0.95, -0.3],
  pose: 'grip',
};

const WOOD = 0x8a6a45;

export interface WarePose {
  /** The middle of the fist, the flat of the palm, or wherever CARRY says it is. */
  x: number;
  y: number;
  /** Which side of the body it's on (+1 = right), and the time (s). */
  side: -1 | 1;
  t: number;
  /** 0..1: pleased to see Miwa (a puppet dances harder, a parasol twirls). */
  joy: number;
}

/** Whatever's in their hand. `back` is behind the person, `front` over them. */
export function drawWare(back: Graphics, front: Graphics, held: Held, p: WarePose): void {
  const { x, y, side: o, t } = p;
  const g = front;
  switch (held) {
    case 'baguettes': {
      for (const [dx, h, a] of [
        [-9, 84, -0.1],
        [2, 98, 0.02],
        [12, 80, 0.14],
      ] as const) {
        const tx = x + dx + a * h;
        g.moveTo(x + dx, y - 10)
          .lineTo(tx, y - h)
          .stroke({ width: 14, color: 0xc79a58, cap: 'round' });
        for (let i = 0; i < 4; i++) {
          const k = 0.45 + i * 0.16;
          const cx = x + dx + a * h * k;
          const cy = y - 10 - (h - 10) * k;
          g.moveTo(cx - 4, cy + 2.5)
            .lineTo(cx + 4, cy - 2.5)
            .stroke({ width: 2.4, color: 0xf0d9a4, cap: 'round' });
        }
      }
      g.poly([x - 21, y - 36, x + 22, y - 36, x + 17, y + 24, x - 16, y + 24])
        .fill(0xe4d3b0)
        .poly([
          x - 21,
          y - 36,
          x - 12,
          y - 31,
          x - 3,
          y - 37,
          x + 7,
          y - 31,
          x + 15,
          y - 37,
          x + 22,
          y - 32,
          x + 22,
          y - 28,
          x - 21,
          y - 28,
        ])
        .fill(0xf2e6ca);
      break;
    }
    case 'cake':
      plate(g, x, y - 12, 27);
      g.roundRect(x - 20, y - 39, 40, 25, 4).fill(0xf6ead9);
      g.rect(x - 20, y - 28, 40, 4).fill(0xc79ab8);
      g.moveTo(x - 20, y - 36)
        .quadraticCurveTo(x - 15, y - 26, x - 10, y - 36)
        .quadraticCurveTo(x - 5, y - 24, x, y - 36)
        .quadraticCurveTo(x + 5, y - 26, x + 10, y - 36)
        .quadraticCurveTo(x + 15, y - 24, x + 20, y - 36)
        .lineTo(x + 18, y - 42)
        .lineTo(x - 18, y - 42)
        .fill(0xe8c2d6);
      for (const d of [-12, 0, 12])
        g.circle(x + d, y - 45, 4.4)
          .fill(0x8a6bab)
          .circle(x + d - 1.3, y - 46.4, 1.2)
          .fill(0xe8def2);
      break;
    case 'coffee':
      plate(g, x, y - 11, 19);
      g.ellipse(x + o * 13, y - 24, 6, 6).stroke({ width: 3, color: 0xfbf6ec });
      g.moveTo(x - 14, y - 33)
        .lineTo(x + 14, y - 33)
        .bezierCurveTo(x + 13, y - 17, x + 7, y - 13, x, y - 13)
        .bezierCurveTo(x - 7, y - 13, x - 13, y - 17, x - 14, y - 33)
        .fill(0xfbf6ec)
        .ellipse(x, y - 33, 14, 3.8)
        .fill(0x7a5638)
        .ellipse(x, y - 33, 6, 1.8)
        .fill(0xe9d8bb);
      steam(g, x, y - 40, t);
      break;
    case 'teatray': {
      const cx = x;
      g.roundRect(cx - 48, y - 13, 96, 8, 4).fill(0x6d4f3b);
      g.ellipse(cx, y - 13, 48, 6).fill(0x866349);
      g.ellipse(cx - 14, y - 31, 19, 17).fill(0x4f6b66);
      g.ellipse(cx - 14, y - 46, 9, 3.2).fill(0x3d5450);
      g.circle(cx - 14, y - 50, 3).fill(0x3d5450);
      g.moveTo(cx + 3, y - 29)
        .quadraticCurveTo(cx + 13, y - 32, cx + 14, y - 42)
        .stroke({ width: 6, color: 0x4f6b66, cap: 'round' });
      g.moveTo(cx - 27, y - 44)
        .bezierCurveTo(cx - 24, y - 66, cx - 4, y - 66, cx - 1, y - 44)
        .stroke({ width: 3, color: 0xb59a68, cap: 'round' });
      for (const d of [26, 39]) g.roundRect(cx + d - 6, y - 26, 12, 13, 4).fill(0xdfe5d6);
      steam(g, cx + 32, y - 32, t);
      break;
    }
    case 'bouquet': {
      const cx = x;
      for (const [dx, dy, c, r] of [
        [-25, -52, 0xe6c25e, 9],
        [-9, -66, 0xb7a0dc, 10],
        [10, -70, 0xf4efe2, 10],
        [27, -55, 0xdca6c2, 9],
        [-17, -38, 0xf4efe2, 8.5],
        [2, -47, 0xe6c25e, 10.5],
        [19, -38, 0x8fa9dc, 8.5],
      ] as const) {
        g.moveTo(cx, y)
          .lineTo(cx + dx, y + dy)
          .stroke({ width: 2.6, color: 0x5f8259 });
        g.ellipse(cx + dx * 1.14, y + dy + 9, 7, 4.5).fill(0x7aa06a);
        blossom(g, cx + dx, y + dy, r, c);
      }
      g.poly([
        cx - 29,
        y - 33,
        cx - 13,
        y - 27,
        cx + 2,
        y - 34,
        cx + 16,
        y - 27,
        cx + 30,
        y - 34,
        cx + 9,
        y + 27,
        cx - 9,
        y + 27,
      ]).fill(0xeee4d0);
      g.moveTo(cx - 14, y + 5)
        .lineTo(cx + 14, y + 5)
        .stroke({ width: 4, color: 0x9a86c0 });
      break;
    }
    case 'wateringcan': {
      const cx = x + o * 6;
      g.moveTo(cx - 15, y + 16)
        .bezierCurveTo(cx - 13, y - 6, cx + 13, y - 6, cx + 15, y + 16)
        .stroke({ width: 4.5, color: 0x557a8c });
      g.moveTo(cx + o * 15, y + 44)
        .lineTo(cx + o * 45, y + 17)
        .stroke({ width: 7, color: 0x6a94a8, cap: 'round' });
      g.poly([
        cx + o * 37,
        y + 13,
        cx + o * 51,
        y + 26,
        cx + o * 57,
        y + 12,
        cx + o * 47,
        y + 4,
      ]).fill(0x557a8c);
      g.poly([cx - 20, y + 15, cx + 20, y + 15, cx + 23, y + 58, cx - 23, y + 58]).fill(0x7aa6ba);
      g.rect(cx - 21, y + 25, 42, 4).fill(0x557a8c);
      break;
    }
    case 'crate': {
      const cx = x;
      for (const [dx, c] of [
        [-26, 0x7fa25a],
        [-9, 0xa9c078],
        [9, 0x8fb067],
        [26, 0x6f9450],
      ] as const)
        g.circle(cx + dx, y - 27, 12)
          .fill(c)
          .circle(cx + dx - 3, y - 30, 6)
          .fill(shade(c, -0.25));
      // Leeks, and a daikon with its leaves.
      for (const [dx, a] of [
        [-17, -0.22],
        [-5, -0.05],
      ] as const) {
        g.moveTo(cx + dx, y - 20)
          .lineTo(cx + dx + a * 62, y - 76)
          .stroke({ width: 7, color: 0xe6ecd6, cap: 'butt' });
        for (const e of [-9, 0, 9])
          g.moveTo(cx + dx + a * 60, y - 73)
            .lineTo(cx + dx + a * 84 + e, y - 100)
            .stroke({ width: 5, color: 0x6f9450, cap: 'round' });
      }
      g.moveTo(cx + 17, y - 20)
        .lineTo(cx + 25, y - 52)
        .stroke({ width: 13, color: 0xf6f3e8, cap: 'round' });
      for (const e of [-9, 0, 10])
        g.moveTo(cx + 26, y - 57)
          .quadraticCurveTo(cx + 27 + e * 0.5, y - 70, cx + 28 + e * 1.6, y - 77)
          .stroke({ width: 4.5, color: 0x86aa58, cap: 'round' });
      for (const [dy, c] of [
        [-22, 0xc0996a],
        [-4, 0xb58d5e],
      ] as const)
        g.roundRect(cx - 43, y + dy, 86, 16, 2).fill(c);
      g.rect(cx - 41, y - 22, 6, 34)
        .rect(cx + 35, y - 22, 6, 34)
        .fill(0x96734a);
      break;
    }
    case 'ramen':
      g.moveTo(x + o * 6, y - 35).lineTo(x + o * 27, y - 63);
      g.moveTo(x + o * 11, y - 34)
        .lineTo(x + o * 33, y - 60)
        .stroke({ width: 3, color: 0x5a4434, cap: 'round' });
      g.moveTo(x - 29, y - 36)
        .lineTo(x + 29, y - 36)
        .bezierCurveTo(x + 27, y - 16, x + 15, y - 9, x, y - 9)
        .bezierCurveTo(x - 15, y - 9, x - 27, y - 16, x - 29, y - 36)
        .fill(0x3f5a78);
      g.moveTo(x - 27, y - 28)
        .quadraticCurveTo(x, y - 20, x + 27, y - 28)
        .stroke({ width: 3, color: 0xe9e4d4 });
      g.ellipse(x, y - 36, 29, 7)
        .fill(0xf0e8d6)
        .ellipse(x, y - 36, 25, 5.4)
        .fill(0xc99a56);
      g.ellipse(x - 10, y - 38, 8, 4.4)
        .fill(0xfdfaf0)
        .ellipse(x - 10, y - 38, 4, 2.4)
        .fill(0xe6b84a);
      g.poly([x + 1, y - 36, x + 5, y - 49, x + 15, y - 46, x + 11, y - 35]).fill(0x39504a);
      steam(g, x - 6, y - 46, t);
      steam(g, x + 8, y - 48, t + 1.3);
      break;
    case 'bento': {
      // Boxes in a furoshiki, carried by the knot.
      const w = Math.sin(t * 1.6) * 0.04;
      const bx = x + w * 60;
      g.poly([x - 4, y, x + 4, y, bx + 31, y + 25, bx - 31, y + 25]).fill(0x8e80c8);
      g.roundRect(bx - 32, y + 22, 64, 41, 8).fill(0x9c8fd4);
      g.poly([
        bx - 32,
        y + 27,
        bx,
        y + 37,
        bx + 32,
        y + 27,
        bx + 32,
        y + 45,
        bx,
        y + 53,
        bx - 32,
        y + 45,
      ]).fill(0x8073ba);
      for (const [dx, dy] of [
        [-20, 32],
        [19, 34],
        [-9, 57],
        [13, 56],
        [0, 31],
      ] as const)
        blossom(g, bx + dx, y + dy, 3.4, 0xf0eaf8);
      g.poly([x, y - 5, x - 21, y - 21, x - 15, y - 1])
        .poly([x, y - 5, x + 21, y - 21, x + 15, y - 1])
        .fill(0xb0a5e2);
      break;
    }
    case 'books':
      for (const [i, [c, w, h, dx]] of (
        [
          [0x5f7f96, 62, 14, 0],
          [0xc9b06a, 54, 11, -2],
          [0x7c6a9c, 58, 15, 2],
          [0x6f8f6a, 48, 11, -3],
          [0x8a6a52, 44, 13, 2],
        ] as const
      ).entries()) {
        const by = y + 10 - [0, 14, 25, 40, 51][i]! - h;
        g.roundRect(x - w / 2 + dx, by, w, h, 2.5).fill(c);
        g.rect(x - w / 2 + dx + (o > 0 ? 0 : 3), by + 2.5, w - 3, h - 5).fill(0xf4ecd8);
        g.rect(x + dx + (o > 0 ? w / 2 - 9 : -w / 2), by, 9, h).fill(shade(c, 0.14));
      }
      break;
    case 'paintbrush': {
      g.moveTo(x - o * 5, y + 26)
        .lineTo(x + o * 9, y - 48)
        .stroke({ width: 7, color: 0xc49a5e, cap: 'round' });
      g.moveTo(x + o * 7.5, y - 42)
        .lineTo(x + o * 10, y - 56)
        .stroke({ width: 11, color: 0xb9bec6 });
      const tx = x + o * 14;
      g.moveTo(x + o * 10 - 8, y - 55)
        .bezierCurveTo(x + o * 10 - 13, y - 72, tx - 4, y - 78, tx + o * 4, y - 91)
        .bezierCurveTo(tx + 11, y - 76, tx + 10, y - 64, x + o * 10 + 7, y - 56)
        .fill(0x6fa3c8);
      break;
    }
    case 'vinyl':
      g.circle(x + o * 12, y - 28, 28).fill(0x25262c);
      for (const r of [23, 18])
        g.circle(x + o * 12, y - 28, r).stroke({ width: 1, color: 0x4a4c55 });
      g.roundRect(x - 32, y - 60, 62, 62, 3).fill(0xe3c86c);
      g.circle(x - 1, y - 29, 20)
        .fill(0x6a5a94)
        .circle(x - 1, y - 29, 12)
        .fill(0x8fc0b8);
      g.circle(x - 1, y - 29, 4.5).fill(0xf4ecd8);
      break;
    case 'cheese':
      g.ellipse(x, y - 5, 35, 8).fill(0xa98352);
      g.poly([x - 30, y - 7, x + 30, y - 7, x + 30, y - 29, x - 30, y - 19]).fill(0xeccb66);
      g.poly([x - 30, y - 19, x + 30, y - 29, x + 17, y - 39, x - 30, y - 19]).fill(0xf6e196);
      for (const [dx, dy, r] of [
        [-12, -13, 3.2],
        [5, -17, 4.6],
        [20, -13, 3.4],
        [15, -24, 2.4],
      ] as const)
        g.circle(x + dx, y + dy, r).fill(0xcfa648);
      g.moveTo(x + 6, y - 34)
        .lineTo(x + 6, y - 58)
        .stroke({ width: 1.8, color: 0x8a6a45 });
      g.poly([x + 7, y - 58, x + 24, y - 53, x + 7, y - 48]).fill(0x5f8ab0);
      break;
    case 'gelato':
      g.poly([x - 14, y - 27, x + 14, y - 27, x, y + 17]).fill(0xd9ae68);
      for (const k of [-7, 0, 7])
        g.moveTo(x + k - 5, y - 25)
          .lineTo(x + k * 0.4 + 2, y - 4)
          .stroke({ width: 1.3, color: 0xb58a4a });
      for (const [dx, dy, r, c] of [
        [-9, -36, 13, 0xb8d69a],
        [9, -37, 13, 0xf3d9e4],
        [0, -54, 13.5, 0xf6ecc8],
        [1, -72, 11, 0xa8cfe0],
      ] as const)
        g.circle(x + dx, y + dy, r)
          .fill(c)
          .circle(x + dx - 4, y + dy - 4, 3)
          .fill({ color: 0xffffff, alpha: 0.6 });
      g.poly([x + 6, y - 80, x + 20, y - 101, x + 24, y - 98, x + 12, y - 77]).fill(0xc79a58);
      break;
    case 'puppet':
      puppet(g, x, y, t, p.joy);
      break;
    case 'biscuits':
      g.roundRect(x - 23, y - 41, 46, 56, 9).fill({ color: 0xdcecec, alpha: 0.95 });
      for (const [dx, dy, a] of [
        [-9, 4, 0.3],
        [9, 0, -0.5],
        [-5, -10, -0.2],
        [10, -17, 0.5],
        [-9, -25, 0.1],
      ] as const)
        bone(g, x + dx, y + dy, a);
      g.roundRect(x - 23, y - 41, 46, 56, 9).stroke({ width: 2, color: 0xa9c4c6 });
      g.roundRect(x - 25, y - 50, 50, 12, 4).fill(0x5b7f94);
      break;
    case 'balloon': {
      // A Miwa-shaped balloon would be too much to ask; a cat-eared one isn't.
      const sway = o * 24 + Math.sin(t * 0.9) * 9 + p.joy * Math.sin(t * 7) * 3;
      const bx = x + sway;
      const by = y - 250 + Math.sin(t * 1.3) * 4;
      const c = 0x5fa39c;
      back
        .moveTo(x, y)
        .quadraticCurveTo(x - sway * 0.6, y - 110, bx, by + 46)
        .stroke({ width: 2, color: 0xf4efe4, alpha: 0.95 });
      back.poly([bx - 6, by + 48, bx + 6, by + 48, bx, by + 38]).fill(shade(c, 0.2));
      back
        .poly([bx - 33, by - 12, bx - 30, by - 51, bx - 6, by - 35])
        .poly([bx + 33, by - 12, bx + 30, by - 51, bx + 6, by - 35])
        .fill(c)
        .stroke({ width: 4, color: c, join: 'round' });
      back.ellipse(bx, by, 37, 41).fill(c);
      back.ellipse(bx - 14, by - 16, 7, 11).fill({ color: 0xffffff, alpha: 0.4 });
      back
        .circle(bx - 12, by + 1, 3)
        .circle(bx + 12, by + 1, 3)
        .fill(0x2d4a4a)
        .moveTo(bx - 6, by + 9)
        .quadraticCurveTo(bx - 3, by + 14, bx, by + 9)
        .quadraticCurveTo(bx + 3, by + 14, bx + 6, by + 9);
      for (const e of [-1, 1])
        for (const d of [0, 6])
          back.moveTo(bx + e * 19, by + 7 + d).lineTo(bx + e * 30, by + 5 + d * 1.5);
      back.stroke({ width: 2, color: 0x2d4a4a, cap: 'round' });
      break;
    }
    case 'cane':
      g.moveTo(x + o * 6, -2)
        .lineTo(x, y)
        .stroke({ width: 5.5, color: 0x6b4e38, cap: 'round' });
      g.moveTo(x - 17, y)
        .quadraticCurveTo(x, y - 9, x + 17, y + 1)
        .stroke({ width: 7.5, color: 0x57402f, cap: 'round' });
      break;
    case 'parasol':
      parasol(back, x + o * 20, y - 122, 104, t * 0.12 + p.joy * Math.sin(t * 1.6) * 0.5);
      back
        .moveTo(x, y)
        .lineTo(x + o * 20, y - 122)
        .stroke({ width: 5, color: 0x5a4434 });
      g.moveTo(x - o * 4.3, y + 26)
        .lineTo(x + o * 11.5, y - 70)
        .stroke({ width: 5.5, color: 0x6a5240, cap: 'round' });
      break;
    case 'fan': {
      const a = o * 0.25 + Math.sin(t * (4 + 5 * p.joy)) * 0.22;
      const dx = Math.sin(a);
      const dy = -Math.cos(a);
      g.moveTo(x - dx * 12, y - dy * 12)
        .lineTo(x + dx * 24, y + dy * 24)
        .stroke({ width: 4.5, color: 0xb08a5c, cap: 'round' });
      const cx = x + dx * 41;
      const cy = y + dy * 41;
      g.circle(cx, cy, 23)
        .fill(0xf4efe2)
        .circle(cx, cy, 23)
        .stroke({ width: 2.4, color: 0x44598c });
      for (const k of [-0.6, -0.3, 0, 0.3, 0.6])
        g.moveTo(x + dx * 21, y + dy * 21)
          .lineTo(cx + Math.sin(a + k) * 21, cy - Math.cos(a + k) * 21)
          .stroke({ width: 1, color: 0xcfc6b0 });
      // A wave crest, printed on it.
      g.moveTo(cx - 13, cy + 7)
        .bezierCurveTo(cx - 8, cy - 13, cx + 10, cy - 13, cx + 9, cy)
        .bezierCurveTo(cx + 6, cy - 5, cx, cy - 4, cx + 1, cy + 3)
        .stroke({ width: 3.4, color: 0x5f86bd, cap: 'round' });
      break;
    }
    case 'net': {
      const a = o * 0.16 + Math.sin(t * 1.1) * 0.03;
      const dx = Math.sin(a);
      const dy = -Math.cos(a);
      const at = (d: number) => [x + dx * d, y + dy * d] as const;
      back
        .moveTo(...at(-150))
        .lineTo(...at(205))
        .stroke({ width: 5, color: 0xb99a62, cap: 'round' });
      const [nx, ny] = at(236);
      const lag = Math.sin(t * 1.1 - 0.7) * 6;
      back
        .moveTo(nx - 33, ny)
        .bezierCurveTo(nx - 30, ny + 40, nx + lag + o * 8, ny + 74, nx + lag + o * 24, ny + 72)
        .bezierCurveTo(nx + lag + o * 34, ny + 50, nx + 34, ny + 26, nx + 33, ny)
        .fill({ color: 0xf6f6ee, alpha: 0.62 });
      for (const k of [-20, -7, 7, 20])
        back
          .moveTo(nx + k, ny + 4)
          .quadraticCurveTo(nx + k * 0.8, ny + 40, nx + lag + o * 23, ny + 70)
          .stroke({ width: 1, color: 0xb8c0b6, alpha: 0.8 });
      back.ellipse(nx, ny, 34, 14).stroke({ width: 4, color: 0x6f8fa3 });
      break;
    }
    case 'guitar':
      guitar(g, x, y, o);
      if (p.joy > 0.05) notes(g, x - o * 90, y - 40, t, p.joy);
      break;
    default:
  }
}

function plate(g: Graphics, x: number, y: number, r: number): void {
  g.ellipse(x, y, r, r * 0.2 + 1.5)
    .fill(0xdcd6cb)
    .ellipse(x, y - 1.6, r, r * 0.2)
    .fill(0xfffdf7);
}

function steam(g: Graphics, x: number, y: number, t: number): void {
  for (let i = 0; i < 2; i++) {
    const k = (t * 0.45 + i * 0.5) % 1;
    const yy = y - k * 32;
    const w = Math.sin((t + i) * 2.4) * 3;
    g.moveTo(x + i * 6 - 3, yy)
      .bezierCurveTo(
        x + i * 6 + 4 + w,
        yy - 6,
        x + i * 6 - 9 + w,
        yy - 12,
        x + i * 6 - 2 + w,
        yy - 19,
      )
      .stroke({ width: 3, color: 0xffffff, alpha: 0.6 * Math.sin(k * Math.PI), cap: 'round' });
  }
}

function bone(g: Graphics, x: number, y: number, a: number): void {
  const c = Math.cos(a) * 7;
  const s = Math.sin(a) * 7;
  g.moveTo(x - c, y - s)
    .lineTo(x + c, y + s)
    .stroke({ width: 5, color: 0xc9995a });
  for (const e of [-1, 1])
    g.circle(x + e * c - s * 0.4, y + e * s + c * 0.4, 3.2)
      .circle(x + e * c + s * 0.4, y + e * s - c * 0.4, 3.2)
      .fill(0xc9995a);
}

/** A little wooden robot on strings, dancing. */
function puppet(g: Graphics, x: number, y: number, t: number, joy: number): void {
  const beat = t * (3 + 5 * joy);
  const px = x + Math.sin(beat * 0.5) * 3;
  const py = y + 74 - Math.abs(Math.sin(beat)) * (3 + 6 * joy);
  g.moveTo(x - 22, y - 5)
    .lineTo(x + 22, y + 2)
    .stroke({ width: 5, color: WOOD, cap: 'round' });
  const kick = Math.sin(beat);
  const hands = [
    [px - 24, py + 4 - 9 * Math.max(0, kick)],
    [px + 24, py + 4 - 9 * Math.max(0, -kick)],
  ] as const;
  g.moveTo(x - 20, y - 4).lineTo(...hands[0]);
  g.moveTo(x + 20, y + 1).lineTo(...hands[1]);
  g.moveTo(x, y - 1).lineTo(px, py - 36);
  g.stroke({ width: 1.1, color: 0xf6f1e4 });
  for (const [i, h] of hands.entries())
    g.moveTo(px + (i ? 11 : -11), py - 9)
      .lineTo(...h)
      .stroke({ width: 4.5, color: 0xa8b4bd, cap: 'round' })
      .circle(h[0], h[1], 4)
      .fill(0xe0c05a);
  for (const e of [-1, 1]) {
    const fx = px + e * 7 + (kick * e > 0 ? e * 9 * Math.abs(kick) : 0);
    g.moveTo(px + e * 6, py + 10)
      .lineTo(fx, py + 27)
      .stroke({ width: 5, color: 0xa8b4bd, cap: 'round' })
      .roundRect(fx - 6, py + 25, 12, 7, 3)
      .fill(0x5f7f96);
  }
  g.roundRect(px - 13, py - 14, 26, 27, 5).fill(0x7fb0b8);
  g.circle(px - 5, py - 3, 2.6)
    .fill(0xe0c05a)
    .circle(px + 4, py - 3, 2.6)
    .fill(0xf4efe2);
  g.roundRect(px - 15, py - 37, 30, 21, 6).fill(0xc6d0d4);
  g.circle(px - 6, py - 27, 3.6)
    .circle(px + 6, py - 27, 3.6)
    .fill(0x2f3a44);
  g.moveTo(px - 4, py - 20)
    .lineTo(px + 4, py - 20)
    .stroke({ width: 1.6, color: 0x5a6670 });
}

/** A wagasa seen from under its edge: oiled paper on bamboo ribs. */
function parasol(g: Graphics, x: number, y: number, r: number, spin: number): void {
  const c = 0xdfb8cc;
  g.circle(x, y, r).fill(c);
  g.circle(x, y, r * 0.8).stroke({ width: r * 0.13, color: 0xf6e9ef });
  g.circle(x, y, r * 0.34).fill(shade(c, 0.12));
  for (let i = 0; i < 22; i++) {
    const a = spin + (i / 22) * Math.PI * 2;
    g.moveTo(x + Math.cos(a) * r * 0.1, y + Math.sin(a) * r * 0.1).lineTo(
      x + Math.cos(a) * r,
      y + Math.sin(a) * r,
    );
  }
  g.stroke({ width: 1.6, color: 0x9a7488, alpha: 0.75 });
  for (let i = 0; i < 4; i++) {
    const a = spin + (i / 4) * Math.PI * 2;
    blossom(g, x + Math.cos(a) * r * 0.58, y + Math.sin(a) * r * 0.58, 11, 0xfaf3f6);
  }
  g.circle(x, y, r).stroke({ width: 3.4, color: 0x8a6b93 });
}

function guitar(g: Graphics, x: number, y: number, o: number): void {
  // The neck runs from the body, low on the strumming side, up to the fretting hand.
  const bx = x - o * 70;
  const by = y + 44;
  const l = Math.hypot(x - bx, y - by);
  const ux = (x - bx) / l;
  const uy = (y - by) / l;
  const at = (d: number, n = 0) => [bx + ux * d - uy * n, by + uy * d + ux * n] as const;
  g.moveTo(...at(-34, -20))
    .bezierCurveTo(bx - o * 38, by - 66, bx + o * 8, -300, bx - o * 6, -326)
    .stroke({ width: 5, color: 0x7d6a92 });
  const [ax, ay] = at(-12);
  const [cx, cy] = at(20);
  g.circle(ax, ay, 32).circle(cx, cy, 24.5).fill(0x8a5f38);
  g.circle(ax, ay, 29).circle(cx, cy, 21.5).fill(0xc99a5a);
  g.circle(...at(14), 9.5).fill(0x3a2a20);
  g.moveTo(...at(20))
    .lineTo(...at(l + 24))
    .stroke({ width: 9.5, color: 0x5f4632 });
  g.moveTo(...at(l + 20))
    .lineTo(...at(l + 44))
    .stroke({ width: 15, color: 0x4b3728, cap: 'round' });
  for (const n of [-2.4, 0, 2.4]) g.moveTo(...at(-24, n)).lineTo(...at(l + 30, n));
  g.stroke({ width: 0.9, color: 0xf4ecd8 });
  g.moveTo(...at(-24, -9))
    .lineTo(...at(-24, 9))
    .stroke({ width: 5, color: 0x5f4632, cap: 'round' });
}

function notes(g: Graphics, x: number, y: number, t: number, a: number): void {
  for (let i = 0; i < 3; i++) {
    const k = (t * 0.32 + i / 3) % 1;
    const nx = x + Math.sin((t + i * 2) * 1.8) * 12 + (i - 1) * 16;
    const ny = y - k * 120;
    const alpha = a * Math.sin(k * Math.PI);
    g.ellipse(nx, ny, 6, 4.6).fill({ color: 0x4f5a80, alpha });
    g.moveTo(nx + 5, ny - 1)
      .lineTo(nx + 5, ny - 22)
      .quadraticCurveTo(nx + 14, ny - 17, nx + 12, ny - 9)
      .stroke({ width: 2.4, color: 0x4f5a80, alpha, cap: 'round' });
  }
}

/** A tourist's camera, its strap round the neck. `flash` 1 → 0 after the shutter goes. */
export function drawCamera(g: Graphics, y: number, flash: number): void {
  for (const e of [-1, 1])
    g.moveTo(e * 23, y + 3).quadraticCurveTo(e * 25, Math.min(y - 14, -310), e * 9, -338);
  g.stroke({ width: 3.6, color: 0xc9a657 });
  g.roundRect(-26, y - 15, 52, 32, 6).fill(0x3a3f4a);
  g.roundRect(-26, y - 5, 52, 13, 0).fill(0x596273);
  g.roundRect(-9, y - 22, 18, 9, 3).fill(0x2f333d);
  g.circle(0, y + 1, 13)
    .fill(0x23262e)
    .circle(0, y + 1, 9)
    .fill(0x4f6f8c)
    .circle(-3, y - 2, 3)
    .fill(0xd6e6f2);
  g.roundRect(13, y - 13, 9, 6, 1.5).fill(0xf4f0de);
  if (flash <= 0.01) return;
  const r = 20 + 60 * flash;
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI;
    g.moveTo(17 - Math.cos(a) * r, y - 10 - Math.sin(a) * r)
      .lineTo(17 + Math.cos(a) * r, y - 10 + Math.sin(a) * r)
      .stroke({ width: 5 * flash, color: 0xffffff, alpha: flash, cap: 'round' });
  }
  g.circle(17, y - 10, 26 * flash).fill({ color: 0xffffff, alpha: 0.85 * flash });
}

/** The pet shop's parrot, on the shoulder: it bobs, tilts its head and flaps at a fright. */
export function drawParrot(
  g: Graphics,
  x: number,
  y: number,
  d: number,
  t: number,
  flap: number,
): void {
  const bob = Math.sin(t * 2.6) * 1.6;
  const tilt = Math.sin(t * 0.8) * 4;
  g.poly([x - d * 3, y - 6, x - d * 11, y + 27, x + d * 1, y + 25, x + d * 5, y - 4]).fill(
    0x4f8fb0,
  );
  g.ellipse(x, y - 17, 11, 18).fill(0x5fae8c);
  g.ellipse(x + d * 4, y - 13, 6, 12).fill(0xd7dd8a);
  const up = flap * (18 + 9 * Math.sin(t * 38));
  g.moveTo(x - d * 1, y - 28)
    .bezierCurveTo(
      x - d * 16,
      y - 26 - up,
      x - d * 20 - d * up * 0.4,
      y - 6 - up * 1.2,
      x - d * 7,
      y - 1,
    )
    .fill(0x3f8a74);
  const hx = x + d * 2 + tilt * 0.4;
  const hy = y - 38 + bob;
  g.circle(hx, hy, 11.5).fill(0x5fae8c);
  g.circle(hx + d * 4, hy - 1, 6).fill(0xf6f3e4);
  g.circle(hx + d * 4, hy - 1.5, 2.3).fill(0x2a1d18);
  g.moveTo(hx + d * 8, hy - 5)
    .bezierCurveTo(hx + d * 19, hy - 5, hx + d * 18, hy + 6, hx + d * 12, hy + 8)
    .lineTo(hx + d * 8, hy + 3)
    .fill(0xe0b848);
  for (const k of [-1, 0, 1])
    g.moveTo(hx - d * 2, hy - 9)
      .quadraticCurveTo(hx - d * 5, hy - 18, hx - d * (9 + k * 4), hy - 21 - k * 2)
      .stroke({ width: 3.4, color: 0xe6cc5a, cap: 'round' });
}
