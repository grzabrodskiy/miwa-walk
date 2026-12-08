import type { Breed } from '@/sim/NpcDog';

export interface DogCoat {
  coat: number;
  shade: number;
  /** Chest, muzzle and paws. */
  light: number;
  /** Darker back patch (beagle, shepherd). */
  saddle?: number;
  /** Muzzle colour when it isn't `light` (pug, shepherd). */
  mask?: number;
  ear?: number;
  /** Iris colour; omitted = plain dark eye. */
  eye?: number;
}

export type EarShape = 'prick' | 'bigPrick' | 'tipped' | 'flop' | 'longFlop';
export type TailShape = 'curl' | 'pom' | 'plume' | 'straight' | 'whip';

/** Shape multipliers around a medium dog (all 1). Size comes from the sim's breed table. */
export interface BreedLook {
  legs: number;
  body: number;
  fluff: number;
  head: number;
  snout: number;
  ears: EarShape;
  tail: TailShape;
  coats: readonly DogCoat[];
}

const INK = 0x2d2b2e;
const WHITE: DogCoat = { coat: 0xf3f0ea, shade: 0xd8d2c8, light: 0xffffff };
const BLACK: DogCoat = { coat: 0x2c2b30, shade: 0x1d1c20, light: 0x3c3b41 };
const CREAM: DogCoat = { coat: 0xe7d5b0, shade: 0xcdb991, light: 0xf5ecd9 };
const CHOC: DogCoat = { coat: 0x5d4132, shade: 0x473126, light: 0x8e6d52 };

/**
 * Breed looks. No reds or oranges anywhere (palette rule: those belong to Miwa
 * and her owner), so ginger coats are left out and tan is kept brown.
 */
export const BREED_LOOKS: Record<Breed, BreedLook> = {
  chihuahua: {
    legs: 0.95,
    body: 0.9,
    fluff: 0.85,
    head: 1.3,
    snout: 0.45,
    ears: 'bigPrick',
    tail: 'whip',
    coats: [CREAM, { coat: INK, shade: 0x1d1b1d, light: 0xf2eee6 }],
  },
  pomeranian: {
    legs: 0.55,
    body: 0.9,
    fluff: 1.45,
    head: 1.1,
    snout: 0.45,
    ears: 'prick',
    tail: 'pom',
    coats: [WHITE, CREAM, BLACK],
  },
  pug: {
    legs: 0.75,
    body: 1,
    fluff: 1.15,
    head: 1.2,
    snout: 0.28,
    ears: 'tipped',
    tail: 'curl',
    coats: [{ coat: 0xd9c59d, shade: 0xbfab84, light: 0xe7d8b8, mask: INK, ear: INK }, BLACK],
  },
  dachshund: {
    legs: 0.5,
    body: 1.55,
    fluff: 0.9,
    head: 0.95,
    snout: 1.3,
    ears: 'longFlop',
    tail: 'whip',
    coats: [{ coat: INK, shade: 0x1d1b1c, light: 0x9e7c58 }, CHOC],
  },
  terrier: {
    legs: 0.8,
    body: 1,
    fluff: 1.15,
    head: 1.05,
    snout: 0.7,
    ears: 'prick',
    tail: 'straight',
    coats: [WHITE, { coat: 0xe3d6b8, shade: 0xc9bb9b, light: 0xf2ead8 }],
  },
  beagle: {
    legs: 0.9,
    body: 1.05,
    fluff: 1,
    head: 1,
    snout: 0.9,
    ears: 'longFlop',
    tail: 'straight',
    coats: [{ coat: 0x957352, shade: 0x7a5d41, light: 0xf2ede4, saddle: INK }],
  },
  spaniel: {
    legs: 0.9,
    body: 1,
    fluff: 1.1,
    head: 1,
    snout: 0.9,
    ears: 'longFlop',
    tail: 'plume',
    coats: [
      { coat: 0x6e6a74, shade: 0x55525a, light: 0xd9d6dc },
      { coat: 0x6a4537, shade: 0x543629, light: 0xefe9df },
    ],
  },
  poodle: {
    legs: 1.1,
    body: 0.95,
    fluff: 1.25,
    head: 0.95,
    snout: 1.1,
    ears: 'flop',
    tail: 'pom',
    coats: [WHITE, BLACK, { coat: 0x9a9ca3, shade: 0x7f818a, light: 0xb4b6bc }],
  },
  collie: {
    legs: 1,
    body: 1,
    fluff: 1.1,
    head: 1,
    snout: 1.15,
    ears: 'tipped',
    tail: 'plume',
    coats: [
      { coat: 0x2f3036, shade: 0x1f2024, light: 0xeeeae2 },
      { coat: 0x8a8f99, shade: 0x6d727b, light: 0xefebe3, saddle: 0x3a3c42 },
    ],
  },
  lab: {
    legs: 1,
    body: 1.05,
    fluff: 1,
    head: 1.05,
    snout: 1,
    ears: 'flop',
    tail: 'straight',
    coats: [CREAM, BLACK, CHOC],
  },
  husky: {
    legs: 1.05,
    body: 1,
    fluff: 1.15,
    head: 1,
    snout: 1,
    ears: 'prick',
    tail: 'curl',
    coats: [
      { coat: 0x6f747d, shade: 0x575b63, light: 0xf1eee8, eye: 0x8fc3ea },
      { coat: 0x2e2f34, shade: 0x1f2024, light: 0xf1eee8, eye: 0x8fc3ea },
    ],
  },
  shepherd: {
    legs: 1.05,
    body: 1.1,
    fluff: 1,
    head: 1,
    snout: 1.15,
    ears: 'prick',
    tail: 'plume',
    coats: [{ coat: 0x9a7853, shade: 0x7d6043, light: 0xc6a57b, saddle: INK, mask: INK }],
  },
  dane: {
    legs: 1.25,
    body: 1.05,
    fluff: 0.9,
    head: 0.95,
    snout: 1.15,
    ears: 'flop',
    tail: 'whip',
    coats: [{ coat: 0x6f747c, shade: 0x575b63, light: 0x8a8f97 }, BLACK],
  },
};

/** Collar colours: anything but red. */
export const COLLARS = [0x4d7fae, 0x5f9e6e, 0x8a6bb0, 0xd2b04c, 0x3f8f8f] as const;
