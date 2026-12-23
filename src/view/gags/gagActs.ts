import type { GagId } from '@/sim/gags';
import type { ShibaScript } from '../ShibaView';

/**
 * Miwa's part in each gag (sim/gags.ts), inside the shop: pure functions of the seconds
 * since they went in, played while the owner's at the shelf. She gets into it at the foot
 * of the shelves, it's on her (or in her mouth) from ON_AT, and the owner looks down and
 * catches her at it from about CAUGHT_AT.
 */
export const ACT = { from: 2.1, on: 2.7, caught: 4, until: 5.6 } as const;

/** How it shows on her, and how it ends once they're back on the street. */
export type GagStyle =
  /** In her mouth, and eaten in a few bites (or slurped up). */
  | 'eaten'
  /** In her mouth, and handed over to go in the owner's basket. */
  | 'handed'
  /** On her nose, and licked (or sneezed) off. */
  | 'nose'
  /** Worn till the next shop. */
  | 'worn'
  /** Something she does. */
  | 'act';
export const GAG_STYLE: Record<GagId, GagStyle> = {
  baguette: 'eaten',
  prawn: 'eaten',
  noodle: 'eaten',
  carrot: 'eaten',
  cheese: 'eaten',
  pencil: 'handed',
  duck: 'handed',
  plush: 'handed',
  foam: 'nose',
  frosting: 'nose',
  pistachio: 'nose',
  pollen: 'nose',
  mud: 'nose',
  daisy: 'worn',
  glasses: 'worn',
  note: 'worn',
  nap: 'act',
  howl: 'act',
  prints: 'act',
};

/** Her howls, inside: [from, to] (s). */
export const HOWLS = [
  [2.9, 3.75],
  [4.2, 5.2],
] as const;
/** Nose to the glass: when each print is left, and which way she's leaning. */
export const PRESSES = [
  { at: 2.75, look: -0.62 },
  { at: 3.35, look: 0.62 },
  { at: 3.95, look: 0 },
] as const;

/** Turned to her owner, and a little to the window, so everyone can see. */
const SHOWN = 0.4;

export interface GagPose {
  script: ShibaScript;
  /** Body yaw while she's at it, in the window convention (undefined: as usual). */
  yaw?: number;
}

/** Her pose at `t` s into the inside phase, or null when it's business as usual. */
export function gagPose(id: GagId, t: number): GagPose | null {
  if (t < ACT.from || t >= ACT.until) return null;
  const caught = t >= ACT.caught;
  // Caught! …She looks at her owner, then anywhere else (out of the window, at us).
  const innocent = t > 4.75 && t < 5.35;
  if (id === 'nap') {
    if (t < 2.6) return { script: { sit: 1, head: 0.05, ears: 0 }, yaw: SHOWN };
    if (t > 5.2) return { script: { sit: 1, head: -0.1, ears: 0.6 }, yaw: SHOWN };
    // Nodding off: the head sinks, and comes up a little with each breath.
    const down = Math.min(1, (t - 2.6) / 0.7);
    return {
      script: { sit: 1, head: 0.42 * down + 0.06 * Math.sin(t * 2.6), ears: -0.35, sleep: true },
      yaw: SHOWN,
    };
  }
  if (id === 'howl') {
    const howling = HOWLS.some(([a, b]) => t >= a && t < b);
    return {
      script: howling
        ? { sit: 1, head: -0.85, ears: -0.5, jaw: 0.75, wag: 0.4 }
        : { sit: 1, head: -0.2, ears: 0.5, look: caught ? -0.2 : 0, wag: 0.8 },
      yaw: SHOWN,
    };
  }
  if (id === 'prints') {
    // Round to face the street, nose to the window: who's out there?
    if (t > 4.7)
      return { script: { head: -0.3, ears: 0.5, look: 0.5, wag: 0.8 }, yaw: Math.PI / 2 };
    const press = PRESSES.find((p) => t < p.at + 0.3) ?? PRESSES[PRESSES.length - 1]!;
    return {
      script: { head: 0.05, ears: 0.55, look: press.look, snuffle: true, wag: 0.6 },
      yaw: Math.PI / 2,
    };
  }
  // Mud takes some digging; everything else is one good rummage.
  const rummage = id === 'mud' ? 3.7 : ACT.on + 0.15;
  if (t < rummage) return { script: { head: 0.62, ears: 0.3, wag: 0.8, snuffle: true } };
  return {
    script: {
      sit: 1,
      head: innocent ? -0.1 : caught ? -0.4 : -0.2,
      ears: innocent ? -0.2 : 0.55,
      look: innocent ? 0.85 : caught ? -0.25 : 0,
      wag: innocent ? 0 : 1,
    },
    yaw: SHOWN,
  };
}
