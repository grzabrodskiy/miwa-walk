import { drawCumulus } from './clouds';
import { Container, Graphics, Text } from 'pixi.js';
import { hash2, Rng } from '@/core/Rng';
export { GROUND_CHUNK_M, streetProp } from '@/sim/street';
import {
  DOOR_INSET,
  DOOR_W,
  facadeLayout,
  GROUND_CHUNK_M,
  shopAt,
  streetProp,
  type FacadeLayout,
  type ShopKind,
} from '@/sim/street';
import { PALETTE, shade, UI_FONT } from './palette';
import { signFontFor } from './signFonts';
import {
  TWO_STOREY_CHANCE,
  UPSTAIRS_AT,
  UPSTAIRS_H,
  UPSTAIRS_W,
  UPSTAIRS_Y,
  WIN_Y0,
  WIN_Y1,
} from './shopWindows';
import { CURB_Y, GROUND_Y, PX_PER_M, ROAD_Y } from './projection';
import {
  drawWinterGap,
  SNOW,
  snowGround,
  snowOnFacade,
  snowOnHydrant,
  snowOnLamp,
} from './snowArt';

/**
 * Graybox chunk builders for each parallax layer. These are stand-ins for the
 * authored street kits (see docs/ROADMAP.md, M3): same footprint and rhythm,
 * flat shapes instead of art.
 */

const M = PX_PER_M;
const BOTTOM = 1300; // draw ground planes past the bottom edge for tall viewports

export function buildClouds(_i: number, rng: Rng, w: number): Container {
  const g = new Graphics();
  const count = rng.int(0, 2);
  for (let n = 0; n < count; n++) {
    const cx = rng.range(0.1, 0.9) * w;
    const cy = rng.range(50, 170);
    const s = rng.range(0.7, 1.3);
    drawCumulus(g, cx, cy + 18 * s, 260 * s, 96 * s, () => rng.range(0, 1));
  }
  g.alpha = 0.95; // (one alpha for the whole layer: the lobes overlap)
  return new Container({ children: [g] });
}

export function buildFar(_i: number, rng: Rng, w: number): Container {
  const g = new Graphics();
  const pts: number[] = [0, GROUND_Y];
  const steps = 6;
  for (let s = 0; s <= steps; s++) {
    pts.push((s / steps) * w, rng.range(150, 270));
  }
  pts.push(w, GROUND_Y);
  g.poly(pts).fill(PALETTE.far);
  return new Container({ children: [g] });
}

/** Blocks across the way: their outlines and windows, rolled from the chunk's stream. */
function midBlocks(rng: Rng, w: number) {
  const blocks: {
    x: number;
    top: number;
    w: number;
    roof: number;
    tank: boolean;
    windows: [x: number, y: number][];
  }[] = [];
  let x = rng.range(-40, 40);
  while (x < w) {
    const bw = rng.range(160, 320);
    const top = rng.range(60, 320);
    const roof = rng.chance(0.4) ? rng.range(40, 80) : 0;
    const tank = roof === 0 && rng.chance(0.3);
    const windows: [number, number][] = [];
    for (let wy = top + 30; wy < GROUND_Y - 60; wy += 70)
      for (let wx = x + 22; wx < x + bw - 30; wx += 52)
        if (rng.chance(0.55)) windows.push([wx, wy]);
    blocks.push({ x, top, w: bw, roof, tank, windows });
    x += bw + rng.range(10, 60);
  }
  return blocks;
}

/** How wide the blocks' chunks are, and how much slower than the street they go by. */
export const MID_W = 900;
export const MID_FACTOR = 0.45;
const MID_SALT = 0x3;
/** That layer's seed. */
export const midSeed = (seed: number): number => seed ^ MID_SALT;

/** The highest roof (px) over this stretch of the blocks across the way (their own px). */
export function midRoofline(seed: number, from: number, to: number): number {
  let top = GROUND_Y;
  // (A block can run on into the next chunk.)
  for (let i = Math.floor(from / MID_W) - 1; i <= Math.floor(to / MID_W); i++)
    for (const b of midBlocks(new Rng(hash2(midSeed(seed), i)), MID_W)) {
      const x = i * MID_W + b.x;
      if (x + b.w + 10 > from && x - 10 < to) top = Math.min(top, b.top - (b.tank ? 50 : b.roof));
    }
  return top;
}

export function buildMid(_i: number, rng: Rng, w: number, snowy = false): Container {
  const g = new Graphics();
  for (const b of midBlocks(rng, w)) {
    g.rect(b.x, b.top, b.w, GROUND_Y - b.top).fill(PALETTE.mid);
    if (b.roof)
      g.poly([b.x - 10, b.top, b.x + b.w / 2, b.top - b.roof, b.x + b.w + 10, b.top]).fill(
        PALETTE.mid,
      );
    if (b.tank) g.rect(b.x + b.w * 0.6, b.top - 50, 34, 50).fill(PALETTE.mid); // tank / vent
    if (snowy) {
      if (b.roof)
        g.poly([
          b.x - 14,
          b.top + 3,
          b.x + b.w / 2,
          b.top - b.roof - 9,
          b.x + b.w + 14,
          b.top + 3,
          b.x + b.w / 2,
          b.top - b.roof * 0.62,
        ]).fill(SNOW);
      else g.roundRect(b.x - 4, b.top - 8, b.w + 8, 14, 7).fill(SNOW);
      if (b.tank) g.roundRect(b.x + b.w * 0.6 - 3, b.top - 57, 40, 12, 6).fill(SNOW);
    }
    for (const [x, y] of b.windows) g.rect(x, y, 20, 30).fill(PALETTE.midWindow);
  }
  return new Container({ children: [g] });
}

/** Lights coming on in some of those windows (give it buildMid's own layer seed). */
export function buildMidLights(i: number, rng: Rng, w: number): Container {
  const g = new Graphics();
  const home = new Rng(hash2(0x11947, i));
  for (const b of midBlocks(rng, w))
    for (const [x, y] of b.windows)
      if (home.chance(0.4)) g.rect(x, y, 20, 30).fill(home.chance(0.7) ? 0xf7c98b : 0xf3dcae);
  return new Container({ children: [g] });
}

/** Awning geometry (world px): top edge, and the scalloped lip that drips. */
export const AWNING_TOP_Y = GROUND_Y - 2.57 * M;
export const AWNING_LIP_Y = AWNING_TOP_Y + 0.42 * M + 0.14 * M;

/**
 * One storefront (or house) per chunk plus a hedge/fence gap. Width, door side
 * and awning come from the shared street layout (sim/street.ts) so the sim's
 * rain shelters match what's drawn; everything else is decoration.
 */
export function facadeBuilder(
  seed: number,
  snowy = false,
): (i: number, rng: Rng, w: number) => Container {
  return (i, rng, w) => buildFacade(seed, i, rng, w, facadeLayout(seed, i), snowy);
}

function buildFacade(
  seed: number,
  i: number,
  rng: Rng,
  w: number,
  layout: FacadeLayout,
  snowy: boolean,
): Container {
  const g = new Graphics();
  const bw = layout.width * M;
  const twoStory = rng.chance(TWO_STOREY_CHANCE); // (first roll: upstairsBuilder repeats it)
  // Single-story shops are tall enough for a sign band above the awning.
  const h = twoStory ? 6.2 * M : rng.range(3.15, 3.45) * M;
  const base = GROUND_Y;
  const top = base - h;
  const wall = rng.pick(PALETTE.facade);

  // Gap: a garden of some sort, drawn first so the next building overlaps cleanly.
  // (Its own stream, so the gardens vary without moving anything else.)
  drawGap(g, new Rng(hash2(seed ^ 0x9a7d, i)), bw, w - bw, GROUND_Y, snowy);

  // Wall with fake volume on the right edge.
  g.rect(0, top, bw, h).fill(wall);
  g.rect(bw - 16, top, 16, h).fill({ color: 0x000000, alpha: 0.08 });
  g.rect(0, base - 0.28 * M, bw, 0.28 * M).fill(shade(wall, 0.22));

  if (!twoStory) {
    g.rect(-12, top - 20, bw + 24, 28).fill(PALETTE.facadeTrim);
    g.rect(-12, top + 8, bw + 24, 8).fill({ color: 0x000000, alpha: 0.12 });
  } else {
    g.rect(0, base - 3.1 * M, bw, 14).fill(shade(wall, 0.18));
    for (const fx of UPSTAIRS_AT) {
      const wx = bw * fx;
      const wy = base + UPSTAIRS_Y;
      g.rect(wx - 8, wy - 8, UPSTAIRS_W + 16, UPSTAIRS_H + 16).fill(PALETTE.windowFrame);
      g.rect(wx, wy, UPSTAIRS_W, UPSTAIRS_H).fill(PALETTE.glass);
    }
  }

  // Storefront: door + shop window.
  const doorW = DOOR_W * M;
  const doorH = 2.1 * M;
  const doorLeft = layout.doorLeft;
  const doorX = doorLeft ? DOOR_INSET * M : bw - DOOR_INSET * M - doorW;
  const winW = layout.windowW * M;
  const winX = layout.windowX * M;
  // Shop display window. (What's inside, the glass and its centre bar go over this, in
  // layers of their own: see shopWindows.ts.)
  const winH = WIN_Y1 - WIN_Y0;
  const winY = base + WIN_Y0;

  g.rect(winX - 9, winY - 9, winW + 18, winH + 18).fill(PALETTE.windowFrame);
  g.rect(winX, winY, winW, winH).fill(PALETTE.glass);
  g.rect(winX - 16, winY + winH + 9, winW + 32, 12).fill(shade(PALETTE.windowFrame, 0.1));

  g.rect(doorX - 8, base - doorH - 8, doorW + 16, doorH + 8).fill(PALETTE.windowFrame);
  g.rect(doorX, base - doorH, doorW, doorH).fill(PALETTE.door);
  g.rect(doorX + 18, base - doorH + 22, doorW - 36, doorH * 0.42).fill(PALETTE.glass);
  g.circle(doorLeft ? doorX + doorW - 18 : doorX + 18, base - doorH * 0.48, 6).fill(
    PALETTE.hydrant,
  );

  // Awning: a rain shelter (the sim knows exactly where; see sim/street.ts).
  let storefrontTop = winY - 0.3 * M;
  if (layout.awning) {
    const ax = layout.awning.x0 * M;
    const aw = (layout.awning.x1 - layout.awning.x0) * M;
    const ay = AWNING_TOP_Y;
    const drop = 0.42 * M;
    const color = rng.pick(PALETTE.awning);
    // (A whole, odd number of stripes: both ends match, and the scallops fit.)
    const stripe = aw / (2 * Math.round((aw / (0.28 * M) - 1) / 2) + 1);
    g.rect(ax, ay + drop, aw, 26).fill({ color: 0x000000, alpha: 0.13 });
    g.rect(ax, ay, aw, drop).fill(color);
    for (let x = ax; x < ax + aw; x += stripe * 2) {
      g.rect(x, ay, Math.min(stripe, ax + aw - x), drop).fill(PALETTE.awningStripe);
    }
    const r = stripe / 2;
    for (let x = ax, k = 0; x + r <= ax + aw + 0.5; x += stripe, k++) {
      g.circle(x + r, ay + drop, r).fill(k % 2 === 0 ? PALETTE.awningStripe : color);
    }
    g.rect(ax - 6, ay - 10, aw + 12, 12).fill(shade(color, 0.25));
    storefrontTop = ay - 10;
  }

  // Sign board: centred in the wall band between the cornice and the storefront.
  const bandTop = twoStory ? base - 3.1 * M + 14 : top + 16;
  const band = storefrontTop - bandTop;
  const signH = Math.min(0.42 * M, band - 28);
  const signW = Math.min(bw * 0.62, 2.7 * M);
  const signX = bw / 2 - signW / 2;
  const signY = bandTop + (band - signH) / 2;
  const shop = shopFor(seed, i);
  const board = rng.pick(PALETTE.sign);
  g.roundRect(signX, signY + 4, signW, signH, 10).fill({ color: 0x000000, alpha: 0.12 });
  g.roundRect(signX, signY, signW, signH, 10).fill(board);
  g.roundRect(signX + 5, signY + 5, signW - 10, signH - 10, 7).stroke({
    width: 2,
    color: SIGN_INK,
    alpha: 0.35,
  });

  // Each shop has its own lettering (neighbours never match).
  const face = signFontFor(i);
  const label = new Text({
    text: face.caps ? shop.name.toUpperCase() : shop.name,
    style: {
      fontFamily: `"${face.family}", ${UI_FONT}`,
      fontSize: Math.round(signH * 0.42 * face.size),
      fontWeight: face.weight,
      fill: SIGN_INK,
      letterSpacing: face.spacing ?? 1,
      padding: 8, // (script swashes reach past the box)
    },
  });
  label.anchor.set(0, 0.5);
  const iconS = signH * 0.26;
  const gap = signH * 0.22;
  const maxText = signW - 2 * iconS - gap - 40;
  if (label.width > maxText) label.scale.set(maxText / label.width);
  const groupW = 2 * iconS + gap + label.width;
  const gx = bw / 2 - groupW / 2;
  const cy = signY + signH / 2;
  drawShopIcon(g, shop.icon, gx + iconS, cy, iconS, SIGN_INK);
  label.position.set(gx + 2 * iconS + gap, cy + 1);

  if (snowy)
    snowOnFacade(g, new Rng(hash2(seed ^ 0x5a03, i)), layout, {
      top,
      twoStorey: twoStory,
      sill: winY + winH + 9,
      awningTop: AWNING_TOP_Y,
      sign: { x: signX, y: signY, w: signW },
      upstairs: {
        x: UPSTAIRS_AT.map((u) => bw * u),
        w: UPSTAIRS_W,
        y: base + UPSTAIRS_Y + UPSTAIRS_H + 2,
      },
    });

  return new Container({ children: [g, label] });
}

const SIGN_INK = 0xf4ead8;

type ShopIcon =
  | 'cup'
  | 'bread'
  | 'flower'
  | 'book'
  | 'bowl'
  | 'paw'
  | 'pear'
  | 'cone'
  | 'bear'
  | 'disc'
  | 'wedge';

/** Sign words (one per name slot; see SHOP_NAME_WORDS in sim/street.ts). */
const SHOP_WORDS = [
  'Momo',
  'Hana',
  'Tsubomi',
  'Shiori',
  'Kumo',
  'Sora',
  'Yuki',
  'Kaze',
  'Mochi',
  'Ume',
  'Sakura',
  'Tanuki',
  'Hoshi',
  'Nami',
  'Kiku',
  'Fuji',
  'Midori',
  'Koi',
  'Taiyo',
  'Ringo',
  'Aki',
  'Haru',
  'Natsu',
  'Ren',
  'Mizu',
  'Yama',
  'Hikari',
  'Kaede',
  'Suzu',
  'Nori',
] as const;

/** Display name and sign icon per shop kind. */
export const SHOP_LOOKS: Record<ShopKind, { type: string; icon: ShopIcon }> = {
  cafe: { type: 'Café', icon: 'cup' },
  bakery: { type: 'Bakery', icon: 'bread' },
  flowers: { type: 'Flowers', icon: 'flower' },
  books: { type: 'Books', icon: 'book' },
  ramen: { type: 'Ramen', icon: 'bowl' },
  tea: { type: 'Tea House', icon: 'cup' },
  patisserie: { type: 'Patisserie', icon: 'bread' },
  garden: { type: 'Garden Shop', icon: 'flower' },
  stationery: { type: 'Stationery', icon: 'book' },
  bento: { type: 'Bento', icon: 'bowl' },
  pet: { type: 'Pet Shop', icon: 'paw' },
  greengrocer: { type: 'Greengrocer', icon: 'pear' },
  gelato: { type: 'Gelato', icon: 'cone' },
  toys: { type: 'Toy Shop', icon: 'bear' },
  records: { type: 'Records', icon: 'disc' },
  cheese: { type: 'Cheese Shop', icon: 'wedge' },
};

/** Deterministic, never-repeating sign for facade chunk `i` (kind comes from the sim). */
export function shopFor(seed: number, i: number): { name: string; icon: ShopIcon; kind: ShopKind } {
  const { kind, word } = shopAt(seed, i);
  const look = SHOP_LOOKS[kind];
  return { name: `${SHOP_WORDS[word]!} ${look.type}`, icon: look.icon, kind };
}

/** Small flat pictograms so a sign reads before its text does. `s` = half size. */
function drawShopIcon(
  g: Graphics,
  icon: ShopIcon,
  cx: number,
  cy: number,
  s: number,
  c: number,
): void {
  switch (icon) {
    case 'cup':
      g.roundRect(cx - s * 0.8, cy - s * 0.5, s * 1.3, s * 1.2, s * 0.3).fill(c);
      g.circle(cx + s * 0.55, cy, s * 0.38).stroke({ width: s * 0.22, color: c });
      g.moveTo(cx - s * 0.3, cy - s * 0.75)
        .quadraticCurveTo(cx - s * 0.05, cy - s * 1.0, cx - s * 0.3, cy - s * 1.25)
        .stroke({ width: s * 0.15, color: c, cap: 'round' });
      break;
    case 'bread':
      g.ellipse(cx, cy, s, s * 0.6).fill(c);
      for (const k of [-0.45, 0, 0.45]) {
        g.moveTo(cx + s * (k - 0.12), cy + s * 0.25)
          .lineTo(cx + s * (k + 0.12), cy - s * 0.25)
          .stroke({ width: s * 0.14, color: 0x000000, alpha: 0.35, cap: 'round' });
      }
      break;
    case 'flower':
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * Math.PI * 2 - Math.PI / 2;
        g.circle(cx + Math.cos(a) * s * 0.55, cy + Math.sin(a) * s * 0.55, s * 0.42).fill(c);
      }
      g.circle(cx, cy, s * 0.3).fill({ color: 0x000000, alpha: 0.3 });
      break;
    case 'book':
      g.poly([
        cx,
        cy - s * 0.55,
        cx - s,
        cy - s * 0.75,
        cx - s,
        cy + s * 0.65,
        cx,
        cy + s * 0.85,
      ]).fill(c);
      g.poly([
        cx,
        cy - s * 0.55,
        cx + s,
        cy - s * 0.75,
        cx + s,
        cy + s * 0.65,
        cx,
        cy + s * 0.85,
      ]).fill(c);
      g.moveTo(cx, cy - s * 0.5)
        .lineTo(cx, cy + s * 0.8)
        .stroke({ width: s * 0.12, color: 0x000000, alpha: 0.35 });
      break;
    case 'bowl':
      // (Start on the rim: an arc joins on to wherever the pen was, even the last sign's.)
      g.moveTo(cx + s, cy - s * 0.1)
        .arc(cx, cy - s * 0.1, s, 0, Math.PI)
        .fill(c);
      for (const k of [-0.35, 0.05]) {
        g.moveTo(cx + s * k, cy - s * 0.25)
          .lineTo(cx + s * (k + 0.55), cy - s * 1.15)
          .stroke({ width: s * 0.13, color: c, cap: 'round' });
      }
      break;
    case 'paw':
      // Paw print: a pad and four toes.
      g.ellipse(cx, cy + s * 0.35, s * 0.5, s * 0.4).fill(c);
      for (const [dx, dy] of [
        [-0.62, -0.1],
        [-0.24, -0.55],
        [0.24, -0.55],
        [0.62, -0.1],
      ] as const) {
        g.ellipse(cx + s * dx, cy + s * dy, s * 0.2, s * 0.25).fill(c);
      }
      break;
    case 'pear':
      g.circle(cx, cy + s * 0.35, s * 0.62).fill(c);
      g.circle(cx, cy - s * 0.25, s * 0.4).fill(c);
      g.moveTo(cx, cy - s * 0.6)
        .lineTo(cx + s * 0.12, cy - s * 0.95)
        .stroke({ width: s * 0.14, color: c, cap: 'round' });
      g.ellipse(cx + s * 0.38, cy - s * 0.82, s * 0.26, s * 0.13).fill(c);
      break;
    case 'cone':
      g.poly([cx - s * 0.5, cy - s * 0.05, cx + s * 0.5, cy - s * 0.05, cx, cy + s * 1.05]).fill(c);
      g.circle(cx, cy - s * 0.38, s * 0.52).fill(c);
      g.moveTo(cx - s * 0.32, cy + s * 0.2)
        .lineTo(cx + s * 0.15, cy + s * 0.55)
        .stroke({ width: s * 0.1, color: 0x000000, alpha: 0.3 });
      break;
    case 'bear':
      g.circle(cx, cy + s * 0.3, s * 0.62).fill(c);
      g.circle(cx, cy - s * 0.42, s * 0.46).fill(c);
      g.circle(cx - s * 0.4, cy - s * 0.78, s * 0.2).fill(c);
      g.circle(cx + s * 0.4, cy - s * 0.78, s * 0.2).fill(c);
      g.circle(cx, cy - s * 0.32, s * 0.16).fill({ color: 0x000000, alpha: 0.3 });
      break;
    case 'disc':
      g.circle(cx, cy, s * 0.95).fill(c);
      g.circle(cx, cy, s * 0.62).stroke({ width: s * 0.06, color: 0x000000, alpha: 0.25 });
      g.circle(cx, cy, s * 0.3).fill({ color: 0x000000, alpha: 0.35 });
      g.circle(cx, cy, s * 0.07).fill(c);
      break;
    case 'wedge':
      g.poly([
        cx - s,
        cy + s * 0.6,
        cx + s,
        cy + s * 0.6,
        cx + s,
        cy - s * 0.2,
        cx - s,
        cy + s * 0.05,
      ]).fill(c);
      g.poly([cx - s, cy + s * 0.05, cx + s, cy - s * 0.2, cx + s * 0.35, cy - s * 0.65]).fill(c);
      for (const [dx, dy, r] of [
        [-0.35, 0.3, 0.14],
        [0.35, 0.15, 0.18],
        [0.6, 0.42, 0.1],
      ] as const)
        g.circle(cx + s * dx, cy + s * dy, s * r).fill({ color: 0x000000, alpha: 0.3 });
      break;
  }
}

/** Sidewalk, curb, road, plus street furniture at the building edge. */
export function groundBuilder(
  seed: number,
  snowy = false,
): (i: number, rng: Rng, w: number) => Container {
  return (i, rng, w) => buildGround(seed, i, rng, w, snowy);
}

function buildGround(seed: number, i: number, rng: Rng, w: number, snowy: boolean): Container {
  const g = new Graphics();
  const flurry = new Rng(hash2(seed ^ 0x5a04, i));
  if (snowy) snowGround(g, flurry, w, BOTTOM);
  else barePavement(g, w);

  const prop = streetProp(seed, i, rng); // (the chunk's stream: the sim rolls the same)
  const x = prop ? (prop.x - i * GROUND_CHUNK_M) * M : 0;
  if (prop?.kind === 'lamp') {
    // Lamp post (a scent spot, as is the hydrant).
    const ph = 3.7 * M;
    g.ellipse(x, GROUND_Y + 14, 22, 6).fill({ color: 0x000000, alpha: 0.15 });
    g.roundRect(x - 7, GROUND_Y + 14 - ph, 14, ph, 6).fill(PALETTE.lamp);
    g.roundRect(x - 16, GROUND_Y - 30, 32, 44, 8).fill(PALETTE.lamp);
    g.roundRect(x - 26, GROUND_Y + 14 - ph - 50, 52, 56, 14).fill(PALETTE.lamp);
    g.roundRect(x - 18, GROUND_Y + 14 - ph - 42, 36, 36, 10).fill(0xfff2cf);
    if (snowy) snowOnLamp(g, flurry, x, GROUND_Y + 14 - ph - 50);
  } else if (prop?.kind === 'hydrant') {
    g.ellipse(x, GROUND_Y + 16, 24, 6).fill({ color: 0x000000, alpha: 0.15 });
    g.roundRect(x - 15, GROUND_Y - 50, 30, 66, 8).fill(PALETTE.hydrant);
    g.roundRect(x - 22, GROUND_Y - 30, 44, 12, 6).fill(shade(PALETTE.hydrant, 0.15));
    g.circle(x, GROUND_Y - 52, 14).fill(shade(PALETTE.hydrant, 0.1));
    if (snowy) snowOnHydrant(g, flurry, x);
  }
  return new Container({ children: [g] });
}

function barePavement(g: Graphics, w: number): void {
  g.rect(0, GROUND_Y, w, CURB_Y - GROUND_Y).fill(PALETTE.sidewalk);
  g.rect(0, GROUND_Y, w, 16).fill({ color: 0x000000, alpha: 0.1 });
  for (let x = 0; x < w; x += 1.5 * M) {
    g.rect(x, GROUND_Y + 8, 3, CURB_Y - GROUND_Y - 8).fill(PALETTE.sidewalkSeam);
  }
  g.rect(0, GROUND_Y + 66, w, 2).fill({ color: PALETTE.sidewalkSeam, alpha: 0.6 });
  g.rect(0, CURB_Y, w, ROAD_Y - CURB_Y).fill(PALETTE.curb);
  g.rect(0, CURB_Y, w, 4).fill(PALETTE.curbTop);
  g.rect(0, ROAD_Y, w, BOTTOM - ROAD_Y).fill(PALETTE.road);
  g.rect(0, ROAD_Y, w, 10).fill({ color: 0x000000, alpha: 0.15 });
  g.roundRect(w * 0.2, 1052, 1.1 * M, 9, 4).fill({ color: PALETTE.roadMark, alpha: 0.8 });
}

/** Garden flowers (no red: that's the owner's hair and Miwa). */
const BLOOMS = [0xf3d35b, 0xf6f1e8, 0xb9a3d6, 0xeab0c0, 0xf2c27a, 0x9fb8e0, 0x8c6bb1, 0xf6c9a8];
const LEAF_C = 0x5f8a4a;
const LEAF_D = 0x3f6b35;

/** The strip between two buildings: hedges, fences, flower beds, pots, bamboo, a tree… */
function drawGap(g: Graphics, rng: Rng, x0: number, w: number, base: number, snowy: boolean): void {
  const M = PX_PER_M;
  const x1 = x0 + w;
  const kind = rng.int(0, 6);
  if (snowy) {
    drawWinterGap(g, rng, kind, x0, w);
    return;
  }
  const flower = (x: number, y: number, r: number, c: number) => {
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2;
      g.circle(x + Math.cos(a) * r, y + Math.sin(a) * r, r * 0.8).fill(c);
    }
    g.circle(x, y, r * 0.6).fill(shade(c, 0.35));
  };
  const hedge = (top: number, cs: number[]) => {
    for (let x = x0 + 10; x < x1 - 10; x += 46) {
      const r = rng.range(36, 52) * top;
      g.circle(x + 20, base - r * 0.9, r).fill(PALETTE.hedgeDark);
    }
    for (let x = x0 + 24; x < x1 - 24; x += 54) {
      const r = rng.range(30, 44) * top;
      g.circle(x + 10, base - r * 1.3, r).fill(PALETTE.hedge);
      // Some hedges flower.
      for (const c of cs)
        for (let k = 0; k < 3; k++)
          flower(x + rng.range(-r, r) * 0.7 + 10, base - r * 1.3 + rng.range(-r, r) * 0.6, 4, c);
    }
  };
  if (kind === 0) {
    hedge(1, []);
  } else if (kind === 1) {
    // Flowering shrubs: hydrangea-like puffs, or blossom.
    hedge(0.95, [rng.pick(BLOOMS), rng.pick(BLOOMS)]);
  } else if (kind === 2) {
    // A picket fence, perhaps with a climber over it.
    const fh = 1.15 * M;
    g.rect(x0, base - fh + 22, w, 12).fill(shade(PALETTE.fence, 0.15));
    for (let x = x0 + 6; x < x1 - 6; x += 30)
      g.roundRect(x, base - fh, 22, fh, 4).fill(PALETTE.fence);
    if (rng.chance(0.6)) {
      const c = rng.pick(BLOOMS);
      for (let x = x0 + 10; x < x1 - 10; x += 22) {
        const y = base - fh + rng.range(-10, 40);
        g.circle(x, y, rng.range(9, 14)).fill(rng.chance(0.5) ? LEAF_C : LEAF_D);
        if (rng.chance(0.6)) flower(x + rng.range(-6, 6), y - 4, 4, c);
      }
    }
  } else if (kind === 3) {
    // A raised bed of mixed flowers behind a low brick edge.
    for (let x = x0 + 8; x < x1 - 8; x += 12) {
      const h = rng.range(0.35, 0.9) * M;
      const c = rng.pick(BLOOMS);
      const spike = rng.chance(0.3); // (lupins, foxgloves)
      g.moveTo(x, base - 30)
        .lineTo(x + rng.range(-4, 4), base - h)
        .stroke({ width: 2.5, color: LEAF_D });
      if (spike)
        for (let k = 0; k < 5; k++) g.ellipse(x, base - h + k * 7, 4.5, 4).fill(shade(c, k * 0.04));
      else flower(x, base - h, rng.range(4, 7), c);
    }
    for (let x = x0 + 4; x < x1 - 4; x += 22) g.ellipse(x + 8, base - 40, 14, 10).fill(LEAF_C);
    g.rect(x0, base - 34, w, 34).fill(0xa86b4f);
    for (let y = base - 34; y < base; y += 11)
      g.rect(x0, y, w, 1.5).fill({ color: 0x7e4f3b, alpha: 0.6 });
  } else if (kind === 4) {
    // A row of pots: ferns, a lemon tree, succulents, a palm.
    for (let x = x0 + 14; x < x1 - 40;) {
      const pw = rng.range(36, 54);
      const ph = rng.range(36, 60);
      const pot = rng.pick([0xc58a5c, 0x6f8fa6, 0xe8dcc6, 0x4f6b5e]);
      const cx = x + pw / 2;
      const top = base - ph;
      const p = rng.int(0, 3);
      if (p === 0) {
        for (let k = -3; k <= 3; k++)
          g.moveTo(cx, top)
            .quadraticCurveTo(cx + k * 10, top - 50, cx + k * 16, top - 30 + Math.abs(k) * 6)
            .stroke({ width: 5, color: LEAF_C, cap: 'round' });
      } else if (p === 1) {
        g.rect(cx - 2, top - 50, 4, 50).fill(0x6f4a2e);
        g.circle(cx, top - 70, 30).fill(LEAF_D);
        for (let k = 0; k < 6; k++)
          g.circle(cx + rng.range(-22, 22), top - 70 + rng.range(-20, 20), 4.5).fill(0xf2d14a);
      } else if (p === 2) {
        for (let k = 0; k < 7; k++)
          g.ellipse(cx + (k - 3) * 6, top - 8 - (3 - Math.abs(k - 3)) * 4, 5, 12).fill(
            k % 2 ? 0x7fa88a : 0x93b89a,
          );
        flower(cx, top - 26, 4, rng.pick(BLOOMS));
      } else {
        g.rect(cx - 3, top - 70, 6, 70).fill(0x8a6a48);
        for (let k = -2; k <= 2; k++)
          g.moveTo(cx, top - 70)
            .quadraticCurveTo(cx + k * 22, top - 100, cx + k * 34, top - 64)
            .stroke({ width: 6, color: LEAF_C, cap: 'round' });
      }
      g.poly([x, top, x + pw, top, x + pw - 6, base, x + 6, base]).fill(pot);
      g.rect(x - 2, top - 6, pw + 4, 8).fill(shade(pot, 0.15));
      x += pw + rng.range(10, 24);
    }
  } else if (kind === 5) {
    // A stand of bamboo.
    for (let x = x0 + 12; x < x1 - 8; x += rng.range(14, 24)) {
      const h = rng.range(2.2, 3.4) * M;
      const c = rng.chance(0.5) ? 0x7fa05a : 0x93b46a;
      g.rect(x, base - h, 7, h).fill(c);
      for (let y = base - 40; y > base - h; y -= 48) g.rect(x - 1, y, 9, 3).fill(shade(c, 0.2));
      for (let k = 0; k < 3; k++) {
        const y = base - h + 20 + k * 40;
        const d = k % 2 ? 1 : -1;
        g.poly([x + 3, y, x + 3 + d * 34, y - 8, x + 3 + d * 30, y + 2]).fill(LEAF_C);
      }
    }
  } else {
    // A small tree (blossom, or green), in a bed of low flowers.
    const cx = x0 + w / 2;
    const blossom = rng.chance(0.5);
    const crown = blossom ? rng.pick([0xf3c6d4, 0xf6efe6, 0xd9c6ec]) : LEAF_C;
    g.rect(cx - 7, base - 2.4 * M, 14, 2.4 * M).fill(0x6f4a2e);
    g.moveTo(cx, base - 1.8 * M)
      .lineTo(cx - 34, base - 2.5 * M)
      .stroke({ width: 6, color: 0x6f4a2e });
    g.moveTo(cx, base - 2 * M)
      .lineTo(cx + 30, base - 2.7 * M)
      .stroke({ width: 6, color: 0x6f4a2e });
    for (let k = 0; k < 9; k++) {
      g.circle(
        cx + rng.range(-70, 70),
        base - 2.6 * M + rng.range(-50, 40),
        rng.range(30, 46),
      ).fill(k % 2 ? crown : shade(crown, 0.08));
    }
    for (let x = x0 + 8; x < x1 - 8; x += 16)
      flower(x, base - rng.range(10, 26), 4, rng.pick(BLOOMS));
  }
}
