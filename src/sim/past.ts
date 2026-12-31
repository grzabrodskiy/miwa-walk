import type { KittenPast } from './Kitten';
import { FACADE_CHUNK_M, shopAt, type ShopKind } from './street';
import { TUNING } from './tuning';
import type { SimEvent } from './types';

/**
 * What the street remembers from earlier walks, till it's been put right or given back.
 * (The streets themselves are new each time: it's the people who are the same.)
 */
export interface Past {
  /** They ran from this shop without paying: it's wary till they've been in and settled up. */
  owed: ShopKind | null;
  /** They went back to this one and paid: it's saved something for her. */
  fond: ShopKind | null;
  /** Whose glove it was (the seed they were met on), and whether they got it back. */
  glove: { who: number; how: 'returned' | 'kept' } | null;
  /** …and whose wallet. */
  wallet: { who: number; how: 'returned' | 'kept' } | null;
  /** How far they've got with the missing kitten. */
  kitten: KittenPast;
}
export const NO_PAST: Past = {
  owed: null,
  fond: null,
  glove: null,
  wallet: null,
  kitten: { step: 'poster', walks: 0 },
};

/** How a shop knows them. */
export type Regular = 'owed' | 'fond';

/** What there is of the kitten next time, after this. */
const NEXT = {
  poster: 'prints',
  prints: 'witness',
  told: 'hiding',
  found: 'basket',
  home: 'home',
  scared: null,
  treat: null,
} as const;

/** What this did to how they're remembered. `who`: whoever lost today's glove; `seed`: today's street. */
export function learn(past: Past, e: SimEvent, who: number, seed = who): Past {
  switch (e.type) {
    case 'theftEnd': {
      const not = (kind: ShopKind | null) => (kind === e.kind ? null : kind);
      return e.how === 'away'
        ? { ...past, owed: e.kind, fond: not(past.fond) }
        : { ...past, fond: e.kind, owed: not(past.owed) };
    }
    case 'police':
      return e.how === 'ticket' ? { ...past, owed: null } : past; // (that settled it)
    case 'shopExit':
      return e.regular && past[e.regular] === e.kind ? { ...past, [e.regular]: null } : past;
    case 'findEnd':
      if (e.how !== 'returned' && e.how !== 'kept') return past;
      if (e.kind === 'wallet') return { ...past, wallet: { who: seed, how: e.how } };
      return e.kind === 'glove' ? { ...past, glove: { who, how: e.how } } : past;
    case 'metAgain':
      return { ...past, [e.from]: null };
    case 'kitten': {
      const step = NEXT[e.what];
      return step ? { ...past, kitten: { step, walks: 0 } } : past;
    }
    case 'listDone':
    case 'timeUp': {
      const { step, walks } = past.kitten;
      return step === 'home' ? { ...past, kitten: { step, walks: walks + 1 } } : past;
    }
    default:
      return past;
  }
}

/** The shops that know them: the first of its kind along this street. */
export function regularsOn(seed: number, past: Past): Map<number, Regular> {
  const known = new Map<number, Regular>();
  for (const how of ['fond', 'owed'] as const) {
    const kind = past[how];
    if (kind) known.set(firstShop(seed, kind), how);
  }
  return known;
}

function firstShop(seed: number, kind: ShopKind): number {
  let i = 1;
  while (shopAt(seed, i).kind !== kind) i++;
  return i;
}

/**
 * This street, or the next one on, where the shops that know them are close enough to be
 * walked past: being remembered is no good at the far end of town.
 */
export function meetAgain(seed: number, past: Past): number {
  const near = (s: number) =>
    [...regularsOn(s, past).keys()].every((i) => (i + 1) * FACADE_CHUNK_M <= TUNING.past.within);
  for (let i = 0; i < TUNING.past.tries; i++) {
    const s = (seed + i) >>> 0;
    if (near(s)) return s;
  }
  return seed;
}
