import { hash2, Rng } from '@/core/Rng';

/**
 * Strange sightings: something odd in the scenery, if you happen to be looking. Nobody ever
 * mentions them: no words, no arrow, no sound, nothing in the diary. That's the whole idea. (They
 * may notice you, though: a scream, or somebody standing very still.)
 */
export const SIGHTINGS = [
  /** Something very big, with spines down its back, behind the skyline. */
  'giant',
  /** Up from behind a roof; and then gone, very fast. */
  'saucer',
  /** Tall, shaggy, strolling past the gap between two houses. */
  'shaggy',
  /** Big dark eyes, round the corner of a house. */
  'visitor',
  /** The end of a tentacle, down a drain. */
  'drain',
  /** Folded wings on a roof at dusk. */
  'wings',
  /** Bare footprints in the snow. Very large ones. */
  'prints',
] as const;
export type SightingId = (typeof SIGHTINGS)[number];

export interface Sighting {
  id: SightingId;
  /** The house it's by, or just past. */
  chunk: number;
}

/** The first is this many houses from home, then so many apart. */
const FIRST = [2, 3] as const;
const APART = [4, 6] as const;

/** Today's, by house: never the same one twice, and not the same ones every walk. */
export function planSightings(
  seed: number,
  houses: number,
  { evening, snowy }: { evening: boolean; snowy: boolean },
): Sighting[] {
  const rng = new Rng(hash2(seed, 0x0dd));
  const could = SIGHTINGS.filter(
    (id) => (id !== 'wings' || evening) && (id !== 'prints' || snowy) && (id !== 'drain' || !snowy),
  );
  const out: Sighting[] = [];
  for (let at = rng.int(...FIRST); at < houses && could.length; at += rng.int(...APART))
    out.push({ id: could.splice(rng.int(0, could.length - 1), 1)[0]!, chunk: at });
  return out;
}
