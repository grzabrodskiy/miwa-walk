import { hash2, Rng } from '@/core/Rng';
import { TUNING } from './tuning';
import type { HelloGift } from './types';
import { doorAt, FACADE_CHUNK_M, facadeLayout, GROUND_CHUNK_M, streetProp } from './street';

/** Somebody standing outside a building. Who they are is up to the view (view/people/cast). */
export interface Stander {
  /** The building they stand at. */
  chunk: number;
  /** Street metres. */
  x: number;
  /** The side their free hand is on (screen side): the open side, toward the door. */
  side: -1 | 1;
  /** What they've got for you, if you stop and say hi. */
  gift?: HelloGift;
}

/** …which is theirs alone: the same person has the same thing, however the walk's going. */
export function giftOf(seed: number, chunk: number): HelloGift {
  const { gifts } = TUNING.hello;
  const kinds = Object.keys(gifts) as HelloGift[];
  const rng = new Rng(hash2(seed ^ 0x61f7, chunk));
  return kinds[rng.weightedIndex(kinds.map((k) => gifts[k]))]!;
}

/** Chance somebody's out in front of a building. */
const STANDING_CHANCE = 0.6;
/** They keep this far from lamp posts and hydrants, and from cats and tied-up dogs (m). */
const CLEAR_OF_PROPS = 0.55;
const CLEAR_OF_ANIMALS = 1.3;

/**
 * Whether anybody's standing outside building `chunk`: at its corner away from the door,
 * so they're never in the way in. `busy`: where the cats and dogs are. `rng` is theirs, for
 * working out who it is.
 */
export function standerAt(
  seed: number,
  chunk: number,
  busy: readonly number[] = [],
): (Stander & { rng: Rng }) | null {
  if (chunk < 1) return null; // (home, and the street behind it)
  const rng = new Rng(hash2(seed ^ 0x9e0b1e, chunk));
  if (!rng.chance(STANDING_CHANCE)) return null;
  const l = facadeLayout(seed, chunk);
  const x = chunk * FACADE_CHUNK_M + (l.doorLeft ? l.width - 0.22 : 0.22);
  const g = Math.floor(x / GROUND_CHUNK_M);
  for (const i of [g - 1, g, g + 1]) {
    const prop = streetProp(seed, i);
    if (prop && Math.abs(prop.x - x) < CLEAR_OF_PROPS) return null;
  }
  if (busy.some((b) => Math.abs(b - x) < CLEAR_OF_ANIMALS)) return null;
  return { chunk, x, side: doorAt(seed, chunk).x > x ? 1 : -1, rng };
}
