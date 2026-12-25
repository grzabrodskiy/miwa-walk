import { TUNING } from '@/sim/tuning';
import type { BehaviorId } from '@/sim/types';
import type { WalkSim } from '@/sim/WalkSim';

/**
 * What you can do about her right now, side by side, with what each gets you and what it
 * costs: every choice should be a choice. Read straight off the sim, so it's always true.
 */
export interface Choice {
  /** Which control it is (its colour): `stay` is doing nothing, or walking. */
  act: 'stay' | 'call' | 'treat' | 'enter' | 'scream' | 'pet';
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
    const tempting = shiba.behavior === 'trot' ? temptationAhead(sim) : null;
    if (tempting) return ahead(sim, tempting);
    // (Standing about with her: a stroke, if it's been a while.)
    if (sim.canPet && sim.petCounts && !door && sim.owner.standTime > STAND_S) return [pet(sim)];
    return null;
  }
  return [stay(sim), call(sim), treat(sim, `works for ${minutes(sim, shiba.treatFocus)}`)];
}

/** Standing this long (s) before a stroke is suggested. */
const STAND_S = 0.8;
/** From sitting down in front of you to your hand coming away, besides the stroke (s). */
const PET_FUSS_S = 1;

const minutes = (sim: WalkSim, seconds: number): string => {
  const m = (seconds * sim.deadlineMinutes) / sim.deadline;
  return m < 0.75 ? '½ min' : `${Math.round(m)} min`;
};

/** Something she might chase, and she hasn't seen it (you may only just have, yourself). */
export function temptationAhead({ shiba, cats, birds }: WalkSim): 'Cat' | 'Pigeons' | null {
  if (shiba.focused || shiba.screaming) return null;
  const near = (it: { x: number; warned: boolean; noticed: boolean }) => {
    const d = (it.x - shiba.x) * shiba.heading;
    return it.warned && !it.noticed && d > 0 && d < TUNING.sight.from;
  };
  if (cats.some((c) => c.state === 'sitting' && !c.kittens && near(c))) return 'Cat';
  if (birds.some((b) => b.state === 'pecking' && near(b))) return 'Pigeons';
  return null;
}

/** Get in before she sees it, or chance it. */
function ahead(sim: WalkSim, what: string): Choice[] {
  const { shiba } = sim;
  return [
    { act: 'stay', title: `${what} ahead: walk on`, gain: 'may not care', cost: 'may bolt' },
    {
      act: 'scream',
      title: 'Scream',
      gain: what === 'Cat' ? 'scares it off' : 'scares them off',
      cost: 'tires her ears',
      off: !shiba.canScream,
    },
    treat(sim, `eyes on you ${minutes(sim, shiba.treatFocus)}`),
  ];
}

function pet(sim: WalkSim): Choice {
  return {
    act: 'pet',
    title: 'Pet her',
    gain: sim.shiba.moodState === 'grumpy' ? 'may cheer her up' : 'happier, hears you better',
    cost: minutes(sim, TUNING.pet.forS + PET_FUSS_S),
  };
}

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
  // (Walking on with her hanging back: that's a choice too, and it's the dear one.)
  const back = (shiba.x - sim.owner.x) * sim.owner.heading < 0;
  if (sim.owner.walking && back && sim.leash.strain > 0.3)
    return { act, title: 'Drag her', gain: 'she gives in, slowly', cost: 'strength, her mood' };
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
