import type { AskHow, AskKind } from '@/sim/asks';
import type { FriendId } from '@/sim/Friend';
import type { OwnerId } from '@/scenes/voices';
import type { FindKind } from '@/sim/Finds';
import type { GagId } from '@/sim/gags';
import type { Breed } from '@/sim/NpcDog';
import type { ShopKind } from '@/sim/street';
import type { ShopTurn, SimEvent } from '@/sim/types';
import type { WalkSim } from '@/sim/WalkSim';
import type { WishId } from '@/sim/Wish';
import { SHOP_ITEMS } from './shopItems';

/**
 * What happened on a walk, kept from the sim's events (presentation side: the sim
 * keeps no history) for the end card: tallies, the highlights, and Miwa's mood over
 * the walk.
 */
export class WalkDiary {
  /** Miwa's mood (0..1) every SAMPLE_S of walk time, and whether it was raining. */
  readonly mood: number[] = [];
  readonly rain: boolean[] = [];
  distance = 0;
  chases = 0;
  /** Chases she was stopped dead in. */
  held = 0;
  catsIgnored = 0;
  birdsFlushed = 0;
  /** Friendly dogs she met (by breed), and the ones she actually sniffed hello. */
  dogsMet: Breed[] = [];
  greeted = 0;
  yappy: Breed[] = [];
  barks = 0;
  praise = 0;
  treats = 0;
  sniffs = 0;
  posts = 0;
  plants = 0;
  flops = 0;
  screams = 0;
  /** Dogs who joined in when she did. */
  choir = 0;
  showers = 0;
  umbrella = 0;
  readonly snowy: boolean;
  /** Times the snow went to her head, and how many of them she was let finish. */
  snowPlay = 0;
  snowDone = 0;
  dives = 0;
  soaked = 0;
  outOfBreath = 0;
  shopVisits = 0;
  /** Where somebody slipped her a titbit. */
  fedAt: ShopKind[] = [];
  /** The Shiba police: how that went. */
  police: 'ticket' | 'bribed' | 'ran' | null = null;
  /** People with something for you: what came of each. */
  asks: { kind: AskKind; how: AskHow }[] = [];
  /** What else came of the visits. */
  turns: { turn: ShopTurn; at: ShopKind }[] = [];
  /** What she got up to in the shops. */
  gags: GagId[] = [];
  soldOut: ShopKind[] = [];
  refused = 0;
  smiles = 0;
  /** Surprises she was allowed to turn up; and the glove got home. */
  finds: FindKind[] = [];
  /** The shiba friends who came along. */
  friends: FriendId[] = [];
  /** The last two of them to have a game together. */
  game: readonly [FriendId, FriendId] | null = null;
  /** People she's given her paw to. */
  paws = 0;
  /** Times she let you stroke her, and times she ducked. */
  strokes = 0;
  ducked = 0;
  /** What she was secretly wishing for (once she'd shown it), and whether you worked it out. */
  wish: { id: WishId; granted: boolean } | null = null;
  /** The lost puppy: home, or along for the day. And a treat for a shy dog. */
  puppy: 'home' | 'along' | null = null;
  shared: 'one' | 'last' | null = null;
  /** The missing kitten: how much further you got with that. */
  kitten: Exclude<Extract<SimEvent, { type: 'kitten' }>['what'], 'treat'> | null = null;
  gloveBack = false;
  gloveKept = false;
  walletBack = false;
  walletKept = false;
  /** Remembered from an earlier walk: the shop they settled up with; a biscuit from a friend. */
  settled: ShopKind | null = null;
  metAgain: Extract<SimEvent, { type: 'metAgain' }> | null = null;
  /** Something she walked out of a shop with, and how that ended (null: it hasn't). */
  theft: { what: GagId; how: 'paid' | 'away' | null } | null = null;
  private lastX: number;
  private sampleT = 0;

  constructor(sim: WalkSim) {
    this.lastX = sim.owner.x;
    this.snowy = sim.snowy;
  }

  /** Once per sim step. */
  tick(sim: WalkSim, dt: number): void {
    if (sim.won || sim.timeUp) return;
    this.distance += Math.abs(sim.owner.x - this.lastX);
    this.lastX = sim.owner.x;
    this.sampleT -= dt;
    if (this.sampleT <= 0) {
      this.sampleT += SAMPLE_S;
      this.mood.push(sim.shiba.mood);
      this.rain.push(sim.weather.raining);
    }
  }

  record(e: SimEvent, sim: WalkSim): void {
    switch (e.type) {
      case 'behaviorStart':
        if (e.behavior === 'chase') this.chases++;
        else if (e.behavior === 'sniff') this.sniffs++;
        else if (e.behavior === 'scent') this.posts++;
        else if (e.behavior === 'plant') this.plants++;
        else if (e.behavior === 'flop') this.flops++;
        else if (e.behavior === 'zoomies') this.snowPlay += Number(sim.snowy);
        else if (e.behavior === 'snowDive') {
          this.snowPlay++;
          this.dives++;
        }
        break;
      case 'behaviorEnd':
        if (e.reason !== 'finished' || !sim.snowy) break;
        if (e.behavior === 'zoomies' || e.behavior === 'snowDive') this.snowDone++;
        break;
      case 'heldFirm':
        this.held++;
        break;
      case 'catSpotted':
        if (e.ignored) this.catsIgnored++;
        break;
      case 'birdsFlew':
        this.birdsFlushed++;
        break;
      case 'dogSpotted': {
        const dog = sim.dogs.find((d) => d.id === e.id);
        const breed = dog?.breed;
        if (breed && !dog.friend)
          (e.temperament === 'yappy' ? this.yappy : this.dogsMet).push(breed);
        break;
      }
      case 'greetSniff':
        this.greeted++;
        break;
      case 'dogBark':
        this.barks++;
        break;
      case 'praise':
        this.praise++;
        break;
      case 'treat':
        this.treats++;
        break;
      case 'scream':
        this.screams++;
        break;
      case 'dogHeard':
        if (e.how === 'join' || e.how === 'howl') this.choir++;
        break;
      case 'rainStart':
        this.showers++;
        break;
      case 'umbrellaShare':
        this.umbrella++;
        break;
      case 'shakeOff':
        if (e.wet) this.soaked++;
        break;
      case 'ownerExhausted':
        this.outOfBreath++;
        break;
      case 'shopEnter':
        this.shopVisits++;
        break;
      case 'shopExit':
        if (e.fed) this.fedAt.push(e.kind);
        if (e.turn) this.turns.push({ turn: e.turn, at: e.kind });
        if (e.regular === 'owed') this.settled = e.kind;
        if (e.gag) this.gags.push(e.gag);
        break;
      case 'soldOut':
        this.soldOut.push(e.kind);
        break;
      case 'doorRefused':
      case 'shopGiveUp':
        this.refused++;
        break;
      case 'find':
        if (e.kind !== 'stick') this.finds.push(e.kind); // (that's told as her wish)
        if (e.friend && e.kind === 'friend') this.friends.push(e.friend);
        break;
      case 'friendsMeet':
        this.game = [e.guest, e.host];
        break;
      case 'findEnd':
        if (e.kind === 'puppy') this.puppy = e.how === 'returned' ? 'home' : 'along';
        else if (e.kind === 'wallet') {
          this.walletBack = e.how === 'returned';
          this.walletKept = e.how === 'kept';
        } else if (e.how === 'returned') this.gloveBack = true;
        else if (e.how === 'kept') this.gloveKept = true;
        break;
      case 'pawGiven':
        if (e.chunk !== null) this.paws++;
        break;
      case 'petted':
        this.strokes++;
        break;
      case 'petEnd':
        if (e.ducks) this.ducked++;
        break;
      case 'wishHint':
        this.wish ??= { id: e.wish, granted: false };
        break;
      case 'wishGranted':
        this.wish = { id: e.wish, granted: true };
        break;
      case 'treatShared':
        this.shared = e.last ? 'last' : 'one';
        break;
      case 'kitten':
        if (e.what !== 'treat') this.kitten = e.what;
        break;
      case 'metAgain':
        this.metAgain = e;
        break;
      case 'theft':
        this.theft = { what: this.gags.pop()!, how: null };
        break;
      case 'theftEnd':
        if (this.theft) this.theft.how = e.how;
        break;
      case 'ask':
        if (e.how !== 'start' && e.how !== 'agreed' && e.how !== 'bought')
          this.asks.push({ kind: e.kind, how: e.how });
        break;
      case 'police':
        if (e.how !== 'halt') this.police = e.how;
        break;
      case 'moodShift':
        if (e.state === 'happy') this.smiles++;
        break;
      default:
        break;
    }
  }
}

/** Mood is sampled this often (s of walk time). */
export const SAMPLE_S = 2;

const BREED_NAMES: Record<Breed, string> = {
  chihuahua: 'chihuahua',
  pomeranian: 'Pomeranian',
  pug: 'pug',
  dachshund: 'dachshund',
  terrier: 'terrier',
  beagle: 'beagle',
  spaniel: 'spaniel',
  poodle: 'poodle',
  collie: 'collie',
  lab: 'Labrador',
  husky: 'husky',
  shepherd: 'shepherd',
  dane: 'Great Dane',
};

/** "a pug", "an Akita". */
const a = (word: string) => (/^[aeiouAEIOU]/.test(word) ? `an ${word}` : `a ${word}`);
/** "a, b and c". */
function list(items: readonly string[]): string {
  if (items.length <= 1) return items[0] ?? '';
  return `${items.slice(0, -1).join(', ')} and ${items.at(-1)!}`;
}
const NUMBER_WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'];
const count = (n: number) => NUMBER_WORDS[n] ?? String(n);
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const times = (n: number) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${count(n)} times`);

const FIND_ORDER: readonly FindKind[] = [
  'puppy',
  'kittens',
  'glove',
  'wallet',
  'pigeon',
  'friend',
  'butterfly',
  'ball',
  'biscuits',
];
const FRIEND_STORIES: Record<FriendId, string> = {
  kuro: 'Kuro from down the street trotted along with you.',
  goma: 'Goma, bandana and all, showed you the way for a while.',
  mochi: 'Mochi jingled along beside you for a while.',
  kinako: 'Little Kinako trotted along on her tiny legs.',
};
const friendStory = ([a, b]: readonly FriendId[]): string =>
  b ? `${friendName(a!)} and ${friendName(b)} both came along for a while.` : FRIEND_STORIES[a!];
export const friendName = (id: FriendId): string => id[0]!.toUpperCase() + id.slice(1);
const FIND_STORIES: Record<FindKind, string> = {
  puppy: 'She found little Kinako, all by herself.',
  kittens: 'She made friends with a whole box of kittens.',
  glove: 'She found somebody’s lost glove.',
  wallet: 'She found somebody’s lost wallet.',
  pigeon: 'A white pigeon rode along on her back.',
  friend: 'A shiba friend trotted along with you.', // (or by name: friendStory)
  butterfly: 'A butterfly sat on her nose.',
  ball: 'She found a tennis ball and carried it like treasure.',
  stick: 'She found a very good stick.',
  biscuits: 'She sniffed out a whole bag of biscuits.',
};

/** Her secret wish, told at last: you worked it out, or you didn't (this time). */
const WISH_STORIES: Record<WishId, readonly [string, string]> = {
  stroke: [
    'All she wished for was to be stroked, and you worked it out.',
    'All she’d wished for, it turns out, was a stroke. Next time!',
  ],
  howl: [
    'She’d been wishing for one good scream, and you let her have it.',
    'All day she’d been wishing for one good scream. Next time!',
  ],
  sit: [
    'Her secret wish was to sit and watch the street with you. So you did.',
    'She’d only wished you’d stop and watch the street with her. Next time!',
  ],
  stick: [
    'Her secret wish was a stick you’d walked past, and you went back for it.',
    'She’s still thinking about that stick you walked past. Next time!',
  ],
};

/** The kitten's story so far, and what's next. */
const KITTEN_STORIES: Record<NonNullable<WalkDiary['kitten']>, string> = {
  poster: 'A kitten called Mame is missing. Next walk, you’ll look for her.',
  prints: 'Miwa found Mame’s tiny paw prints. Next walk, somebody may have seen her.',
  told: 'Somebody’s seen little Mame, behind a planter. Next walk, listen for a mew.',
  found: 'You found Mame! She’s in your basket, and next walk you’ll take her home.',
  home: 'You brought little Mame home, and Miwa has a hero’s bandana.',
  scared: 'You found Mame, but a scream sent her running. Next walk, softly.',
};

const TURN_STORIES: Partial<Record<ShopTurn, string>> = {
  item: 'The {shop} had something else on your list, too.',
  stays: 'She sat down outside the {shop} and wouldn’t leave.',
  back: 'She pulled you back to the {shop}: seconds, please.',
  chat: 'They kept you talking at the {shop}. About Miwa, of course.',
  broke: 'She had a shelf over at the {shop}. You tidied up.',
};

const ASK_STORIES: Record<string, string> = {
  'photo done': 'A photographer took her portrait, and paid the model in treats.',
  'swap done': 'A gentleman wouldn’t go into a shop. You went for him, and got a swap.',
  'gossip done': 'The street gossip told you everything, and where a shop was.',
  'gossip shooed': 'She screamed the street gossip into silence.',
};

const GAG_STORIES: Record<GagId, string> = {
  baguette: 'She walked out of the bakery with a baguette, and ate it.',
  foam: 'She came out of the café with a foam moustache.',
  prints: 'She left her nose prints all over the patisserie window.',
  frosting: 'She came out of the patisserie with blueberry cream on her nose.',
  nap: 'She nodded off in the tea house.',
  daisy: 'The florist put a daisy behind her ear.',
  pollen: 'She sniffed so many flowers that she sneezed.',
  glasses: 'She came out of the bookshop in reading glasses.',
  pencil: 'She took a pencil from the stationery shop for a stick.',
  note: 'She wore a sticky note out of the stationery shop.',
  mud: 'She dug up the garden shop and left muddy prints down the street.',
  prawn: 'She stole a fried prawn from the bento shop.',
  noodle: 'She slurped up a noodle, outside the ramen shop.',
  duck: 'She chose herself a squeaky duck.',
  carrot: 'She helped herself to a carrot at the greengrocer’s.',
  pistachio: 'She got pistachio gelato on her nose.',
  plush: 'She tried to adopt a stuffed dog.',
  howl: 'She howled along to the jazz in the record shop.',
  cheese: 'She made off with a wedge of cheese.',
};

const STOLEN_GOODS: Partial<Record<GagId, string>> = {
  cheese: 'a wedge of cheese',
  baguette: 'a whole baguette',
  prawn: 'a fried prawn',
  carrot: 'a carrot',
};

/** What the walk came to, in words, for the end card. */
export interface WalkStory {
  /** A stamp for the walk ("A model walk"). */
  verdict: string;
  /** Under the title: how it ended, against the clock. */
  subtitle: string;
  /** Two or three sentences: the walk's highlights. */
  story: string;
}

export interface WalkFacts {
  won: boolean;
  got: number;
  of: number;
  /** Story minutes to spare (won). */
  spare: number;
  /** "Miwa's playdate". */
  reason: string;
  moodState: 'happy' | 'okay' | 'grumpy';
  owner: OwnerId;
}

/**
 * The verdict, subtitle and a short story of the walk. Only the most telling moments
 * make the story (each candidate has a weight; the top three, in walk order of
 * interest), so a quiet walk reads short and a wild one reads like it was.
 */
export function writeStory(d: WalkDiary, f: WalkFacts): WalkStory {
  const samurai = f.owner === 'samurai';
  const verdict = !f.won
    ? f.got >= f.of - 1
      ? 'So close'
      : 'Another day'
    : f.moodState === 'happy' && d.outOfBreath === 0 && f.spare >= 3
      ? samurai
        ? 'A flawless march'
        : 'A model walk'
      : f.moodState === 'grumpy'
        ? 'A stubborn day'
        : d.chases + d.flops + d.plants + d.outOfBreath >= 5
          ? 'A lively walk'
          : f.spare <= 1
            ? 'Just in time'
            : 'A good walk';

  const subtitle = f.won
    ? f.spare >= 8
      ? `Home with plenty of time before ${f.reason}.`
      : f.spare > 1
        ? `Home in good time for ${f.reason}.`
        : `Home just in time for ${f.reason}.`
    : `Out of time for ${f.reason}: ${f.got === 0 ? `none of the ${count(f.of)} things` : `${count(f.got)} of ${count(f.of)} things`} bought. The rest can wait.`;

  const lines: { w: number; text: string }[] = [];
  const add = (w: number, text: string) => lines.push({ w, text });
  // The best of what she turned up (one: the rest of the walk deserves a mention too).
  const best = FIND_ORDER.find((k) => d.finds.includes(k));
  if (best)
    add(
      9,
      best === 'puppy' && d.puppy === 'home'
        ? 'She found little Kinako lost and alone, and you walked her all the way home.'
        : best === 'puppy' && d.puppy === 'along'
          ? 'Little Kinako was lost, so she came shopping with you. Miwa was a perfect big sister.'
          : best === 'glove' && d.gloveBack
            ? 'She found a lost glove, and you went all the way back to return it. Hero!'
            : best === 'glove' && d.gloveKept
              ? 'She found somebody’s lost glove and kept it. It’s her favourite thing now.'
              : best === 'wallet' && d.walletBack
                ? 'She found a wallet, and you found the face in the photo. A friend for life!'
                : best === 'wallet' && d.walletKept
                  ? 'She found somebody’s wallet, and it went on biscuits. Somebody will remember that.'
                  : best === 'friend' && d.friends.length
                    ? friendStory(d.friends)
                    : FIND_STORIES[best],
    );
  if (d.paws)
    add(
      d.paws > 2 ? 6 : 4,
      d.paws > 1
        ? `She gave her paw to ${d.paws} people she’d never met, and made ${d.paws} friends.`
        : 'She gave a perfect stranger her paw, and made a friend.',
    );
  if (d.strokes || d.ducked)
    add(
      d.strokes > 1 ? 4 : 3,
      !d.strokes
        ? 'You went to stroke her. She leaned out of the way.'
        : d.ducked
          ? 'She ducked your hand, then changed her mind and let you stroke her.'
          : 'You stopped just to stroke her, and she shut her eyes.',
    );
  if (d.kitten) add(21, KITTEN_STORIES[d.kitten]);
  // (Always told, one way or the other: now you know.)
  if (d.wish) add(20, WISH_STORIES[d.wish.id][d.wish.granted ? 0 : 1]);
  if (d.shared)
    add(
      d.shared === 'last' ? 10 : 8,
      d.shared === 'last'
        ? 'You gave your very last treat to a dog too shy to come out, and out it came.'
        : 'A shy dog came out from behind its planter for one of your treats.',
    );
  if (d.game) {
    const [a, b] = d.game;
    add(8, `${friendName(a)} and ${friendName(b)} played chase up and down the street.`);
  }
  if (d.theft) {
    const { what, how } = d.theft;
    const goods = STOLEN_GOODS[what] ?? 'something';
    add(
      10,
      how === 'paid'
        ? `She walked out with ${goods}, and you went back and paid.`
        : d.police === 'ticket'
          ? `She stole ${goods}, and the Shiba police gave you a ticket for it.`
          : d.police === 'bribed'
            ? `She stole ${goods}. The Shiba police took a treat and saw nothing.`
            : d.police === 'ran'
              ? `She stole ${goods}, and you outran the Shiba police.`
              : `She stole ${goods} and you made a run for it. The whole street knows.`,
    );
  }
  if (d.settled)
    add(8, `You settled up at the ${SHOP_ITEMS[d.settled].shop} for last time. All forgiven.`);
  for (const { kind, how } of d.asks) {
    const story = ASK_STORIES[`${kind} ${how}`];
    if (story) add(8, story);
  }
  if (d.metAgain)
    add(
      8,
      d.metAgain.how === 'kept'
        ? 'You ran into somebody who’d like their wallet back.'
        : d.metAgain.from === 'glove'
          ? 'Whoever got their glove back had a biscuit waiting for her.'
          : 'Whoever got their wallet back had something waiting for you.',
    );
  if (d.gags.length) add(7, GAG_STORIES[d.gags[d.gags.length - 1]!]);
  const turn = [...d.turns].reverse().find((t) => TURN_STORIES[t.turn]);
  if (turn) add(7, TURN_STORIES[turn.turn]!.replace('{shop}', SHOP_ITEMS[turn.at].shop));
  if (d.fedAt.length) {
    const where = SHOP_ITEMS[d.fedAt[0]!].shop;
    add(
      6,
      d.fedAt.length === 1
        ? `Somebody at the ${where} slipped Miwa a little something.`
        : `Miwa was slipped titbits ${times(d.fedAt.length)}, starting at the ${where}.`,
    );
  }
  if (d.chases) {
    const held =
      d.held > 0
        ? d.chases === 1
          ? ', and you held her'
          : `, and you held her ${times(d.held)}`
        : '';
    add(
      5 + d.chases,
      d.chases === 1 ? `She went after a cat${held}.` : `She gave chase ${times(d.chases)}${held}.`,
    );
  } else if (d.catsIgnored) {
    add(3, 'She looked straight through a cat, as only a shiba can.');
  }
  if (d.dogsMet.length) {
    const names = [...new Set(d.dogsMet.map((b) => BREED_NAMES[b]))].slice(0, 2).map(a);
    add(
      4,
      d.greeted
        ? `She said hello to ${list(names)}.`
        : `She met ${list(names)} and was not impressed.`,
    );
  }
  if (d.yappy.length) {
    const yapper = cap(a(BREED_NAMES[d.yappy[0]!]));
    add(
      4 + Math.min(3, d.barks / 3),
      `${yapper} yapped at her${d.barks > 4 ? ', and yapped, and yapped' : ''}.`,
    );
  }
  if (d.snowPlay) {
    add(
      6 + Math.min(2, d.snowDone),
      d.snowDone === 0
        ? 'It had snowed in the night, and she’d have played in it all day.'
        : d.dives
          ? 'It had snowed in the night: she raced about in it and went in head first.'
          : 'It had snowed in the night, and she raced to and fro in it like a puppy.',
    );
  }
  if (d.showers) {
    add(
      5,
      d.umbrella
        ? 'A shower caught you out, but she stayed dry under the umbrella.'
        : d.soaked
          ? 'A shower caught you both, and she shook it all over you after.'
          : 'A shower came through on the way.',
    );
  }
  if (d.flops) add(6, `She flopped flat on the pavement ${times(d.flops)}. Classic shiba.`);
  else if (d.plants >= 2) add(4, `She dug her heels in ${times(d.plants)}.`);
  if (d.outOfBreath)
    add(
      5,
      samurai
        ? `${cap(times(d.outOfBreath))} you had to stop for breath, and she led the way back.`
        : `You ran out of puff ${times(d.outOfBreath)}, and she happily led you backwards.`,
    );
  if (d.soldOut.length) {
    const k = d.soldOut[0]!;
    add(3, `The ${SHOP_ITEMS[k].shop} was out of what you needed.`);
  }
  if (d.praise >= 3) add(3, `You told her what a good girl she is ${times(d.praise)}.`);
  if (d.choir) add(6, 'She screamed, and the other dogs joined in. What a choir!');
  else if (d.screams) add(4, `She let out the shiba scream ${times(d.screams)}.`);
  if (d.birdsFlushed >= 2) add(2, `She scattered the pigeons ${times(d.birdsFlushed)}.`);
  if (!lines.length) add(1, 'A quiet walk: no drama, just the two of you and the shops.');

  // The top three, told in a sensible order (the order they were added).
  const top = new Set(
    [...lines]
      .map((l, i) => ({ ...l, i }))
      .sort((p, q) => q.w - p.w || p.i - q.i)
      .slice(0, 3)
      .map((l) => l.i),
  );
  const story = lines
    .filter((_, i) => top.has(i))
    .map((l) => l.text)
    .join(' ');
  return { verdict, subtitle, story };
}
