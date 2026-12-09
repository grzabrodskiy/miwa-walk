import { hash2, Rng } from '@/core/Rng';

/**
 * The street's gameplay-relevant layout: one building per facade chunk. Both
 * the sim (where Miwa can shelter from rain) and the facade art read this, so
 * an awning she runs to is always one you can see. Decoration stays view-side.
 */

/** Width of one facade chunk (m): a building plus a hedge/fence gap. */
export const FACADE_CHUNK_M = 6;

export interface FacadeLayout {
  /** Building width (m), from the chunk's left edge. */
  width: number;
  doorLeft: boolean;
  /** Shop window span (m, chunk-local). */
  windowX: number;
  windowW: number;
  /** Awning span (m, chunk-local), or null for none. */
  awning: { x0: number; x1: number } | null;
}

/** Storefront geometry (m). */
export const DOOR_W = 0.95;
export const DOOR_INSET = 0.35;
const AWNING_OVERHANG = 0.13;
const AWNING_CHANCE = 0.65;

export function facadeLayout(seed: number, i: number): FacadeLayout {
  const rng = new Rng(hash2(seed ^ 0x57ee7, i));
  const width = rng.range(4.2, 5.4);
  const doorLeft = rng.chance(0.5);
  const windowW = width - DOOR_W - 1.05;
  const windowX = doorLeft ? DOOR_INSET + DOOR_W + DOOR_INSET : DOOR_INSET;
  const awning = rng.chance(AWNING_CHANCE)
    ? { x0: windowX - AWNING_OVERHANG, x1: windowX + windowW + AWNING_OVERHANG }
    : null;
  return { width, doorLeft, windowX, windowW, awning };
}

/** World-space awning span of chunk i, or null. */
export function awningAt(seed: number, i: number): { x0: number; x1: number } | null {
  const a = facadeLayout(seed, i).awning;
  return a ? { x0: i * FACADE_CHUNK_M + a.x0, x1: i * FACADE_CHUNK_M + a.x1 } : null;
}

/** Is world x under an awning (with `margin` m to spare on each side)? */
export function underAwning(seed: number, x: number, margin = 0): boolean {
  const a = awningAt(seed, Math.floor(x / FACADE_CHUNK_M));
  return a !== null && x >= a.x0 + margin && x <= a.x1 - margin;
}

/** Centre of the nearest awning within `range` m of x, or null. */
export function nearestShelter(seed: number, x: number, range: number): number | null {
  let best: number | null = null;
  const lo = Math.floor((x - range) / FACADE_CHUNK_M);
  const hi = Math.floor((x + range) / FACADE_CHUNK_M);
  for (let i = lo; i <= hi; i++) {
    const a = awningAt(seed, i);
    if (!a) continue;
    // Aim for a spot well inside the awning, on the side nearest her.
    const spot = Math.min(Math.max(x, a.x0 + 0.6), a.x1 - 0.6);
    if (Math.abs(spot - x) <= range && (best === null || Math.abs(spot - x) < Math.abs(best - x))) {
      best = spot;
    }
  }
  return best;
}

// ---- Shops and doors -------------------------------------------------------

/** What each shop is (gameplay); names and icons live in the view. */
export const SHOP_KINDS = [
  'cafe',
  'bakery',
  'flowers',
  'books',
  'ramen',
  'tea',
  'patisserie',
  'garden',
  'stationery',
  'bento',
  'pet',
] as const;
export type ShopKind = (typeof SHOP_KINDS)[number];
/** Shop names are "<word> <kind>": SHOP_NAME_WORDS × SHOP_KINDS unique signs. */
export const SHOP_NAME_WORDS = 20;
const SHOP_COUNT = SHOP_NAME_WORDS * SHOP_KINDS.length;
/** Coprime with SHOP_COUNT, so building i → a unique sign for SHOP_COUNT buildings in a row. */
const SHOP_STRIDE = 79;

/** Which shop is in facade chunk i: its kind and the index of its name word. */
export function shopAt(i: number): { kind: ShopKind; word: number } {
  const k = (((i * SHOP_STRIDE) % SHOP_COUNT) + SHOP_COUNT) % SHOP_COUNT;
  return { kind: SHOP_KINDS[Math.floor(k / SHOP_NAME_WORDS)]!, word: k % SHOP_NAME_WORDS };
}

/** World-space door of chunk i: left edge and centre (m). */
export function doorAt(seed: number, i: number): { x0: number; x: number } {
  const l = facadeLayout(seed, i);
  const x0 = i * FACADE_CHUNK_M + (l.doorLeft ? DOOR_INSET : l.width - DOOR_INSET - DOOR_W);
  return { x0, x: x0 + DOOR_W / 2 };
}

/** How Miwa feels about a kind of shop: pet shop, somewhere with food, or neither. */
export type ShopClass = 'pet' | 'food' | 'other';
export function shopClass(kind: ShopKind): ShopClass {
  if (kind === 'pet') return 'pet';
  return kind === 'cafe' ||
    kind === 'tea' ||
    kind === 'bakery' ||
    kind === 'patisserie' ||
    kind === 'bento' ||
    kind === 'ramen'
    ? 'food'
    : 'other';
}

/** The door nearest to x within `range` m, or null. */
export function nearestDoor(
  seed: number,
  x: number,
  range: number,
): { chunk: number; x: number; kind: ShopKind } | null {
  let best: { chunk: number; x: number; kind: ShopKind } | null = null;
  const lo = Math.floor((x - range) / FACADE_CHUNK_M) - 1;
  const hi = Math.floor((x + range) / FACADE_CHUNK_M) + 1;
  for (let i = lo; i <= hi; i++) {
    const d = doorAt(seed, i);
    if (Math.abs(d.x - x) > range) continue;
    if (!best || Math.abs(d.x - x) < Math.abs(best.x - x)) {
      best = { chunk: i, x: d.x, kind: shopAt(i).kind };
    }
  }
  return best;
}

// ---- Street furniture (lamp posts, hydrants: Miwa's scent spots) ------------

/** Ground chunks (sidewalk, curb, road and its furniture) are this long (m). */
export const GROUND_CHUNK_M = 3;
/** Street furniture keeps this far clear of a shop door's frame (m). */
const DOOR_CLEARANCE = 0.55;
/** The ground layer's seed salt (its chunk streams: see ParallaxLayer). */
export const GROUND_SALT = 0x5;

export type PropKind = 'lamp' | 'hydrant';

/**
 * Where ground chunk i's street furniture stands (street metres), or null: lamp posts
 * and hydrants never stand in front of a shop door. Rolled from the chunk's own stream
 * (the same one the view draws the chunk from) first, then nudged clear of any door (or
 * dropped if it can't be).
 */
export function streetProp(
  seed: number,
  i: number,
  rng: Rng = new Rng(hash2(seed ^ GROUND_SALT, i)),
): { kind: PropKind; x: number } | null {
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
