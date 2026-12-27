import type { Ask } from '@/sim/asks';
import { doorAt, shopAt, shopClass } from '@/sim/street';
import { TUNING } from '@/sim/tuning';
import type { BehaviorId } from '@/sim/types';
import type { Deed, Special, WalkSim } from '@/sim/WalkSim';
import { itemAsked, itemPhrase } from './shopItems';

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
  /** Pressing the card walks this way (else, for `stay`, it's standing still). */
  go?: -1 | 1;
  /** No use just now (greyed). */
  off?: boolean;
}

/** Something to know about what's right here, when there's nothing to weigh up: one line, like any message. */
export interface Notice {
  title: string;
  /** Pressing it presses the button it talks about. */
  press?: boolean;
}

/** What the button says: just what it'll do. (Nothing to do here: "Enter", greyed.) */
export const DEED_WORDS: Readonly<Record<Deed, string>> = {
  enter: 'Enter',
  pay: 'Pay',
  fetch: 'Fetch',
  meet: 'Meet',
  help: 'Help',
  share: 'Share',
  pose: 'Pose',
  give: 'Give',
  buy: 'Buy',
  listen: 'Listen',
  ask: 'Ask',
};
/** "Press Fetch": how a notice names it (the HUD adds the key, if there's a keyboard). */
export const PRESS = /Press (\w+)/;

/** What each special thing is, and what Miwa does about it if you press the button. */
const SPECIALS: Record<Exclude<Special['kind'], 'gossip' | 'swap'>, readonly [string, string]> = {
  glove: ['Somebody lost a glove!', 'pick it up'],
  wallet: ['Somebody lost a wallet!', 'pick it up'],
  biscuits: ['A bag of dog biscuits!', 'fetch them'],
  ball: ['A ball!', 'pick it up'],
  stick: ['A very good stick!', 'pick it up'],
  butterfly: ['A butterfly!', 'make friends with it'],
  kittens: ['A box of kittens!', 'say hello'],
  puppy: ['A lost puppy!', 'look after her'],
  shy: ['A shy dog is hiding here!', 'say hello'],
  photo: ['A photographer!', 'pose for a picture'],
};

/** …and while she's about it. */
const DOING: Readonly<Record<Special['kind'], string>> = {
  glove: 'Miwa’s picking up the glove',
  wallet: 'Miwa’s picking up the wallet',
  biscuits: 'Miwa’s fetching the biscuits',
  ball: 'Miwa’s fetching the ball',
  stick: 'Miwa’s fetching the stick',
  butterfly: 'Miwa’s making friends with the butterfly',
  kittens: 'Miwa’s saying hello to the kittens',
  puppy: 'Miwa’s looking after the puppy',
  shy: 'Miwa’s sharing a treat with the shy dog',
  photo: 'Off to have your picture taken',
  swap: 'Off to see the gentleman',
  gossip: 'Off to hear the gossip',
};

const passed = (sim: WalkSim, x: number) => (x - sim.owner.x) * sim.owner.heading < 0;

/** What it is, and what to do about it: it has to work if you do just that. */
function sign(sim: WalkSim, it: Special): Notice {
  if (it.kind === 'gossip')
    return sim.deed?.id === 'listen'
      ? {
          title: 'The street gossip! Press Listen for her news, or scream to scare her off',
          press: true,
        }
      : { title: 'The street gossip! She’ll stop you for a chat. A scream scares her off' };
  if (it.kind === 'swap') return forThem(sim, it.ask!);
  const [what, does] = SPECIALS[it.kind];
  if (it.hiding) return { title: `${what} The scream scared them. Give them a moment` };
  const { deed } = sim;
  const its = deed?.it?.x === it.x;
  // (With a door right here, the button's for that: this is further on.)
  if (!its && !sim.inReach(it)) {
    const go = `${passed(sim, it.x) ? 'Go back' : 'Walk up'} to ${it.ask ? 'them' : 'it'}`;
    return { title: `${what} ${go} and Miwa will ${does}` };
  }
  if (!deed || !its) return { title: what };
  return { title: `${what} Press ${DEED_WORDS[deed.id]} and Miwa will ${does}`, press: true };
}

/** The gentleman who can't go in himself: what he has, or what you have for him. */
function forThem(sim: WalkSim, ask: Ask): Notice {
  const thing = itemPhrase(shopAt(sim.seed, ask.chunk).kind, sim.seed);
  if (ask.got && sim.deed?.id === 'give')
    return {
      title: `Press ${DEED_WORDS.give} to swap the ${thing} for ${yours(sim, ask)}`,
      press: true,
    };
  if (ask.got)
    return {
      title: `You have the ${thing}! Take it to the gentleman ${ask.x < sim.owner.x ? '◀' : '▶'}`,
    };
  if (!ask.told) return { title: `This gentleman has ${yours(sim, ask)}! Press Help`, press: true };
  const wants = itemAsked(shopAt(sim.seed, ask.chunk).kind, sim.seed);
  if (sim.deed?.id === 'buy') return { title: `Press Buy to get him ${wants}`, press: true };
  const way = doorAt(sim.seed, ask.chunk).x < sim.owner.x ? '◀' : '▶';
  return { title: `He’d like ${wants} from this shop. Go to the door ${way}` };
}
/** What's on your list, that he has. */
const yours = (sim: WalkSim, ask: Ask): string => {
  const what = sim.spare(ask)!;
  return what === 'books' ? 'your book' : `your ${itemPhrase(what, sim.seed)}`;
};

/** All there is to read just now, side by side: choices, or a notice. */
export function cardsFor(sim: WalkSim): readonly (Choice | Notice)[] | null {
  if (sim.seeing) return [{ title: DOING[sim.seeing.kind] }];
  if (sim.asking && !sim.chatting) return [{ title: 'Smile, Miwa! Hold still for the camera' }];
  if (sim.asking && sim.asking.heardAt !== null)
    return [{ title: 'It’s a long story… Walk off if you’ve heard enough' }];
  if (sim.takeBack && sim.deed?.id === 'give')
    return [{ title: `Press ${DEED_WORDS.give} to hand the glove back`, press: true }];
  if (sim.deed?.id === 'ask') return whose(sim);
  if (sim.deed?.id === 'buy' && !sim.shyNear) return [forThem(sim, sim.swapping!)];
  const it = sim.special;
  const notice = it && [sign(sim, it)];
  const helps = it?.kind === 'swap' && !it.ask!.got;
  // (On an errand, it's the errand that counts, but for what's right here.)
  if (notice && sim.takeBack && sim.inReach(it) && !helps) return notice;
  // (Whatever she's up to, she'd leave it for this: the button's for it, so are the words.)
  const weighed = helps || it?.kind === 'shy' || it?.kind === 'photo';
  if (notice && sim.shiba.misbehaving && sim.deed?.it && !weighed) return notice;
  const choices = choicesFor(sim);
  if (choices || notice) return choices ?? notice;
  if (sim.company?.kind === 'wallet' && !sim.visit)
    return [{ title: 'Whose wallet? Look at the photo ▶ and ask whoever’s in it' }];
  if (sim.owed) return [forThem(sim, sim.owed)];
  if (sim.errandDoor && sim.noGo !== sim.errandDoor.chunk) return [forThem(sim, sim.swapping!)];
  const door = sim.shiba.behavior === 'trot' && !sim.theft ? sim.doorNearby : null;
  return door && sim.barred.has(door.chunk)
    ? [{ title: 'Not welcome here today: try another shop' }]
    : null;
}

/** Things she loves: letting her finish is worth something. */
const JOYS: Partial<Record<BehaviorId, string>> = {
  sniff: 'she’s a bit happier',
  scent: 'she’s happier',
  greet: 'she’s happier',
  zoomies: 'she’s happier',
  snowDive: 'she’s happier',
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
export const littleThing = ({ shiba, visit, shyNear }: WalkSim): BehaviorId | null =>
  !visit && !shyNear && LITTLE.has(shiba.behavior) ? shiba.behavior : null;

/** …and what just passes, if you wait. */
const PASSES: Partial<Record<BehaviorId, string>> = {
  pullAhead: 'she settles',
  pullBack: 'she turns round',
  plant: 'she gets up',
  flop: 'she gets up',
};

/** A chance, in a word. */
export const odds = (p: number): string =>
  p >= 0.6 ? 'she’ll probably go in' : p >= 0.3 ? 'she may go in' : 'she probably still won’t';

export function choicesFor(sim: WalkSim): Choice[] | null {
  const { shiba, visit } = sim;
  if (visit) return visit.phase === 'balk' ? atDoor(sim) : null;
  if (sim.asking) return sim.chatting ? chat(sim) : null;
  if (sim.halted) return police(sim);
  if (sim.shyNear) return shy(sim);
  if (sim.theft) return unpaid(sim);
  const here = sim.special;
  if (here?.kind === 'photo' && sim.deed?.id === 'pose') return photo(sim);
  const { deed } = sim;
  if (deed?.id === 'help' && deed.it?.ask) return fetchIt(sim, deed.it.ask);
  if (sim.takeBack) return errand(sim, sim.takeBack);
  const door = sim.doorNearby;
  if (!shiba.misbehaving || shiba.sweet) {
    if (shiba.behavior === 'trot' && door && door.chunk === sim.refusedDoorChunk && !sim.deed)
      return atDoor(sim);
    const tempting = shiba.behavior === 'trot' ? temptationAhead(sim) : null;
    if (tempting) return ahead(sim, tempting);
    return null;
  }
  // Time, or strength and her goodwill: something she'd love is yours to give or not. Anything
  // else, it's time or a treat.
  const loves = JOYS[shiba.behavior] !== undefined || shiba.behavior === 'shopPull';
  if (loves) return [stay(sim), dragOn(sim)];
  return [stay(sim), treat(sim, `she behaves for ${minutes(sim, shiba.treatFocus)}`)];
}

/** No, not now: on you walk, and she comes, in the end. */
function dragOn({ owner, shiba }: WalkSim): Choice {
  const back = owner.walking && (shiba.x - owner.x) * owner.heading < 0;
  return {
    act: 'stay',
    go: owner.heading < 0 ? -1 : 1,
    title: back ? 'Keep walking' : 'Walk on',
    gain: 'no time lost',
    cost: 'tires you and upsets her',
  };
}

/** She's got somebody's glove, or somebody's puppy: back with it, or on. */
function errand(sim: WalkSim, { kind, x }: { kind: 'glove' | 'puppy'; x: number }): Choice[] {
  const away = x - sim.owner.x;
  const [back, on] = away < 0 ? ['◀', '▶'] : ['▶', '◀'];
  // (There, and back to where you were.)
  const cost = `takes ${minutes(sim, (2 * Math.abs(away)) / TUNING.owner.walkSpeed)} there and back`;
  const act = 'stay';
  const [there, off] = away < 0 ? ([-1, 1] as const) : ([1, -1] as const);
  return kind === 'puppy'
    ? [
        {
          act,
          go: there,
          title: `${back} Take the puppy home`,
          gain: 'you get a treat, Miwa trusts you more',
          cost,
        },
        {
          act,
          go: off,
          title: `${on} Walk on with the puppy`,
          gain: 'no time lost now',
          cost: 'she keeps stopping to play',
        },
      ]
    : [
        {
          act,
          go: there,
          title: `${back} Take the glove back`,
          gain: 'you get 2 treats, Miwa trusts you more',
          cost,
        },
        {
          act,
          go: off,
          title: `${on} Keep the glove`,
          gain: 'no time lost',
          cost: 'Miwa trusts you less',
        },
      ];
}

/** Somebody right here, and a wallet with a photo in it. */
function whose(sim: WalkSim): Choice[] {
  return [
    {
      act: 'enter',
      title: 'Ask if it’s their wallet',
      gain: 'if it is, you’ve made a friend',
      cost: `if it isn’t, takes ${TUNING.finds.walletWrong} min`,
    },
    {
      act: 'stay',
      go: onward(sim),
      title: 'Walk on',
      gain: 'no time lost',
      cost: 'if it was theirs, you’ve kept it',
    },
  ];
}

/** She's walked out with something nobody paid for. */
function unpaid(sim: WalkSim): Choice[] {
  const there = sim.deed?.id === 'pay';
  return [
    {
      act: there ? 'enter' : 'stay',
      go: there ? undefined : sim.theft!.x < sim.owner.x ? -1 : 1,
      title: 'Go back and pay',
      gain: 'the shops stay friendly',
      cost: 'takes 2 min',
    },
    {
      act: 'stay',
      go: onward(sim),
      title: 'Run for it',
      gain: 'no time lost',
      cost: 'shops are cross, police may stop you',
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
      title: 'Stand still and take the ticket',
      gain: 'the shops forgive her',
      cost: `takes ${minutes(sim, time)}`,
    },
    sim.treats > 0
      ? {
          act: 'treat',
          title: 'Give the officer a treat',
          gain: 'no ticket',
          cost: uses(sim),
        }
      : {
          act: 'stay',
          go: onward(sim),
          title: 'Run for it',
          gain: 'no ticket',
          cost: 'takes a lot of strength',
        },
  ];
}

/** What standing about with somebody costs, all told. */
const visitCost = (sim: WalkSim, a: { takes: number; minutes: number }): string =>
  `takes ${minutes(sim, a.takes + (a.minutes * sim.deadline) / sim.deadlineMinutes)}`;

/** A picture of Miwa? */
function photo(sim: WalkSim): Choice[] {
  const { treats } = TUNING.asks.photo;
  const full = sim.treats >= TUNING.shops.treatsMax;
  return [
    {
      act: 'enter',
      title: 'Pose for a photo',
      gain: full ? 'a lovely picture (your treat bag’s full)' : `you get ${treats} treats`,
      cost: visitCost(sim, TUNING.asks.photo),
    },
    { act: 'stay', go: onward(sim), title: 'Walk on', gain: 'no time lost', cost: 'no treats' },
  ];
}

/** He can't go in himself. You could: something from in there, for the thing on your list. */
function fetchIt(sim: WalkSim, ask: Ask): Choice[] {
  const { kind } = shopAt(sim.seed, ask.chunk);
  return [
    {
      act: 'enter',
      title: `Help him: he’d like ${itemAsked(kind, sim.seed)}`,
      gain: `you get ${yours(sim, ask)}`,
      cost: 'takes 2 min',
    },
    {
      act: 'stay',
      go: onward(sim),
      title: 'Walk on',
      gain: 'no time lost',
      cost: 'one more shop to find',
    },
  ];
}

const onward = (sim: WalkSim): -1 | 1 => (sim.owner.heading < 0 ? -1 : 1);

/** She's got you by the sleeve. */
function chat(sim: WalkSim): Choice[] {
  const act = 'stay';
  return [
    {
      act: 'enter',
      title: 'Listen to her',
      gain: 'she tells you where a shop is',
      cost: visitCost(sim, TUNING.asks.gossip),
    },
    sim.shiba.canScream
      ? {
          act: 'scream',
          title: 'Scream',
          gain: 'scares her off',
          cost: noScream(sim),
        }
      : {
          act,
          go: onward(sim),
          title: 'Pull away',
          gain: 'no time lost',
          cost: 'takes some strength',
        },
  ];
}

/** Somebody too shy to come out. */
function shy(sim: WalkSim): Choice[] {
  const last = sim.treats === 1;
  const gain = last ? 'it comes out! Miwa won’t forget it' : 'it comes out, Miwa trusts you more';
  return [
    { ...treat(sim, gain, 'Share a treat with the shy dog'), act: 'enter' },
    {
      act: 'stay',
      go: onward(sim),
      title: 'Walk on',
      gain: 'you keep your treats',
      cost: 'it stays hidden',
    },
  ];
}

const noScream = (sim: WalkSim): string =>
  `can’t scream again for ${minutes(sim, TUNING.scream.cooldown)}`;
const uses = ({ treats }: WalkSim): string =>
  treats === 1 ? 'uses your last treat' : `uses 1 of your ${treats} treats`;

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
  const cost = noScream(sim);
  const gain = what === 'Cat' ? 'scares it off' : 'scares them off';
  return [
    {
      act: 'stay',
      go: onward(sim),
      title: `${what} ahead: walk on`,
      gain: 'she may not care',
      cost: 'she may chase',
    },
    sim.shiba.canScream
      ? { act: 'scream', title: 'Scream', gain, cost }
      : treat(sim, `she watches you for ${minutes(sim, sim.shiba.treatFocus)}`),
  ];
}

function stay(sim: WalkSim): Choice {
  const { shiba } = sim;
  const { behavior } = shiba;
  const act = 'stay';
  if (behavior === 'chase')
    return shiba.phase === 'tell' || shiba.phaseTime < TUNING.owner.holdWindow
      ? { act, title: 'Stand still', gain: 'stops her dead', cost: 'takes some strength' }
      : {
          act,
          title: 'Stand still and wait',
          gain: 'she gives up',
          cost: `takes ${minutes(sim, shiba.waitLeft)}`,
        };
  if (behavior === 'takeCover')
    return {
      act,
      go: shiba.x < sim.owner.x ? -1 : 1,
      title: 'Walk up to her',
      gain: 'she shares your umbrella',
      cost: 'takes a few steps',
    };
  if (behavior === 'shopPull' && sim.allows('enter')) {
    const door = sim.doorNearby;
    const food = door && shopClass(door.kind) === 'food';
    return sim.wantsSeconds
      ? {
          act: 'enter',
          title: 'Back in for more',
          gain: 'then she walks nicely',
          cost: 'takes 2 min',
        }
      : {
          act: 'enter',
          title: 'Go in',
          gain: food ? 'she may get a snack' : 'she’s happier',
          cost: food ? 'takes 2 min, she may not want to leave' : 'takes 2 min',
        };
  }
  if (sim.staying)
    return {
      act,
      title: 'She won’t leave: wait',
      gain: 'she’ll get up',
      cost: `takes ${minutes(sim, shiba.waitLeft)}`,
    };
  // (Walking on with her hanging back: that's a choice too, and it's the dear one.)
  const back = (shiba.x - sim.owner.x) * sim.owner.heading < 0;
  if (sim.owner.walking && back && sim.leash.strain > 0.3)
    return {
      act,
      go: onward(sim),
      title: 'Drag her along',
      gain: 'she gives in, slowly',
      cost: 'tires you and upsets her',
    };
  const kittens = behavior === 'greet' && sim.cats.some((c) => c.kittens && c.x === shiba.lookX);
  const lost = behavior === 'greet' && sim.dogs.some((d) => d.lost && d.x === shiba.lookX);
  const joy = kittens
    ? 'kittens! she’s much happier'
    : lost
      ? 'the puppy comes with you'
      : JOYS[behavior];
  return {
    act,
    title: joy ? `Let her ${LETS[behavior]}` : 'Stand still and wait',
    gain: joy ?? PASSES[behavior] ?? 'she gives up',
    cost: `takes ${minutes(sim, shiba.waitLeft)}`,
  };
}

function treat(sim: WalkSim, gain: string, title = 'Give Miwa a treat'): Choice {
  const act = 'treat';
  if (sim.treats === 0)
    return { act, title, gain: 'you have none left', cost: 'pet shops have more', off: true };
  return { act, title, gain, cost: uses(sim) };
}

function atDoor(sim: WalkSim): Choice[] {
  return [
    {
      act: 'stay',
      go: onward(sim),
      title: 'She won’t go in: walk on',
      gain: 'no treat used',
      cost: 'you have to come back later',
    },
    treat(sim, odds(sim.treatPersuadeChance)),
  ];
}
