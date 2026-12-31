import { describe, expect, it } from 'vitest';
import { type Player, PLAYERS, walkWith } from './bots';
import type { KittenStep } from './Kitten';
import { NO_PAST } from './past';
import { type Duration, TUNING } from './tuning';

/**
 * How hard a walk is, by who's playing (sim/bots.ts). Slow, so it's not part of `pnpm check`:
 * `pnpm balance` runs one of these for each of them, side by side.
 */
const {
  VITE_PLAYER: who = '',
  VITE_LENGTH: length = 'normal',
  VITE_SEED: first = '1',
  /** Trying out another TUNING.deadline.spare and perShop. */
  VITE_SPARE: spare = '',
  VITE_PER_SHOP: perShop = '',
  /** How far the missing kitten's story has got (sim/Kitten.ts). */
  VITE_KITTEN: kitten = 'poster',
} = import.meta.env as Record<string, string | undefined>;
const WALKS = 100;

describe.skipIf(!(who in PLAYERS))('balance', () => {
  it(`${who}, ${length}`, () => {
    const D = TUNING.deadline as { spare: number; perShop: number };
    if (spare) D.spare = Number(spare);
    if (perShop) D.perShop = Number(perShop);
    const past = { ...NO_PAST, kitten: { step: kitten as KittenStep, walks: 0 } };
    const p: Player = PLAYERS[who as keyof typeof PLAYERS];
    const walks = Array.from({ length: WALKS }, (_, i) =>
      walkWith(p, i + Number(first), length as Duration, past),
    );
    const mean: Record<string, number> = {};
    for (const { counts } of walks)
      for (const [k, n] of Object.entries(counts)) mean[k] = (mean[k] ?? 0) + n / WALKS;
    const won = walks.filter((w) => w.won).length;
    const happy = walks.filter((w) => w.sim.shiba.moodState === 'happy').length;
    const each = Object.entries(mean).map(([k, n]) => `${k} ${n.toFixed(1)}`);
    console.log(
      `${who} ${length}: won ${won} of ${WALKS}, happy at the end ${happy}\n  ${each.sort().join(', ')}`,
    );
    expect(walks.every((w) => w.won || w.sim.timeUp)).toBe(true);
  }, 600_000);
});
