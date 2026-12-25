import { TUNING } from '@/sim/tuning';
import type { BehaviorId } from '@/sim/types';
import type { WalkSim } from '@/sim/WalkSim';

/**
 * What you can do about her right now, side by side, with what each gets you and what it
 * costs: every choice should be a choice. Read straight off the sim, so it's always true.
 */
export interface Choice {
  /** Which control it is (its colour): `stay` is doing nothing, or walking. */
  act: 'stay' | 'call' | 'treat' | 'enter';
  title: string;
  /** What you get. */
  gain: string;
  /** What it costs you. */
  cost: string;
  /** No use just now (greyed). */
  off?: boolean;
}

/** Things she loves: letting her finish is worth something. */
const JOYS: Partial<Record<BehaviorId, string>> = {
  sniff: 'a bit happier',
  scent: 'happier',
  greet: 'happier',
  zoomies: 'happier',
  snowDive: 'happier',
  paw: 'she trusts you more',
};
/** …and what just passes, if you wait. */
const PASSES: Partial<Record<BehaviorId, string>> = {
  pullAhead: 'she settles',
  pullBack: 'she turns round',
  plant: 'she gets up',
  flop: 'she gets up',
};

/** A chance, in a word. */
export const odds = (p: number): string =>
  p >= 0.6 ? 'likely works' : p >= 0.3 ? 'may work' : 'rarely works';

export function choicesFor(sim: WalkSim): Choice[] | null {
  const { shiba, visit } = sim;
  if (visit) return visit.phase === 'balk' ? atDoor(sim) : null;
  const door = sim.doorNearby;
  if (!shiba.callable) {
    if (shiba.behavior === 'trot' && door && door.chunk === sim.refusedDoorChunk)
      return atDoor(sim);
    return null;
  }
  return [stay(sim), call(sim), treat(sim, 'works')];
}

const minutes = (sim: WalkSim, seconds: number): string =>
  `${Math.max(1, Math.round((seconds * sim.deadlineMinutes) / sim.deadline))} min`;

function stay(sim: WalkSim): Choice {
  const { shiba } = sim;
  const { behavior } = shiba;
  const act = 'stay';
  if (behavior === 'chase')
    return shiba.phase === 'tell' || shiba.phaseTime < TUNING.owner.holdWindow
      ? { act, title: 'Stand still', gain: 'stops her dead', cost: 'some strength' }
      : { act, title: 'Wait', gain: 'she gives up', cost: minutes(sim, shiba.waitLeft) };
  if (behavior === 'takeCover')
    return { act, title: 'Go to her', gain: 'umbrella: off you both go', cost: 'a few steps' };
  if (behavior === 'shopPull' && sim.allows('enter'))
    return { act: 'enter', title: 'Go in', gain: 'happier', cost: '2 min' };
  const joy = JOYS[behavior];
  return {
    act,
    title: joy ? 'Let her' : 'Wait',
    gain: joy ?? PASSES[behavior] ?? 'she gives up',
    cost: minutes(sim, shiba.waitLeft),
  };
}

function call({ shiba }: WalkSim): Choice {
  const nagging = shiba.heed < TUNING.voice.nagBelow;
  return {
    act: 'call',
    title: 'Call',
    gain: odds(shiba.callChance),
    cost: nagging ? 'annoys her' : 'tires her ears',
  };
}

function treat({ treats }: WalkSim, gain: string): Choice {
  const act = 'treat';
  if (treats === 0) return { act, title: 'Treat', gain: 'none left', cost: 'pet shops', off: true };
  return { act, title: 'Treat', gain, cost: treats === 1 ? 'your last' : `1 of your ${treats}` };
}

function atDoor(sim: WalkSim): Choice[] {
  return [
    { act: 'stay', title: 'Walk on', gain: 'try here again later', cost: 'coming back' },
    treat(sim, odds(sim.treatPersuadeChance)),
  ];
}
