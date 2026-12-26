import { Rng } from '@/core/Rng';
import { clearOfDoors } from './street';
import { TUNING } from './tuning';

/**
 * Miwa's secret wish: one thing she'd love today, and it's never on the list. She can't say
 * so, only show it, plainer each time (`level` 1..3). Each is granted with something you can
 * already do: stroke her, have her scream, stand about with her, or go back for a stick.
 */
export const WISH_IDS = ['stroke', 'howl', 'sit', 'stick'] as const;
export type WishId = (typeof WISH_IDS)[number];

/** What you might try, on the off chance. */
export type Guess = 'treat' | 'scream' | 'pet' | 'praise';
/** The one that's right (the other two wishes take a little patience instead). */
export const RIGHT: Readonly<Partial<Record<WishId, Guess>>> = { stroke: 'pet', howl: 'scream' };

/** A very good stick, lying on the pavement. */
export interface Stick {
  readonly x: number;
  /** She's seen it (and has thought of little else). */
  seen: boolean;
  taken: boolean;
}

export interface Wish {
  readonly id: WishId;
  /** How plainly she's shown it so far (0: not yet). */
  level: 0 | 1 | 2 | 3;
  granted: boolean;
  /** When she next shows it, and when she last did (sim seconds). */
  nextAt: number;
  hintedAt: number;
  /** Granted at this time (she's still busy screaming). */
  dueAt: number;
  /** How long you've sat and watched the street together (s). */
  sat: number;
  /** What you've tried that wasn't it. */
  readonly tried: Set<Guess>;
  /** The stick she's thinking of. */
  stick: Stick | null;
  /** You've told her she can have it. */
  asked: boolean;
  /** Showing it now: at the stick, looking back at it, or (null) one of the others. */
  showing: { at: 'stick' | 'back' | null; still: number } | null;
}

export const newWish = (id: WishId, nextAt: number): Wish => ({
  id,
  level: 0,
  granted: false,
  nextAt,
  hintedAt: -Infinity,
  dueAt: Infinity,
  sat: 0,
  tried: new Set(),
  stick: null,
  asked: false,
  showing: null,
});

/** What she wants today (`not`: that was last time). */
export function rollWish(seed: number, not?: WishId): Wish {
  const rng = new Rng(seed ^ 0x3154);
  const id = rng.pick(WISH_IDS.filter((w) => w !== not));
  return newWish(id, rng.range(...TUNING.wish.firstAt));
}

/** Sticks along the way, clear of the doors and of everything else there is to look at. */
export function dropSticks(seed: number, busy: readonly number[], length: number): Stick[] {
  const W = TUNING.wish;
  const rng = new Rng(seed ^ 0x571c);
  const sticks: Stick[] = [];
  for (let at = rng.range(...W.stickFirst); at < length - 8; at += rng.range(...W.stickEvery)) {
    for (let d = 0; d < W.stickShift; d += 0.5) {
      const x = clearOfDoors(seed, at + d, W.stickHalf);
      if (x === null || busy.some((b) => Math.abs(b - x) < W.stickRoom)) continue;
      sticks.push({ x, seen: false, taken: false });
      break;
    }
  }
  return sticks;
}
