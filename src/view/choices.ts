import { shopClass } from '@/sim/street';
import { TUNING } from '@/sim/tuning';
import type { BehaviorId } from '@/sim/types';
import type { Special, WalkSim } from '@/sim/WalkSim';

/**
 * What you can do about her right now, side by side, with what each gets you and what it
 * costs: every choice should be a choice. Read straight off the sim, so it's always true.
 */
export interface Choice {
  /** Which control it is (its colour): `stay` is doing nothing, or walking. */
  act: 'stay' | 'treat' | 'enter' | 'scream';
  title: string;
  /** What you get. */
  gain: string;
  /** What it costs you. */
  cost: string;
  /** No use just now (greyed). */
  off?: boolean;
}

/** Something to know about what's right here, when there's nothing to weigh up: one line, like any message. */
export interface Notice {
  title: string;
}

/** What each special thing is, and what Miwa does if you stop for it. */
const SPECIALS: Record<Special['kind'], readonly [string, string]> = {
  glove: ['A lost glove!', 'Miwa will pick it up'],
  biscuits: ['A bag of dog biscuits!', 'Miwa will find them'],
  ball: ['A ball!', 'Miwa will pick it up'],
  butterfly: ['A butterfly!', 'Miwa will take a look'],
  kittens: ['A box of kittens!', 'Miwa will say hello'],
  puppy: ['A lost puppy!', 'Miwa will go to her'],
  shy: ['Somebody shy…', 'Miwa will wait with them'],
  photo: ['A photographer!', 'have Miwa’s picture taken'],
  swap: ['A neighbour with something on your list!', 'swap'],
  gossip: ['The street gossip! She’ll stop you for a chat.', 'chat'],
};

/** The very next thing to do about it, from where you are: it has to work if you do just that. */
function whatToDo(sim: WalkSim, it: Special): string {
  if (it.hiding) return 'Scared of the scream! Give them a moment';
  if (it.kind === 'gossip') return 'A scream puts her off';
  if (sim.inReach(it)) return `Stand still and ${SPECIALS[it.kind][1]}`;
  const passed = (it.x - sim.owner.x) * sim.owner.heading < 0;
  const whom = it.ask ? 'them' : 'it';
  return passed ? `Go back to ${whom}` : `Walk up to ${whom}`;
}

/** All there is to read just now, side by side: choices, or a notice. */
export function cardsFor(sim: WalkSim): readonly (Choice | Notice)[] | null {
  if (sim.asking && !sim.chatting) return [{ title: 'Smile, Miwa! Hold still for the camera' }];
  const it = sim.special;
  const notice = it && [{ title: `${SPECIALS[it.kind][0]} ${whatToDo(sim, it)}` }];
  // (On an errand, it's the errand that counts, but for what's right here.)
  if (notice && sim.takeBack && sim.inReach(it)) return notice;
  const choices = choicesFor(sim);
  if (choices || notice) return choices ?? notice;
  const door = sim.shiba.behavior === 'trot' && !sim.theft ? sim.doorNearby : null;
  return door && sim.barred.has(door.chunk)
    ? [{ title: 'Not welcome here today: try another shop' }]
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
/** Little things that happen all the time: once you know what to do about them, no need to say so again. */
const LITTLE: ReadonlySet<BehaviorId> = new Set<BehaviorId>([
  ...(['sniff', 'scent', 'greet', 'zoomies', 'snowDive', 'paw', 'pullAhead', 'pullBack'] as const),
]);
export const littleThing = ({ shiba, visit, shyOne }: WalkSim): BehaviorId | null =>
  !visit && !shyOne && LITTLE.has(shiba.behavior) ? shiba.behavior : null;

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
  if (sim.asking) return sim.chatting ? chat(sim) : null;
  if (sim.halted) return police(sim);
  if (sim.shyOne) return shy(sim);
  if (sim.theft) return unpaid();
  const here = sim.special;
  if (here && sim.inReach(here)) {
    if (here.kind === 'photo') return photo(sim);
    if (here.kind === 'swap') return swap(sim);
  }
  if (sim.takeBack) return errand(sim, sim.takeBack);
  const door = sim.doorNearby;
  if (!shiba.misbehaving || shiba.sweet) {
    if (shiba.behavior === 'trot' && door && door.chunk === sim.refusedDoorChunk)
      return atDoor(sim);
    const tempting = shiba.behavior === 'trot' ? temptationAhead(sim) : null;
    if (tempting) return ahead(sim, tempting);
    return null;
  }
  // Time, or strength and her goodwill: something she'd love is yours to give or not. Anything
  // else, it's time or a treat.
  const loves = JOYS[shiba.behavior] !== undefined || shiba.behavior === 'shopPull';
  if (loves) return [stay(sim), dragOn(sim)];
  return [stay(sim), treat(sim, `works for ${minutes(sim, shiba.treatFocus)}`)];
}

/** No, not now: on you walk, and she comes, in the end. */
function dragOn({ owner, shiba }: WalkSim): Choice {
  const back = owner.walking && (shiba.x - owner.x) * owner.heading < 0;
  return {
    act: 'stay',
    title: back ? 'Keep walking' : 'Walk on',
    gain: 'no waiting about',
    cost: 'strength, her mood',
  };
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
        { act, title: `${back} Take her home`, gain: 'a treat, her trust', cost },
        {
          act,
          title: `${on} She comes too`,
          gain: 'no going back',
          cost: 'stops you to play',
        },
      ]
    : [
        { act, title: `${back} Take it back`, gain: '2 treats, her trust', cost },
        { act, title: `${on} Keep it`, gain: 'no going back', cost: 'she trusts you less' },
      ];
}

/** She's walked out with something nobody paid for. */
function unpaid(): Choice[] {
  return [
    { act: 'enter', title: 'Go back and pay', gain: 'shops stay friendly', cost: '2 min' },
    {
      act: 'stay',
      title: 'Run for it',
      gain: 'no time lost',
      cost: 'shops cross, Shiba police',
    },
  ];
}

/** Stopped by the Shiba police. */
function police(sim: WalkSim): Choice[] {
  const P = TUNING.police;
  const time = P.write + (P.minutes * sim.deadline) / sim.deadlineMinutes;
  return [
    {
      act: 'stay',
      title: 'Stand still: a ticket',
      gain: 'the shops forgive her',
      cost: minutes(sim, time),
    },
    sim.treats > 0
      ? {
          act: 'treat',
          title: 'A treat for the officer',
          gain: 'no ticket',
          cost: `1 of your ${sim.treats}`,
        }
      : { act: 'stay', title: 'Run for it', gain: 'no ticket', cost: 'a lot of strength' },
  ];
}

/** What standing about with somebody costs, all told. */
const visitCost = (sim: WalkSim, a: { takes: number; minutes: number }): string =>
  minutes(sim, a.takes + (a.minutes * sim.deadline) / sim.deadlineMinutes);

/** A picture of Miwa? */
function photo(sim: WalkSim): Choice[] {
  const { treats } = TUNING.asks.photo;
  const full = sim.treats >= TUNING.shops.treatsMax;
  return [
    {
      act: 'stay',
      title: 'Stand still for a photo',
      gain: full ? 'your bag’s full of treats' : `${treats} treats for Miwa`,
      cost: visitCost(sim, TUNING.asks.photo),
    },
    { act: 'stay', title: 'Walk on', gain: 'no time lost', cost: 'no treats' },
  ];
}

/** Something on the list, for some of your treats. */
function swap(sim: WalkSim): Choice[] {
  const { treats: price } = TUNING.asks.swap;
  const short = sim.treats < price;
  return [
    {
      act: 'treat',
      title: `Swap it for ${price} treats`,
      gain: short ? 'not enough treats' : 'one less thing to find',
      cost: short ? `you have ${sim.treats || 'none'}` : `${price} of your ${sim.treats}`,
      off: short,
    },
    { act: 'stay', title: 'Walk on', gain: 'keep your treats', cost: 'a shop to find' },
  ];
}

/** She's got you by the sleeve. */
function chat(sim: WalkSim): Choice[] {
  const act = 'stay';
  return [
    {
      act,
      title: 'Stand still and listen',
      gain: 'she tells you where a shop is',
      cost: visitCost(sim, TUNING.asks.gossip),
    },
    sim.shiba.canScream
      ? {
          act: 'scream',
          title: 'Scream',
          gain: 'off she goes',
          cost: `no breath for ${minutes(sim, TUNING.scream.cooldown)}`,
        }
      : { act, title: 'Walk off', gain: 'no time lost', cost: 'some strength' },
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

/** Get in before she sees it (a scream, or a treat if she's out of breath), or chance it. */
function ahead(sim: WalkSim, what: string): Choice[] {
  const cost = `no breath for ${minutes(sim, TUNING.scream.cooldown)}`;
  const gain = what === 'Cat' ? 'scares it off' : 'scares them off';
  return [
    { act: 'stay', title: `${what} ahead: walk on`, gain: 'may not care', cost: 'may bolt' },
    sim.shiba.canScream
      ? { act: 'scream', title: 'Scream', gain, cost }
      : treat(sim, `eyes on you ${minutes(sim, sim.shiba.treatFocus)}`),
  ];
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
  if (behavior === 'shopPull' && sim.allows('enter')) {
    const door = sim.doorNearby;
    const food = door && shopClass(door.kind) === 'food';
    return sim.wantsSeconds
      ? { act: 'enter', title: 'Back in for more', gain: 'then she walks nicely', cost: '2 min' }
      : {
          act: 'enter',
          title: 'Go in',
          gain: food ? 'she may be fed' : 'happier',
          cost: food ? '2 min, she may not leave' : '2 min',
        };
  }
  if (sim.staying)
    return {
      act,
      title: 'She won’t leave: wait',
      gain: 'she’ll get up',
      cost: minutes(sim, shiba.waitLeft),
    };
  // (Walking on with her hanging back: that's a choice too, and it's the dear one.)
  const back = (shiba.x - sim.owner.x) * sim.owner.heading < 0;
  if (sim.owner.walking && back && sim.leash.strain > 0.3)
    return { act, title: 'Drag her', gain: 'she gives in, slowly', cost: 'strength, her mood' };
  const kittens = behavior === 'greet' && sim.cats.some((c) => c.kittens && c.x === shiba.lookX);
  const lost = behavior === 'greet' && sim.dogs.some((d) => d.lost && d.x === shiba.lookX);
  const joy = kittens ? 'kittens! much happier' : lost ? 'she’ll come with you' : JOYS[behavior];
  return {
    act,
    title: joy ? `Let her ${LETS[behavior]}` : 'Stand still and wait',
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
