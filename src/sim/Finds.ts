import { Rng } from '@/core/Rng';
import type { Birds } from './Birds';
import type { Cat } from './Cat';
import { FRIEND_IDS, type Friend, LOST_PUPPY } from './Friend';
import { NpcDog } from './NpcDog';
import { clearOfDoors } from './street';
import type { Past } from './past';
import { TUNING } from './tuning';

const F = TUNING.finds;

/**
 * The surprises: what saying yes to Miwa can turn up. Four are at the foot of a lamp post
 * or hydrant she wants to read, one's with a cat, one's among the pigeons, one's a friend, and
 * one's a friend who's lost.
 */
export const FIND_KINDS = [
  'glove',
  'biscuits',
  'ball',
  'butterfly',
  'kittens',
  'pigeon',
  'friend',
  'puppy',
  'wallet',
] as const;
/** (…and a stick, if that's what she's been wishing for: Wish.ts.) */
export type FindKind = (typeof FIND_KINDS)[number] | 'stick';
const AT_A_POST = ['biscuits', 'ball', 'butterfly'] as const;
/** In her mouth: she can't eat or scream without letting go. */
export const inMouth = (kind: FindKind | undefined): boolean =>
  kind === 'glove' || kind === 'wallet' || kind === 'ball' || kind === 'stick';

export interface ScentSpot {
  x: number;
  kind: 'lamp' | 'hydrant';
  /** Carries a new scent she'll want to read (once: then `read`). */
  fresh: boolean;
  read: boolean;
  /** Something's lying at the foot of it, for whoever lets her look. */
  find: FindKind | null;
  /** …and she's found it. */
  found: boolean;
}

/** What she has with her after a find: nothing else interests her while it lasts. */
export interface Company {
  readonly kind: FindKind;
  /** Seconds so far, and how long it stays (a glove: till it's handed back, or hers). */
  t: number;
  readonly stay: number;
  /** Which friend, for a friend. */
  readonly friend?: Friend;
  /** Where she found it (m). */
  readonly from: number;
}

interface Street {
  scentSpots: ScentSpot[];
  cats: Cat[];
  dogs: NpcDog[];
  birds: Birds[];
  snowy?: boolean;
}

/**
 * Gives cat `first` a box of kittens, or the next one along with room for it: out of everybody's
 * way in at the doors (she won't budge for you, as other cats do), and clear of the rest.
 */
function homeKittens(seed: number, street: Street, first: number): void {
  const { cats, dogs, birds, scentSpots } = street;
  for (let i = 0; i < cats.length; i++) {
    const cat = cats[(first + i) % cats.length]!;
    const x = clearOfDoors(seed, cat.x, F.boxHalf);
    if (x === null) continue;
    if (scentSpots.some((p) => Math.abs(p.x - x) < F.boxRoomAtPost)) continue;
    if ([...dogs, ...birds].some((o) => Math.abs(o.x - x) < F.boxRoom)) continue;
    cat.x = cat.prevX = x;
    cat.kittens = true;
    return;
  }
}

/**
 * Hides the walk's surprises, at most one of each (but several friends), from their own random stream (so
 * nothing else the seed decides moves). Returns where whoever lost the glove is looking for
 * it, a little before the post it's at (null: no glove today), where whoever got theirs
 * back on an earlier walk is out hoping to see her, and who's calling for a lost puppy.
 */
export function hideFinds(
  seed: number,
  street: Street,
  past: Past,
): { lost: number | null; fan: number | null; pup: number | null } {
  const rng = new Rng(seed ^ 0xf17d5);
  const { scentSpots, cats, birds } = street;

  // A cat with a box of kittens, dogs who know her, a pigeon with ideas.
  if (rng.chance(F.kittensChance) && cats.length)
    homeKittens(seed, street, rng.int(0, Math.min(F.among, cats.length) - 1));
  // (One thing lost a day; and whoever's glove she kept is sure to lose the other.)
  const before = past.glove?.how;
  const pupRng = new Rng(seed ^ 0x9099);
  const puppy = pupRng.chance(TUNING.puppy.chance) && before !== 'kept';
  const pup = puppy ? losePuppy(seed, street, pupRng) : null;
  seatFriends(seed, street, pup !== null);
  const tempting = birds.filter((b) => b.traits.tempting);
  if (rng.chance(F.pigeonChance) && tempting.length)
    tempting[rng.int(0, Math.min(F.among, tempting.length) - 1)]!.rider = true;

  // At the posts: some of the fresh ones, in the walk's own order.
  // (No butterflies in the snow.)
  const bag = shuffled(rng, AT_A_POST).filter((k) => !(street.snowy && k === 'butterfly'));
  // (With both their gloves on, they've none to lose.)
  const chance = before === 'returned' || pup !== null ? 0 : before === 'kept' ? 1 : F.gloveChance;
  const lost = dropGlove(seed, street, chance);
  const fan = past.wallet || before === 'returned' ? seatFan(seed, street) : null;
  for (const spot of scentSpots) {
    if (!spot.fresh || spot.find || !rng.chance(F.atPostChance)) continue;
    const kind = bag.shift();
    if (!kind) break;
    spot.find = kind;
  }
  hideShyDog(seed, street);
  return { lost, fan, pup };
}

/**
 * Kinako, by herself, somewhere with room for whoever's calling her to be a little way back:
 * where they are (null: she stayed at home today).
 */
function losePuppy(seed: number, street: Street, rng: Rng): number | null {
  const P = TUNING.puppy;
  const D = TUNING.dogs;
  const { scentSpots, cats, dogs, birds } = street;
  const busy = [...cats, ...dogs].map((o) => o.x);
  const [from, to] = P.within;
  const start = rng.range(0, to - from);
  for (let d = 0; d <= to - from; d += 0.5) {
    const x = clearOfDoors(
      seed,
      from + ((start + d) % (to - from)),
      D.tiedHalfBase + D.tiedHalfPerSize,
    );
    if (x === null || busy.some((b) => Math.abs(b - x) < P.room)) continue;
    if (scentSpots.some((p) => Math.abs(p.x - x) < P.roomAtPost)) continue;
    const owner = clearSpot(seed, x, busy, scentSpots, P.ownerBack);
    if (owner === null) continue;
    const dog = new NpcDog(dogs.length, x, 'friendly', 'collie');
    dog.friend = LOST_PUPPY;
    dog.lost = true;
    dogs.push(dog);
    // (No pigeons on top of her: they've flown.)
    birds.splice(0, birds.length, ...birds.filter((b) => Math.abs(b.x - x) >= P.room));
    return owner;
  }
  return null;
}

/** One of the dogs along the way turns out to be a very shy one. */
function hideShyDog(seed: number, { dogs }: Street): void {
  const { chance, within, breed } = TUNING.shy;
  if (!new Rng(seed ^ 0x5417).chance(chance)) return;
  const D = TUNING.dogs;
  const half = D.tiedHalfBase + D.tiedHalfPerSize * D.breeds[breed];
  const i = dogs.findIndex(
    (d) =>
      d.temperament === 'friendly' &&
      !d.friend &&
      d.x >= within[0] &&
      d.x <= within[1] &&
      clearOfDoors(seed, d.x, half, 0) !== null,
  );
  const was = dogs[i];
  if (!was) return;
  dogs[i] = new NpcDog(was.id, was.x, 'friendly', breed);
  dogs[i].shy = true;
}

/**
 * Somebody's glove, some days, at the first post with room for them to be looking for it a
 * little way back (so you've met them by the time she finds it): where they are.
 */
function dropGlove(seed: number, street: Street, chance: number): number | null {
  if (!new Rng(seed ^ 0x61073).chance(chance)) return null;
  const { scentSpots, cats, dogs, birds } = street;
  const busy = [...cats, ...dogs, ...birds].map((o) => o.x);
  const [from, to] = F.gloveWithin;
  for (const spot of scentSpots) {
    if (!spot.fresh || spot.x < from || spot.x > to) continue;
    const x = clearSpot(seed, spot.x, busy, scentSpots);
    if (x === null) continue;
    spot.find = 'glove';
    return x;
  }
  return null;
}

/** Somebody's wallet, today: whose it is, and who's been asked. */
export interface Wallet {
  /** The building its owner's outside, and where they are (m). */
  readonly chunk: number;
  readonly x: number;
  readonly asked: Set<number>;
}

/**
 * A wallet at the first fresh post with some of these people further on: one of them's in the photo.
 */
export function dropWallet(
  seed: number,
  spots: readonly ScentSpot[],
  people: readonly { chunk: number; x: number }[],
): Wallet | null {
  const rng = new Rng(seed ^ 0x3a11e7);
  if (!rng.chance(F.walletChance)) return null;
  const [from, to] = F.walletWithin;
  const free = spots.filter((s) => s.fresh && s.x >= from && s.x <= to); // (what's there can wait)
  // (Somebody else to ask on the way, if there's such a post.)
  for (const least of [2, 1])
    for (const spot of free) {
      const wallet = walletFor(spot.x, people, rng, least);
      if (!wallet) continue;
      spot.find = 'wallet';
      return wallet;
    }
  return null;
}

export function walletFor(
  x: number,
  people: readonly { chunk: number; x: number }[],
  rng: Rng,
  least = 1,
): Wallet | null {
  const [near, far] = F.walletOwnerOn;
  const ahead = people.filter((p) => p.x - x >= near && p.x - x <= far);
  if (ahead.length < least) return null;
  // (Not the first one you come to, if there's anyone else: that's what the photo's for.)
  const { chunk, x: at } = rng.pick(ahead.length > 1 ? ahead.slice(1) : ahead);
  return { chunk, x: at, asked: new Set() };
}

/** Somewhere with room to stand, early on; or nowhere, today. */
function seatFan(seed: number, street: Street): number | null {
  const { scentSpots, cats, dogs, birds } = street;
  const busy = [...cats, ...dogs, ...birds].map((o) => o.x);
  const [from, to] = TUNING.past.fanWithin;
  const at = new Rng(seed ^ 0xfa9).range(from, to);
  for (let d = 0; d <= to - from; d += 0.5) {
    const x = clearOfDoors(seed, from + ((at - from + d) % (to - from)), 0.3);
    if (x === null || busy.some((b) => Math.abs(b - x) < F.gloveOwnerRoom)) continue;
    if (scentSpots.some((p) => Math.abs(p.x - x) < 0.6)) continue;
    return x;
  }
  return null;
}

/** Who's about today, each sitting at a spot of their own (from a stream of their own). */
function seatFriends(seed: number, street: Street, puppyLost: boolean): void {
  const { scentSpots, cats, dogs, birds } = street;
  const rng = new Rng(seed ^ 0x5b1ba);
  const ids = shuffled(rng, FRIEND_IDS).filter((id) => !(puppyLost && id === LOST_PUPPY));
  const roll = rng.next();
  const others = [...cats, ...dogs, ...birds].map((o) => o.x);
  const posts = scentSpots.map((p) => p.x);
  const friends: number[] = [];
  const D = TUNING.dogs;
  for (const id of ids.slice(0, F.friendsAbout.filter((p) => roll < p).length)) {
    const [from, to] = friends.length ? F.friendsWithin : F.firstFriendWithin;
    // How well each free spot does for room (1: all it needs); anywhere that does, or the best.
    const spots: { x: number; room: number }[] = [];
    for (let at = from; at <= to; at += 0.5) {
      const x = clearOfDoors(seed, at, D.tiedHalfBase + D.tiedHalfPerSize);
      if (x === null) continue;
      const room = (all: readonly number[], need: number) =>
        Math.min(1, ...all.map((o) => Math.abs(o - x) / need));
      spots.push({
        x,
        room: Math.min(
          room(others, F.friendRoom),
          room(friends, F.friendGap),
          room(posts, F.friendRoomAtPost),
        ),
      });
    }
    const best = Math.max(...spots.map((s) => s.room));
    const { x } = rng.pick(spots.filter((s) => s.room >= best));
    const dog = new NpcDog(dogs.length, x, 'friendly', 'collie');
    dog.friend = id;
    dogs.push(dog);
    friends.push(x);
  }
}

/** Room to stand, back the way they came and off screen from what's lost, or null. */
function clearSpot(
  seed: number,
  from: number,
  busy: readonly number[],
  posts: readonly ScentSpot[],
  [near, far]: readonly [number, number] = F.gloveOwnerBack,
): number | null {
  for (let d = near; d <= far; d += 0.5) {
    const x = clearOfDoors(seed, from - d, 0.3);
    if (x === null || x > from - near) continue;
    if (busy.some((b) => Math.abs(b - x) < F.gloveOwnerRoom)) continue;
    if (posts.some((p) => Math.abs(p.x - x) < 0.6)) continue;
    return x;
  }
  return null;
}

function shuffled<T>(rng: Rng, items: readonly T[]): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}
