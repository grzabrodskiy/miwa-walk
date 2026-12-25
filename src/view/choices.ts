import { TUNING } from '@/sim/tuning';
import type { BehaviorId } from '@/sim/types';
import type { Special, WalkSim } from '@/sim/WalkSim';

/**
 * What you can do about her right now, side by side, with what each gets you and what it
 * costs: every choice should be a choice. Read straight off the sim, so it's always true.
 */
export interface Choice {
  /** Which control it is (its colour): `stay` is doing nothing, or walking. */
  act: 'stay' | 'treat' | 'enter' | 'scream' | 'pet';
  title: string;
  /** What you get. */
  gain: string;
  /** What it costs you. */
  cost: string;
  /** No use just now (greyed). */
  off?: boolean;
}

/** Something to know about what's right here, when there's nothing to weigh up. */
export interface Notice {
  title: string;
  line: string;
}

/** What each special thing is, and what Miwa does if you stop for it. */
const SPECIALS: Record<Special['kind'], readonly [string, string]> = {
  glove: ['Somebody’s lost glove', 'Miwa picks it up'],
  biscuits: ['A bag of dog biscuits!', 'Miwa finds them'],
  ball: ['A ball!', 'Miwa picks it up'],
  butterfly: ['A butterfly', 'Miwa takes a look'],
  kittens: ['A box of kittens!', 'Miwa says hello'],
  puppy: ['A lost puppy!', 'Miwa goes to her'],
  shy: ['Somebody shy…', 'Miwa waits with them'],
};

/** The very next thing to do about it, from where you are: it has to work if you do just that. */
function whatToDo(sim: WalkSim, it: Special): string {
  if (it.hiding) return 'Scared of the scream! Give them a moment';
  if (sim.inReach(it)) return `Stand still: ${SPECIALS[it.kind][1]}`;
  const passed = (it.x - sim.owner.x) * sim.owner.heading < 0;
  return passed ? 'Go back to it' : 'Walk up to it';
}

/** All there is to read just now, side by side: choices, or a notice. */
export function cardsFor(sim: WalkSim): readonly (Choice | Notice)[] | null {
  const it = sim.special;
  const notice = it && [{ title: SPECIALS[it.kind][0], line: whatToDo(sim, it) }];
  // (On an errand, it's the errand that counts, but for what's right here.)
  if (notice && sim.takeBack && sim.inReach(it)) return notice;
  const choices = choicesFor(sim);
  if (choices || notice) return choices ?? notice;
  const door = sim.shiba.behavior === 'trot' && !sim.theft ? sim.doorNearby : null;
  return door && sim.barred.has(door.chunk)
    ? [{ title: 'Not welcome here today', line: 'Try another shop' }]
    : null;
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
/** …and what you'd be letting her do. */
const LETS: Partial<Record<BehaviorId, string>> = {
  sniff: 'sniff',
  scent: 'sniff',
  greet: 'say hello',
  zoomies: 'play',
  snowDive: 'play',
  paw: 'say hello',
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
  if (sim.shyOne) return shy(sim);
  if (sim.theft) return unpaid();
  if (sim.takeBack) return errand(sim, sim.takeBack);
  const door = sim.doorNearby;
  if (!shiba.misbehaving || shiba.sweet) {
    if (shiba.behavior === 'trot' && door && door.chunk === sim.refusedDoorChunk)
      return atDoor(sim);
    const tempting = shiba.behavior === 'trot' ? temptationAhead(sim) : null;
    if (tempting) return ahead(sim, tempting);
    // (Standing about with her: a stroke, if it's been a while.)
    if (sim.canPet && sim.petCounts && !door && !sim.special && sim.owner.standTime > STAND_S)
      return [pet(sim)];
    return null;
  }
  return [stay(sim), treat(sim, `works for ${minutes(sim, shiba.treatFocus)}`)];
}

/** She's got somebody's glove, or somebody's puppy: back with it, or on. */
function errand(sim: WalkSim, { kind, x }: { kind: 'glove' | 'puppy'; x: number }): Choice[] {
  const away = x - sim.owner.x;
  const [back, on] = away < 0 ? ['◀', '▶'] : ['▶', '◀'];
  // (There, and back to where you were.)
  const cost = `${minutes(sim, (2 * Math.abs(away)) / TUNING.owner.walkSpeed)} there and back`;
  const act = 'stay';
  return kind === 'puppy'
    ? [
        { act, title: `${back} Take Kinako home`, gain: 'Miwa trusts you far more', cost },
        {
          act,
          title: `${on} Walk on: she comes too`,
          gain: 'much happier',
          cost: 'her child waits',
        },
      ]
    : [
        { act, title: `${back} Give the glove back`, gain: 'she trusts you more, 2 treats', cost },
        { act, title: `${on} Walk on: Miwa keeps it`, gain: 'much happier', cost: 'no thank-you' },
      ];
}

/** She's walked out with something nobody paid for. */
function unpaid(): Choice[] {
  return [
    { act: 'enter', title: 'Go back in and pay', gain: 'she trusts you more', cost: '2 min' },
    { act: 'stay', title: 'Run for it', gain: 'Miwa’s thrilled', cost: 'no shop treats today' },
  ];
}

/** Sat with somebody too shy to come out. */
function shy(sim: WalkSim): Choice[] {
  const last = sim.treats === 1;
  return [
    treat(sim, last ? 'out it comes! She won’t forget it' : 'out it comes! Trusts you more'),
    { act: 'stay', title: 'Walk on', gain: 'keep your treats', cost: 'it stays hidden' },
  ];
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
      ...(shiba.canScream
        ? {
            gain: what === 'Cat' ? 'scares it off' : 'scares them off',
            cost: `no breath for ${minutes(sim, TUNING.scream.cooldown)}`,
          }
        : { gain: 'out of breath', cost: `${minutes(sim, shiba.screamCooldown)} yet`, off: true }),
    },
    treat(sim, `eyes on you ${minutes(sim, shiba.treatFocus)}`),
  ];
}

function pet(sim: WalkSim): Choice {
  return {
    act: 'pet',
    title: 'Pet her',
    gain: sim.shiba.moodState === 'grumpy' ? 'may cheer her up' : 'happier, trusts you more',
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
      : {
          act,
          title: 'Stand still and wait',
          gain: 'she gives up',
          cost: minutes(sim, shiba.waitLeft),
        };
  if (behavior === 'takeCover')
    return { act, title: 'Walk up to her', gain: 'umbrella: off you both go', cost: 'a few steps' };
  if (behavior === 'shopPull' && sim.allows('enter'))
    return { act: 'enter', title: 'Go in', gain: 'happier', cost: '2 min' };
  // (Walking on with her hanging back: that's a choice too, and it's the dear one.)
  const back = (shiba.x - sim.owner.x) * sim.owner.heading < 0;
  if (sim.owner.walking && back && sim.leash.strain > 0.3)
    return { act, title: 'Drag her', gain: 'she gives in, slowly', cost: 'strength, her mood' };
  const kittens = behavior === 'greet' && sim.cats.some((c) => c.kittens && c.x === shiba.lookX);
  const lost = behavior === 'greet' && sim.dogs.some((d) => d.lost && d.x === shiba.lookX);
  const joy = kittens ? 'kittens! much happier' : lost ? 'she’ll come with you' : JOYS[behavior];
  return {
    act,
    title: joy ? `Stand still: let her ${LETS[behavior]}` : 'Stand still and wait',
    gain: joy ?? PASSES[behavior] ?? 'she gives up',
    cost: minutes(sim, shiba.waitLeft),
  };
}

function treat({ treats }: WalkSim, gain: string): Choice {
  const act = 'treat';
  if (treats === 0) return { act, title: 'Treat', gain: 'none left', cost: 'pet shops', off: true };
  return { act, title: 'Treat', gain, cost: treats === 1 ? 'your last' : `1 of your ${treats}` };
}

function atDoor(sim: WalkSim): Choice[] {
  return [
    {
      act: 'stay',
      title: 'She won’t go in: walk on',
      gain: 'try here again later',
      cost: 'coming back',
    },
    treat(sim, odds(sim.treatPersuadeChance)),
  ];
}
