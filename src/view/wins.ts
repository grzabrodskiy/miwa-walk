import type { ShopKind } from '@/sim/street';
import type { SimEvent } from '@/sim/types';

/** The good deeds a walk can bring: what's kept under the shopping list once they're done. */
export type WinId = 'glove' | 'wallet' | 'puppy' | 'shy' | 'swap' | 'photo' | 'wish' | 'friend';

export interface Win {
  readonly id: WinId;
  readonly name: string;
  /** What came of it: treats (this many went in the bag), something off the list, her trust, or a friend for life. */
  readonly got: { treats: number } | { item: ShopKind } | 'trust' | 'friend';
}

const NAMES: Readonly<Record<WinId, string>> = {
  glove: 'Glove returned',
  wallet: 'Wallet returned',
  puppy: 'Puppy home',
  shy: 'Shy dog fed',
  swap: 'Neighbor helped',
  photo: 'Photo taken',
  wish: 'Wish granted',
  friend: 'Friend’s gift',
};

const win = (id: WinId, got: Win['got']): Win => ({ id, name: NAMES[id], got });
/** (With the bag full there were none to be had: it's her trust that's left.) */
const treats = (n = 0): Win['got'] => (n > 0 ? { treats: n } : 'trust');

/** The good deed this finishes, if it does. */
export function winOf(e: SimEvent): Win | null {
  switch (e.type) {
    case 'findEnd':
      if (e.how !== 'returned') return null;
      if (e.kind === 'wallet') return win('wallet', 'friend');
      return win(e.kind === 'puppy' ? 'puppy' : 'glove', treats(e.treats));
    case 'metAgain': // (somebody you helped on an earlier walk)
      return e.how === 'returned' ? win('friend', e.what ? { item: e.what } : 'trust') : null;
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
