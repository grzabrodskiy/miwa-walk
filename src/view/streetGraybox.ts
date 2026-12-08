import { Container, Graphics, Text } from 'pixi.js';
import type { Rng } from '@/core/Rng';
import {
  DOOR_INSET,
  DOOR_W,
  doorAt,
  FACADE_CHUNK_M,
  facadeLayout,
  shopAt,
  type FacadeLayout,
  type ShopKind,
} from '@/sim/street';
import { PALETTE, shade, UI_FONT } from './palette';
import { signFontFor } from './signFonts';
import { CURB_Y, GROUND_Y, PX_PER_M, ROAD_Y } from './projection';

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
    const puffs = rng.int(4, 6);
    for (let p = 0; p < puffs; p++) {
      const px = cx + (p - puffs / 2) * 46 * s;
      const r = (36 + rng.range(0, 26) * Math.sin((p / (puffs - 1)) * Math.PI)) * s;
      g.circle(px, cy - r * 0.4, r).fill({ color: PALETTE.cloud, alpha: 0.9 });
    }
    g.rect(cx - (puffs / 2) * 46 * s - 30 * s, cy - 6, puffs * 46 * s + 20 * s, 24 * s).fill({
      color: PALETTE.cloud,
      alpha: 0.9,
    });
  }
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

export function buildMid(_i: number, rng: Rng, w: number): Container {
  const g = new Graphics();
  let x = rng.range(-40, 40);
  while (x < w) {
    const bw = rng.range(160, 320);
    const top = rng.range(60, 320);
    g.rect(x, top, bw, GROUND_Y - top).fill(PALETTE.mid);
    if (rng.chance(0.4)) {
      g.poly([x - 10, top, x + bw / 2, top - rng.range(40, 80), x + bw + 10, top]).fill(
        PALETTE.mid,
      );
    } else if (rng.chance(0.3)) {
      g.rect(x + bw * 0.6, top - 50, 34, 50).fill(PALETTE.mid); // water tank / vent
    }
    for (let wy = top + 30; wy < GROUND_Y - 60; wy += 70) {
      for (let wx = x + 22; wx < x + bw - 30; wx += 52) {
        if (rng.chance(0.55)) g.rect(wx, wy, 20, 30).fill(PALETTE.midWindow);
      }
    }
    x += bw + rng.range(10, 60);
  }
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
export function facadeBuilder(seed: number): (i: number, rng: Rng, w: number) => Container {
  return (i, rng, w) => buildFacade(i, rng, w, facadeLayout(seed, i));
}

function buildFacade(i: number, rng: Rng, w: number, layout: FacadeLayout): Container {
  const g = new Graphics();
  const bw = layout.width * M;
  const twoStory = rng.chance(0.35);
  // Single-story shops are tall enough for a sign band above the awning.
  const h = twoStory ? 6.2 * M : rng.range(3.15, 3.45) * M;
  const base = GROUND_Y;
  const top = base - h;
  const wall = rng.pick(PALETTE.facade);

  // Gap: hedge or fence, drawn first so the next building overlaps cleanly.
  const gapX = bw;
  const gapW = w - bw;
  if (rng.chance(0.55)) {
    for (let x = gapX + 10; x < gapX + gapW - 10; x += 46) {
      const r = rng.range(36, 52);
      g.circle(x + 20, base - r * 0.9, r).fill(PALETTE.hedgeDark);
    }
    for (let x = gapX + 24; x < gapX + gapW - 24; x += 54) {
      const r = rng.range(30, 44);
      g.circle(x + 10, base - r * 1.3, r).fill(PALETTE.hedge);
    }
  } else {
    const fh = 1.15 * M;
    g.rect(gapX, base - fh + 22, gapW, 12).fill(shade(PALETTE.fence, 0.15));
    for (let x = gapX + 6; x < gapX + gapW - 6; x += 30) {
      g.roundRect(x, base - fh, 22, fh, 4).fill(PALETTE.fence);
    }
  }

  // Wall with fake volume on the right edge.
  g.rect(0, top, bw, h).fill(wall);
  g.rect(bw - 16, top, 16, h).fill({ color: 0x000000, alpha: 0.08 });
  g.rect(0, base - 0.28 * M, bw, 0.28 * M).fill(shade(wall, 0.22));

  if (!twoStory) {
    g.rect(-12, top - 20, bw + 24, 28).fill(PALETTE.facadeTrim);
    g.rect(-12, top + 8, bw + 24, 8).fill({ color: 0x000000, alpha: 0.12 });
  } else {
    g.rect(0, base - 3.1 * M, bw, 14).fill(shade(wall, 0.18));
    for (const fx of [0.22, 0.62]) {
      const wx = bw * fx;
      const wy = base - 4.9 * M;
      g.rect(wx - 8, wy - 8, 0.9 * M + 16, 1.2 * M + 16).fill(PALETTE.windowFrame);
      g.rect(wx, wy, 0.9 * M, 1.2 * M).fill(PALETTE.glass);
    }
  }

  // Storefront: door + shop window.
  const doorW = DOOR_W * M;
  const doorH = 2.1 * M;
  const doorLeft = layout.doorLeft;
  const doorX = doorLeft ? DOOR_INSET * M : bw - DOOR_INSET * M - doorW;
  const winW = layout.windowW * M;
  const winX = layout.windowX * M;
  // Shop display window: low sill (0.3 m), so you can see a dog inside.
  const winH = 1.65 * M;
  const winY = base - 0.3 * M - winH;

  g.rect(winX - 9, winY - 9, winW + 18, winH + 18).fill(PALETTE.windowFrame);
  g.rect(winX, winY, winW, winH).fill(PALETTE.glass);
  g.poly([
    winX + winW * 0.2,
    winY,
    winX + winW * 0.36,
    winY,
    winX + winW * 0.16,
    winY + winH,
    winX,
    winY + winH,
  ]).fill({ color: 0xffffff, alpha: 0.12 });
  g.rect(winX + winW / 2 - 4, winY, 8, winH).fill(PALETTE.windowFrame);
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
    const stripe = 0.28 * M;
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
  const shop = shopFor(i);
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

  return new Container({ children: [g, label] });
}

const SIGN_INK = 0xf4ead8;

type ShopIcon = 'cup' | 'bread' | 'flower' | 'book' | 'bowl' | 'paw';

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
};

/** Deterministic, never-repeating sign for facade chunk `i` (kind comes from the sim). */
export function shopFor(i: number): { name: string; icon: ShopIcon; kind: ShopKind } {
  const { kind, word } = shopAt(i);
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
      g.arc(cx, cy - s * 0.1, s, 0, Math.PI).fill(c);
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
  }
}

/** Ground chunks are this wide (m); chunk i starts at i·GROUND_CHUNK_M on the street. */
export const GROUND_CHUNK_M = 3;
/** Street furniture keeps this far clear of a shop door's frame (m). */
const DOOR_CLEARANCE = 0.55;

/**
 * Where a ground chunk's street furniture stands (street metres), or null: lamp
 * posts and hydrants never stand in front of a shop door. Rolled from the chunk's
 * own stream first, then nudged clear of any door (or dropped if it can't be).
 */
export function streetProp(
  seed: number,
  i: number,
  rng: Rng,
): { kind: 'lamp' | 'hydrant'; x: number } | null {
  const kind = rng.chance(0.3) ? 'lamp' : rng.chance(0.25) ? 'hydrant' : null;
  if (!kind) return null;
  const c0 = i * GROUND_CHUNK_M;
  let x = c0 + rng.range(0.2, 0.8) * GROUND_CHUNK_M;
  const f = Math.floor(x / FACADE_CHUNK_M);
  for (const j of [f - 1, f, f + 1]) {
    const lo = doorAt(seed, j).x0 - DOOR_CLEARANCE;
    const hi = doorAt(seed, j).x0 + DOOR_W + DOOR_CLEARANCE;
    if (x > lo && x < hi) x = x - lo < hi - x ? lo : hi; // step aside to the nearer edge
  }
  // Still inside this chunk (so it's drawn whole) and clear of every door?
  if (x < c0 + 0.15 || x > c0 + GROUND_CHUNK_M - 0.15) return null;
  for (const j of [f - 1, f, f + 1]) {
    const d = doorAt(seed, j).x0;
    if (x > d - DOOR_CLEARANCE + 1e-6 && x < d + DOOR_W + DOOR_CLEARANCE - 1e-6) return null;
  }
  return { kind, x };
}

/** Sidewalk, curb, road, plus street furniture at the building edge. */
export function groundBuilder(seed: number): (i: number, rng: Rng, w: number) => Container {
  return (i, rng, w) => buildGround(seed, i, rng, w);
}

function buildGround(seed: number, i: number, rng: Rng, w: number): Container {
  const g = new Graphics();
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

  const prop = streetProp(seed, i, rng);
  const x = prop ? (prop.x - i * GROUND_CHUNK_M) * M : 0;
  if (prop?.kind === 'lamp') {
    // Lamp post (a future scent spot).
    const ph = 3.7 * M;
    g.ellipse(x, GROUND_Y + 14, 22, 6).fill({ color: 0x000000, alpha: 0.15 });
    g.roundRect(x - 7, GROUND_Y + 14 - ph, 14, ph, 6).fill(PALETTE.lamp);
    g.roundRect(x - 16, GROUND_Y - 30, 32, 44, 8).fill(PALETTE.lamp);
    g.roundRect(x - 26, GROUND_Y + 14 - ph - 50, 52, 56, 14).fill(PALETTE.lamp);
    g.roundRect(x - 18, GROUND_Y + 14 - ph - 42, 36, 36, 10).fill(0xfff2cf);
  } else if (prop?.kind === 'hydrant') {
    g.ellipse(x, GROUND_Y + 16, 24, 6).fill({ color: 0x000000, alpha: 0.15 });
    g.roundRect(x - 15, GROUND_Y - 50, 30, 66, 8).fill(PALETTE.hydrant);
    g.roundRect(x - 22, GROUND_Y - 30, 44, 12, 6).fill(shade(PALETTE.hydrant, 0.15));
    g.circle(x, GROUND_Y - 52, 14).fill(shade(PALETTE.hydrant, 0.1));
  }
  return new Container({ children: [g] });
}

/** Out-of-focus objects between camera and sidewalk (blurred by the layer). */
export function buildForeground(_i: number, rng: Rng, w: number): Container {
  const g = new Graphics();
  const roll = rng.next();
  const x = rng.range(0.15, 0.85) * w;
  if (roll < 0.25) {
    g.roundRect(x - 22, -200, 44, 1500, 18).fill(PALETTE.fg);
    g.roundRect(x - 34, 1010, 68, 90, 14).fill(PALETTE.fg);
  } else if (roll < 0.5) {
    for (let k = 0; k < 6; k++) {
      g.circle(x + (k - 3) * 70, 1100 - rng.range(0, 40), rng.range(70, 110)).fill(
        k % 2 ? PALETTE.fg : shade(PALETTE.fg, -0.08),
      );
    }
  }
  return new Container({ children: [g] });
}
