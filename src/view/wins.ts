import type { FriendId } from '@/sim/Friend';
import { KITTEN_ID } from '@/sim/Kitten';
import type { ShopKind } from '@/sim/street';
import type { MoodState, SimEvent } from '@/sim/types';

/** What a walk brings besides the shopping. There's no end to any of them. */
export type WinKind = 'friend' | 'find' | 'award';
type FriendWin = 'neighbor' | 'dog' | 'hush' | 'cat' | 'kittens' | 'pal' | 'mame';
type FindWin =
  | ('ball' | 'biscuits' | 'stick' | 'butterfly' | 'pigeon' | 'gloveFound' | 'walletFound')
  | ('poster' | 'prints');
type AwardWin =
  | ('glove' | 'wallet' | 'puppy' | 'shy' | 'swap' | 'photo' | 'wish' | 'friend')
  | ('neighbors' | 'mameHome');
export type WinId = FriendWin | FindWin | AwardWin;

export interface Win {
  readonly kind: WinKind;
  readonly id: WinId;
  readonly name: string;
  /** What came of it: treats (this many went in the bag), something off the list, her trust, or a friend for life. */
  readonly got?: { treats: number } | { item: ShopKind } | 'trust' | 'friend';
  /** Which friend it was. */
  readonly pal?: FriendId;
  /** Never met before: they've gone in the friends' pages of the album. */
  readonly fresh?: boolean;
}

/** Say hi to this many people, and that's an award; and again every time. */
export const NEIGHBORS = 3;
/** This many friends earn the walk a paw print. */
export const FRIENDS_WANTED = 3;

const FRIENDS: Readonly<Record<FriendWin, string>> = {
  neighbor: 'New neighbor',
  dog: 'New dog friend',
  hush: 'Barker calmed',
  cat: 'Cat befriended',
  kittens: 'Kittens met',
  pal: 'Walk with a friend',
  mame: 'Little Mame',
};
const FINDS: Readonly<Record<FindWin, string>> = {
  ball: 'Ball',
  biscuits: 'Bag of biscuits',
  stick: 'A good stick',
  butterfly: 'Butterfly',
  pigeon: 'Pigeon rider',
  gloveFound: 'Lost glove',
  walletFound: 'Lost wallet',
  poster: 'Kitten poster',
  prints: 'Tiny paw prints',
};
const AWARDS: Readonly<Record<AwardWin, string>> = {
  glove: 'Glove returned',
  wallet: 'Wallet returned',
  puppy: 'Puppy home',
  shy: 'Shy dog fed',
  swap: 'Neighbor helped',
  photo: 'Photo taken',
  wish: 'Wish granted',
  friend: 'Friend’s gift',
  neighbors: 'Good neighbor',
  mameHome: 'Mame home',
};
const PALS: Readonly<Record<FriendId, string>> = {
  kuro: 'Walk with Kuro',
  goma: 'Walk with Goma',
  mochi: 'Walk with Mochi',
  kinako: 'Walk with Kinako',
};

const friend = (id: FriendWin): Win => ({ kind: 'friend', id, name: FRIENDS[id] });
const find = (id: FindWin): Win => ({ kind: 'find', id, name: FINDS[id] });
const award = (id: AwardWin, got: Win['got']): Win => ({
  kind: 'award',
  id,
  name: AWARDS[id],
  got,
});
/** (With the bag full there were none to be had: it's her trust that's left.) */
const treats = (n = 0): Win['got'] => (n > 0 ? { treats: n } : 'trust');

/** What this brings, if it does. */
export function winOf(e: SimEvent): Win | null {
  switch (e.type) {
    case 'hello':
      return friend('neighbor');
    case 'catFriend':
      return friend(e.id === KITTEN_ID ? 'mame' : 'cat');
    case 'dogFriend':
      return friend(e.hushed ? 'hush' : 'dog');
    case 'find':
      switch (e.kind) {
        case 'kittens':
          return friend('kittens');
        case 'friend':
          return e.friend ? { ...friend('pal'), name: PALS[e.friend], pal: e.friend } : null;
        case 'puppy':
          return null; // (once she's home)
        case 'glove':
          return find('gloveFound');
        case 'wallet':
          return find('walletFound');
        default:
          return find(e.kind);
      }
    case 'findEnd':
      if (e.how !== 'returned') return null;
      if (e.kind === 'wallet') return award('wallet', 'friend');
      return award(e.kind === 'puppy' ? 'puppy' : 'glove', treats(e.treats));
    case 'metAgain': // (somebody you helped on an earlier walk)
      return e.how === 'returned' ? award('friend', e.what ? { item: e.what } : 'trust') : null;
    case 'shyOut':
      return award('shy', 'trust');
    case 'wishGranted':
      return award('wish', 'trust');
    case 'kitten':
      switch (e.what) {
        case 'poster':
        case 'prints':
          return find(e.what);
        case 'told':
          return friend('neighbor');
        case 'found':
          return friend('mame');
        case 'home':
          return award('mameHome', 'trust');
        default:
          return null;
      }
    case 'ask':
      if (e.how !== 'done') return null;
      if (e.kind === 'photo') return award('photo', treats(e.treats));
      if (e.kind === 'gossip') return friend('neighbor'); // (you heard her out)
      return e.kind === 'swap' && e.what ? award('swap', { item: e.what }) : null;
    default:
      return null;
  }
}

/** Somebody you've met, and whether that's a first. */
export interface Who {
  readonly name: string;
  readonly fresh: boolean;
}

/** Everything the walk's brought so far, in order. */
export class Tally {
  readonly all: Win[] = [];
  private met = 0;

  /** What's new, if this event brings anything. `who`: whoever that was, by name. */
  onEvent(e: SimEvent, who: Who | null = null): readonly Win[] {
    const won = winOf(e);
    const it = won?.kind === 'friend' && who ? { ...won, ...who } : won;
    const fresh = it ? [it] : [];
    if (e.type === 'hello' && ++this.met % NEIGHBORS === 0) fresh.push(award('neighbors', 'trust'));
    this.all.push(...fresh);
    return fresh;
  }
}

export const countOf = (all: readonly Win[], kind: WinKind): number =>
  all.filter((w) => w.kind === kind).length;

/** One tile for each sort of thing, and how many of it there are. */
export function grouped(all: readonly Win[]): { win: Win; n: number }[] {
  const out = new Map<string, { win: Win; n: number }>();
  for (const win of all) {
    const key = win.id + (win.pal ?? '');
    const g = out.get(key);
    if (g) g.n++;
    // (Neighbors share a tile, so it can't be called after one of them.)
    else
      out.set(key, {
        win: win.kind === 'friend' && !win.pal ? friend(win.id as FriendWin) : win,
        n: 1,
      });
  }
  return [...out.values()];
}

/** How the walk went, in paw prints: each is there to be earned whatever became of the others. */
export interface Paw {
  readonly name: string;
  readonly got: boolean;
}
export function pawsFor(o: {
  won: boolean;
  friends: number;
  mood: MoodState;
  /** You worked out what Miwa was secretly wishing for. */
  wish: boolean;
}): readonly Paw[] {
  return [
    { name: 'Shopping', got: o.won },
    // (The long names apart, so none of them touch.)
    { name: 'Happy Miwa', got: o.mood === 'happy' },
    { name: `${Math.max(FRIENDS_WANTED, o.friends)} friends`, got: o.friends >= FRIENDS_WANTED },
    { name: 'Secret wish', got: o.wish },
  ];
}
