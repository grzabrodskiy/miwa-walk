import { hash2, Rng } from '@/core/Rng';
import {
  doorAt,
  FACADE_CHUNK_M,
  facadeLayout,
  GROUND_CHUNK_M,
  shopAt,
  type ShopKind,
  streetProp,
} from '@/sim/street';

/**
 * The people on the street: who there is, what they wear and where they stand. Pure
 * scenery (the sim knows nothing about them). No reds or oranges in anyone's clothes
 * or hair: those belong to the owner's hair and Miwa.
 */

export type HairStyle = 'short' | 'bun' | 'long' | 'pigtails' | 'balding';
export type Hat = 'baker' | 'flatcap' | 'beanie' | 'headband' | 'kidcap';
/** What's in the hand they don't wave with. `item`: something from their shop. */
export type Held = 'item' | 'balloon' | 'cane' | 'broom' | 'briefcase' | 'tote';

export interface Look {
  skin: number;
  hair: number;
  hairStyle: HairStyle;
  hat?: Hat;
  hatColor?: number;
  glasses?: boolean;
  moustache?: boolean;
  /** Shirt, jumper, dress or coat. */
  top: number;
  /** How far it comes down (px above the ground: a shirt to the hip, a coat, a skirt). */
  hem: number;
  /** Sleeves to the elbow. */
  shortSleeves?: boolean;
  apron?: number;
  legs: number;
  shoe: number;
  /** Breadth of the shoulders and body (1 = the owner's). */
  build: number;
  /** Overall size (1 = a grown-up). */
  size: number;
  /** Head size on that body (children's are bigger). */
  head?: number;
  held?: Held;
  backpack?: number;
  /** Walking pace (m/s), for passers-by. */
  pace?: number;
  umbrella: number;
}

export type StandingRole = 'keeper' | 'granny' | 'grandpa' | 'girl' | 'boy';
export type WalkerRole = 'office' | 'student' | 'shopper' | 'elder';

const SHIRT = -182;
const COAT = -140;
const SKIRT = -92;

const SKINS = [0xf2c9a8, 0xe6b48d, 0xc98f68, 0x9a6a4a, 0xf0c4a0] as const;
const HAIRS = [0x2a2422, 0x3a2c26, 0x1f1f25, 0x5a4634, 0x4a3a30] as const;
const UMBRELLAS = [0x4f8088, 0x6b6fa3, 0x7d9a6a, 0x8a6b93] as const;

const PUBLIC: Record<Exclude<StandingRole, 'keeper'>, Omit<Look, 'skin' | 'umbrella'>> = {
  granny: {
    hair: 0xc9c7c4,
    hairStyle: 'bun',
    glasses: true,
    top: 0x8a7399,
    hem: SKIRT,
    legs: 0xb9ab9c,
    shoe: 0x4b4148,
    build: 1.02,
    size: 0.9,
    held: 'cane',
  },
  grandpa: {
    hair: 0xd8d5cf,
    hairStyle: 'balding',
    hat: 'flatcap',
    hatColor: 0x6a6f63,
    moustache: true,
    top: 0x6c8078,
    hem: SHIRT + 14,
    legs: 0x57534e,
    shoe: 0x35302d,
    build: 1.12,
    size: 0.95,
    held: 'cane',
  },
  girl: {
    hair: 0x2e2623,
    hairStyle: 'pigtails',
    top: 0xe3c25c,
    hem: SKIRT - 14,
    shortSleeves: true,
    legs: 0xf0eadf,
    shoe: 0x4f6a8a,
    build: 0.94,
    size: 0.62,
    head: 1.32,
    held: 'balloon',
  },
  boy: {
    hair: 0x3b2d26,
    hairStyle: 'short',
    hat: 'kidcap',
    hatColor: 0x4f7fa3,
    top: 0x7fa88f,
    hem: SHIRT + 6,
    shortSleeves: true,
    legs: 0x4a5570,
    shoe: 0xe9e4da,
    build: 0.98,
    size: 0.6,
    head: 1.34,
  },
};

/** Shopkeepers: dressed for the shop. */
function keeperLook(kind: ShopKind, rng: Rng): Omit<Look, 'skin' | 'umbrella'> {
  const woman = rng.chance(0.5);
  const base = {
    hair: rng.pick(HAIRS),
    hairStyle: (woman ? rng.pick(['bun', 'long']) : 'short') as HairStyle,
    hem: SHIRT + 8,
    legs: rng.pick([0x454b5c, 0x55504a, 0x3f4a4a]),
    shoe: 0x2f2d30,
    build: woman ? 1 : 1.14,
    size: woman ? 0.97 : 1.02,
    glasses: rng.chance(0.25),
  };
  const held: Held = rng.chance(0.3) ? 'broom' : 'item';
  switch (kind) {
    case 'bakery':
    case 'patisserie':
      return {
        ...base,
        hat: 'baker',
        hatColor: 0xfaf6ee,
        top: 0xe8e4da,
        apron: 0xfaf6ee,
        held: 'item',
      };
    case 'cafe':
    case 'tea':
      return { ...base, top: 0xe6dfd0, apron: 0x3f5a50, held: 'item' };
    case 'flowers':
    case 'garden':
      return { ...base, top: 0xb9c6d6, apron: 0x5f8259, held: 'item' };
    case 'greengrocer':
      return { ...base, hat: 'flatcap', hatColor: 0x4e6350, top: 0xd7d3c4, apron: 0x466a7a, held };
    case 'ramen':
    case 'bento':
      return {
        ...base,
        hat: 'headband',
        hatColor: 0xf4f1e8,
        top: 0x39465f,
        apron: 0xdcd6c6,
        shortSleeves: true,
        held,
      };
    case 'books':
    case 'stationery':
    case 'records':
      return { ...base, glasses: true, top: 0x74809c, hem: SHIRT + 20, held: 'item' };
    default:
      return { ...base, top: 0xcfd6cc, apron: 0x5b6f94, held };
  }
}

const WALKERS: Record<WalkerRole, Omit<Look, 'skin' | 'umbrella'>> = {
  office: {
    hair: 0x2a2422,
    hairStyle: 'short',
    glasses: true,
    top: 0x4b566e,
    hem: SHIRT + 26,
    legs: 0x3d465a,
    shoe: 0x26242a,
    build: 1.12,
    size: 1.03,
    held: 'briefcase',
    pace: 1.3,
  },
  student: {
    hair: 0x1f1f25,
    hairStyle: 'short',
    hat: 'beanie',
    hatColor: 0x5f7d78,
    top: 0x8e9fb0,
    hem: SHIRT + 12,
    legs: 0x4d5a72,
    shoe: 0xe6e1d6,
    build: 1.04,
    size: 1,
    backpack: 0x5c6e58,
    pace: 1.15,
  },
  shopper: {
    hair: 0x3a2c26,
    hairStyle: 'long',
    top: 0xc7b597,
    hem: COAT + 14,
    legs: 0x514d5c,
    shoe: 0x3a3136,
    build: 1,
    size: 0.98,
    held: 'tote',
    pace: 1.1,
  },
  elder: {
    hair: 0xcfccc8,
    hairStyle: 'bun',
    glasses: true,
    top: 0x7b8fa0,
    hem: SKIRT + 8,
    legs: 0xa89c90,
    shoe: 0x4a4247,
    build: 1.04,
    size: 0.92,
    held: 'cane',
    pace: 0.75,
  },
};

export interface StandingPerson {
  /** The building they stand at. */
  chunk: number;
  /** Street metres. */
  x: number;
  role: StandingRole;
  kind: ShopKind;
  look: Look;
  /** The hand they wave with (screen side). */
  side: -1 | 1;
}

/** Chance somebody's out in front of a building. */
const STANDING_CHANCE = 0.45;
/** They keep this far from lamp posts and hydrants, and from cats and tied-up dogs (m). */
const CLEAR_OF_PROPS = 0.55;
const CLEAR_OF_ANIMALS = 1.3;

/**
 * Who's standing outside building `chunk`, or null: at its corner away from the door, so
 * they're never in the way in. `busy`: where the cats and dogs are.
 */
export function standingAt(
  seed: number,
  chunk: number,
  busy: readonly number[] = [],
): StandingPerson | null {
  if (chunk < 1) return null; // (home, and the street behind it)
  const rng = new Rng(hash2(seed ^ 0x9e0b1e, chunk));
  if (!rng.chance(STANDING_CHANCE)) return null;
  const l = facadeLayout(seed, chunk);
  const c0 = chunk * FACADE_CHUNK_M;
  const x = c0 + (l.doorLeft ? l.width - 0.22 : 0.22);
  const g = Math.floor(x / GROUND_CHUNK_M);
  for (const i of [g - 1, g, g + 1]) {
    const prop = streetProp(seed, i);
    if (prop && Math.abs(prop.x - x) < CLEAR_OF_PROPS) return null;
  }
  if (busy.some((b) => Math.abs(b - x) < CLEAR_OF_ANIMALS)) return null;
  const { kind } = shopAt(seed, chunk);
  const role: StandingRole = rng.chance(0.5)
    ? 'keeper'
    : rng.pick(['granny', 'grandpa', 'girl', 'boy'] as const);
  const dress = role === 'keeper' ? keeperLook(kind, rng) : PUBLIC[role];
  // They wave with the hand on the door's side: the open side, not into the next building.
  const side = doorAt(seed, chunk).x > x ? 1 : -1;
  const look: Look = { ...dress, skin: rng.pick(SKINS), umbrella: rng.pick(UMBRELLAS) };
  return { chunk, x, role, kind, look, side };
}

/** The n-th passer-by of the walk. */
export function walkerAt(seed: number, n: number): { role: WalkerRole; look: Look } {
  const rng = new Rng(hash2(seed ^ 0x3a55e5, n));
  const roles = Object.keys(WALKERS) as WalkerRole[];
  // (Never the same sort twice running: step round from the last one's.)
  const start = hash2(seed, 0x77a1) % roles.length;
  const role = roles[(start + n * 3) % roles.length]!;
  return { role, look: { ...WALKERS[role], skin: rng.pick(SKINS), umbrella: rng.pick(UMBRELLAS) } };
}
