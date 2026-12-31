import type { FriendId } from '@/sim/Friend';
import type { ShopKind } from '@/sim/street';
import type { MoodState, SimEvent } from '@/sim/types';

/** The awards a walk can bring: what's kept under the shopping list once they're won. */
export type WinId =
  | ('glove' | 'wallet' | 'puppy' | 'shy' | 'swap' | 'photo' | 'wish' | 'friend')
  | ('pal' | 'neighbors' | 'cat' | 'hush' | 'kittens');

export interface Win {
  readonly id: WinId;
  readonly name: string;
  /** What came of it: treats (this many went in the bag), something off the list, her trust, or a friend for life. */
  readonly got: { treats: number } | { item: ShopKind } | 'trust' | 'friend';
  /** Which friend it was. */
  readonly pal?: FriendId;
}

/** This many awards earn the walk a paw print of its own. */
export const AWARDS_WANTED = 3;
/** Say hi to this many people, and that's one. */
export const NEIGHBORS = 3;

const NAMES: Readonly<Record<WinId, string>> = {
  glove: 'Glove returned',
  wallet: 'Wallet returned',
  puppy: 'Puppy home',
  shy: 'Shy dog fed',
  swap: 'Neighbor helped',
  photo: 'Photo taken',
  wish: 'Wish granted',
  friend: 'Friend’s gift',
  pal: 'Walk with a friend',
  neighbors: `${NEIGHBORS} neighbors met`,
  cat: 'Cat befriended',
  hush: 'Barker calmed',
  kittens: 'Kittens met',
};
const PALS: Readonly<Record<FriendId, string>> = {
  kuro: 'Walk with Kuro',
  goma: 'Walk with Goma',
  mochi: 'Walk with Mochi',
  kinako: 'Walk with Kinako',
};

const win = (id: WinId, got: Win['got']): Win => ({ id, name: NAMES[id], got });
/** (With the bag full there were none to be had: it's her trust that's left.) */
const treats = (n = 0): Win['got'] => (n > 0 ? { treats: n } : 'trust');

/** The award this finishes, if it does. */
export function winOf(e: SimEvent): Win | null {
  switch (e.type) {
    case 'find':
      if (e.kind === 'kittens') return win('kittens', 'trust');
      if (e.kind !== 'friend' || !e.friend) return null;
      return { ...win('pal', 'trust'), name: PALS[e.friend], pal: e.friend };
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
    case 'catFriend':
      return win('cat', 'trust');
    case 'dogFriend':
      return e.hushed ? win('hush', 'trust') : null;
    case 'ask':
      if (e.how !== 'done') return null;
      if (e.kind === 'photo') return win('photo', treats(e.treats));
      return e.kind === 'swap' && e.what ? win('swap', { item: e.what }) : null;
    default:
      return null;
  }
}

/** The walk's awards so far: one of each kind. */
export class Awards {
  readonly all: Win[] = [];
  private met = 0;

  /** The new one, if this event wins one. */
  onEvent(e: SimEvent): Win | null {
    const it =
      e.type === 'hello' ? (++this.met === NEIGHBORS ? win('neighbors', 'trust') : null) : winOf(e);
    if (!it || this.all.some((w) => w.id === it.id)) return null;
    this.all.push(it);
    return it;
  }
}

/** How the walk went, in paw prints: each is there to be earned whatever became of the others. */
export interface Paw {
  readonly name: string;
  readonly got: boolean;
}
export function pawsFor(o: { won: boolean; awards: number; mood: MoodState }): readonly Paw[] {
  return [
    { name: 'All shopping', got: o.won },
    { name: `${AWARDS_WANTED} awards`, got: o.awards >= AWARDS_WANTED },
    { name: 'Happy Miwa', got: o.mood === 'happy' },
  ];
}
