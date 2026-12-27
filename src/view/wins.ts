import type { ShopKind } from '@/sim/street';
import type { SimEvent } from '@/sim/types';

/** The good deeds a walk can bring: what's kept under the shopping list once they're done. */
export type WinId = 'glove' | 'puppy' | 'shy' | 'swap' | 'photo' | 'wish';

export interface Win {
  readonly id: WinId;
  readonly name: string;
  /** What came of it: treats (this many went in the bag), something off the list, or her trust. */
  readonly got: { treats: number } | { item: ShopKind } | 'trust';
}

const NAMES: Readonly<Record<WinId, string>> = {
  glove: 'Glove returned',
  puppy: 'Puppy home',
  shy: 'Shy dog fed',
  swap: 'Neighbor helped',
  photo: 'Photo taken',
  wish: 'Wish granted',
};

const win = (id: WinId, got: Win['got']): Win => ({ id, name: NAMES[id], got });
/** (With the bag full there were none to be had: it's her trust that's left.) */
const treats = (n = 0): Win['got'] => (n > 0 ? { treats: n } : 'trust');

/** The good deed this finishes, if it does. */
export function winOf(e: SimEvent): Win | null {
  switch (e.type) {
    case 'findEnd':
      if (e.how !== 'returned') return null;
      return win(e.kind === 'puppy' ? 'puppy' : 'glove', treats(e.treats));
    case 'shyOut':
      return win('shy', 'trust');
    case 'wishGranted':
      return win('wish', 'trust');
    case 'ask':
      if (e.how !== 'done') return null;
      if (e.kind === 'photo') return win('photo', treats(e.treats));
      return e.kind === 'swap' && e.what ? win('swap', { item: e.what }) : null;
    default:
      return null;
  }
}
