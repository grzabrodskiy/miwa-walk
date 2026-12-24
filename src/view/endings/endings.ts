import type { MoodState } from '@/sim/types';
import type { WalkDiary } from '../walkDiary';

/** What a walk can come to, by what you chose along the way: a page of the album. */
export const ENDING_IDS = [
  'treasure',
  'thanks',
  'bandits',
  'honest',
  'escort',
  'sleepover',
  'lasttreat',
  'party',
  'dawdle',
] as const;
export type EndingId = (typeof ENDING_IDS)[number];

export interface Ending {
  /** The stamp on the end card, and the line under its picture in the album. */
  title: string;
  /** On its empty slot in the album: how to get it. */
  hint: string;
}

export const ENDINGS: Record<EndingId, Ending> = {
  treasure: { title: 'Finders keepers', hint: 'Let her keep a lost glove' },
  thanks: { title: 'A warm thank-you', hint: 'Take a lost glove back' },
  bandits: { title: 'Partners in crime', hint: 'Don’t pay. Run!' },
  honest: { title: 'Paid in full', hint: 'Go back and pay for what she took' },
  escort: { title: 'Safe and sound', hint: 'Walk a lost puppy home' },
  sleepover: { title: 'Sleepover', hint: 'Let a lost puppy come along' },
  lasttreat: { title: 'The last treat', hint: 'Give a shy dog your very last one' },
  party: { title: 'Full house', hint: 'Bring two shiba friends together' },
  dawdle: { title: 'Worth being late', hint: 'Run out of time, but make her smile' },
};

/** The endings this walk has earned, the one that says most about it first. */
export function endingsOf(
  d: Pick<WalkDiary, 'theft' | 'gloveBack' | 'gloveKept' | 'puppy' | 'shared' | 'game' | 'smiles'>,
  walk: { won: boolean; mood: MoodState },
): EndingId[] {
  const earned: EndingId[] = [];
  if (d.theft?.how === 'away') earned.push('bandits');
  if (d.theft?.how === 'paid') earned.push('honest');
  if (d.shared === 'last') earned.push('lasttreat');
  if (d.puppy === 'home') earned.push('escort');
  if (d.puppy === 'along') earned.push('sleepover');
  if (d.gloveBack) earned.push('thanks');
  if (d.gloveKept) earned.push('treasure');
  if (!walk.won && d.smiles > 0 && walk.mood !== 'grumpy') earned.push('dawdle');
  if (d.game) earned.push('party');
  return earned;
}

/**
 * One picture a walk: one that's new to the album if there is one, else any of them (the
 * seed picks, so walks alike don't all end alike). Null: an ordinary day.
 */
export function pickEnding(
  earned: readonly EndingId[],
  has: (id: EndingId) => boolean,
  seed: number,
): EndingId | null {
  return earned.find((id) => !has(id)) ?? earned[seed % earned.length] ?? null;
}
