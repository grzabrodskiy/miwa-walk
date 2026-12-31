import { hash2, Rng } from '@/core/Rng';
import { standerAt, WALKER_PACE, type WalkerRole, walkerRole } from '@/sim/people';
import { doorAt, FACADE_CHUNK_M, facadeLayout, shopAt, type ShopKind } from '@/sim/street';

/**
 * The people on the street: who there is and what they wear. The sim only knows where
 * they stand (Miwa likes to give them her paw). No reds or oranges in anyone's clothes
 * or hair: those belong to the owner's hair and Miwa.
 */

export type HairStyle =
  | 'short'
  | 'quiff'
  | 'messy'
  | 'bun'
  | 'topknot'
  | 'long'
  | 'wavy'
  | 'bob'
  | 'pigtails'
  | 'updo'
  | 'chonmage'
  | 'afro'
  | 'tufts'
  | 'balding';
export type Hat =
  | 'toque'
  | 'flatcap'
  | 'beanie'
  | 'headband'
  | 'kidcap'
  | 'straw'
  | 'boater'
  | 'beret'
  | 'kerchief'
  | 'sunhat'
  | 'bowler';
/** What's in the hand they don't wave with. */
export type Held =
  | 'baguettes'
  | 'cake'
  | 'coffee'
  | 'teatray'
  | 'bouquet'
  | 'wateringcan'
  | 'crate'
  | 'ramen'
  | 'bento'
  | 'books'
  | 'paintbrush'
  | 'vinyl'
  | 'cheese'
  | 'gelato'
  | 'puppet'
  | 'biscuits'
  | 'balloon'
  | 'cane'
  | 'parasol'
  | 'fan'
  | 'net'
  | 'guitar'
  | 'camera'
  | 'briefcase'
  | 'tote'
  | 'parcels'
  | 'strappedbooks';

/** Something worn over the shirt. */
export interface Over {
  kind:
    | 'apron'
    | 'dungarees'
    | 'waistcoat'
    | 'cardigan'
    | 'shawl'
    /** Crossed left over right, with a sash: a yukata, a happi coat, a kimono. */
    | 'wrap'
    /** A jacket with lapels; `trim` is the waistcoat under it. */
    | 'suit'
    /** Pleated hakama, tied over a kimono. */
    | 'hakama';
  color: number;
  /** Second colour: stripes on an apron, a sash, a waistcoat's buttons. */
  trim?: number;
}

/** What makes a face theirs. */
export interface Face {
  /** Breadth, and how square the jaw is (0 = pointed, 1 = square). */
  width?: number;
  jaw?: number;
  nose?: 'button' | 'round' | 'long';
  eyes?: 'round' | 'bright' | 'lashes' | 'smiling' | 'sleepy';
  mouth?: 'smile' | 'smirk' | 'gap';
  brows?: 'thin' | 'bushy';
  moustache?: 'walrus' | 'curled' | 'thin';
  beard?: 'full' | 'stubble';
  freckles?: boolean;
  wrinkles?: boolean;
  earrings?: number;
  /** A smudge of flour or paint on the cheek. */
  smudge?: number;
}

export interface Look {
  skin: number;
  hair: number;
  hairStyle: HairStyle;
  hat?: Hat;
  hatColor?: number;
  glasses?: 'round' | 'big' | 'sun' | 'monocle';
  /** A curly wire behind the ear. */
  earpiece?: boolean;
  headphones?: number;
  /** A flower or a pencil tucked behind the ear. */
  tucked?: 'flower' | 'pencil' | 'ribbon';
  tuckedColor?: number;
  face?: Face;
  /** Shirt, jumper, dress or coat. */
  top: number;
  pattern?: 'stripes' | 'dots' | 'flowers' | 'checks';
  patternColor?: number;
  over?: Over;
  neck?: 'collar' | 'bowtie' | 'scarf' | 'crew' | 'tie';
  neckColor?: number;
  /** How far it comes down (px above the ground: a shirt to the hip, a coat, a skirt). */
  hem: number;
  sleeves?: 'long' | 'rolled' | 'short';
  /** Kimono sleeves: how far they hang below the arm (px). */
  hanging?: number;
  tattoo?: boolean;
  legs: number;
  /** Bare knees below them. */
  shorts?: boolean;
  shoe: number;
  footwear?: 'shoe' | 'boots' | 'trainers' | 'sandals';
  /** How they say hello (a wave, unless they've a way of their own). */
  greet?: 'tip' | 'bow' | 'snap' | 'whisper';
  /** Breadth of the shoulders and body (1 = the owner's), and how much tummy there is. */
  build: number;
  belly?: number;
  /**
   * Overall size (1 = the owners', who are taller than most: see heightOf), then stretched:
   * stocky or lanky.
   */
  size: number;
  wide?: number;
  tall?: number;
  /** Head size on that body (children's are bigger). */
  head?: number;
  /** Head carried low, between the shoulders (px). */
  stoop?: number;
  held?: Held;
  /** What the waving hand does the rest of the time. */
  idle?: 'hang' | 'hip' | 'strap' | 'clasp';
  /** A friend riding along: on the shoulder, or on the hat. */
  pet?: 'parrot' | 'sparrow';
  backpack?: number;
  /** What's on their back, instead of a rucksack. */
  carries?: 'skateboard' | 'cello';
  /** Late for work, breakfast between the teeth. */
  toast?: boolean;
  /** Walking pace (m/s), for passers-by. */
  pace?: number;
  umbrella: number;
}

export type StandingRole =
  | 'keeper'
  | 'granny'
  | 'grandpa'
  | 'girl'
  | 'boy'
  | 'busker'
  | 'photographer'
  | 'dandy'
  | 'kimono'
  | 'sumo';

type Dress = Omit<Look, 'skin' | 'umbrella'>;

const SHIRT = -182;
const COAT = -140;
const SKIRT = -92;

const SKINS = [0xf2c9a8, 0xe6b48d, 0xc98f68, 0x9a6a4a, 0xf0c4a0] as const;
const HAIRS = [0x2a2422, 0x3a2c26, 0x1f1f25, 0x5a4634, 0x4a3a30] as const;
const UMBRELLAS = [0x4f8088, 0x6b6fa3, 0x7d9a6a, 0x8a6b93] as const;

const PUBLIC: Record<Exclude<StandingRole, 'keeper'>, Dress> = {
  // Tiny, round, wrapped in a shawl she knitted herself.
  granny: {
    hair: 0xd2d0cd,
    hairStyle: 'bun',
    glasses: 'big',
    face: { width: 1.08, jaw: 0.65, nose: 'round', eyes: 'smiling', wrinkles: true },
    top: 0x7d6a92,
    pattern: 'flowers',
    patternColor: 0xd9c6e2,
    over: { kind: 'shawl', color: 0x8fb0a4, trim: 0xe4ead9 },
    neck: 'crew',
    hem: SKIRT,
    legs: 0xb9ab9c,
    shoe: 0x4b4148,
    build: 1.02,
    belly: 0.8,
    size: 0.8,
    wide: 1.12,
    tall: 0.94,
    head: 1.2,
    stoop: 9,
    held: 'cane',
  },
  // A moustache with a man behind it, and a sparrow that thinks his cap is a nest.
  grandpa: {
    hair: 0xe4e1db,
    hairStyle: 'balding',
    hat: 'flatcap',
    hatColor: 0x6a6f63,
    pet: 'sparrow',
    face: {
      width: 1.04,
      jaw: 0.7,
      nose: 'round',
      eyes: 'smiling',
      brows: 'bushy',
      moustache: 'walrus',
      wrinkles: true,
    },
    top: 0xe2dccb,
    over: { kind: 'cardigan', color: 0x5f7a70, trim: 0xc9b06a },
    neck: 'bowtie',
    neckColor: 0x5a5f8c,
    hem: SHIRT + 10,
    legs: 0x6e665a,
    shoe: 0x40372f,
    build: 1.08,
    belly: 0.7,
    size: 0.87,
    wide: 1.06,
    tall: 0.97,
    head: 1.16,
    stoop: 7,
    held: 'cane',
  },
  girl: {
    hair: 0x2e2623,
    hairStyle: 'pigtails',
    face: { width: 1.08, jaw: 0.5, eyes: 'lashes', mouth: 'gap', freckles: true },
    top: 0xe3c25c,
    pattern: 'dots',
    patternColor: 0xfaf0cf,
    neck: 'collar',
    hem: SKIRT - 30,
    sleeves: 'short',
    legs: 0xf0eadf,
    shoe: 0x4f7a9a,
    footwear: 'boots',
    build: 0.94,
    size: 0.62,
    wide: 1.14,
    tall: 0.9,
    head: 1.68,
    held: 'balloon',
  },
  // Out catching beetles: net, box, a plaster on the knee.
  boy: {
    hair: 0x3b2d26,
    hairStyle: 'messy',
    hat: 'straw',
    hatColor: 0xe2cd92,
    face: { width: 1.06, jaw: 0.6, eyes: 'bright', mouth: 'gap', smudge: 0x9b7f5f },
    top: 0xf0ece0,
    pattern: 'stripes',
    patternColor: 0x6f9fb5,
    neck: 'crew',
    hem: SHIRT + 4,
    sleeves: 'short',
    legs: 0x6f7d56,
    shorts: true,
    shoe: 0x4d6f8f,
    footwear: 'trainers',
    build: 0.98,
    size: 0.62,
    wide: 1.12,
    tall: 0.9,
    head: 1.66,
    held: 'net',
    idle: 'hip',
  },
  busker: {
    hair: 0x3a2c26,
    hairStyle: 'wavy',
    hat: 'beanie',
    hatColor: 0x5a6f8c,
    face: { jaw: 0.6, nose: 'long', eyes: 'sleepy', mouth: 'smirk', beard: 'stubble' },
    top: 0xd7cfb8,
    pattern: 'stripes',
    patternColor: 0x5c6480,
    over: { kind: 'cardigan', color: 0x6f7f5c, trim: 0xb59b62 },
    neck: 'scarf',
    neckColor: 0xc7a94f,
    hem: SHIRT + 6,
    legs: 0x4f5c78,
    shoe: 0x5b4a3c,
    footwear: 'boots',
    build: 1.02,
    size: 0.91,
    wide: 0.96,
    tall: 1.02,
    head: 1.14,
    held: 'guitar',
  },
  photographer: {
    hair: 0x4a3a30,
    hairStyle: 'bob',
    hat: 'sunhat',
    hatColor: 0xe9dfc4,
    face: { width: 1.04, eyes: 'lashes', nose: 'button', earrings: 0x5fa39c },
    top: 0x5f9a94,
    pattern: 'flowers',
    patternColor: 0xf0e2a8,
    neck: 'collar',
    hem: SHIRT + 8,
    sleeves: 'short',
    legs: 0xd8cbb0,
    shorts: true,
    shoe: 0x8a7a66,
    footwear: 'sandals',
    build: 1,
    belly: 0.35,
    size: 0.88,
    head: 1.16,
    held: 'camera',
    greet: 'snap',
  },
  // Three-piece suit, bowler, monocle. He tips his hat to dogs of quality.
  dandy: {
    hair: 0x4a4550,
    hairStyle: 'short',
    hat: 'bowler',
    hatColor: 0x3f3850,
    glasses: 'monocle',
    face: {
      width: 0.98,
      jaw: 0.55,
      nose: 'long',
      moustache: 'curled',
      brows: 'thin',
      mouth: 'smirk',
    },
    top: 0xf3efe6,
    over: { kind: 'suit', color: 0x574c70, trim: 0xc9b46e },
    neck: 'tie',
    neckColor: 0x5fa39c,
    hem: SHIRT + 22,
    legs: 0x4d4364,
    shoe: 0x2b2733,
    build: 1.08,
    belly: 0.35,
    size: 0.89,
    wide: 0.95,
    tall: 1.04,
    head: 1.12,
    held: 'cane',
    greet: 'tip',
  },
  // A long-sleeved furisode, a fine obi and a paper parasol she can't help twirling.
  kimono: {
    hair: 0x1f1f25,
    hairStyle: 'updo',
    tucked: 'flower',
    tuckedColor: 0xe6b8cf,
    face: { width: 0.98, jaw: 0.4, eyes: 'lashes', nose: 'button', brows: 'thin' },
    top: 0x5f78a8,
    pattern: 'flowers',
    patternColor: 0xf0d9e6,
    over: { kind: 'wrap', color: 0x5f78a8, trim: 0xe0c067 },
    hem: -26,
    hanging: 74,
    legs: 0xf4efe6,
    shoe: 0x8a6f4f,
    footwear: 'sandals',
    build: 0.94,
    size: 0.88,
    head: 1.16,
    held: 'parasol',
    idle: 'clasp',
    greet: 'bow',
  },
  // Off duty in a yukata. The fan is very small, or he is very large.
  sumo: {
    hair: 0x1f1f25,
    hairStyle: 'chonmage',
    face: { width: 1.22, jaw: 1, nose: 'button', eyes: 'smiling', brows: 'bushy' },
    top: 0xe9ecef,
    pattern: 'checks',
    patternColor: 0x7f98c0,
    over: { kind: 'wrap', color: 0xe9ecef, trim: 0x44598c },
    hem: -52,
    hanging: 24,
    legs: 0xe6b48d,
    shoe: 0x7a6248,
    footwear: 'sandals',
    build: 1.42,
    belly: 1.35,
    size: 0.94,
    wide: 1.18,
    head: 1.1,
    stoop: 11,
    held: 'fan',
    idle: 'hip',
    greet: 'bow',
  },
};

/** Shopkeepers: you can tell the shop from the person outside it. */
const KEEPERS: Record<ShopKind, Omit<Dress, 'hair'> & { hair?: number }> = {
  bakery: {
    hairStyle: 'short',
    hat: 'toque',
    hatColor: 0xfaf6ee,
    face: {
      width: 1.14,
      jaw: 0.9,
      nose: 'round',
      moustache: 'curled',
      brows: 'bushy',
      smudge: 0xfffaf0,
    },
    top: 0xd9dde2,
    over: { kind: 'apron', color: 0xfaf6ee },
    neck: 'scarf',
    neckColor: 0x7f9fb8,
    hem: SHIRT + 8,
    sleeves: 'rolled',
    legs: 0x59606e,
    shoe: 0x33302f,
    build: 1.2,
    belly: 1,
    size: 0.89,
    wide: 1.12,
    head: 1.12,
    stoop: 8,
    held: 'baguettes',
    idle: 'hip',
  },
  patisserie: {
    hairStyle: 'bun',
    hat: 'toque',
    hatColor: 0xfbeff3,
    face: { nose: 'button', eyes: 'lashes', earrings: 0xe8d9a0 },
    top: 0xf3e6ea,
    over: { kind: 'apron', color: 0xd3a5b9, trim: 0xf7edf0 },
    neck: 'bowtie',
    neckColor: 0x8a6b93,
    hem: SKIRT - 16,
    sleeves: 'rolled',
    legs: 0xcfc3bd,
    shoe: 0x6d5a72,
    build: 1,
    belly: 0.3,
    size: 0.87,
    head: 1.15,
    held: 'cake',
    idle: 'hip',
  },
  cafe: {
    hairStyle: 'topknot',
    face: {
      jaw: 0.75,
      beard: 'full',
      eyes: 'sleepy',
      nose: 'long',
      mouth: 'smirk',
      brows: 'bushy',
    },
    top: 0xeae4d6,
    over: { kind: 'apron', color: 0x4a5f56 },
    neck: 'crew',
    hem: SHIRT + 8,
    sleeves: 'rolled',
    tattoo: true,
    legs: 0x3f4654,
    shoe: 0x5a4a3c,
    footwear: 'boots',
    build: 1.12,
    size: 0.92,
    head: 1.1,
    held: 'coffee',
    idle: 'hip',
  },
  tea: {
    hair: 0xb9b6b3,
    hairStyle: 'topknot',
    face: { width: 0.98, nose: 'button', eyes: 'smiling', wrinkles: true },
    tucked: 'flower',
    top: 0x6f8a78,
    pattern: 'flowers',
    patternColor: 0xb9cdb4,
    over: { kind: 'wrap', color: 0x6f8a78, trim: 0xe0cf98 },
    hem: SKIRT + 34,
    legs: 0xf0ebdf,
    shoe: 0x6b5644,
    footwear: 'sandals',
    build: 0.98,
    size: 0.84,
    head: 1.16,
    stoop: 4,
    held: 'teatray',
  },
  flowers: {
    hairStyle: 'wavy',
    tucked: 'flower',
    face: { eyes: 'lashes', nose: 'button', freckles: true },
    top: 0xf0e6cf,
    pattern: 'stripes',
    patternColor: 0x9ab58c,
    over: { kind: 'dungarees', color: 0x6d8f7c },
    neck: 'crew',
    hem: SHIRT + 2,
    sleeves: 'rolled',
    legs: 0x6d8f7c,
    shoe: 0x4b6358,
    footwear: 'boots',
    build: 1,
    belly: 0.35,
    size: 0.89,
    head: 1.14,
    held: 'bouquet',
    idle: 'hip',
  },
  garden: {
    hairStyle: 'messy',
    hat: 'straw',
    hatColor: 0xdcc488,
    face: { width: 1.08, jaw: 0.8, nose: 'round', eyes: 'smiling', beard: 'full' },
    top: 0xc4cfae,
    pattern: 'checks',
    patternColor: 0x7f9168,
    over: { kind: 'dungarees', color: 0x55708a },
    neck: 'collar',
    hem: SHIRT + 2,
    sleeves: 'rolled',
    legs: 0x55708a,
    shoe: 0x5f7a4e,
    footwear: 'boots',
    build: 1.14,
    belly: 0.8,
    size: 0.91,
    wide: 1.05,
    head: 1.12,
    stoop: 5,
    held: 'wateringcan',
    idle: 'strap',
  },
  greengrocer: {
    hairStyle: 'short',
    hat: 'flatcap',
    hatColor: 0x4e6350,
    tucked: 'pencil',
    face: { width: 1.1, jaw: 1, nose: 'round', beard: 'stubble', brows: 'bushy' },
    top: 0xd9d3bf,
    pattern: 'checks',
    patternColor: 0x8c9a74,
    over: { kind: 'apron', color: 0x4f7a58, trim: 0xe8e6d4 },
    neck: 'collar',
    hem: SHIRT + 8,
    sleeves: 'rolled',
    legs: 0x57534e,
    shoe: 0x3d3733,
    build: 1.24,
    belly: 0.5,
    size: 0.92,
    wide: 1.04,
    head: 1.08,
    stoop: 5,
    held: 'crate',
    idle: 'hip',
  },
  ramen: {
    hairStyle: 'quiff',
    hat: 'headband',
    hatColor: 0xf4f1e8,
    face: { width: 1.04, jaw: 0.95, brows: 'bushy', nose: 'round', mouth: 'smirk' },
    top: 0x3a4a6b,
    over: { kind: 'wrap', color: 0x3a4a6b, trim: 0xefe9d8 },
    hem: SHIRT + 14,
    sleeves: 'short',
    legs: 0x2f3646,
    shoe: 0xe9e4d8,
    footwear: 'boots',
    build: 1.2,
    belly: 0.25,
    size: 0.93,
    head: 1.1,
    held: 'ramen',
    idle: 'hip',
  },
  bento: {
    hairStyle: 'bob',
    hat: 'kerchief',
    hatColor: 0x8a80b8,
    face: { width: 1.12, jaw: 0.75, eyes: 'smiling', nose: 'button' },
    top: 0xe9e2cf,
    pattern: 'dots',
    patternColor: 0xa49cc8,
    over: { kind: 'apron', color: 0x6d64a0, trim: 0xd9d4ee },
    neck: 'crew',
    hem: SKIRT - 34,
    sleeves: 'rolled',
    legs: 0x4c4a63,
    shoe: 0x3b3745,
    build: 1.08,
    belly: 0.8,
    size: 0.83,
    wide: 1.1,
    head: 1.16,
    stoop: 5,
    held: 'bento',
    idle: 'hip',
  },
  books: {
    hair: 0xbdb8b0,
    hairStyle: 'tufts',
    glasses: 'round',
    face: { width: 0.94, jaw: 0.45, nose: 'long', brows: 'bushy', wrinkles: true },
    top: 0xe6e0d0,
    over: { kind: 'waistcoat', color: 0x6f6a4e, trim: 0xc9b06a },
    neck: 'bowtie',
    neckColor: 0x4f7a78,
    hem: SHIRT + 4,
    legs: 0x5a5148,
    shoe: 0x4a3a30,
    build: 0.94,
    size: 0.93,
    wide: 0.92,
    tall: 1.04,
    head: 1.12,
    held: 'books',
  },
  stationery: {
    hairStyle: 'bob',
    hat: 'beret',
    hatColor: 0x4f5f8c,
    glasses: 'round',
    tucked: 'pencil',
    face: { nose: 'button', eyes: 'lashes', smudge: 0x6fa3c8 },
    top: 0xe8e4da,
    pattern: 'dots',
    patternColor: 0x7fb0b8,
    neck: 'scarf',
    neckColor: 0xd9b84f,
    hem: COAT + 10,
    sleeves: 'rolled',
    legs: 0x4a5068,
    shoe: 0x33384a,
    build: 0.96,
    size: 0.86,
    head: 1.16,
    held: 'paintbrush',
    idle: 'hip',
  },
  records: {
    hairStyle: 'afro',
    headphones: 0xd9b84f,
    glasses: 'sun',
    face: { jaw: 0.7, nose: 'round', mouth: 'smirk', beard: 'stubble' },
    top: 0x6a5a94,
    pattern: 'stripes',
    patternColor: 0xe0c76a,
    neck: 'crew',
    hem: SHIRT + 6,
    sleeves: 'short',
    legs: 0x5a7391,
    shoe: 0xeae5da,
    footwear: 'trainers',
    build: 1.04,
    size: 0.93,
    wide: 0.95,
    tall: 1.03,
    head: 1.1,
    held: 'vinyl',
    idle: 'hip',
  },
  cheese: {
    hairStyle: 'short',
    hat: 'beret',
    hatColor: 0x2f3a4c,
    face: { width: 1, jaw: 0.4, nose: 'long', moustache: 'thin', brows: 'thin', eyes: 'sleepy' },
    top: 0xf0ece0,
    pattern: 'stripes',
    patternColor: 0x3f5478,
    over: { kind: 'apron', color: 0xd9bd62, trim: 0xf3e6b8 },
    neck: 'scarf',
    neckColor: 0x4a7a70,
    hem: SHIRT + 8,
    legs: 0x3a4152,
    shoe: 0x2d2c33,
    build: 0.98,
    size: 0.92,
    wide: 0.94,
    tall: 1.04,
    head: 1.1,
    held: 'cheese',
    idle: 'hip',
  },
  gelato: {
    hairStyle: 'quiff',
    hat: 'boater',
    hatColor: 0xf0e0b0,
    face: { width: 1.06, jaw: 0.7, nose: 'long', eyes: 'bright', moustache: 'thin' },
    top: 0xf5f1ea,
    pattern: 'stripes',
    patternColor: 0x7fc0b0,
    over: { kind: 'apron', color: 0xf5f1ea, trim: 0x7fc0b0 },
    neck: 'bowtie',
    neckColor: 0x4f9a8c,
    hem: SHIRT + 8,
    legs: 0xe6dfcf,
    shoe: 0x7a6a58,
    build: 1.06,
    belly: 0.6,
    size: 0.89,
    head: 1.12,
    held: 'gelato',
    idle: 'hip',
  },
  toys: {
    hair: 0xd9d6cf,
    hairStyle: 'tufts',
    glasses: 'round',
    face: { width: 1.1, jaw: 0.8, nose: 'round', eyes: 'bright', brows: 'bushy' },
    top: 0x8fb4c4,
    pattern: 'dots',
    patternColor: 0xf0ead6,
    over: { kind: 'waistcoat', color: 0x6a5f96, trim: 0xe0c05a },
    neck: 'bowtie',
    neckColor: 0xd9b84f,
    hem: SHIRT + 6,
    legs: 0x4f6a5c,
    shoe: 0x5a4030,
    build: 1.08,
    belly: 0.9,
    size: 0.84,
    wide: 1.1,
    head: 1.2,
    stoop: 6,
    held: 'puppet',
    idle: 'hip',
  },
  pet: {
    hairStyle: 'messy',
    glasses: 'big',
    pet: 'parrot',
    face: { eyes: 'bright', nose: 'button', freckles: true },
    top: 0xc9d8b4,
    over: { kind: 'cardigan', color: 0x5b7f94, trim: 0xe8dfc0 },
    neck: 'crew',
    hem: SHIRT + 12,
    legs: 0x6a6152,
    shoe: 0xe4ddcb,
    footwear: 'trainers',
    build: 1,
    belly: 0.3,
    size: 0.88,
    head: 1.15,
    held: 'biscuits',
  },
};

const WALKERS: Record<WalkerRole, Dress> = {
  // Late: tie over his shoulder, breakfast in his teeth.
  office: {
    hair: 0x2a2422,
    hairStyle: 'messy',
    glasses: 'round',
    toast: true,
    top: 0xeef0f2,
    over: { kind: 'suit', color: 0x4b566e },
    neck: 'tie',
    neckColor: 0x7fb0b8,
    hem: SHIRT + 26,
    legs: 0x3d465a,
    shoe: 0x26242a,
    build: 1.06,
    size: 0.93,
    head: 1.08,
    held: 'briefcase',
  },
  student: {
    hair: 0x1f1f25,
    hairStyle: 'messy',
    hat: 'beanie',
    hatColor: 0x5f7d78,
    headphones: 0xe0c05a,
    top: 0x8e9fb0,
    pattern: 'stripes',
    patternColor: 0xe9e4d4,
    hem: SHIRT + 26,
    legs: 0x4d5a72,
    shoe: 0xe6e1d6,
    footwear: 'trainers',
    build: 1.04,
    size: 0.89,
    head: 1.12,
    backpack: 0x5c6e58,
    carries: 'skateboard',
  },
  // A film star, or somebody who'd like you to wonder.
  shopper: {
    hair: 0x3a2c26,
    hairStyle: 'wavy',
    hat: 'sunhat',
    hatColor: 0x3f4a5c,
    glasses: 'sun',
    face: { earrings: 0xe0c76a },
    top: 0xd2c2a4,
    neck: 'scarf',
    neckColor: 0x6f9f9a,
    hem: COAT + 24,
    legs: 0x3f3d4c,
    shoe: 0x33303a,
    footwear: 'boots',
    build: 0.98,
    size: 0.93,
    head: 1.08,
    held: 'tote',
  },
  elder: {
    hair: 0xd6d3cf,
    hairStyle: 'bun',
    hat: 'kerchief',
    hatColor: 0x7f8fc0,
    glasses: 'big',
    top: 0x7b8fa0,
    pattern: 'checks',
    patternColor: 0xb7c6d0,
    neck: 'scarf',
    neckColor: 0xc9b06a,
    hem: SKIRT + 8,
    legs: 0xa89c90,
    shoe: 0x4a4247,
    build: 1.12,
    size: 0.82,
    head: 1.16,
    held: 'cane',
  },
  // Half musician, half cello.
  cellist: {
    hair: 0x2a2422,
    hairStyle: 'bob',
    hat: 'beret',
    hatColor: 0x7d6a92,
    face: { earrings: 0xe8e4da },
    top: 0x55607a,
    neck: 'scarf',
    neckColor: 0xd9c46a,
    hem: SKIRT - 20,
    legs: 0x35384a,
    shoe: 0x2d2a33,
    footwear: 'boots',
    build: 0.96,
    size: 0.87,
    head: 1.12,
    carries: 'cello',
  },
  courier: {
    hair: 0x5a4634,
    hairStyle: 'short',
    hat: 'flatcap',
    hatColor: 0x4f7a78,
    face: { moustache: 'walrus' },
    top: 0x6fa09a,
    hem: SHIRT + 10,
    neck: 'crew',
    legs: 0x4b5262,
    shorts: true,
    shoe: 0x3d3f4a,
    footwear: 'boots',
    build: 1.12,
    size: 0.9,
    head: 1.1,
    held: 'parcels',
  },
  // Definitely not following anybody.
  agent: {
    hair: 0x1f1f25,
    hairStyle: 'short',
    glasses: 'sun',
    earpiece: true,
    top: 0xf4f4f2,
    over: { kind: 'suit', color: 0x2f323d },
    neck: 'tie',
    neckColor: 0x1d1f27,
    hem: SHIRT + 24,
    legs: 0x2a2d37,
    shoe: 0x18191e,
    build: 1.18,
    size: 0.96,
    head: 1.02,
    greet: 'whisper',
  },
  // Graduation day, the old way: arrow-feather kimono, hakama, boots and a big ribbon.
  hakama: {
    hair: 0x2a2422,
    hairStyle: 'long',
    tucked: 'ribbon',
    tuckedColor: 0x7a6fb0,
    face: { eyes: 'lashes' },
    top: 0xb9a9d6,
    pattern: 'checks',
    patternColor: 0xf2ecf8,
    over: { kind: 'hakama', color: 0x3f5a66, trim: 0xe0c98a },
    hem: -48,
    hanging: 34,
    legs: 0x3a2f2c,
    shoe: 0x4f3b2f,
    footwear: 'boots',
    build: 0.95,
    size: 0.89,
    head: 1.12,
    held: 'strappedbooks',
  },
};

/** How tall they stand, hat and hair aside (px, before the lane's scale). */
export const heightOf = (look: Pick<Look, 'size' | 'tall' | 'head' | 'stoop'>): number =>
  look.size * ((look.tall ?? 1) * (354 - (look.stoop ?? 0)) + 62 * (look.head ?? 1.1));
/** The owners: the same frame, at full size. */
export const OWNER_HEIGHT = heightOf({ size: 1, head: 0.98 });

/** Who's who, among people with something for you. */
export const ASKERS = { photo: 'photographer', swap: 'dandy', gossip: 'granny' } as const;

export const STANDING_ROLES = ['keeper', ...Object.keys(PUBLIC)] as StandingRole[];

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

/** How somebody's dressed, for their portrait: `keeper:tea`, `local:sumo`, `walker:agent`. Always the same face. */
export function lookOf(key: string): Look {
  const [kind, id = ''] = key.split(':');
  const n = [...id].reduce((sum, ch) => sum + ch.charCodeAt(0), 0);
  const dress =
    kind === 'keeper'
      ? KEEPERS[id as ShopKind]
      : kind === 'walker'
        ? WALKERS[id as WalkerRole]
        : PUBLIC[id as keyof typeof PUBLIC];
  return {
    hair: HAIRS[n % HAIRS.length]!,
    ...dress,
    skin: SKINS[n % SKINS.length]!,
    umbrella: UMBRELLAS[0],
  };
}

/** Who's standing outside building `chunk`, or null (where they stand: sim/people). */
export function standingAt(
  seed: number,
  chunk: number,
  busy: readonly number[] = [],
  /** Somebody in particular (sim/asks.ts). */
  who?: StandingRole,
): StandingPerson | null {
  const at = standerAt(seed, chunk, busy);
  if (!at) return null;
  const { rng, x, side } = at;
  const { kind } = shopAt(seed, chunk);
  const anybody: StandingRole = rng.chance(0.5)
    ? 'keeper'
    : rng.pick(Object.keys(PUBLIC) as (keyof typeof PUBLIC)[]);
  const role = who ?? anybody;
  const dress = role === 'keeper' ? { hair: rng.pick(HAIRS), ...KEEPERS[kind] } : PUBLIC[role];
  const look: Look = { ...dress, skin: rng.pick(SKINS), umbrella: rng.pick(UMBRELLAS) };
  return { chunk, x, role, kind, look, side };
}

/** Whoever keeps the shop in building `chunk`, at its door. */
export function keeperOf(seed: number, chunk: number): StandingPerson {
  const out = standingAt(seed, chunk);
  const { x } = doorAt(seed, chunk);
  const { kind } = shopAt(seed, chunk);
  // (If they're out in front already, that's who it is.)
  if (out?.role === 'keeper') return { ...out, x };
  const rng = new Rng(hash2(seed ^ 0xcee9e5, chunk));
  const look: Look = {
    hair: rng.pick(HAIRS),
    ...KEEPERS[kind],
    skin: rng.pick(SKINS),
    umbrella: rng.pick(UMBRELLAS),
  };
  return {
    chunk,
    x,
    role: 'keeper',
    kind,
    look,
    side: facadeLayout(seed, chunk).doorLeft ? 1 : -1,
  };
}

/** Whoever lost (or once lost) a glove, at `x` (the same `seed`, the same person): a hand out on the side Miwa comes back from. */
export function gloveOwnerAt(seed: number, x: number): StandingPerson {
  const rng = new Rng(hash2(seed, 0x9107e));
  const role = rng.pick(['granny', 'grandpa', 'girl', 'boy', 'dandy'] as const);
  const look: Look = { ...PUBLIC[role], skin: rng.pick(SKINS), umbrella: rng.pick(UMBRELLAS) };
  const chunk = Math.floor(x / FACADE_CHUNK_M);
  return { chunk, x, role, kind: shopAt(seed, chunk).kind, look, side: 1 };
}

/** Whose wallet it is (the same `seed`, the same person): nobody you'd take for anyone else about. */
export function walletOwnerAt(seed: number, x: number, side: -1 | 1 = 1): StandingPerson {
  const rng = new Rng(hash2(seed, 0x3a11e7));
  const role = rng.pick(['grandpa', 'girl', 'boy', 'busker', 'kimono', 'sumo'] as const);
  const look: Look = { ...PUBLIC[role], skin: rng.pick(SKINS), umbrella: rng.pick(UMBRELLAS) };
  const chunk = Math.floor(x / FACADE_CHUNK_M);
  return { chunk, x, role, kind: shopAt(seed, chunk).kind, look, side };
}

/** Whoever's calling for a lost puppy: a child, and very worried. */
export function pupOwnerAt(seed: number, x: number): StandingPerson {
  const rng = new Rng(hash2(seed, 0x6b1a));
  const role = rng.pick(['girl', 'boy'] as const);
  const look: Look = { ...PUBLIC[role], skin: rng.pick(SKINS), umbrella: rng.pick(UMBRELLAS) };
  const chunk = Math.floor(x / FACADE_CHUNK_M);
  return { chunk, x, role, kind: shopAt(seed, chunk).kind, look, side: 1 };
}

/** Whose kitten it is: the same girl on every walk (as she is in the album). */
export function kittenOwnerAt(seed: number, x: number): StandingPerson {
  const chunk = Math.floor(x / FACADE_CHUNK_M);
  const { kind } = shopAt(seed, chunk);
  return { chunk, x, role: 'girl', kind, look: lookOf('local:girl'), side: 1 };
}

/** The n-th passer-by of the walk. */
export function walkerAt(seed: number, n: number): { role: WalkerRole; look: Look } {
  const rng = new Rng(hash2(seed ^ 0x3a55e5, n));
  const role = walkerRole(seed, n);
  const look = { ...WALKERS[role], pace: WALKER_PACE[role] };
  return { role, look: { ...look, skin: rng.pick(SKINS), umbrella: rng.pick(UMBRELLAS) } };
}
