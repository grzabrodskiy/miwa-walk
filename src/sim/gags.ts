import type { ShopKind } from './street';

/**
 * What Miwa may get up to in each kind of shop. Only the decision is made here (one roll
 * a visit, from its own random stream); acting it out, inside and back on the street, is
 * the view's job (view/gags). Only stealing something changes how the walk goes.
 */
export const GAGS = {
  bakery: ['baguette'],
  cafe: ['foam'],
  patisserie: ['prints', 'frosting'],
  tea: ['nap'],
  flowers: ['daisy', 'pollen'],
  books: ['glasses'],
  stationery: ['pencil', 'note'],
  garden: ['mud'],
  bento: ['prawn'],
  ramen: ['noodle'],
  pet: ['duck'],
  greengrocer: ['carrot'],
  gelato: ['pistachio'],
  toys: ['plush'],
  records: ['howl'],
  cheese: ['cheese'],
} as const satisfies Record<ShopKind, readonly string[]>;

export type GagId = (typeof GAGS)[ShopKind][number];
export const GAG_IDS = Object.values(GAGS).flat() as GagId[];

/** The shop a gag belongs in. */
export const gagShop = (id: GagId): ShopKind =>
  (Object.keys(GAGS) as ShopKind[]).find((k) => (GAGS[k] as readonly GagId[]).includes(id))!;

/** Not hers to take: go back and pay, or make a run for it (WalkSim.theft). Once a walk. */
export const STOLEN: ReadonlySet<GagId> = new Set<GagId>(['cheese', 'baguette', 'prawn', 'carrot']);
