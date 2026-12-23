import type { Graphics } from 'pixi.js';
import type { GagId } from '@/sim/gags';

const CRUST = 0xc98f4a;
const CRUST_DARK = 0xa56f35;
const CRUMB = 0xf0dcb0;

/**
 * What she's got in her mouth, held at (0, 0) and sticking out ahead of her (+x), at rig
 * scale. `left` (1 → 0) is how much of it there still is.
 */
export function drawMouthful(g: Graphics, id: GagId, left = 1, t = 0): Graphics {
  switch (id) {
    case 'baguette': {
      // Crosswise, longer than is sensible.
      const a = -58 * left;
      const b = 62 * left;
      const y = (x: number) => -x * 0.22 + 1;
      if (left <= 0) return g;
      g.moveTo(a, y(a)).lineTo(b, y(b)).stroke({ width: 19, color: CRUST_DARK, cap: 'round' });
      g.moveTo(a, y(a) - 1.5)
        .lineTo(b, y(b) - 1.5)
        .stroke({ width: 15, color: CRUST, cap: 'round' });
      for (let x = -46; x < 56; x += 17)
        if (x > a && x + 8 < b)
          g.moveTo(x, y(x) + 3)
            .lineTo(x + 8, y(x) - 8)
            .stroke({ width: 3.4, color: CRUMB, cap: 'round' });
      if (left < 1) {
        // Bitten ends: soft and white.
        g.ellipse(b + 5, y(b) - 1, 4.5, 7).fill(CRUMB);
        g.ellipse(a - 5, y(a) - 1, 4.5, 7).fill(CRUMB);
      }
      return g;
    }
    case 'carrot': {
      const tip = 6 + 50 * left;
      g.moveTo(-6, -3).lineTo(-20, -13).moveTo(-6, -1).lineTo(-24, -4).moveTo(-6, 1).lineTo(-20, 6);
      g.stroke({ width: 4, color: 0x6f9a4e, cap: 'round' });
      const w = (x: number) => 8.5 * (1 - x / 66);
      g.poly([-7, -8.5, tip, -w(tip) + 2, tip, w(tip) + 2, -7, 8.5]).fill(0xe0a13c);
      g.circle(-7, 0, 8.5).fill(0xe0a13c);
      if (left >= 1) g.circle(tip, 2, w(tip)).fill(0xe0a13c);
      else g.ellipse(tip, 2, 2.6, w(tip)).fill(0xf0c679);
      for (const x of [4, 17, 30]) if (x < tip - 6) g.moveTo(x, -5 + x * 0.06).lineTo(x + 1.5, 0);
      return g.stroke({ width: 1.8, color: 0xbf8430, cap: 'round' });
    }
    case 'prawn': {
      // A fried prawn, tail last.
      const tip = 8 + 36 * left;
      g.poly([-6, 0, -20, -9, -16, -1, -21, 7]).fill(0xd98a78);
      g.moveTo(-3, 0).quadraticCurveTo(tip * 0.5, -5, tip, 4);
      g.stroke({ width: 16, color: 0xd9a552, cap: 'round' });
      for (let x = 0; x < tip; x += 8)
        g.circle(x, (x % 16 ? 4 : -7) + x * 0.06, 3.1).fill(x % 16 ? 0xc48c3d : 0xecc27a);
      if (left < 1) g.ellipse(tip + 6, 4, 3, 6).fill(0xf6e6d6);
      return g;
    }
    case 'noodle': {
      // Three noodles hanging down, on their way up.
      const len = 58 * left;
      if (len < 1) return g;
      for (const [i, x] of [-7, 0, 7].entries()) {
        const s = Math.sin(t * 7 + i * 1.3) * 5 * left;
        const l = len * [1, 0.82, 0.93][i]!;
        g.moveTo(x, -1)
          .bezierCurveTo(x + s, l * 0.35, x - s, l * 0.7, x + s * 1.4, l)
          .stroke({ width: 3.6, color: [0xe9cf86, 0xf2dea0, 0xe0c274][i]!, cap: 'round' });
      }
      return g;
    }
    case 'cheese': {
      const w = 40 * left;
      if (w < 1) return g;
      g.poly([-8, 9, -8, -9, w, -15, w, 9]).fill(0xe9c256);
      g.poly([-8, 9, w, 9, w, 5, -8, 5]).fill(0xc99a35);
      for (const [x, y, r] of [
        [6, -1, 3],
        [18, -6, 4],
        [28, 0, 2.6],
      ] as const)
        if (x + r < w - 2) g.circle(x, y, r).fill(0xcfa23d);
      if (left < 1) for (const y of [-10, -3, 4]) g.circle(w, y, 4).fill(0xf3d880);
      return g;
    }
    case 'pencil': {
      // Like a stick, crosswise.
      const y = (x: number) => -x * 0.16;
      const seg = (a: number, b: number, color: number, width = 9) =>
        g.moveTo(a, y(a)).lineTo(b, y(b)).stroke({ width, color });
      seg(-46, 38, 0x4f8fae);
      g.moveTo(-46, y(-46) - 2)
        .lineTo(38, y(38) - 2)
        .stroke({ width: 2.6, color: 0x86bcd2 });
      seg(-52, -45, 0xc9ced2);
      g.moveTo(-59, y(-59)).lineTo(-53, y(-53)).stroke({ width: 9, color: 0xe0a9b4, cap: 'round' });
      g.poly([38, y(38) - 4.6, 52, y(52), 38, y(38) + 4.6]).fill(0xecd5ab);
      return g.poly([47, y(47) - 1.7, 53, y(53), 47, y(47) + 1.7]).fill(0x33363a);
    }
    case 'duck': {
      // A rubber duck, held by its back.
      g.ellipse(9, 9, 20, 13).fill(0xf0cf4a);
      g.poly([-8, 8, -17, -3, -2, 1]).fill(0xf0cf4a);
      g.ellipse(5, 9, 10, 7).fill(0xdcb633);
      g.circle(24, -6, 11).fill(0xf0cf4a);
      g.poly([33, -8, 45, -5, 33, -1]).fill(0xd88f3a);
      return g.circle(27, -9, 2).fill(0x2c2d30).circle(27.6, -9.7, 0.7).fill(0xffffff);
    }
    case 'plush': {
      // A small stuffed dog, held by the scruff, legs dangling.
      const FUR = 0x9fb0b8;
      const DARK = 0x74868f;
      for (const [x, d] of [
        [-9, 2],
        [2, 0],
        [13, 1],
      ] as const)
        g.moveTo(x, 14)
          .lineTo(x + Math.sin(t * 6 + d) * 2.5, 30)
          .stroke({ width: 8, color: d ? DARK : FUR, cap: 'round' });
      g.ellipse(2, 12, 18, 12).fill(FUR);
      g.moveTo(-14, 9).lineTo(-23, 1).stroke({ width: 5, color: FUR, cap: 'round' });
      g.circle(23, 6, 12.5).fill(FUR);
      g.ellipse(17, 8, 5, 10).fill(DARK); // a floppy ear
      g.ellipse(31, 10, 6.5, 5).fill(0xe6e2d6);
      g.circle(35.5, 7.5, 2.2).fill(0x2c2d30).circle(26.5, 3, 1.9).fill(0x2c2d30);
      // The shop's tag, still on.
      g.moveTo(-6, 6).lineTo(-12, 16).stroke({ width: 1.3, color: 0xf4efe2 });
      return g.roundRect(-18, 15, 11, 8, 1.5).fill(0xf4efe2);
    }
    default:
      return g;
  }
}

/** What's on her nose: a dab over it and along the top of her muzzle (the nose is at 4, −1). */
export function drawSmudge(g: Graphics, id: GagId): Graphics {
  const [c, light] = {
    foam: [0xf3ead9, 0xffffff],
    frosting: [0x8f9fd6, 0xb9c4ec],
    pistachio: [0xa9c57f, 0xc8dda4],
    pollen: [0xeccb4b, 0xf7e28c],
    mud: [0x5d4a3b, 0x7a6350],
  }[id as 'foam']!;
  if (id === 'pollen') {
    for (const [x, y, r] of [
      [3, -4, 5],
      [-6, -2, 4],
      [-13, 1, 3],
      [8, 1, 3.4],
      [-2, 4, 2.6],
      [-18, -4, 2],
      [-10, -7, 1.8],
    ] as const)
      g.circle(x, y, r).fill({ color: r > 3 ? c! : light!, alpha: 0.92 });
    return g;
  }
  // A blob with a couple of peaks (foam and cream stand up; mud's flat).
  const up = id === 'mud' ? 0 : 1;
  g.ellipse(2, -3, 11, 6.5).fill(c!);
  g.ellipse(-9, 0, 7.5, 5.5).fill(c!);
  g.circle(4, -7 - 2 * up, 5.5).fill(c!);
  if (up) g.circle(-4, -6, 5).fill(c!).circle(6, -12, 3).fill(light!);
  g.ellipse(0, -5 - up, 5.5, 2.6).fill(light!);
  if (!up) g.circle(-17, 4, 3).circle(-13, -8, 2.4).fill(c!);
  return g;
}

/** Her tongue, out and up over her nose (0, 0 = her lips); drawn at full stretch. */
export function drawTongue(g: Graphics): Graphics {
  return g
    .moveTo(-6, 0)
    .bezierCurveTo(-7, -12, -3, -22, 3, -22)
    .bezierCurveTo(9, -22, 9, -10, 6, 0)
    .fill(0xe58b8b)
    .moveTo(1, -3)
    .lineTo(2, -16)
    .stroke({ width: 1.6, color: 0xc96f74, cap: 'round' });
}

/** A daisy (behind her ear). */
export function drawDaisy(g: Graphics): Graphics {
  g.moveTo(0, 4)
    .quadraticCurveTo(-3, 13, -10, 17)
    .stroke({ width: 3, color: 0x5f8a4a, cap: 'round' });
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    g.circle(Math.cos(a) * 9, Math.sin(a) * 9, 5).fill(i % 2 ? 0xffffff : 0xf1ede2);
  }
  return g.circle(0, 0, 5.6).fill(0xe9bf45).circle(-1.2, -1.4, 2).fill(0xf5dc83);
}

const FRAME = 0x3a4a63;
/** Reading glasses, in parts: a round lens, the bridge over her muzzle, an arm to the ear. */
export function drawLens(g: Graphics): Graphics {
  return g
    .circle(0, 0, 11.5)
    .fill({ color: 0xdfeef2, alpha: 0.28 })
    .circle(0, 0, 11.5)
    .stroke({ width: 3, color: FRAME })
    .moveTo(-5, -5)
    .lineTo(-1, -8)
    .stroke({ width: 1.8, color: 0xffffff, alpha: 0.8, cap: 'round' });
}
export function drawBridge(g: Graphics): Graphics {
  return g
    .moveTo(-5, 1)
    .quadraticCurveTo(0, -4, 5, 1)
    .stroke({ width: 3, color: FRAME, cap: 'round' });
}
export function drawArm(g: Graphics): Graphics {
  return g.moveTo(4, 1).lineTo(-15, -5).stroke({ width: 3, color: FRAME, cap: 'round' });
}

/** A yellow sticky note with a paw print on it, stuck on her side. */
export function drawNote(g: Graphics): Graphics {
  g.poly([-13, -12, 13, -14, 14, 9, 9, 14, -12, 13]).fill(0xf2e07a);
  g.poly([14, 9, 9, 14, 8, 8]).fill(0xcdb94f);
  g.poly([-13, -12, 13, -14, 13, -9, -13, -7]).fill(0xe6d163);
  g.ellipse(0, 4, 4.4, 3.6).fill(0x5a5d66);
  for (const [x, y] of [
    [-5.5, -0.5],
    [-2, -3.6],
    [2.2, -3.8],
    [5.6, -0.8],
  ] as const)
    g.circle(x, y, 1.8);
  return g.fill(0x5a5d66);
}

/** A damp nose print on glass, face-on. */
export function drawNosePrint(g: Graphics): Graphics {
  return g
    .ellipse(-3.4, 0, 3.6, 4.4)
    .ellipse(3.4, 0, 3.6, 4.4)
    .fill({ color: 0xffffff, alpha: 0.62 })
    .ellipse(0, 6, 9, 2.6)
    .fill({ color: 0xffffff, alpha: 0.34 });
}

/** A muddy paw print on the pavement, toes to the right (flattened: it's on the ground). */
export function drawPawPrint(g: Graphics): Graphics {
  g.ellipse(-2, 0, 5, 2.6);
  for (const [x, y] of [
    [3, -2.6],
    [6.2, -1],
    [6.2, 1],
    [3, 2.6],
  ] as const)
    g.ellipse(x, y, 1.9, 1.1);
  return g.fill(0x5d4a3b);
}

/** What flies off as she bites, digs or sneezes. */
export const BITS: Partial<Record<GagId, readonly number[]>> = {
  baguette: [CRUST, CRUMB, CRUST_DARK],
  carrot: [0xe0a13c, 0xf0c679],
  prawn: [0xd9a552, 0xecc27a],
  cheese: [0xe9c256, 0xf3d880],
  noodle: [0xf2dea0],
  pollen: [0xeccb4b, 0xf7e28c],
  mud: [0x5d4a3b, 0x7a6350, 0x4b3b2f],
};
