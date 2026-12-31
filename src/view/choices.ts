import type { Ask } from '@/sim/asks';
import type { FriendId } from '@/sim/Friend';
import { doorAt, shopAt } from '@/sim/street';
import { TUNING } from '@/sim/tuning';
import type { BehaviorId } from '@/sim/types';
import type { Deed, DoorDeed, Verb, WalkSim } from '@/sim/WalkSim';
import { itemAsked, itemPhrase } from './shopItems';

/**
 * The few things you have to make up your mind about: what each way gets you, and what it costs, a
 * couple of words each, read straight off the sim. (What Miwa gets up to all day isn't one of them:
 * the control that answers it lights up. See `answerTo`.)
 */
export interface Choice {
  /** Which control it is: `stay` is doing nothing, or walking. */
  act: 'stay' | Exclude<Verb, 'walk' | 'pet'>;
  title: string;
  /** What you get. */
  gain: string;
  /** What it costs you. */
  cost: string;
  /** Pressing the card walks this way (else, for `stay`, it's standing still). */
  go?: -1 | 1;
}

/** One line to read. */
export interface Notice {
  title: string;
}

/** How something works, said the first time it comes up (view/lessons.ts). */
export interface Lesson extends Notice {
  id: string;
  /** Said once it's gone on this long (s): most people have worked it out by then. */
  after: number;
}

/** What the action button says: just what it'll do. */
export const DEED_WORDS: Readonly<Record<Deed, string>> = {
  hi: 'Say hi',
  fetch: 'Fetch',
  meet: 'Meet',
  help: 'Help',
  share: 'Share',
  pose: 'Pose',
  give: 'Give',
  listen: 'Listen',
  ask: 'Ask',
  look: 'Look',
  sniff: 'Sniff',
  wait: 'Wait',
};
/** …and what's under ▲. */
export const DOOR_WORDS: Readonly<Record<DoorDeed, string>> = {
  enter: 'Go in',
  pay: 'Pay',
  buy: 'Buy',
};

/** What each of her friends does for you, for as long as they're along. */
export const FRIEND_POWERS: Readonly<Record<FriendId, string>> = {
  kuro: 'keeps cats away',
  goma: 'finds your shops',
  mochi: 'keeps Miwa calm',
  kinako: 'cheers you both up',
};

/** All there is to read just now, side by side: what there is to decide, or what he's after. */
export function cardsFor(sim: WalkSim): readonly (Choice | Notice)[] | null {
  const choices = choicesFor(sim);
  if (choices) return choices;
  const ask = sim.swapping;
  if (!ask || ask.got || sim.visit || sim.noGo === ask.chunk) return null;
  const wants = itemAsked(shopAt(sim.seed, ask.chunk).kind, sim.seed);
  const door = sim.doorDeed?.id === 'buy';
  const way = door ? '▲' : doorAt(sim.seed, ask.chunk).x < sim.owner.x ? '◀' : '▶';
  return [{ title: `Get him ${wants} from this shop ${way}` }];
}

export function choicesFor(sim: WalkSim): Choice[] | null {
  if (sim.visit) return null;
  if (sim.asking) return sim.chatting && sim.asking.heardAt === null ? chat(sim) : null;
  if (sim.halted) return police(sim);
  if (sim.theft) return unpaid(sim);
  if (sim.seeing) return null;
  switch (sim.deed?.id) {
    case 'share':
      return shy(sim);
    case 'pose':
      return photo(sim);
    case 'ask':
      return sim.deed.it?.kind === 'witness' ? null : whose();
    case 'wait':
      return coax(sim);
    case 'help':
      return sim.deed.it?.ask ? fetchIt(sim, sim.deed.it.ask) : null;
  }
  return sim.takeBack && sim.deed?.id !== 'give' ? errand(sim, sim.takeBack) : null;
}

/** She's got somebody's glove, or somebody's puppy: back with it, or on. */
function errand(sim: WalkSim, { kind, x }: { kind: 'glove' | 'puppy'; x: number }): Choice[] {
  const away = x - sim.owner.x;
  const [back, on] = away < 0 ? ['◀', '▶'] : ['▶', '◀'];
  const [there, off] = away < 0 ? ([-1, 1] as const) : ([1, -1] as const);
  // (There, and back to where you were.)
  const cost = minutes(sim, (2 * Math.abs(away)) / TUNING.owner.walkSpeed);
  const act = 'stay';
  return kind === 'puppy'
    ? [
        { act, go: there, title: `${back} Take her home`, gain: 'a treat, and trust', cost },
        { act, go: off, title: `${on} Walk on`, gain: 'a playmate', cost: 'stops to play' },
      ]
    : [
        { act, go: there, title: `${back} Take it back`, gain: '2 treats, and trust', cost },
        { act, go: off, title: `${on} Keep it`, gain: 'no time lost', cost: 'Miwa’s trust' },
      ];
}

/** Somebody right here, and a wallet with a photo in it. */
const whose = (): Choice[] => [
  {
    act: 'act',
    title: 'Is it their wallet?',
    gain: 'a friend for life',
    cost: 'some time if it isn’t',
  },
];

/** She's walked out with something nobody's paid for. */
function unpaid(sim: WalkSim): Choice[] {
  const there = sim.doorDeed?.id === 'pay';
  const back = sim.theft!.x < sim.owner.x;
  return [
    {
      act: there ? 'enter' : 'stay',
      go: there ? undefined : back ? -1 : 1,
      title: there ? '▲ Pay for it' : `${back ? '◀' : '▶'} Go back and pay`,
      gain: 'shops stay friendly',
      cost: 'a little time',
    },
    {
      act: 'stay',
      go: onward(sim),
      title: 'Run for it',
      gain: 'no time lost',
      cost: 'police, cross shops',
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
      gain: 'shops forgive her',
      cost: minutes(sim, time),
    },
    sim.treats > 0
      ? { act: 'treat', title: 'Offer a treat', gain: 'no ticket', cost: uses(sim) }
      : {
          act: 'stay',
          go: onward(sim),
          title: 'Run for it',
          gain: 'no ticket',
          cost: 'a lot of strength',
        },
  ];
}

/** What standing about with somebody costs, all told. */
const visitCost = (sim: WalkSim, a: { takes: number; minutes: number }): string =>
  minutes(sim, a.takes + (a.minutes * sim.deadline) / sim.deadlineMinutes);

/** A picture of Miwa? */
function photo(sim: WalkSim): Choice[] {
  const room = TUNING.shops.treatsMax - sim.treats;
  const treats = Math.min(TUNING.asks.photo.treats, room);
  const gain = treats > 0 ? `${treats} treat${treats > 1 ? 's' : ''}` : 'a lovely picture';
  return [{ act: 'act', title: 'Pose for a photo', gain, cost: visitCost(sim, TUNING.asks.photo) }];
}

/** He can't go in himself. You could: something from in there, for the thing on your list. */
function fetchIt(sim: WalkSim, ask: Ask): Choice[] {
  const wants = itemAsked(shopAt(sim.seed, ask.chunk).kind, sim.seed);
  return [
    {
      act: 'act',
      title: `Help him: he’d like ${wants}`,
      gain: yours(sim, ask),
      cost: 'a little time',
    },
  ];
}
/** What's on your list, that he has. */
const yours = (sim: WalkSim, ask: Ask): string => {
  const what = sim.spare(ask)!;
  return what === 'books' ? 'your book' : `your ${itemPhrase(what, sim.seed)}`;
};

const onward = (sim: WalkSim): -1 | 1 => (sim.owner.heading < 0 ? -1 : 1);

/** She's got you by the sleeve. */
function chat(sim: WalkSim): Choice[] {
  return [
    {
      act: 'act',
      title: 'Listen',
      gain: 'where to shop next',
      cost: visitCost(sim, TUNING.asks.gossip),
    },
    sim.shiba.canScream
      ? { act: 'scream', title: 'Scream', gain: 'scares her off', cost: 'Miwa’s breath' }
      : {
          act: 'stay',
          go: onward(sim),
          title: 'Pull away',
          gain: 'no time lost',
          cost: 'strength',
        },
  ];
}

/** Something small and frightened, behind the planter. */
const coax = (sim: WalkSim): Choice[] => [
  { act: 'act', title: 'Wait quietly', gain: 'she comes out', cost: 'a little time' },
  ...(sim.treats > 0
    ? [
        {
          act: 'treat' as const,
          title: 'Offer a treat',
          gain: 'she comes at once',
          cost: uses(sim),
        },
      ]
    : []),
];

/** Somebody too shy to come out. */
const shy = (sim: WalkSim): Choice[] => [
  sim.treats > 0
    ? { act: 'act', title: 'Share a treat', gain: 'it comes out, and trust', cost: uses(sim) }
    : { act: 'act', title: 'Share a treat', gain: 'it comes out', cost: 'you have none left' },
];

const uses = ({ treats }: WalkSim): string =>
  treats === 1 ? 'your last treat' : `1 of your ${treats} treats`;

/** How long that takes, as people say it. */
const minutes = (sim: WalkSim, seconds: number): string => {
  const m = (seconds * sim.deadlineMinutes) / sim.deadline;
  return m < 1 ? 'a moment' : m < 2.5 ? 'a little time' : m < 5 ? 'some time' : 'a lot of time';
};

/** Something she might chase, and she hasn't seen it (you may only just have, yourself). */
export function temptationAhead({ shiba, cats, birds }: WalkSim): 'Cat' | 'Pigeons' | null {
  if (shiba.focused || shiba.screaming) return null;
  const near = (it: { x: number; warned: boolean; noticed: boolean }) => {
    const d = (it.x - shiba.x) * shiba.heading;
    return it.warned && !it.noticed && d > 0 && d < TUNING.sight.from;
  };
  if (cats.some((c) => c.state === 'sitting' && !c.kittens && !c.traits.friendly && near(c)))
    return 'Cat';
  if (birds.some((b) => b.state === 'pecking' && near(b))) return 'Pigeons';
  return null;
}

/** Digging in, or off her own way: patience or a treat. */
const STRIKES: ReadonlySet<BehaviorId> = new Set<BehaviorId>([
  ...(['plant', 'flop', 'pullBack', 'pullAhead'] as const),
]);

/** At a door she won't go in at. */
const balking = (sim: WalkSim): boolean =>
  sim.visit
    ? sim.visit.phase === 'balk'
    : sim.noGo !== null && sim.noGo === sim.refusedDoorChunk && !sim.shiba.misbehaving;

/** The control that would help just now: it glows, so nobody has to be told. */
export function answerTo(sim: WalkSim): Exclude<Verb, 'walk'> | null {
  const { shiba } = sim;
  if (balking(sim)) return sim.allows('treat') ? 'treat' : null;
  if (sim.visit || sim.asking || sim.halted || sim.seeing) return null;
  if (shiba.behavior === 'shopPull' || sim.doorDeed?.id === 'pay' || sim.doorDeed?.id === 'buy')
    return sim.allows('enter') ? 'enter' : null;
  if (STRIKES.has(shiba.behavior)) return sim.allows('treat') ? 'treat' : null;
  if (temptationAhead(sim) && sim.allows('scream')) return 'scream';
  if (sim.canPet && shiba.praiseDue && !shiba.praisedOut) return 'pet';
  return null;
}

/** How to name a control on this device. */
export type Naming = (verb: Exclude<Verb, 'walk'>) => string;

/**
 * How this works, for the few things nobody could guess: whatever's going on now that they haven't been
 * told about yet. (The rest is shown: marks over things, and the control that would help glows.)
 */
export function lessonFor(
  sim: WalkSim,
  key: Naming,
  knows: (id: string) => boolean,
): Lesson | null {
  const { shiba, deed } = sim;
  const { behavior } = shiba;
  const free = !sim.visit && !sim.asking && !sim.halted && !sim.theft && !sim.seeing;
  const hi = free && deed?.id === 'hi' && !deed.off && !!deed.it?.gift;
  const treat = key('treat');
  const all: readonly [string, boolean, number, string][] = [
    ['balk', balking(sim), 1.5, `She won’t go in. ${treat} may change her mind`],
    ['chase', free && behavior === 'chase', 0, 'Let go and stand still!'],
    [
      'rain',
      free && behavior === 'takeCover',
      3,
      'She hates rain! Walk up to her: you’ve an umbrella',
    ],
    ['strike', free && STRIKES.has(behavior), 3, `Wait for her, or ${treat}`],
    ['hi', hi, 0.8, `${key('act')} to say hi`],
  ];
  const it = all.find(([id, now]) => now && !knows(id));
  return it ? { id: it[0], after: it[2], title: it[3] } : null;
}
