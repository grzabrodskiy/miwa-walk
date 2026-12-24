import type { Graphics } from 'pixi.js';
import type { Rng } from '@/core/Rng';
import { DOOR_INSET, DOOR_W, type FacadeLayout } from '@/sim/street';
import { shade } from './palette';
import { CURB_Y, GROUND_Y, PX_PER_M, ROAD_Y } from './projection';

/**
 * The street under snow: what lies on every ledge, awning, hedge and lamp post, the white
 * pavement and the winter gardens. Drawn into the same chunks as the bare street (see
 * streetGraybox.ts), from a random stream of its own, so nothing else moves.
 */

const M = PX_PER_M;
export const SNOW = 0xf6f9fd;
/** The underside of a drift, and hollows in it. */
export const SNOW_SHADE = 0xd3dfec;
const SNOW_DEEP = 0xbccbdc;
const FIR = 0x4c6e5c;
const FIR_DARK = 0x3b594b;
const BARK = 0x6b5243;

/**
 * Snow lying along a level edge from x0 to x1: rounded lumps standing `h` px above y,
 * hanging `over` px down past it in soft scallops, shaded underneath.
 */
export function snowCap(
  g: Graphics,
  rng: Rng,
  x0: number,
  x1: number,
  y: number,
  h: number,
  over: number,
): void {
  const n = Math.max(1, Math.round((x1 - x0) / 62));
  const step = (x1 - x0) / n;
  const hang = Array.from({ length: n }, () => over * rng.range(0.55, 1));
  const rise = Array.from({ length: n }, () => h * rng.range(0.85, 1.25));
  const draw = (drop: number) => {
    g.moveTo(x0, y + 2).quadraticCurveTo(
      x0 - 3,
      y - h * 0.8,
      x0 + Math.min(12, step / 3),
      y - h * 0.8,
    );
    for (let i = 0; i < n; i++) {
      const a = Math.max(x0 + i * step, x0 + Math.min(12, step / 3));
      const b = i === n - 1 ? x1 - Math.min(12, step / 3) : x0 + (i + 1) * step;
      g.quadraticCurveTo((a + b) / 2, y - rise[i]! - h * 0.2, b, y - h * 0.8);
    }
    g.quadraticCurveTo(x1 + 3, y - h * 0.8, x1, y + 2);
    for (let i = n - 1; i >= 0; i--) {
      const a = x0 + (i + 1) * step;
      const b = x0 + i * step;
      const low = y + hang[i]! + drop;
      g.bezierCurveTo(a - step * 0.12, low, b + step * 0.12, low, b, y + 2 + drop * 0.4);
    }
    g.closePath();
  };
  draw(Math.min(5, 1.5 + over * 0.12));
  g.fill(SNOW_SHADE);
  draw(0);
  g.fill(SNOW);
}

/** Snow on the crown of something round. */
export function snowDome(g: Graphics, rng: Rng, cx: number, cy: number, r: number): void {
  const a = 0.42; // (how far down each side it lies, rad above the middle)
  const x = Math.cos(a) * (r + 1);
  const y = cy - Math.sin(a) * (r + 1);
  g.moveTo(cx - x, y).arc(cx, cy, r + 2, Math.PI + a, Math.PI * 2 - a);
  const n = 3;
  for (let i = 0; i < n; i++) {
    const from = cx + x - (2 * x * i) / n;
    const to = cx + x - (2 * x * (i + 1)) / n;
    const low = y + r * rng.range(0.1, 0.34);
    g.quadraticCurveTo((from + to) / 2, low, to, i === n - 1 ? y : y - r * 0.06);
  }
  g.fill(SNOW);
}

/** On a building: the cornice, awning, window sill and sign, and drifts along its foot. */
export function snowOnFacade(
  g: Graphics,
  rng: Rng,
  layout: FacadeLayout,
  at: {
    top: number;
    twoStorey: boolean;
    sill: number;
    awningTop: number;
    sign: { x: number; y: number; w: number };
    upstairs: { x: readonly number[]; w: number; y: number };
  },
): void {
  const bw = layout.width * M;
  if (at.twoStorey) {
    snowCap(g, rng, 0, bw, GROUND_Y - 3.1 * M, 9, 7);
    for (const x of at.upstairs.x)
      snowCap(g, rng, x - 10, x + at.upstairs.w + 10, at.upstairs.y, 8, 6);
  } else snowCap(g, rng, -14, bw + 14, at.top - 18, 17, 16);
  if (layout.awning)
    snowCap(g, rng, layout.awning.x0 * M - 6, layout.awning.x1 * M + 6, at.awningTop - 6, 13, 44);
  snowCap(g, rng, at.sign.x + 3, at.sign.x + at.sign.w - 3, at.sign.y + 2, 9, 5);
  const wx = layout.windowX * M;
  const ww = layout.windowW * M;
  snowCap(g, rng, wx - 15, wx + ww + 15, at.sill, 8, 6);
  // Swept clear at the door, banked up against the wall either side of it.
  const door = (layout.doorLeft ? DOOR_INSET : layout.width - DOOR_INSET - DOOR_W) * M;
  const bank = (a: number, b: number) => {
    if (b - a > 20) snowCap(g, rng, a, b, GROUND_Y, 15, 0);
  };
  bank(-4, door - 12);
  bank(door + DOOR_W * M + 12, bw + 4);
}

/** The pavement, curb and road, white over (the road rutted by the odd car). */
export function snowGround(g: Graphics, rng: Rng, w: number, bottom: number): void {
  g.rect(0, GROUND_Y, w, CURB_Y - GROUND_Y).fill(0xe9f0f7);
  g.rect(0, GROUND_Y, w, 9).fill({ color: SNOW_DEEP, alpha: 0.55 });
  g.rect(0, GROUND_Y + 9, w, 9).fill({ color: SNOW_DEEP, alpha: 0.25 });
  // Rises and hollows, long and low. (Kept inside the chunk: neighbours are drawn over it.)
  for (let k = 0; k < 9; k++) {
    const rx = rng.range(60, 150);
    const x = rng.range(rx, w - rx);
    const y = rng.range(GROUND_Y + 34, CURB_Y - 16);
    const up = k % 2 === 0;
    g.ellipse(x, y, rx, rng.range(5, 11)).fill({
      color: up ? 0xffffff : SNOW_SHADE,
      alpha: up ? 0.6 : 0.42,
    });
  }
  // A little sparkle.
  for (let k = 0; k < 16; k++)
    g.circle(rng.range(4, w - 4), rng.range(GROUND_Y + 22, CURB_Y - 6), rng.range(0.9, 1.7)).fill({
      color: 0xffffff,
      alpha: 0.95,
    });
  // The curb, rounded over: a soft shadow is all that's left of it.
  g.rect(0, CURB_Y, w, ROAD_Y - CURB_Y).fill(SNOW_SHADE);
  g.rect(0, CURB_Y - 3, w, 6).fill(0xf8fbfe);
  g.rect(0, ROAD_Y - 4, w, 6).fill({ color: 0x9fb0c4, alpha: 0.7 });
  g.rect(0, ROAD_Y, w, bottom - ROAD_Y).fill(0xd9e2ec);
  // Two pairs of ruts, down to the tarmac in places.
  for (const y of [1030, 1062]) {
    g.rect(0, y, w, 13).fill(0xb6c2d0);
    g.rect(0, y + 3, w, 6).fill(0x9aa7b7);
    g.rect(0, y - 2, w, 2).fill({ color: 0xffffff, alpha: 0.7 });
  }
}

export function snowOnLamp(g: Graphics, rng: Rng, x: number, headTop: number): void {
  snowCap(g, rng, x - 26, x + 26, headTop + 3, 13, 9);
  snowCap(g, rng, x - 34, x + 34, GROUND_Y + 17, 11, 4);
}

export function snowOnHydrant(g: Graphics, rng: Rng, x: number): void {
  snowDome(g, rng, x, GROUND_Y - 52, 14);
  snowCap(g, rng, x - 32, x + 32, GROUND_Y + 19, 10, 4);
}

/** The strip between two buildings, in winter: `kind` as in the summer one (drawGap). */
export function drawWinterGap(g: Graphics, rng: Rng, kind: number, x0: number, w: number): void {
  const base = GROUND_Y;
  const x1 = x0 + w;
  const bank = (h = 16) => snowCap(g, rng, x0 - 2, x1 + 2, base, h, 0);
  if (kind <= 1) {
    // An evergreen hedge, a snowy hump on every bush (some with golden berries).
    for (let x = x0 + 10; x < x1 - 10; x += 46) {
      const r = rng.range(36, 52);
      g.circle(x + 20, base - r * 0.9, r).fill(FIR_DARK);
      snowDome(g, rng, x + 20, base - r * 0.9, r);
    }
    for (let x = x0 + 24; x < x1 - 24; x += 54) {
      const r = rng.range(30, 44);
      const cy = base - r * 1.05;
      g.circle(x + 10, cy, r).fill(FIR);
      if (kind === 1)
        for (let k = 0; k < 6; k++)
          g.circle(x + 10 + rng.range(-0.6, 0.6) * r, cy + rng.range(-0.05, 0.7) * r, 3.2).fill(
            0xe3bd4f,
          );
      snowDome(g, rng, x + 10, cy, r);
    }
    bank();
  } else if (kind === 2) {
    // The picket fence: a cap on every pale.
    const fh = 1.15 * M;
    const wood = 0xa88a6c;
    g.rect(x0, base - fh + 22, w, 12).fill(shade(wood, 0.15));
    for (let x = x0 + 6; x < x1 - 20; x += 30) {
      g.roundRect(x, base - fh, 22, fh, 4).fill(wood);
      g.roundRect(x - 2, base - fh - 9, 26, 17, 8).fill(SNOW_SHADE);
      g.roundRect(x - 2, base - fh - 10, 26, 15, 7.5).fill(SNOW);
    }
    bank(22);
  } else if (kind === 3) {
    snowman(g, rng, x0 + w / 2);
    bank(20);
  } else if (kind === 4) {
    // Little firs in pots, each with a string of lights.
    for (let x = x0 + 14; x < x1 - 40;) {
      const pw = rng.range(40, 52);
      const ph = rng.range(34, 46);
      fir(g, rng, x + pw / 2, base - ph + 4, pw * 1.5, rng.range(110, 150), true);
      const pot = rng.pick([0x6f8fa6, 0xe8dcc6, 0x4f6b5e, 0x8a7a94]);
      g.poly([x, base - ph, x + pw, base - ph, x + pw - 6, base, x + 6, base]).fill(pot);
      snowCap(g, rng, x - 3, x + pw + 3, base - ph + 1, 8, 6);
      x += pw + rng.range(26, 40);
    }
    bank(10);
  } else if (kind === 5) {
    // Bamboo, bowed under it.
    for (let x = x0 + 12; x < x1 - 8; x += rng.range(16, 26)) {
      const h = rng.range(2.1, 3.1) * M;
      const c = rng.chance(0.5) ? 0x7d9a68 : 0x8ea677;
      const lean = rng.range(6, 22) * (rng.chance(0.5) ? 1 : -1);
      g.moveTo(x, base)
        .quadraticCurveTo(x, base - h * 0.7, x + lean, base - h)
        .stroke({ width: 7, color: c, cap: 'round' });
      for (let k = 0; k < 3; k++) {
        const y = base - h + 14 + k * 38;
        const d = k % 2 ? 1 : -1;
        const lx = x + lean * (0.85 - k * 0.3);
        g.poly([lx, y, lx + d * 36, y + 6, lx + d * 32, y + 14]).fill(FIR);
        g.moveTo(lx, y)
          .quadraticCurveTo(lx + d * 18, y - 5, lx + d * 35, y + 6)
          .stroke({ width: 5, color: SNOW, cap: 'round' });
      }
    }
    bank();
  } else {
    if (rng.chance(0.5)) fir(g, rng, x0 + w / 2, base - 8, Math.min(w * 0.92, 210), 2.7 * M, false);
    else bareTree(g, rng, x0 + w / 2);
    bank(18);
  }
}

/** A fir: tiers of branches, snow along each, perhaps with little lights. */
function fir(
  g: Graphics,
  rng: Rng,
  cx: number,
  foot: number,
  w: number,
  h: number,
  lights: boolean,
): void {
  g.rect(cx - w * 0.05, foot - h * 0.15, w * 0.1, h * 0.17).fill(BARK);
  const tiers = 4;
  for (let i = 0; i < tiers; i++) {
    const u = i / tiers;
    const y = foot - h * (0.1 + 0.68 * u);
    const tw = (w / 2) * (1 - 0.72 * u);
    const top = y - h * (0.4 - 0.06 * i);
    const tier = (dy: number, k: number, c: number) =>
      g
        .moveTo(cx, top + dy)
        .quadraticCurveTo(cx + tw * 0.3 * k, y - (y - top) * 0.36, cx + tw * k, y)
        .quadraticCurveTo(cx + tw * 0.5 * k, y + 9, cx, y + 3)
        .quadraticCurveTo(cx - tw * 0.5 * k, y + 9, cx - tw * k, y)
        .quadraticCurveTo(cx - tw * 0.3 * k, y - (y - top) * 0.36, cx, top + dy)
        .fill(c);
    tier(0, 1, i % 2 ? FIR : FIR_DARK);
    // Snow over the shoulders of it: the same outline, cut off in scallops.
    const yy = y - (y - top) * 0.3;
    const sw = tw * 0.5;
    g.moveTo(cx, top - 3)
      .quadraticCurveTo(cx + tw * 0.2, yy - (yy - top) * 0.4, cx + sw + 3, yy)
      .quadraticCurveTo(cx + sw * 0.7, yy + h * 0.045, cx + sw * 0.34, yy - 3)
      .quadraticCurveTo(cx, yy + h * 0.05, cx - sw * 0.34, yy - 3)
      .quadraticCurveTo(cx - sw * 0.7, yy + h * 0.045, cx - sw - 3, yy)
      .quadraticCurveTo(cx - tw * 0.2, yy - (yy - top) * 0.4, cx, top - 3)
      .fill(SNOW);
    if (lights)
      for (let k = 0; k < 4 - (i >> 1); k++) {
        const lx = cx + tw * (0.75 - (1.5 * (k + 0.5)) / (4 - (i >> 1)));
        g.circle(lx, y - 3, 5).fill({ color: 0xffd98a, alpha: 0.35 });
        g.circle(lx, y - 3, 2.6).fill(rng.chance(0.7) ? 0xffe3a0 : 0xbfe0f5);
      }
  }
}

function bareTree(g: Graphics, rng: Rng, cx: number): void {
  const base = GROUND_Y;
  const limb = (
    x: number,
    y: number,
    a: number,
    len: number,
    width: number,
    depth: number,
  ): void => {
    const ex = x + Math.cos(a) * len;
    const ey = y + Math.sin(a) * len;
    const mx = (x + ex) / 2 + rng.range(-5, 5);
    const my = (y + ey) / 2;
    g.moveTo(x, y).quadraticCurveTo(mx, my, ex, ey).stroke({ width, color: BARK, cap: 'round' });
    // (Snow lies on what isn't upright.)
    if (Math.abs(Math.cos(a)) > 0.3)
      g.moveTo(x, y - width * 0.45)
        .quadraticCurveTo(mx, my - width * 0.45, ex, ey - width * 0.45)
        .stroke({ width: Math.max(2.4, width * 0.55), color: SNOW, cap: 'round' });
    if (depth === 0) return;
    for (const d of [-1, 1])
      limb(
        ex,
        ey,
        a + d * rng.range(0.3, 0.6),
        len * rng.range(0.62, 0.78),
        width * 0.62,
        depth - 1,
      );
  };
  g.moveTo(cx, base)
    .lineTo(cx, base - 1.5 * M)
    .stroke({ width: 15, color: BARK, cap: 'round' });
  for (const a of [-2.35, -1.75, -1.35, -0.8])
    limb(cx, base - 1.45 * M, a, rng.range(66, 88), 8, 2);
}

/** Somebody's been busy. (A carrot in ochre: red and orange are the heroes'.) */
function snowman(g: Graphics, rng: Rng, cx: number): void {
  const base = GROUND_Y + 2;
  const scarf = rng.pick([0x4f7fa8, 0x4f8f7d, 0x7a63a6]);
  const ball = (y: number, r: number) => {
    g.circle(cx, y, r).fill(SNOW_SHADE);
    g.ellipse(cx - r * 0.09, y - r * 0.09, r * 0.9, r * 0.9).fill(SNOW);
  };
  for (const [d, a] of [
    [-1, -0.5],
    [1, -0.85],
  ] as const) {
    const x = cx + d * 34;
    const y = base - 112;
    const ex = x + d * Math.cos(a) * 46;
    const ey = y + Math.sin(a) * 46;
    g.moveTo(x, y)
      .lineTo(ex, ey)
      .moveTo(ex - d * 12, ey + 9)
      .lineTo(ex + d * 3, ey + 13)
      .stroke({ width: 4, color: BARK, cap: 'round' });
  }
  ball(base - 44, 50);
  ball(base - 112, 37);
  ball(base - 164, 27);
  for (const y of [base - 126, base - 110, base - 94]) g.circle(cx + 4, y, 3.2).fill(0x3a4048);
  g.roundRect(cx - 27, base - 147, 54, 13, 6).fill(scarf);
  g.poly([cx - 18, base - 140, cx - 4, base - 140, cx - 8, base - 100, cx - 21, base - 102]).fill(
    shade(scarf, 0.14),
  );
  g.circle(cx - 7, base - 171, 3)
    .circle(cx + 11, base - 171, 3)
    .fill(0x2f343b);
  g.poly([cx + 2, base - 167, cx + 27, base - 160, cx + 2, base - 158]).fill(0xd9a23c);
  g.moveTo(cx - 6, base - 154)
    .quadraticCurveTo(cx + 3, base - 149, cx + 12, base - 154)
    .stroke({ width: 2, color: 0x2f343b, cap: 'round' });
  // A flowerpot for a hat.
  g.poly([cx - 14, base - 213, cx + 14, base - 213, cx + 18, base - 188, cx - 18, base - 188]).fill(
    0x5c7488,
  );
  g.roundRect(cx - 22, base - 192, 44, 8, 3).fill(shade(0x5c7488, 0.16));
  snowCap(g, rng, cx - 14, cx + 14, base - 212, 7, 4);
}
