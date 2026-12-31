import { drawKitten, MAME } from './finds/findArt';
import { Graphics } from 'pixi.js';
import type { OwnerId } from '@/scenes/voices';
import type { ShopKind } from '@/sim/street';
import { shade } from './palette';

/** Whoever keeps that kind of shop ("the baker"): it's people who remember, not shops. */
export const shopkeeper = (kind: ShopKind): string =>
  KEEPERS[kind] ?? `${SHOP_ITEMS[kind].shop} owner`;
const KEEPERS: Partial<Record<ShopKind, string>> = {
  cheese: 'cheesemonger',
  bakery: 'baker',
  bento: 'bento chef',
  greengrocer: 'greengrocer',
  cafe: 'barista',
  flowers: 'florist',
  books: 'bookseller',
  ramen: 'ramen chef',
  tea: 'tea master',
  patisserie: 'pastry chef',
  garden: 'gardener',
  stationery: 'stationer',
  gelato: 'gelato maker',
  toys: 'toymaker',
  records: 'record dealer',
};

/**
 * What she buys at each kind of shop: its name on the shopping list and a small
 * picture of it (the name says exactly what's in the picture), drawn standing in the
 * basket (and on the list). Red stays reserved
 * for the owner's hair and Miwa.
 */
export const SHOP_ITEMS: Record<ShopKind, { name: string; shop: string }> = {
  bakery: { name: 'Baguette', shop: 'bakery' },
  cafe: { name: 'Espresso beans', shop: 'café' },
  flowers: { name: 'Mixed tulips', shop: 'florist' }, // (the walk picks the bouquet: BOUQUETS)
  books: { name: 'A classic', shop: 'bookshop' }, // (the walk picks the title: itemName)
  ramen: { name: 'Miso cup ramen', shop: 'ramen bar' },
  tea: { name: 'Sencha tea', shop: 'tea house' },
  patisserie: { name: 'Blueberry cake', shop: 'patisserie' },
  garden: { name: 'Sweet basil', shop: 'garden shop' },
  stationery: { name: 'Spiral notebook', shop: 'stationery' },
  bento: { name: 'Salmon bento', shop: 'bento shop' },
  pet: { name: 'Lamb kibble', shop: 'pet shop' },
  greengrocer: { name: 'Ripe pears', shop: 'greengrocer' },
  gelato: { name: 'Pistachio gelato', shop: 'gelato shop' },
  toys: { name: 'Teddy bear', shop: 'toy shop' },
  records: { name: 'Jazz record', shop: 'record shop' },
  cheese: { name: 'Aged gouda', shop: 'cheese shop' },
};

/**
 * Books on the list are well-loved, cheerful classics (short titles, to fit the list):
 * one per walk, shown in quotation marks.
 */
const BOOK_TITLES = [
  'Little Women',
  'Heidi',
  'Peter Pan',
  'Emma',
  'Black Beauty',
  'Pollyanna',
  'Jane Eyre',
  'Persuasion',
  'Middlemarch',
  'Cranford',
  'Don Quixote',
  'The Odyssey',
  'Ivanhoe',
  'Oliver Twist',
  'Pinocchio',
  'Walden',
  "Byron's poems",
  "Keats' odes",
] as const;

/** The samurai's books: strategy, the warrior's code and old Japanese classics. */
const SAMURAI_BOOKS = [
  'The Art of War',
  'Hagakure',
  'Go Rin no Sho',
  'Bushido',
  'The Analects',
  'Tsurezuregusa',
  'Tale of Heike',
  "Basho's haiku",
  'Musashi',
] as const;

/** The florist's bouquet changes walk to walk (each drawn to match: bouquetArt). No red. */
const BOUQUETS = [
  'Mixed tulips',
  'Sunflowers',
  'Lavender',
  'White daisies',
  'Pink peonies',
  'Hydrangeas',
  'Calla lilies',
] as const;
type Bouquet = (typeof BOUQUETS)[number];

/** This walk's bouquet (its own hash of the seed, so it doesn't follow the book title). */
function bouquetOf(seed: number): Bouquet {
  return BOUQUETS[(Math.imul(seed >>> 0, 0x9e3779b1) >>> 28) % BOUQUETS.length]!;
}

/** What's on this walk's list for `kind` (books get a title, to this owner's taste). */
export function itemName(kind: ShopKind, seed: number, owner: OwnerId = 'woman'): string {
  const books = owner === 'samurai' ? SAMURAI_BOOKS : BOOK_TITLES;
  if (kind === 'books') return `“${books[(seed >>> 0) % books.length]!}”`;
  if (kind === 'flowers') return bouquetOf(seed);
  return SHOP_ITEMS[kind].name;
}

/** The same, for the middle of a sentence ("out of sencha tea"; titles keep capitals). */
export function itemPhrase(kind: ShopKind, seed: number, owner: OwnerId = 'woman'): string {
  return kind === 'books' ? itemName(kind, seed, owner) : itemName(kind, seed, owner).toLowerCase();
}

/** …with its article: what you'd ask for over the counter ("a baguette", "some sencha tea"). */
export function itemAsked(kind: ShopKind, seed: number): string {
  if (kind === 'books') return 'a good book';
  return `${ONE_OF.has(kind) ? 'a' : 'some'} ${itemPhrase(kind, seed)}`;
}
const ONE_OF: ReadonlySet<ShopKind> = new Set<ShopKind>([
  ...(['bakery', 'ramen', 'patisserie', 'stationery', 'bento', 'toys', 'records'] as const),
]);

const CREAM = 0xf3ead8;
const LEAF = 0x5f8a4a;
const LEAF_DARK = 0x3f6b35;
/** A soft dark outline keeps each item readable at list-icon size. */
const LINE = { width: 1.6, color: 0x2a2320, alpha: 0.55, join: 'round', cap: 'round' } as const;

/**
 * The item for `kind`, standing on (x, y) (its bottom centre), `s` = scale (1 ≈ 46 px
 * tall). `lean` tilts it (radians, + = top to the right), the way things sit in a basket.
 * Drawn in item space: x right, y down, the base at y = 0.
 */
export function drawItem(
  g: Graphics,
  kind: ShopKind,
  x: number,
  y: number,
  s = 1,
  lean = 0,
  seed = 0,
): void {
  // (transform() composes in local space; translate/scaleTransform act in world space.)
  const c = Math.cos(lean) * s;
  const sn = Math.sin(lean) * s;
  g.save().transform(c, sn, -sn, c, x, y);
  if (kind === 'flowers') bouquetArt(g, bouquetOf(seed));
  else
    (ITEM_ART[kind as keyof typeof ITEM_ART] ?? NEW_ITEM_ART[kind as keyof typeof NEW_ITEM_ART])(g);
  g.restore();
}

/** Light from the upper left: a highlight on the left, shade on the right. */
const ITEM_ART: Omit<
  Record<ShopKind, (g: Graphics) => void>,
  'flowers' | 'greengrocer' | 'gelato' | 'toys' | 'records' | 'cheese'
> = {
  bakery: (g) => {
    // A baguette standing up: rounded ends, a darker crust edge, pale score marks.
    g.roundRect(-7, -50, 14, 50, 7).fill(0xc8873f).stroke(LINE);
    g.roundRect(1, -48, 5, 46, 3).fill({ color: 0x9e6528, alpha: 0.55 });
    g.roundRect(-5, -46, 3, 40, 1.5).fill({ color: 0xf0c27a, alpha: 0.7 });
    for (const y of [-40, -29, -18, -8]) {
      g.poly([-5, y + 3, 4, y - 2, 5, y, -4, y + 5]).fill(0xf2d49a);
    }
  },
  cafe: (g) => {
    // A kraft bag of beans: crimped top, side gusset, a label with a bean on it.
    g.poly([-12, 0, 12, 0, 12, -32, -12, -32]).fill(0x8a5d3b).stroke(LINE);
    g.poly([6, 0, 12, 0, 12, -32, 6, -32]).fill({ color: 0x5e3e26, alpha: 0.6 });
    g.poly([-12, -32, 12, -32, 11, -40, -11, -40]).fill(0x6f4a2e).stroke(LINE);
    for (let x = -9; x <= 9; x += 3) g.rect(x, -39, 1.2, 6).fill({ color: 0x4e3320, alpha: 0.7 });
    g.roundRect(-9, -25, 14, 16, 3).fill(CREAM);
    g.ellipse(-2, -17, 4.5, 6).fill(0x5a3a24);
    g.moveTo(-2, -22).quadraticCurveTo(0, -17, -2, -12).stroke({ width: 1.2, color: CREAM });
  },
  books: (g) => {
    // A hardback: cover, page block, a title band and a ribbon bookmark.
    g.poly([-11, 0, 8, 0, 8, -40, -11, -40]).fill(0x3f6f73).stroke(LINE);
    g.poly([8, -1, 12, -3, 12, -42, 8, -40]).fill(0xf4ecdc).stroke(LINE);
    for (let y = -37; y < -4; y += 5)
      g.moveTo(8.5, y)
        .lineTo(11.5, y - 1.5)
        .stroke({ width: 0.8, color: 0xc9bca4 });
    g.rect(-11, -40, 3.5, 40).fill({ color: 0x2c5154, alpha: 0.8 }); // spine edge
    g.rect(-6, -31, 11, 7).fill(0xd2b36a);
    g.rect(-6, -19, 11, 1.5).fill({ color: 0xd2b36a, alpha: 0.8 });
    g.poly([2, -40, 5, -40, 5, -49, 3.5, -46, 2, -49]).fill(0xd2b36a);
  },
  ramen: (g) => {
    // A ramen cup: tapered, lid with a pull tab, a band with a steaming bowl.
    g.poly([-11, 0, 11, 0, 14, -34, -14, -34]).fill(0xf3ead8).stroke(LINE);
    g.poly([5, 0, 11, 0, 14, -34, 7, -34]).fill({ color: 0xd8c8a8, alpha: 0.7 });
    g.poly([-12.5, -14, 12.5, -14, 13.4, -27, -13.4, -27]).fill(0x2e3f5c);
    g.poly([-6, -24, 6, -24, 4, -18, -4, -18]).fill(0xf3ead8);
    for (const x of [-3, 0, 3])
      g.moveTo(x, -25)
        .quadraticCurveTo(x + 2, -28, x, -30)
        .stroke({ width: 1, color: 0xf3ead8 });
    g.roundRect(-15, -38, 30, 5, 2).fill(0xd6c9b0).stroke(LINE);
    g.poly([10, -37, 17, -41, 18, -38, 12, -35]).fill(0xd6c9b0);
  },
  tea: (g) => {
    // A tea tin: rounded lid, a label band with a leaf.
    g.roundRect(-10, -34, 20, 34, 3).fill(0x5f8f4e).stroke(LINE);
    g.rect(4, -33, 5, 32).fill({ color: 0x3e6534, alpha: 0.55 });
    g.rect(-8, -32, 3, 30).fill({ color: 0x9cc285, alpha: 0.6 });
    g.roundRect(-11, -41, 22, 8, 3).fill(0x3e6534).stroke(LINE);
    g.rect(-10, -25, 20, 13).fill(CREAM);
    g.ellipse(0, -18.5, 5, 3).fill(LEAF);
    g.moveTo(-4, -18.5).lineTo(4, -18.5).stroke({ width: 0.9, color: CREAM });
  },
  patisserie: (g) => {
    // A little layer cake on a plate: sponge, cream, frosting drips, berries on top.
    g.ellipse(0, -2, 17, 3.5).fill(0xe8e2d8).stroke(LINE);
    g.roundRect(-13, -30, 26, 27, 4).fill(0xf0d9a8).stroke(LINE);
    g.rect(-13, -18, 26, 4).fill(0xfbf4e8);
    g.rect(5, -29, 8, 26).fill({ color: 0xc9a46a, alpha: 0.45 });
    g.roundRect(-14, -34, 28, 8, 4).fill(0xf6c9d4).stroke(LINE);
    for (const x of [-9, -2, 6]) g.roundRect(x, -28, 4, 6 + (x & 3), 2).fill(0xf6c9d4); // drips
    g.circle(-5, -37, 3).fill(0x6c5a9a);
    g.circle(2, -38, 3).fill(0x6c5a9a);
    g.circle(8, -36.5, 2.6).fill(0x6c5a9a);
    g.circle(-6, -38, 0.9).fill({ color: 0xffffff, alpha: 0.6 });
  },
  garden: (g) => {
    // Basil in a terracotta pot: bright pointed leaves with veins.
    const leaf = (x: number, y: number, a: number, len = 11) => {
      const c = Math.cos(a);
      const s = Math.sin(a);
      const tip = [x + c * len, y + s * len];
      const mid = [x + c * len * 0.5, y + s * len * 0.5];
      g.poly([
        x,
        y,
        mid[0]! - s * 4.5,
        mid[1]! + c * 4.5,
        tip[0]!,
        tip[1]!,
        mid[0]! + s * 4.5,
        mid[1]! - c * 4.5,
      ])
        .fill(0x6fa64f)
        .stroke({ width: 1, color: LEAF_DARK, alpha: 0.8 });
      g.moveTo(x, y).lineTo(tip[0]!, tip[1]!).stroke({ width: 0.8, color: LEAF_DARK });
    };
    g.moveTo(0, -16).lineTo(0, -38).stroke({ width: 2, color: LEAF_DARK });
    leaf(0, -24, -2.6);
    leaf(0, -24, -0.55);
    leaf(0, -32, -2.3, 10);
    leaf(0, -32, -0.85, 10);
    leaf(0, -38, -1.57, 9);
    leaf(-1, -18, -2.9, 10);
    leaf(1, -18, -0.25, 10);
    g.poly([-10, -16, 10, -16, 8, 0, -8, 0]).fill(0xb8714a).stroke(LINE);
    g.poly([3, -16, 10, -16, 8, 0, 4, 0]).fill({ color: 0x8e5236, alpha: 0.5 });
    g.roundRect(-12, -20, 24, 6, 2).fill(0xc98660).stroke(LINE);
  },
  stationery: (g) => {
    // A spiral notebook and a pencil.
    g.roundRect(-12, -38, 22, 38, 2).fill(0x5a6fa8).stroke(LINE);
    g.rect(4, -37, 6, 36).fill({ color: 0x3f5287, alpha: 0.5 });
    g.rect(-8, -25, 14, 9).fill(CREAM);
    g.rect(-6, -22, 10, 1.2).fill(0x9aa3b8);
    g.rect(-6, -19, 7, 1.2).fill(0x9aa3b8);
    for (let x = -10; x <= 8; x += 4) {
      g.roundRect(x, -42, 2.2, 7, 1.1).fill(0xb8bcc0).stroke({ width: 0.8, color: 0x555a5e });
    }
    g.poly([12, -2, 16, -2, 16, -40, 14, -46, 12, -40]).fill(0xf3c34b).stroke(LINE);
    g.poly([12, -40, 16, -40, 14, -46]).fill(0xe8cfa6);
    g.poly([13.3, -43.5, 14.7, -43.5, 14, -46]).fill(0x2f3436);
    g.rect(12, -4, 4, 3).fill(0xd8b4c8);
  },
  bento: (g) => {
    // An open bento, tipped toward us: rice with sesame, salmon, egg, greens, chopsticks.
    g.poly([-16, -6, 16, -6, 13, 0, -13, 0]).fill(0x1e1e1e).stroke(LINE); // box front
    g.poly([-16, -6, 16, -6, 12, -24, -12, -24]).fill(0x2a2a2a).stroke(LINE); // inside
    g.poly([-14, -8, -1, -8, -1, -22, -10.5, -22]).fill(0xf6f2ea);
    for (const [x, y] of [
      [-9, -12],
      [-5, -17],
      [-7, -19],
      [-4, -11],
    ] as const)
      g.circle(x, y, 0.8).fill(0x222222);
    g.poly([1, -8, 14, -8, 12, -15, 1, -15]).fill(0xeb9b78); // salmon
    g.moveTo(3, -11).lineTo(12, -12).stroke({ width: 0.9, color: 0xf6d2c0 });
    g.poly([1, -16, 11.7, -16, 10.5, -22, 1, -22]).fill(0xf2d06b); // tamagoyaki
    g.rect(1, -19.5, 10, 0.9).fill(0xd9b54e);
    g.circle(-11.5, -20.5, 2.6).fill(0x5e9b45);
    g.circle(-9.5, -22, 2.2).fill(0x6fae52);
    g.moveTo(-14, -30).lineTo(15, -27).stroke({ width: 1.8, color: 0xb08a64, cap: 'round' });
    g.moveTo(-14, -27).lineTo(15, -25).stroke({ width: 1.8, color: 0x9a7448, cap: 'round' });
  },
  pet: (g) => {
    // A bag of kibble: folded top, a bone and a paw on the front.
    g.poly([-12, 0, 12, 0, 11, -34, -11, -34]).fill(0x4f67a6).stroke(LINE);
    g.poly([5, 0, 12, 0, 11, -34, 6, -34]).fill({ color: 0x34477e, alpha: 0.6 });
    g.poly([-11, -34, 11, -34, 10, -41, -10, -41]).fill(0x3d5390).stroke(LINE);
    g.rect(-10, -39, 20, 1.5).fill({ color: 0xffffff, alpha: 0.35 });
    // Bone.
    g.roundRect(-6, -27, 12, 4, 2).fill(CREAM);
    for (const [x, y] of [
      [-6, -27],
      [-6, -23],
      [6, -27],
      [6, -23],
    ] as const)
      g.circle(x, y, 2.6).fill(CREAM);
    // Paw.
    g.ellipse(0, -11, 4.2, 3.4).fill(0xf3d35b);
    for (const x of [-4.4, -1.5, 1.5, 4.4])
      g.circle(x, -16 + Math.abs(x) * 0.5, 1.7).fill(0xf3d35b);
  },
};

const NEW_ITEM_ART: Pick<
  Record<ShopKind, (g: Graphics) => void>,
  'greengrocer' | 'gelato' | 'toys' | 'records' | 'cheese'
> = {
  greengrocer: (g) => {
    // Two pears peeking out of a kraft paper bag.
    const pear = (x: number, y: number, c: number) => {
      g.circle(x, y, 7.5).fill(c).stroke(LINE);
      g.circle(x, y - 8, 5).fill(c);
      g.circle(x - 2.5, y - 2, 2.2).fill({ color: 0xffffff, alpha: 0.35 });
      g.moveTo(x, y - 12.5)
        .lineTo(x + 1.5, y - 17)
        .stroke({ width: 1.6, color: 0x6b4a36 });
    };
    pear(-5, -30, 0xc9d65a);
    pear(5, -27, 0xe0c95a);
    g.ellipse(9, -45, 4, 2).fill(LEAF);
    g.poly([-12, 0, 12, 0, 12, -24, -12, -24]).fill(0xc9a77a).stroke(LINE);
    g.poly([6, 0, 12, 0, 12, -24, 6, -24]).fill({ color: 0xa8875c, alpha: 0.6 });
    for (let x = -11; x < 12; x += 4) g.poly([x, -24, x + 2, -27, x + 4, -24]).fill(0xc9a77a);
  },
  gelato: (g) => {
    // A paper tub: a pistachio dome on top, a little spoon stuck in it.
    g.poly([-11, 0, 11, 0, 14, -26, -14, -26]).fill(0xf3ead8).stroke(LINE);
    g.poly([5, 0, 11, 0, 14, -26, 7, -26]).fill({ color: 0xd8c8a8, alpha: 0.7 });
    g.rect(-13, -18, 26, 6).fill(0x8fb07a);
    g.ellipse(0, -28, 15, 11).fill(0xb5cf8a).stroke(LINE);
    g.ellipse(-4, -32, 5, 3).fill({ color: 0xffffff, alpha: 0.35 });
    g.circle(3, -34, 1.2).fill(0x7a9a52);
    g.circle(-6, -27, 1.2).fill(0x7a9a52);
    g.roundRect(6, -48, 3.5, 18, 1.5).fill(0xe8c56a).stroke(LINE);
  },
  toys: (g) => {
    // A teddy bear sitting up: ears, a pale muzzle, a ribbon bow.
    const fur = 0xc89a5c;
    g.ellipse(-8, -3, 6, 4).fill(fur).stroke(LINE); // feet
    g.ellipse(8, -3, 6, 4).fill(fur).stroke(LINE);
    g.ellipse(0, -14, 11, 12).fill(fur).stroke(LINE);
    g.ellipse(0, -12, 6, 7).fill(0xe6c79a);
    g.circle(-9, -40, 4.5).fill(fur).stroke(LINE);
    g.circle(9, -40, 4.5).fill(fur).stroke(LINE);
    g.circle(0, -33, 10).fill(fur).stroke(LINE);
    g.ellipse(0, -29.5, 5, 3.6).fill(0xe6c79a);
    g.circle(0, -31, 1.6).fill(0x2a2320);
    g.circle(-3.8, -35, 1.3).fill(0x2a2320);
    g.circle(3.8, -35, 1.3).fill(0x2a2320);
    g.poly([-6, -24, 0, -22, -6, -19]).fill(0x5a6fa8);
    g.poly([6, -24, 0, -22, 6, -19]).fill(0x5a6fa8);
  },
  records: (g) => {
    // An LP: the sleeve, the black disc peeking out of the top with its label.
    g.circle(2, -36, 13).fill(0x1f1f22).stroke(LINE);
    g.circle(2, -36, 8).stroke({ width: 0.8, color: 0x3a3a40 });
    g.circle(2, -36, 4).fill(0xf3d35b);
    g.rect(-13, -30, 26, 30).fill(0x3f6f73).stroke(LINE);
    g.rect(5, -29, 8, 28).fill({ color: 0x2c5154, alpha: 0.6 });
    g.circle(-3, -15, 7).fill(0xe8cfa6);
    g.rect(-10, -6, 14, 2).fill({ color: CREAM, alpha: 0.8 });
  },
  cheese: (g) => {
    // A wedge of aged gouda: dark wax rind, a few holes.
    g.poly([-14, 0, 14, 0, 14, -16, -14, -6]).fill(0xf0c85a).stroke(LINE);
    g.poly([-14, -6, 14, -16, 4, -28]).fill(0xf6d97a).stroke(LINE);
    g.poly([8, 0, 14, 0, 14, -16, 8, -14]).fill({ color: 0xc99a3a, alpha: 0.55 });
    g.poly([-14, -6, -14, 0, -11, 0, -11, -7]).fill(0x2f3436);
    g.rect(-14, -2, 28, 2).fill(0x2f3436); // rind along the bottom
    g.circle(-4, -6, 2.2).fill(0xd9a83f);
    g.circle(5, -9, 1.6).fill(0xd9a83f);
    g.ellipse(3, -19, 2, 1.2).fill(0xd9a83f);
  },
};

/** Where things stand in the basket (× its half width), in buying order. */
const BASKET_SLOTS = [-0.55, 0.55, -0.22, 0.25, 0];
const WICKER = 0xc49a62;
const WICKER_DARK = 0x9a7448;
const WICKER_LIGHT = 0xdcb57e;

/** The rim, below where it hangs from (px). */
export const BASKET_RIM = 34;
/** A kitten in it: how big, and where its paws are (from the middle of the rim, px). */
export const RIDER = { k: 0.78, x: 14, y: -4 };

/**
 * A wicker basket hanging from its handle at (0, 0) (draw into a Graphics placed at
 * the hang point). `width` foreshortens it when seen end-on (1 = side on, ~0.55
 * from the front); the items poke out over the rim, which is drawn in front of them.
 */
export function drawBasket(
  g: Graphics,
  items: readonly ShopKind[],
  width = 1,
  seed = 0,
  /** …and somebody small. */
  kitten = false,
): void {
  const w = 40 * width; // half width
  const rimY = BASKET_RIM;
  // Handle: a loop up over the forearm.
  g.moveTo(-w * 0.78, rimY)
    .bezierCurveTo(-w * 0.7, -6, w * 0.7, -6, w * 0.78, rimY)
    .stroke({ width: 5, color: WICKER_DARK, cap: 'round' });
  // Back rim (the far edge of the opening).
  g.ellipse(0, rimY, w, 7).fill(WICKER_DARK);
  // What's inside, standing up out of the opening.
  // Fixed slots, outer ones first: the hand holding the handle is over the middle, so
  // nothing should stand dead centre. Inner (later) slots are drawn behind the outer.
  for (let i = items.length - 1; i >= 0; i--) {
    const u = (BASKET_SLOTS[i % BASKET_SLOTS.length] ?? 0) * w;
    drawItem(g, items[i]!, u, rimY + 10, 0.95, (u / w) * 0.35, seed);
  }
  if (kitten) {
    g.save().transform(RIDER.k, 0, 0, RIDER.k, RIDER.x * width, rimY + RIDER.y);
    drawKitten(g, MAME, 0, false);
    g.restore();
  }
  drawBasketFront(g, width);
}

/** The near side of the basket, in front of whatever's in it. */
export function drawBasketFront(g: Graphics, width = 1): void {
  const w = 40 * width;
  const rimY = BASKET_RIM;
  const depth = 40;
  // Body: tapering a little toward the base, woven bands, a lighter rim in front.
  g.poly([-w, rimY, w, rimY, w * 0.82, rimY + depth, -w * 0.82, rimY + depth]).fill(WICKER);
  for (let v = rimY + 9; v < rimY + depth - 3; v += 8) {
    const k = 1 - ((v - rimY) / depth) * 0.18;
    g.rect(-w * k, v, w * k * 2, 2.5).fill(WICKER_DARK);
  }
  for (let u = -w * 0.6; u <= w * 0.61; u += w * 0.3) {
    g.rect(u - 1, rimY + 2, 2, depth - 4).fill({ color: WICKER_DARK, alpha: 0.5 });
  }
  g.roundRect(-w - 2, rimY - 3, w * 2 + 4, 7, 3.5).fill(WICKER_LIGHT);
}

/** One bloom of the bouquet, its head centred on (x, y). */
function bloom(g: Graphics, b: Bouquet, x: number, y: number, k: number): void {
  if (b === 'Mixed tulips') {
    const col = [0xc7b2e6, 0xf3d35b, 0xf3a9c0][k % 3]!;
    const t = y - 6;
    g.poly([
      x - 6,
      t + 2,
      x - 6,
      t + 9,
      x,
      t + 12,
      x + 6,
      t + 9,
      x + 6,
      t + 2,
      x + 3,
      t + 5,
      x,
      t,
      x - 3,
      t + 5,
    ])
      .fill(col)
      .stroke(LINE);
    g.poly([x - 1, t + 1, x + 1.5, t + 1, x + 1, t + 10, x - 1, t + 10]).fill({
      color: shade(col, 0.25),
      alpha: 0.7,
    });
  } else if (b === 'Sunflowers') {
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      g.ellipse(x + Math.cos(a) * 7, y + Math.sin(a) * 7, 3.6, 3.6).fill(0xf2c230);
    }
    g.circle(x, y, 7.5).fill(0xf2c230).stroke(LINE);
    g.circle(x, y, 5).fill(0x6b4423);
    g.circle(x - 1.5, y - 1.5, 1.6).fill({ color: 0x8e6236, alpha: 0.8 });
  } else if (b === 'Lavender') {
    for (let i = 0; i < 6; i++) {
      g.ellipse(x - 1.6, y + 6 - i * 3.4, 2.2, 2).fill(0x8c6bb1);
      g.ellipse(x + 1.6, y + 4.3 - i * 3.4, 2.2, 2).fill(0x9b7fc4);
    }
  } else if (b === 'White daisies') {
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      g.ellipse(x + Math.cos(a) * 5.5, y + Math.sin(a) * 5.5, 3, 3).fill(0xfaf6ee);
    }
    g.circle(x, y, 7.5).stroke({ ...LINE, alpha: 0.25 });
    g.circle(x, y, 3).fill(0xf2c230);
  } else if (b === 'Pink peonies') {
    g.circle(x, y, 8).fill(0xeeb6c8).stroke(LINE);
    g.circle(x - 3, y - 2, 4.5).fill(0xf6cad8);
    g.circle(x + 3, y - 1, 4).fill(0xe6a6bc);
    g.circle(x, y + 2, 3.5).fill(0xf3c0d0);
  } else if (b === 'Hydrangeas') {
    const col = k % 2 ? 0x9fb8e0 : 0xb9a3d6;
    g.circle(x, y, 9).fill(shade(col, 0.15)).stroke(LINE);
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4;
      const r = 2 + (i % 3) * 2.3;
      g.circle(x + Math.cos(a) * r, y + Math.sin(a) * r, 2.4).fill(col);
    }
  } else {
    // Calla lily: a white trumpet with a yellow spadix.
    g.poly([x - 2, y + 8, x - 7, y - 4, x - 2, y - 9, x + 6, y - 7, x + 3, y + 8])
      .fill(0xfaf6ee)
      .stroke(LINE);
    g.rect(x - 0.8, y - 5, 1.8, 9).fill(0xf2c230);
  }
}

/** The florist's bouquet: three stems in a paper cone tied with twine. */
function bouquetArt(g: Graphics, b: Bouquet): void {
  const heads: [number, number][] = [
    [-6, -42],
    [6, -40],
    [0, -48],
  ];
  const stem = b === 'Lavender' ? 1.4 : 2.2;
  for (const [x, y] of heads)
    g.moveTo(x * 0.3, -16)
      .lineTo(x, y + 4)
      .stroke({ width: stem, color: LEAF_DARK });
  g.poly([-3, -14, -13, -34, -9, -35, 0, -16]).fill(LEAF); // leaves
  g.poly([3, -14, 13, -32, 9, -34, 0, -16]).fill(LEAF);
  heads.forEach(([x, y], k) => bloom(g, b, x, y, k));
  g.poly([-11, -22, 11, -22, 5, 0, -5, 0]).fill(0xe6d6b8).stroke(LINE);
  g.poly([4, -22, 11, -22, 5, 0, 2, 0]).fill({ color: 0xc9b48e, alpha: 0.6 });
  g.rect(-8, -11, 15, 2.5).fill(0x9a7448);
}

/** One on its own, to fly in or out of the basket. */
export function drawnItem(kind: ShopKind, seed: number): Graphics {
  const g = new Graphics();
  drawItem(g, kind, 0, 6, 1, 0, seed);
  return g;
}
