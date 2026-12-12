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
  'greengrocer',
  'gelato',
  'toys',
  'records',
  'cheese',
] as const;
export type ShopKind = (typeof SHOP_KINDS)[number];
/** Shop names are "<word> <kind>", from this many words (see the view's SHOP_WORDS). */
export const SHOP_NAME_WORDS = 30;
/**
 * Each run of buildings holds one of every kind of shop in a shuffled order, plus a
 * second pet shop (treats matter): a new order every run and every game (seed).
 */
const SHOP_BAG: readonly ShopKind[] = [...SHOP_KINDS, 'pet'];

/** Which shop is in facade chunk i in this game: its kind and the index of its name word. */
export function shopAt(seed: number, i: number): { kind: ShopKind; word: number } {
  const n = SHOP_BAG.length;
  const run = Math.floor(i / n);
  const order = runOrder(seed, run);
  const j = i - run * n;
  return { kind: order[j]!, word: shopWord(seed, run, order, j) };
}

/**
 * A shop's name word: different for each kind in a run (×7 is coprime with the word
 * count) and moving on one word per run, so a sign never repeats within
 * SHOP_NAME_WORDS runs (the second pet shop of a run takes the word half-way round).
 */
function shopWord(seed: number, run: number, order: readonly ShopKind[], j: number): number {
  const kind = order[j]!;
  const second = kind === 'pet' && order.indexOf('pet') < j ? 1 : 0;
  const k = SHOP_KINDS.indexOf(kind);
  const w = (hash2(seed, 0x5a0e) % SHOP_NAME_WORDS) + run + 7 * k + 15 * second;
  return ((w % SHOP_NAME_WORDS) + SHOP_NAME_WORDS) % SHOP_NAME_WORDS;
}

const runCache = new Map<string, readonly ShopKind[]>();

/** One run's shuffled order, fixed so neighbours (in it, and across from the last run) never match. */
function runOrder(seed: number, run: number): readonly ShopKind[] {
  const key = `${seed}:${run}`;
  const hit = runCache.get(key);
  if (hit) return hit;
  const order = shuffled(seed, run);
  // Neighbours (in the run, and across from the last run's last shop) mustn't share a
  // kind or a word: swap clashing shops about until none do. (The last of each run
  // stays put, so the next run can check against it.)
  const n = order.length;
  const prevRun = shuffled(seed, run - 1);
  const prevW = shopWord(seed, run - 1, prevRun, n - 1);
  const clashAt = (): number => {
    let k = order[0]!;
    let w = shopWord(seed, run, order, 0);
    if (k === prevRun[n - 1] || w === prevW) return 0;
    for (let j = 1; j < n; j++) {
      const kj = order[j]!;
      const wj = shopWord(seed, run, order, j);
      if (kj === k || wj === w) return Math.min(j, n - 2);
      k = kj;
      w = wj;
    }
    return -1;
  };
  const rng = new Rng(hash2(seed ^ 0xf1, run));
  for (let tries = 0, j = clashAt(); j >= 0 && tries < 500; tries++, j = clashAt()) {
    const m = rng.int(0, n - 2);
    [order[j], order[m]] = [order[m]!, order[j]!];
  }
  if (runCache.size > 512) runCache.clear();
  runCache.set(key, order);
  return order;
}

function shuffled(seed: number, run: number): ShopKind[] {
  const rng = new Rng(hash2(seed ^ 0x5409, run));
  const order = [...SHOP_BAG];
  for (let k = order.length - 1; k > 0; k--) {
    const m = rng.int(0, k);
    [order[k], order[m]] = [order[m]!, order[k]!];
  }
  return order;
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
    kind === 'ramen' ||
    kind === 'gelato' ||
    kind === 'cheese'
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
      best = { chunk: i, x: d.x, kind: shopAt(seed, i).kind };
    }
  }
  return best;
}

/**
 * x nudged so something `half` m either side of it stands clear of every shop door (and
 * its clearance), or null if it can't be within `maxShift` m. Tied-up dogs use this:
 * a dog never sits across a doorway.
 */
export function clearOfDoors(seed: number, x: number, half: number, maxShift = 2): number | null {
  const x0 = x;
  for (let pass = 0; pass < 3; pass++) {
    let moved = false;
    const f = Math.floor(x / FACADE_CHUNK_M);
    for (const j of [f - 1, f, f + 1]) {
      const lo = doorAt(seed, j).x0 - DOOR_CLEARANCE - half;
      const hi = doorAt(seed, j).x0 + DOOR_W + DOOR_CLEARANCE + half;
      if (x > lo && x < hi) {
        x = x - lo < hi - x ? lo : hi; // aside to the nearer edge
        moved = true;
      }
    }
    if (!moved) return Math.abs(x - x0) <= maxShift ? x : null;
  }
  return null;
}

// ---- Street furniture (lamp posts, hydrants: Miwa's scent spots) ------------

/** Ground chunks (sidewalk, curb, road and its furniture) are this long (m). */
export const GROUND_CHUNK_M = 3;
/** Street furniture keeps this far clear of a shop door's frame (m). */
const DOOR_CLEARANCE = 0.55;
/**
 * …and this far clear of a shop window's glass (m): a lamp head's half-width and the
 * frame. In front of a window it'd be hidden by the lit shop inside during a visit.
 */
const WINDOW_CLEARANCE = 0.2;
/** The ground layer's seed salt (its chunk streams: see ParallaxLayer). */
export const GROUND_SALT = 0x5;

export type PropKind = 'lamp' | 'hydrant';

/**
 * The stretch in front of chunk i's storefront (door and window, with their clearances)
 * that street furniture keeps clear of (world m).
 */
function storefrontSpan(seed: number, i: number): { lo: number; hi: number } {
  const l = facadeLayout(seed, i);
  const door = doorAt(seed, i).x0;
  const win = i * FACADE_CHUNK_M + l.windowX;
  return {
    lo: Math.min(door - DOOR_CLEARANCE, win - WINDOW_CLEARANCE),
    hi: Math.max(door + DOOR_W + DOOR_CLEARANCE, win + l.windowW + WINDOW_CLEARANCE),
  };
}

/** Two pieces of street furniture never stand closer than this (m): one per gap. */
const PROP_MIN_GAP = 2;

/**
 * Where ground chunk i's street furniture stands (street metres), or null: lamp posts
 * and hydrants never stand in front of a shop door or window, only between buildings,
 * and never two in one gap between buildings. Rolled from the chunk's own stream (the
 * same one the view draws the chunk from) first, then nudged clear of any storefront
 * (or dropped if it can't be, or if the chunk before has one too close).
 */
export function streetProp(
  seed: number,
  i: number,
  rng: Rng = new Rng(hash2(seed ^ GROUND_SALT, i)),
): { kind: PropKind; x: number } | null {
  const p = placeProp(seed, i, rng);
  if (!p) return null;
  const before = placeProp(seed, i - 1, new Rng(hash2(seed ^ GROUND_SALT, i - 1)));
  return before && p.x - before.x < PROP_MIN_GAP ? null : p;
}

/** streetProp before the neighbour check. */
function placeProp(seed: number, i: number, rng: Rng): { kind: PropKind; x: number } | null {
  // (Only between buildings, one per gap, so rolled often: about one gap in two.)
  const kind = rng.chance(0.5) ? 'lamp' : rng.chance(0.6) ? 'hydrant' : null;
  if (!kind) return null;
  const c0 = i * GROUND_CHUNK_M;
  let x = c0 + rng.range(0.2, 0.8) * GROUND_CHUNK_M;
  const f = Math.floor(x / FACADE_CHUNK_M);
  const spans = [f - 1, f, f + 1].map((j) => storefrontSpan(seed, j));
  for (const { lo, hi } of spans) {
    if (x > lo && x < hi) x = x - lo < hi - x ? lo : hi; // step aside to the nearer edge
  }
  // Still inside this chunk (so it's drawn whole) and clear of every storefront?
  if (x < c0 + 0.15 || x > c0 + GROUND_CHUNK_M - 0.15) return null;
  if (spans.some(({ lo, hi }) => x > lo + 1e-6 && x < hi - 1e-6)) return null;
  return { kind, x };
}
