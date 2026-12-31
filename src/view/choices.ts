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
};
/** …and what's under ▲. */
export const DOOR_WORDS: Readonly<Record<DoorDeed, string>> = {
  enter: 'Go in',
  pay: 'Pay',
  buy: 'Buy',
};

/** What each of her friends does for you, for as long as they're along. */
export const FRIEND_POWERS: Readonly<Record<FriendId, { short: string; long: string }>> = {
  kuro: {
    short: 'keeps cats away',
    long: 'Kuro’s with you! He sees off cats, pigeons and yappers',
  },
  goma: { short: 'finds your shops', long: 'Goma’s with you! Her nose knows where to shop next' },
  mochi: { short: 'keeps Miwa calm', long: 'Mochi’s with you! Miwa’s on her best behavior' },
  kinako: {
    short: 'cheers you both up',
    long: 'Kinako’s with you! Everybody’s happier and stronger',
  },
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
      return whose();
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
    cost: `${TUNING.finds.walletWrong} min if it isn’t`,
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
      cost: '2 min',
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
    { act: 'act', title: `Help him: he’d like ${wants}`, gain: yours(sim, ask), cost: '2 min' },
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

/** Somebody too shy to come out. */
const shy = (sim: WalkSim): Choice[] => [
  sim.treats > 0
    ? { act: 'act', title: 'Share a treat', gain: 'it comes out, and trust', cost: uses(sim) }
    : { act: 'act', title: 'Share a treat', gain: 'it comes out', cost: 'you have none left' },
];

const uses = ({ treats }: WalkSim): string =>
  treats === 1 ? 'your last treat' : `1 of your ${treats} treats`;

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

/** Digging in, or off her own way: patience or a treat. */
const STRIKES: ReadonlySet<BehaviorId> = new Set<BehaviorId>([
  ...(['plant', 'flop', 'pullBack', 'pullAhead'] as const),
]);
const JOYS: ReadonlySet<BehaviorId> = new Set<BehaviorId>([
  ...(['sniff', 'scent', 'zoomies', 'snowDive'] as const),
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

/** How this works: whatever's going on now that they haven't been told about yet. */
export function lessonFor(
  sim: WalkSim,
  key: Naming,
  knows: (id: string) => boolean,
): Lesson | null {
  const { shiba, deed } = sim;
  const all: [string, boolean, string][] = [
    ['balk', balking(sim), `She won’t go in. ${key('treat')} may change her mind`],
  ];
  if (!sim.visit && !sim.asking && !sim.halted && !sim.theft && !sim.seeing) {
    const { behavior } = shiba;
    const hi = deed?.id === 'hi' && !deed.off ? deed.it : undefined;
    all.push(
      ['chase', behavior === 'chase', 'Let go and stand still: she can’t bolt'],
      ['rain', behavior === 'takeCover', 'She hates rain! Walk up to her with your umbrella'],
      ['pull', behavior === 'shopPull', `She’d love to go in here! ${key('enter')}`],
      ['strike', STRIKES.has(behavior), `Wait for her, or give her a treat: ${key('treat')}`],
      ['joy', JOYS.has(behavior), 'Stop and let her enjoy it, or keep walking'],
      [
        'cat',
        temptationAhead(sim) === 'Cat',
        `She’ll chase that cat! ${key('scream')} to scare it, or ${key('act')} to say hi`,
      ],
      ['friend', !!hi?.friend, `Miwa’s friend! ${key('act')} and they’ll walk with you`],
      ['hi', !!hi?.gift, `${key('act')} to say hi: everybody has something for you`],
      ['door', sim.doorDeed !== null, `${key('enter')} to look for what’s on your list`],
      ['pet', sim.canPet && shiba.praiseDue, `She’s being so good! ${key('pet')} to pet her`],
    );
  }
  const it = all.find(([id, now]) => now && !knows(id));
  return it ? { id: it[0], title: it[2] } : null;
}
