import { hash2, Rng } from '@/core/Rng';
import { clearOfDoors } from './street';
import { TUNING } from './tuning';

const K = TUNING.kitten;

/**
 * The missing kitten: a story over several walks, a step on each. A poster on a lamp post; tiny
 * paw prints, that Miwa's nose finds; somebody who's seen it; there it is, behind a planter; and
 * home in your basket, to the girl who put the posters up. After that it lives on the street.
 */
export const KITTEN_STEPS = ['poster', 'prints', 'witness', 'hiding', 'basket', 'home'] as const;
export type KittenStep = (typeof KITTEN_STEPS)[number];
/** How far they've got, and how many walks ago it came home (that's how big it is). */
export interface KittenPast {
  step: KittenStep;
  walks: number;
}

/** Among the cats: this one. */
export const KITTEN_ID = 900;
/** How grown up it is by now (0..1). */
export const grownBy = (walks: number): number => Math.min(1, walks / K.growsUp);

/** What there is of it today. */
export interface Hunt {
  readonly step: Exclude<KittenStep, 'home'>;
  /** Where the poster is, or the prints (m). */
  readonly clue: number | null;
  /** Whoever's seen it: the building they're outside. An old friend knows just where it is. */
  readonly witness: number | null;
  readonly known: boolean;
  /** The planter it's behind (m), if you could find it today. */
  readonly planter: number | null;
  /** The girl who's looking for it, if you could bring it home today. */
  readonly owner: { x: number; happy: boolean } | null;
  /** The clue's been read, or they've told you. */
  told: boolean;
  /** Frightened off: not again today. */
  gone: boolean;
  /** In your basket. */
  carried: boolean;
  /** Down it hops, in a moment (s), to here (m). */
  hopsDown: number;
  landsAt: number;
}

interface Street {
  cats: readonly { x: number }[];
  dogs: readonly { x: number }[];
  birds: readonly { x: number }[];
  posts: readonly { x: number; kind: 'lamp' | 'hydrant'; fresh: boolean; find: unknown }[];
  /** Everybody standing about, whatever for. */
  people: readonly { x: number }[];
  /** …and who could have seen it (the building they're outside). */
  strangers: readonly { chunk: number; x: number }[];
  /** Miwa's met whoever's outside this building before. */
  knows: (chunk: number) => boolean;
}

/** What there is of the kitten on this walk; null if there's no room for it (or it's home). */
export function huntOn(seed: number, step: KittenStep, street: Street): Hunt | null {
  const rng = new Rng(hash2(seed, 0x3a3e));
  const at = (range: readonly [number, number], also: readonly number[] = []) =>
    clearSpot(seed, street, range, rng, also);
  const hunt: Hunt = {
    step: 'poster',
    clue: null,
    witness: null,
    known: false,
    planter: null,
    owner: null,
    told: false,
    gone: false,
    carried: false,
    hopsDown: 0,
    landsAt: 0,
  };
  /** A planter from `from` on, and the girl further along. */
  const hide = (from: number) => {
    const planter = at([from, from + K.within]);
    if (planter === null) return null;
    const x = at([planter + K.ownerOn[0], planter + K.ownerOn[1]], [planter]);
    return x === null ? null : { planter, owner: { x, happy: false } };
  };
  switch (step) {
    case 'poster': {
      const [from, to] = K.posterWithin;
      const lamps = street.posts.filter((p) => p.kind === 'lamp' && p.x >= from && p.x <= to);
      // (One with nothing else going on.)
      const lamp = lamps.find((p) => !p.fresh) ?? lamps.find((p) => !p.find);
      return lamp ? { ...hunt, clue: lamp.x } : null;
    }
    case 'prints': {
      const clue = at(K.printsWithin);
      return clue === null ? null : { ...hunt, step, clue };
    }
    case 'witness': {
      const [from, to] = K.witnessWithin;
      const about = street.strangers.filter((p) => p.x >= from && p.x <= to);
      const friend = about.find((p) => street.knows(p.chunk));
      const who = friend ?? about[0];
      if (!who) return null;
      const there = friend ? hide(who.x + K.afterWitness) : null;
      return { ...hunt, step, witness: who.chunk, known: there !== null, ...there };
    }
    case 'hiding': {
      const there = hide(K.hidesFrom);
      return there && { ...hunt, step, ...there };
    }
    case 'basket': {
      const x = at(K.homeWithin);
      return x === null ? null : { ...hunt, step, carried: true, owner: { x, happy: false } };
    }
    case 'home':
      return null;
  }
}

/** Where it's sitting today, now it lives here. */
export const seatKitten = (seed: number, street: Omit<Street, 'strangers' | 'knows'>) =>
  clearSpot(seed, street, K.sitsWithin, new Rng(hash2(seed, 0x3a3f)));

/** Somewhere along here with room all round, out of everybody's way in: or the best there is. */
function clearSpot(
  seed: number,
  { cats, dogs, birds, posts, people }: Omit<Street, 'strangers' | 'knows'>,
  [from, to]: readonly [number, number],
  rng: Rng,
  also: readonly number[] = [],
): number | null {
  const R = K.room;
  const start = rng.range(0, to - from);
  let best: { x: number; room: number } | null = null;
  for (let d = 0; d < to - from; d += 0.5) {
    const x = clearOfDoors(seed, from + ((start + d) % (to - from)), K.half);
    if (x === null) continue;
    const free = (all: readonly { x: number }[], need: number) =>
      Math.min(1, ...all.map((o) => Math.abs(o.x - x) / need));
    const room = Math.min(
      ...[cats, dogs, birds].map((all) => free(all, R.animals)),
      free(people, R.people),
      free(posts, R.posts),
      ...also.map((o) => Math.abs(o - x) / R.animals),
    );
    if (room >= 1) return x;
    if (!best || room > best.room) best = { x, room };
  }
  return best && best.room >= R.least ? best.x : null;
}
