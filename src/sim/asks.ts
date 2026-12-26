import { hash2, Rng } from '@/core/Rng';
import type { Stander } from './people';
import type { ShopKind } from './street';
import { TUNING } from './tuning';

/**
 * Somebody on the street with something for you, at a price: a photographer who'd love a
 * picture of Miwa (minutes for treats), a neighbour with one of the things on your list to spare
 * (treats for the thing), and the street gossip, who'll stop you for a chat (minutes, and she
 * knows where everything is; or a scream, or some strength, to get away).
 */
export type AskKind = 'photo' | 'swap' | 'gossip';
export const ASK_KINDS: readonly AskKind[] = ['photo', 'swap', 'gossip'];

export interface Ask {
  kind: AskKind;
  /** The building they stand at, and where (m). */
  chunk: number;
  x: number;
  /** It's happened, or it isn't going to. */
  done: boolean;
  /** What they've got to spare (`swap`). */
  what: ShopKind | null;
}

/** How it went: it's begun; done; or they've been screamed at, or walked out on. */
export type AskHow = 'start' | 'done' | 'shooed' | 'left';

/** Who's out there today: each kind once at most, well spread along the street. */
export function placeAsks(seed: number, people: readonly Stander[], list: ShopKind[]): Ask[] {
  const A = TUNING.asks;
  const rng = new Rng(hash2(seed, 0xa5c));
  const kinds = [...ASK_KINDS];
  const asks: Ask[] = [];
  let next = rng.range(...A.first);
  for (const p of people) {
    if (p.x < next || !kinds.length) continue;
    const kind = kinds.splice(rng.int(0, kinds.length - 1), 1)[0]!;
    // (Whatever's last on the list: the likeliest to be still wanted.)
    const what = kind === 'swap' ? list[list.length - 1]! : null;
    asks.push({ kind, chunk: p.chunk, x: p.x, done: false, what });
    next = p.x + rng.range(...A.apart);
  }
  return asks;
}
