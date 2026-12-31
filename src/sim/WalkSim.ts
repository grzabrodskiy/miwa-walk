import { GAGS, gagShop, STOLEN, type GagId } from './gags';
import { approach, clamp, clamp01, damp, lerp, sign } from '@/core/math';
import { hash2, Rng } from '@/core/Rng';
import { Birds } from './Birds';
import { Cat, type CatTraits } from './Cat';
import {
  dropWallet,
  hideFinds,
  inMouth,
  type Company,
  type FindKind,
  type ScentSpot,
  type Wallet,
  walletFor,
} from './Finds';
import { Friend, type FriendId, type Heel, LOST_PUPPY } from './Friend';
import { Officer } from './Police';
import { grownBy, type Hunt, huntOn, KITTEN_ID, seatKitten } from './Kitten';
import { NO_PAST, type Past, type Regular, regularsOn } from './past';
import { Play } from './Play';
import { NpcDog, type Breed, type Temperament } from './NpcDog';
import { type Ask, type AskHow, type AskKind, placeAsks } from './asks';
import { doorTraffic, holdFor, paceBy } from './giveWay';
import { Passer } from './Passer';
import { giftOf, standerAt, type Stander, walkerRole } from './people';
import { Owner } from './Owner';
import { Shiba } from './Shiba';
import {
  FACADE_CHUNK_M,
  GROUND_CHUNK_M,
  doorAt,
  nearestDoor,
  streetProp,
  nearestShelter,
  shopAt,
  shopClass,
  underAwning,
  type ShopKind,
  clearOfDoors,
} from './street';
import { TUNING, type Duration } from './tuning';
import { Weather } from './Weather';
import {
  dropSticks,
  type Guess,
  newWish,
  RIGHT,
  rollWish,
  type Stick,
  type Wish,
  WISH_IDS,
  type WishId,
} from './Wish';
import { EMPTY_INPUT } from './types';
import type {
  BehaviorId,
  ShopTurn,
  Feeling,
  FindEnd,
  HelloGift,
  InputFrame,
  ShopGift,
  SimEvent,
  SimSnapshot,
} from './types';

export interface WalkSimOptions {
  seed: number;
  bond?: number;
  treats?: number;
  routeLength?: number;
  /** The shopping list (kinds of shop to buy from). Default: rolled from the seed. */
  list?: readonly ShopKind[];
  mood?: number;
  /** Miwa's feelings about shops (pulling for doors, balking at them). Default on. */
  shopWhims?: boolean;
  /** Fresh scents on lamp posts and hydrants she stops to read. Default on. */
  scents?: boolean;
  /** Shops sometimes out of what's on the list. Default on. */
  soldOuts?: boolean;
  /** Surprises for saying yes to Miwa (Finds.ts). Default on. */
  finds?: boolean;
  /** People outside the shops, and Miwa giving them (and you) her paw. Default on. */
  people?: boolean;
  /** Some of them with something for you (sim/asks.ts). Default true. */
  asks?: boolean;
  /** The time limit (sim seconds). Default: fitted to the list (see TUNING.deadline). */
  deadline?: number;
  /** Short, normal or long walk (TUNING.durations). Default normal. */
  duration?: Duration;
  /** A snowy day or not; or how likely (0..1). Default TUNING.snow.chance. */
  snow?: boolean | number;
  /** What the street remembers from earlier walks (past.ts). Default nothing. */
  past?: Past;
  /** Whether Miwa's met whoever's outside this building before (the app keeps count). */
  knows?: (chunk: number) => boolean;
  /** What Miwa's secretly wishing for (Wish.ts); null: nothing. Default: rolled from the seed. */
  wish?: WishId | null;
  /** …but not this: it was that last time. */
  lastWish?: WishId;
}

export interface LeashState {
  /** Current owner-to-collar distance (m). */
  distance: number;
  taut: boolean;
  /** Raw 0..1 strain this tick (drives stamina). */
  strain: number;
  /** Smoothed 0..1 tension (drives visuals, audio, haptics). */
  tension: number;
}

/**
 * Deterministic simulation of one walk. Pure TypeScript: no renderer, no DOM,
 * no wall clock. Same seed + same input frames = same walk, which is what
 * makes replays, bug repros and automated tuning tests possible.
 */
const BREEDS = Object.keys(TUNING.dogs.breeds) as Breed[];

/** What going in does here. (Doors have a control of their own: nothing else ever opens one.) */
export type DoorDeed = 'enter' | 'pay' | 'buy';
/** What the action button does just now: always one thing, the one that's marked. */
export type Deed =
  | ('hi' | 'fetch' | 'meet' | 'help' | 'share')
  | ('pose' | 'give' | 'listen' | 'ask')
  | ('look' | 'sniff' | 'wait');
const DEEDS: Readonly<Record<Special['kind'], Deed>> = {
  glove: 'fetch',
  wallet: 'fetch',
  biscuits: 'fetch',
  ball: 'fetch',
  stick: 'fetch',
  butterfly: 'meet',
  kittens: 'meet',
  puppy: 'help',
  shy: 'share',
  photo: 'pose',
  swap: 'help',
  gossip: 'listen',
  poster: 'look',
  prints: 'sniff',
  witness: 'ask',
  hiding: 'wait',
  person: 'hi',
  dog: 'hi',
  friend: 'hi',
  cat: 'hi',
};
/** Always about, and always glad to see you: anything out of the ordinary comes first. */
const HELLOS: ReadonlySet<Special['kind']> = new Set<Special['kind']>([
  ...(['person', 'dog', 'friend', 'cat'] as const),
]);
/** The one that was lost: it likes dogs. */
function kittenAt(x: number, grown: number): Cat {
  const cat = new Cat(KITTEN_ID, x, { tempting: false, runsBack: false, friendly: true });
  cat.grown = grown;
  return cat;
}
const friendly = (cat: Cat): boolean => cat.traits.friendly === true && !cat.kittens;
const isHello = (it: Special): boolean => HELLOS.has(it.kind);
interface Job {
  id: Deed;
  /** Where it is (m): the mark's there. */
  x: number;
  /** …which this is. */
  it?: Special;
  /** Can't, just now (nothing to share). */
  off?: boolean;
  go: () => void;
}

/** You've said yes to something: up to it you both go, and nobody's off again till it's seen to. */
interface Seeing {
  readonly it: Special;
  readonly go: () => void;
  /** The walk was held down when you pressed: that isn't walking off. */
  held: boolean;
  /** What she's doing about it, once you're there. */
  doing: BehaviorId | null;
  t: number;
}

/** What she'll drop for something better. (Not a chase, a door she's set on, or lying down in protest.) */
const DROPS: ReadonlySet<BehaviorId> = new Set<BehaviorId>([
  ...(['trot', 'lured', 'snub', 'sniff', 'scent', 'greet', 'paw', 'pet', 'wish', 'drill'] as const),
  ...(['zoomies', 'snowDive', 'pullAhead', 'pullBack', 'takeCover'] as const),
]);

/** …and for a stroke: anything but a strike. (Those take a treat, or patience.) */
const LEAVES: ReadonlySet<BehaviorId> = new Set<BehaviorId>([
  ...(['trot', 'lured', 'snub', 'sniff', 'scent', 'greet', 'wish', 'drill'] as const),
  ...(['zoomies', 'snowDive', 'takeCover'] as const),
]);

/** What's somebody's, and has to go back. */
const LOST: ReadonlySet<FindKind> = new Set<FindKind>(['glove', 'wallet', 'puppy']);

/** Something along the street worth stopping for, and where it is (m). */
export interface Special {
  kind:
    | ((typeof LYING)[number] | 'stick' | 'kittens' | 'puppy' | 'shy' | AskKind)
    | ('person' | 'dog' | 'friend' | 'cat')
    /** The missing kitten: a clue, somebody who's seen it, or the planter it's behind. */
    | ('poster' | 'prints' | 'witness' | 'hiding');
  /** What they've got for you (`person`), or who it is (`friend`). */
  gift?: HelloGift;
  friend?: FriendId;
  /** …who it is, if it's somebody with something for you. */
  ask?: Ask;
  /** Hiding from a scream: not just now. */
  hiding?: boolean;
  /** Somebody walking by: which one. */
  passer?: number;
  x: number;
}
const LYING = ['glove', 'wallet', 'biscuits', 'ball', 'butterfly'] as const;
const isLying = (kind: string): kind is (typeof LYING)[number] =>
  (LYING as readonly string[]).includes(kind);

export class WalkSim {
  readonly rng: Rng;
  readonly owner = new Owner();
  readonly shiba: Shiba;
  readonly leash: LeashState = { distance: 0, taut: false, strain: 0, tension: 0 };
  readonly routeLength: number;
  /** The morning's shopping list: buy one thing at each kind of shop; all done = won. */
  readonly list: { kind: ShopKind; got: boolean }[];
  readonly cats: Cat[] = [];
  readonly dogs: NpcDog[] = [];
  readonly birds: Birds[] = [];
  readonly weather: Weather;
  /** It snowed in the night, and still is: a white street, no rain, and a delighted shiba. */
  readonly snowy: boolean;
  private readonly snowRng: Rng;
  /** When the snow next goes to her head (sim seconds), and whether it has yet. */
  private snowAt: number;
  private snowed = false;
  /** A shop errand in progress (scripted: walk to the door, in, a moment inside, out). */
  visit: ShopVisit | null = null;
  /** Street layout seed (awnings = rain shelters; see street.ts). */
  readonly seed: number;
  /** Short, normal or long walk (TUNING.durations). */
  readonly duration: Duration;

  treats: number;
  time = 0;
  tick = 0;
  /** Everything on the list is in the basket (and when: sim seconds). */
  won = false;
  wonAt = 0;
  /** The time limit (sim seconds) and how it reads in story minutes ("25 minutes"). */
  readonly deadline: number;
  readonly deadlineMinutes: number;
  /** Ran out of time before the list was done: the walk's over. */
  timeUp = false;
  private warned = 0;
  /** Time that's gone, or come back, in one go (s): somebody kept you talking; your watch was fast. */
  lost = 0;

  private events: SimEvent[] = [];
  private wasTaut = false;
  /** The leash snapped taut this tick (she hit the end of it). */
  private snapped = false;
  private chasing: Cat | null = null;
  private chasingBirds: Birds | null = null;
  private greeting: NpcDog | null = null;
  /** The cat whose kittens she's gone to see. */
  private visiting: Cat | null = null;
  /** The post she's at (or going to), and how long her nose has been down there (s). */
  private reading: ScentSpot | null = null;
  private noseTime = 0;
  /** What she has with her since a find, if anything. */
  company: Company | null = null;
  /** The missing kitten, as far as today goes (Kitten.ts); what of it Miwa's nose is at; a treat's down. */
  hunt: Hunt | null = null;
  private tracking: { x: number; for: number } | null = null;
  private kittenTreat = false;
  /** Where whoever lost a glove is waiting, and whether they have it back. */
  readonly gloveOwner: { x: number; happy: boolean } | null;
  /** Somebody's wallet, if there's one about: whose, and who's been asked. */
  wallet: Wallet | null;
  /** Where whoever's calling for the lost puppy is, and whether they have her back. */
  pupOwner: { x: number; happy: boolean } | null;
  /** The puppy, once she's coming along for the day; and when she next wants to play. */
  tagalong: Friend | null = null;
  private playAt = 0;
  private readonly pupRng: Rng;
  /** How long she's waited by the shy dog's planter (s; walking on counts for more). */
  private shyWait = 0;
  /** Everywhere somebody's standing about; and where nobody would (cats, dogs, people waiting). */
  readonly people: readonly Stander[];
  readonly busy: readonly number[];
  /** Who she's giving her paw to: the one outside building `chunk`, or you (null), and for how long. */
  paw: { chunk: number | null; x: number; side: -1 | 1; given: boolean; t: number } | null = null;
  private readonly pawRng: Rng;
  /**
   * You're stroking her, or about to: on which side of you she is, whether your hand's out,
   * for how long (s), how long's left, and whether she's leaning out of its way. `due`: she'd earned
   * it; `held`: the walk's still held down from before; `after`: how she takes it.
   */
  pet: {
    side: -1 | 1;
    given: boolean;
    t: number;
    left: number;
    ducks: boolean;
    readonly due: boolean;
    held: boolean;
    after: 'proud' | 'smug' | null;
  } | null = null;
  private readonly petRng: Rng;
  /** When a stroke next counts; and when she'll next say she's busy. */
  private petCountsAt = 0;
  private petNoAt = 0;
  /** The one thing she'd love today, if you can work it out; and the sticks lying about. */
  wish: Wish | null;
  readonly sticks: Stick[];
  private readonly wishRng: Rng;
  private readonly sociable: boolean;
  /** Whoever you've met (or she has); */
  private readonly greeted = new Set<number>();
  /** Whoever's walking by, if anybody is; and Miwa's with them. */
  passer: Passer | null = null;
  private withPasser: Passer | null = null;
  private passers = 0;
  private nextPasser: number;
  private readonly passRng: Rng;
  /** At a door: she lets whoever's passing go by first (s). */
  doorHold = 0;
  private atDoor = false;
  /** Whoever she's made her mind up about; when she may next, by turns; how long you've stood. */
  private readonly pawSeen = new Set<number>();
  /** People with something for you; the one you're with (since when, and where you stood); and
   * the shop the gossip told you about. */
  readonly asks: Ask[];
  asking: {
    ask: Ask;
    t: number;
    spot: number;
    holding: boolean;
    /** Since when you've been listening (its `t`), if you are. */
    heardAt: number | null;
  } | null = null;
  tip: { chunk: number; x: number; kind: ShopKind } | null = null;
  private pawAt = 0;
  private yourPawAt = 0;
  private stoodFor = 0;
  /** Which way you're pressing. */
  private pressing: InputFrame['move'] = 0;
  /** Which one of the street's people that is (a seed: the same one as last time, if they know her). */
  readonly gloveWho: number;
  /** Whoever got their glove back on an earlier walk, out with a biscuit for her. */
  readonly fan: {
    x: number;
    met: boolean;
    from: 'glove' | 'wallet';
    who: number;
    how: 'returned' | 'kept';
  } | null;
  /** The shops (chunks) that know them from earlier walks, and how. */
  readonly regulars: Map<number, Regular>;
  readonly past: Past;
  private wasScreaming = false;
  /** Her shiba friends who are about today. */
  readonly friends: Friend[] = [];
  /** Two of them, having a game. */
  play: Play | null = null;
  /**
   * Lamp posts and hydrants along the route (the view draws the same ones).
   */
  readonly scentSpots: ScentSpot[] = [];
  /** When she last read a scent spot (sim seconds). */
  private lastScentAt = -Infinity;
  /** Rain bookkeeping: seconds soaked this shower, retry time, last tick's cover state. */
  private soaked = 0;
  /** Something to shake off: the rain, or somebody she's met (till when, s). */
  private wet = false;
  private rattledTill = 0;
  private drilledAt = -Infinity;
  private readonly drillRng: Rng;
  /** This shower she's walking under the owner's umbrella (trots close beside her). */
  sharingUmbrella = false;
  /** Out of breath, Miwa leads: back the way you came (set when it happens). */
  private ledHeading: 1 | -1 = -1;
  private coverRetryAt = 0;
  private wasTakingCover = false;
  /** Cat placement and traits come from their own stream (keeps the shiba's rolls stable). */
  private readonly catRng: Rng;
  /** Separate random stream for dog placement and reactions (keeps the shiba's rolls stable). */
  private readonly dogRng: Rng;
  /** Wanting into / refusing shops. */
  private readonly shopRng: Rng;
  private readonly shopWhims: boolean;
  /** Doors she's already had her feelings about (chunk indices): one roll per door. */
  private readonly doorsSeen = new Set<number>();
  /**
   * Running out of stock, rolled up front (so the time limit can allow for it): the
   * things on the list whose first shop you try will be out of them. Then which doors
   * are out, and which things have been.
   */
  private readonly outOf = new Set<ShopKind>();
  private readonly soldOutDoors = new Set<number>();
  /** She's out with something nobody's paid for: from which shop, and whether you need it. */
  theft: { kind: ShopKind; chunk: number; x: number; needed: boolean } | null = null;
  /** The shops that won't have her back today. */
  readonly barred = new Set<number>();
  private readonly theftRng: Rng;
  /** The Shiba police, if they're about; and when they will be. */
  police: Officer | null = null;
  private policeAt: number | null = null;
  private readonly policeRng: Rng;
  private readonly soldOutKinds = new Set<ShopKind>();
  /** Whether somebody in a shop feeds Miwa: its own stream. */
  private readonly feedRng: Rng;
  private readonly gagRng: Rng;
  /** What comes of a visit: its own stream; and the shops where something has. */
  private readonly turnRng: Rng;
  private readonly turned = new Set<number>();
  /** The shop she won't leave; the one she'll want to go back to; and once she's pulled for that. */
  private staysAt: number | null = null;
  private backTo: { chunk: number; x: number; kind: ShopKind } | null = null;
  private seconds: number | null = null;
  /** What she's got up to already: never the same trick twice in a walk. */
  private readonly gagsDone = new Set<GagId>();
  /** Debug: this one, next time they're in a shop (whatever the shop). */
  nextGag: GagId | null = null;
  /** Debug: this comes of the next visit (wherever it is). */
  nextTurn: ShopTurn | null = null;
  /**
   * The door she last refused: her mind's made up about it until she's been to another
   * shop's door (asking again gets the same "nope"; a treat may change it).
   */
  private refusedDoor: number | null = null;
  /** When she last got a treat. */
  private treatAt = -Infinity;
  /** Buffered presses (s left): they act as soon as they can (TUNING.inputBuffer). */
  private readonly buffered = { enter: 0, pet: 0, act: 0 };
  /** The door that was pressed, for a buffered Enter (null: the nearest). */
  private wantedDoor: number | null = null;
  /** The door she refused, after you've been to another shop: she'll go in this time. */
  private forgivenDoor: number | null = null;
  /** The door she's pulling for (shopPull), if any. */
  private pullDoor: { chunk: number; x: number; kind: ShopKind } | null = null;

  constructor(opts: WalkSimOptions) {
    this.rng = new Rng(opts.seed);
    this.seed = opts.seed;
    this.weather = new Weather(new Rng(opts.seed ^ 0x7a17));
    const { snow = TUNING.snow.chance } = opts;
    this.snowRng = new Rng(opts.seed ^ 0x5f1a4e);
    this.snowy = this.snowRng.chance(Number(snow));
    this.snowAt = this.snowRng.range(...TUNING.snow.firstAt);
    if (this.snowy) this.weather.stop(-1); // (too cold for rain)
    this.shopRng = new Rng(opts.seed ^ 0x5409);
    this.shopWhims = opts.shopWhims ?? true;
    this.feedRng = new Rng(opts.seed ^ 0xfeed);
    this.gagRng = new Rng(opts.seed ^ 0x9a95);
    this.turnRng = new Rng(opts.seed ^ 0x7042);
    this.theftRng = new Rng(opts.seed ^ 0x7e1f);
    this.drillRng = new Rng(opts.seed ^ 0xd2111);
    this.policeRng = new Rng(opts.seed ^ 0x90c1);
    this.pupRng = new Rng(opts.seed ^ 0x61a7);
    this.pawRng = new Rng(opts.seed ^ 0x9a3d);
    this.petRng = new Rng(opts.seed ^ 0x57e0);
    this.treats = opts.treats ?? TUNING.treats.start;
    this.routeLength = opts.routeLength ?? TUNING.route.length;
    this.duration = opts.duration ?? 'normal';
    this.list = (opts.list ?? rollList(opts.seed, TUNING.durations[this.duration].count)).map(
      (kind) => ({ kind, got: false }),
    );
    const stockRng = new Rng(opts.seed ^ 0x501d0);
    for (const e of this.list) {
      if ((opts.soldOuts ?? true) && stockRng.chance(TUNING.errands.soldOutChance))
        this.outOf.add(e.kind);
    }
    const fit = fitDeadline(
      opts.seed,
      this.list.map((e) => e.kind),
      this.outOf,
    );
    this.deadline = opts.deadline ?? fit.seconds;
    this.deadlineMinutes =
      opts.deadline === undefined
        ? fit.minutes
        : Math.round(opts.deadline / TUNING.deadline.secondsPerMinute);
    this.shiba = new Shiba(this.rng, (e) => this.events.push(e), {
      x: TUNING.shiba.trotOffset,
      bond: opts.bond ?? 30,
    });
    this.shiba.snowy = this.snowy;
    if (this.snowy) this.owner.footing = TUNING.snow.footing;
    if (opts.mood !== undefined) {
      this.shiba.mood = opts.mood;
      this.shiba.syncMoodState();
    }
    // Scent spots: every lamp post and hydrant; which are fresh, from their own stream.
    const scentRng = new Rng(opts.seed ^ 0x5ce47);
    for (let i = 0; i * GROUND_CHUNK_M < this.routeLength; i++) {
      const p = streetProp(opts.seed, i);
      if (p) {
        const fresh = scentRng.chance(TUNING.scent.freshChance) && (opts.scents ?? true);
        this.scentSpots.push({
          x: p.x,
          kind: p.kind,
          fresh,
          read: false,
          find: null,
          found: false,
        });
      }
    }
    this.passRng = new Rng(hash2(opts.seed, 0x9e091e));
    this.nextPasser = this.passRng.range(...TUNING.hello.passer.first);
    // Cats come from their own stream so they don't shift the shiba's random choices.
    this.catRng = new Rng(opts.seed ^ 0xca7ca7);
    const K = TUNING.cats;
    for (
      let x = this.catRng.range(...K.firstAt);
      x < this.routeLength - 8;
      x += this.catRng.range(...K.spacing)
    ) {
      if (this.catRng.chance(K.chance)) {
        this.cats.push(new Cat(this.cats.length, x, this.rollCatTraits(this.cats.length)));
      }
    }
    this.dogRng = new Rng(opts.seed ^ 0xd06d06);
    const D = TUNING.dogs;
    for (
      let x = this.dogRng.range(...D.firstAt);
      x < this.routeLength - 8;
      x += this.dogRng.range(...D.spacing)
    ) {
      if (!this.dogRng.chance(D.chance)) continue;
      const breed = this.dogRng.pick(BREEDS);
      const temperament =
        D.breeds[breed] < D.yappyMaxSize && this.dogRng.chance(D.yappyChance)
          ? 'yappy'
          : 'friendly';
      // Tied up beside a shop, never across its doorway.
      const at = clearOfDoors(opts.seed, x, D.tiedHalfBase + D.tiedHalfPerSize * D.breeds[breed]);
      if (at === null) continue;
      // (Checked where it ends up: stepping aside from a door can bring it near a cat.)
      if (this.cats.some((c) => Math.abs(c.x - at) < D.minGapToCat)) continue;
      this.dogs.push(new NpcDog(this.dogs.length, at, temperament, breed));
    }
    // Pigeons: their own stream too, in the gaps between the cats and dogs.
    const birdRng = new Rng(opts.seed ^ 0xb12d5);
    const B = TUNING.birds;
    for (
      let x = birdRng.range(...B.firstAt);
      x < this.routeLength - 8;
      x += birdRng.range(...B.spacing)
    ) {
      const count = birdRng.int(...B.count);
      const tempting = birdRng.chance(B.temptChance);
      if (!birdRng.chance(B.chance)) continue;
      const near = (o: { x: number }) => Math.abs(o.x - x) < B.minGap;
      if (this.cats.some(near) || this.dogs.some(near)) continue;
      this.birds.push(new Birds(this.birds.length, x, { count, tempting }));
    }
    this.past = opts.past ?? NO_PAST;
    this.regulars = regularsOn(opts.seed, this.past);
    this.gloveWho = this.past.glove?.who ?? opts.seed;
    const { lost, fan, pup } =
      (opts.finds ?? true)
        ? hideFinds(opts.seed, this, this.past)
        : { lost: null, fan: null, pup: null };
    this.pupOwner = pup === null ? null : { x: pup, happy: false };
    this.gloveOwner = lost === null ? null : { x: lost, happy: false };
    const known = this.past.wallet ?? this.past.glove;
    const from = this.past.wallet ? 'wallet' : 'glove';
    this.fan =
      fan === null || !known ? null : { x: fan, met: false, from, who: known.who, how: known.how };
    for (const d of this.dogs) if (d.friend) this.friends.push(new Friend(d, d.friend));
    const waiting = [this.gloveOwner, this.fan, this.pupOwner].filter((p) => p !== null);
    const { step, walks } = this.past.kitten;
    if (step === 'home' && (opts.finds ?? true)) {
      const { cats, dogs, birds, scentSpots: posts } = this;
      const x = seatKitten(opts.seed, { cats, dogs, birds, posts, people: waiting });
      if (x !== null) this.cats.push(kittenAt(x, grownBy(walks)));
    }
    this.busy = [...this.cats, ...this.dogs, ...waiting].map((o) => o.x);
    this.sociable = opts.people ?? true;
    const people: Stander[] = [];
    for (let i = 1; this.sociable && i * FACADE_CHUNK_M < this.routeLength; i++) {
      const p = standerAt(opts.seed, i, this.busy);
      if (p) people.push({ chunk: i, x: p.x, side: p.side, gift: giftOf(opts.seed, i) });
    }
    this.people = people;
    this.asks = placeAsks(
      opts.seed,
      (opts.asks ?? true) ? people : [],
      this.list.map((e) => e.kind),
    );
    for (const a of this.asks) this.pawSeen.add(a.chunk); // (they've something else in mind)
    this.wishRng = new Rng(opts.seed ^ 0x3155);
    const wish = opts.wish === undefined ? rollWish(opts.seed, opts.lastWish) : null;
    this.wish = opts.wish ? newWish(opts.wish, TUNING.wish.firstAt[0]) : wish;
    const about = [...this.busy, ...this.scentSpots.map((s) => s.x), ...people.map((p) => p.x)];
    // (One thing lost a day; and not when somebody's waiting for her: her mouth would be full.)
    const taken = lost !== null || pup !== null || fan !== null || this.past.wallet !== null;
    this.wallet =
      (opts.finds ?? true) && !taken
        ? dropWallet(opts.seed, this.scentSpots, this.strangers())
        : null;
    if (this.wallet) this.pawSeen.add(this.wallet.chunk);
    if (opts.finds ?? true) {
      const { cats, dogs, birds, scentSpots: posts, regulars, wallet } = this;
      const people = [...this.people, ...waiting];
      const strangers = this.strangers().filter(
        (p) => p.chunk !== wallet?.chunk && regulars.get(p.chunk) !== 'owed',
      );
      const street = { cats, dogs, birds, posts, people, strangers };
      this.hunt = huntOn(opts.seed, step, { ...street, knows: opts.knows ?? (() => false) });
      const { clue = null, planter = null, owner, witness = null } = this.hunt ?? {};
      if (witness !== null) this.pawSeen.add(witness);
      for (const x of [clue, planter, owner?.x ?? null]) if (x !== null) about.push(x);
    }
    this.sticks = this.wish?.id === 'stick' ? dropSticks(opts.seed, about, this.routeLength) : [];
  }

  /** Whoever's out there with nothing particular to ask you. */
  private strangers(): Stander[] {
    return this.people.filter((p) => !this.asks.some((a) => a.chunk === p.chunk));
  }

  /** Debug hook: a few pigeons `ahead` m in front of Miwa. */
  spawnBirds(ahead: number, tempting = true): Birds {
    const b = new Birds(1000 + this.birds.length, this.shiba.x + ahead * this.owner.heading, {
      count: 4,
      tempting,
    });
    this.birds.push(b);
    return b;
  }

  /** Debug hook: tie a dog up `ahead` m in front of Miwa. */
  spawnDog(
    ahead: number,
    temperament: Temperament = 'friendly',
    breed: Breed = temperament === 'yappy' ? 'terrier' : this.dogRng.pick(BREEDS),
  ): NpcDog {
    const dog = new NpcDog(
      1000 + this.dogs.length,
      this.shiba.x + ahead * this.owner.heading,
      temperament,
      breed,
    );
    this.dogs.push(dog);
    return dog;
  }

  /** Debug hook: a dog too shy to come out, `ahead` m in front of Miwa. */
  spawnShyDog(ahead: number): NpcDog {
    const dog = this.spawnDog(ahead, 'friendly', TUNING.shy.breed);
    dog.shy = true;
    return dog;
  }

  /**
   * Debug hook: this surprise, just ahead (at the next lamp post or hydrant, for those that
   * lie at one). Returns false if there's no such post.
   */
  spawnFind(kind: FindKind, who: FriendId = 'kuro'): boolean {
    if (kind === 'kittens') {
      const cat = this.spawnCat(2.9);
      cat.x = cat.prevX = clearOfDoors(this.seed, cat.x, TUNING.finds.boxHalf, 5) ?? cat.x;
      cat.kittens = true;
    } else if (kind === 'pigeon') this.spawnBirds(2.9).rider = true;
    else if (kind === 'friend' || kind === 'puppy') {
      const dog = this.spawnDog(2.9, 'friendly', 'collie');
      dog.friend = kind === 'puppy' ? LOST_PUPPY : who;
      dog.lost = kind === 'puppy';
      this.friends.push(new Friend(dog, dog.friend));
      const h = this.owner.heading;
      if (dog.lost) this.pupOwner ??= { x: dog.x - h * TUNING.puppy.ownerBack[0], happy: false };
    } else {
      const h = this.owner.heading;
      const spot = this.scentSpots
        .filter((s) => (s.x - this.shiba.x) * h > 0.5)
        .sort((a, b) => (a.x - b.x) * h)[0];
      if (!spot) return false;
      if (kind === 'wallet') {
        const wallet = walletFor(spot.x, this.strangers(), this.petRng);
        if (!wallet) return false;
        this.wallet = wallet;
      }
      Object.assign(spot, { fresh: true, read: false, find: kind, found: false });
    }
    return true;
  }

  private rollCatTraits(id: number): CatTraits {
    const K = TUNING.cats;
    return {
      tempting: this.catRng.chance(K.temptChance),
      runsBack: this.catRng.chance(K.runsBackChance),
      // (Her own stream: who else is about stays as it was.)
      friendly: new Rng(hash2(this.seed ^ 0xca75, id)).chance(K.friendlyChance),
    };
  }

  /** Debug hook: drop a sitting cat `ahead` m in front of Miwa (traits rolled unless given). */
  spawnCat(ahead: number, traits: Partial<CatTraits> = {}): Cat {
    const id = 1000 + this.cats.length;
    const cat = new Cat(id, this.shiba.x + ahead * this.owner.heading, {
      ...this.rollCatTraits(id),
      // (Asked for one to chase? Then it's not one that comes over.)
      ...(traits.tempting === undefined ? {} : { friendly: false }),
      ...traits,
    });
    this.cats.push(cat);
    return cat;
  }

  /** Is this kind of shop still on the list? */
  needs(kind: ShopKind): boolean {
    return this.list.some((e) => e.kind === kind && !e.got);
  }

  /**
   * Whether this would do anything right now (its button is bright, else grey). On a shop
   * errand they're busy; at a door Miwa balks at it's a treat or walk on, and coming out
   * you can pick which way.
   */
  allows(verb: Verb): boolean {
    const { shiba, owner } = this;
    const phase = this.visit?.phase;
    if (phase && phase !== 'balk' && !(phase === 'out' && verb === 'walk')) return false;
    if (this.asking)
      return (
        verb === 'walk' ||
        (verb === 'scream' && this.chatting && shiba.canScream) ||
        (verb === 'act' && this.deed !== null)
      );
    if (this.halted) return verb === 'walk' || (verb === 'treat' && this.treats > 0);
    switch (verb) {
      case 'walk':
        return phase !== undefined || !owner.exhausted; // (out of breath, Miwa leads)
      case 'treat':
        return this.treats > 0 && this.treatCooldown <= 0 && !this.pet?.given; // (hands full)
      case 'scream':
        return !phase && shiba.canScream;
      case 'pet':
        // (And in the middle of it: hold, or press again, and it goes on.)
        return this.canPet || (this.pet?.given === true && !this.pet.ducks);
      case 'enter':
        return this.doorDeed !== null;
      case 'act': {
        const { deed } = this;
        return deed !== null && !deed.off;
      }
    }
  }

  step(dt: number, input: InputFrame): void {
    const { owner, shiba, leash } = this;
    this.time += dt;
    this.tick++;
    if (input.treatPressed && this.treatCooldown > 0 && this.treats > 0)
      input = { ...input, treatPressed: false }; // (a double tap doesn't waste one)
    input = this.stopped(this.seeTo(dt, this.standFor(input)));
    owner.prevX = owner.x;
    shiba.prevX = shiba.x;
    const before = this.events.length;

    if (this.visit) {
      // On a shop errand the walk is scripted: no verbs, no decisions, no leash fight.
      shiba.heading = owner.heading;
      this.stepRain(dt);
      this.stepVisit(dt, input);
    } else {
      this.stepWalk(dt, input);
    }
    this.stepCats(dt);
    this.stepPasser(dt);
    this.stepDogs(dt);
    this.stepFinds(dt);
    this.stepTheft();
    this.stepPolice(dt);
    this.stepAsks(dt);

    owner.actualVelocity = (owner.x - owner.prevX) / dt;
    shiba.actualVelocity = (shiba.x - shiba.prevX) / dt;

    // 5. Stamina.
    const change = owner.applyEffort(dt, leash.strain);
    if (change === 'exhausted') {
      this.ledHeading = -owner.heading as 1 | -1; // (she takes you back the way you came)
      this.events.push({ type: 'ownerExhausted' });
    }
    if (change === 'recovered') this.events.push({ type: 'ownerRecovered' });
    this.stepDrill(before);
    this.stepPet(dt, input);
    this.stepWish(dt, input, before);
    this.stepClock();
    const { saidYes } = this;
    const done = this.visiting?.kittensOut || shiba.behavior !== saidYes?.doing;
    if (saidYes?.doing && done) this.saidYes = null;
  }

  /** Story minutes left before she has to be home (0 once time's up). */
  get minutesLeft(): number {
    return Math.max(
      0,
      ((this.deadline - this.time - this.lost) / this.deadline) * this.deadlineMinutes,
    );
  }

  private stepClock(): void {
    if (this.won || this.timeUp) return;
    if (this.time + this.lost >= this.deadline) {
      this.timeUp = true;
      this.events.push({ type: 'timeUp' });
      return;
    }
    const warnAt = TUNING.deadline.warnAt;
    const next = warnAt[this.warned];
    if (next !== undefined && next < this.deadlineMinutes && this.minutesLeft <= next) {
      this.warned++;
      this.events.push({ type: 'timeWarn', minutesLeft: next });
    }
  }

  private stepWalk(dt: number, input: InputFrame): void {
    const { owner, shiba, leash } = this;
    // 1. Player intent and verbs.
    this.pressing = input.move;
    owner.updateIntent(dt, input, shiba.x);
    const buf = this.buffered;
    const win = TUNING.inputBuffer;
    buf.enter = input.enterPressed ? win : Math.max(0, buf.enter - dt);
    buf.pet = input.petPressed ? win : Math.max(0, buf.pet - dt);
    if (buf.pet > 0 && this.askToPet()) buf.pet = 0;
    // (Pressing Help twice is still one yes, not Help and then hello to somebody else.)
    const again = this.time - this.agreedAt < TUNING.asks.swap.settle;
    buf.act = input.actPressed && !again ? win : Math.max(0, buf.act - dt);
    if (input.enterPressed) this.wantedDoor = input.enterDoor ?? null;
    if (input.treatPressed && !this.pet?.given) {
      const door = this.doorNearby;
      const kitten = this.kittenNear;
      if (this.shyNear && this.treats > 0) this.shareTreat(this.shyNear);
      else if (kitten !== null && this.treats > 0) {
        if (!this.kittenTreat) this.tempt(kitten);
      } else if (door && door.chunk === this.refusedDoor && this.treats > 0) this.reconsider(door);
      else {
        if (this.paw?.given && this.treats > 0) this.shaken(); // (what a good girl)
        this.giveTreat();
      }
    }
    if (input.screamPressed && shiba.scream() && !this.company?.friend)
      this.partWith(inMouth(this.company?.kind) ? 'dropped' : 'left');
    // Walking up to another shop's door: come back to the one she refused, and she'll go.
    if (this.refusedDoor !== null) {
      const near = this.doorNearby;
      if (near && near.chunk !== this.refusedDoor) {
        this.forgivenDoor = this.refusedDoor;
        this.refusedDoor = null;
      }
    }
    // Enter: at once if you're at a door (even if she says no), else the moment you are.
    const wanted = this.wantedDoor === null ? null : this.doorInReach(this.wantedDoor);
    const enter = buf.enter > 0 && !this.asking ? (wanted ?? this.doorNearby) : null;
    const job = buf.act > 0 ? this.job() : null;
    if (enter) {
      buf.enter = 0;
      this.tryEnter(enter);
    } else if (job) {
      buf.act = 0;
      job.go();
    }

    // 2. Shiba perceives and decides. (Out of breath, you follow her: her way, not yours.)
    shiba.heading = owner.exhausted ? this.ledHeading : owner.heading;
    this.stepRain(dt);
    if (this.visit) return; // just started an errand: the visit takes over next tick
    this.perceive(dt);
    this.perceiveBack();
    this.perceiveShops();
    this.perceiveScents();
    this.perceiveSnow();
    this.perceivePuppy();
    this.perceivePeople(dt);
    if (this.pullDoor && shiba.behavior !== 'shopPull') this.pullDoor = null; // she let it go
    // (Dragged: the owner walking her through it. Pulling against you standing isn't.)
    const against = owner.heading * (shiba.x - owner.x) < 0; // (she's behind, holding out)
    shiba.think(dt, owner.walking ? leash.strain : 0, against, this.time);

    // 3. Free motion.
    let desired = shiba.desiredVelocity({
      ownerVelocity: owner.velocity,
      heading: shiba.heading,
      offset: shiba.x - owner.x,
      toTarget: shiba.targetX === null ? 0 : shiba.targetX - shiba.x,
      trotOffset: this.sharingUmbrella ? TUNING.rain.umbrellaHeel : TUNING.shiba.trotOffset,
      t: shiba.phaseTime,
    });
    // Out of breath: nobody's stopping her, so off she goes back the way you came.
    if (owner.exhausted && shiba.behavior === 'trot' && !shiba.screaming)
      desired = this.ledHeading * TUNING.owner.ledSpeed;
    const maxV = TUNING.shiba.maxSpeed;
    const accel = shiba.screaming ? TUNING.scream.brake : TUNING.shiba.accel;
    shiba.velocity = approach(shiba.velocity, clamp(desired, -maxV, maxV), accel * dt);
    this.waitForGreeting();
    owner.x += owner.velocity * dt;
    shiba.x += shiba.velocity * dt;

    // 4. Leash: inextensible rope, resolved as a weighted tug-of-war.
    this.snapped = false;
    this.solveLeash(dt);
    this.checkHold();

    // 5. Facing, once this tick's motion is settled: she never walks backward. (Dug in or
    // dragged on the leash she skids backward, which is the point.)
    shiba.faceWhereGoing(
      shiba.restFacing,
      !shiba.dugIn && leash.strain <= TUNING.shiba.draggedStrain,
    );
  }

  /** This building's door, if she could go in from where she is (it needn't be the nearest). */
  doorInReach(chunk: number): { chunk: number; x: number; kind: ShopKind } | null {
    if (this.visit) return null;
    const { x } = doorAt(this.seed, chunk);
    if (Math.abs(x - this.owner.x) > TUNING.shops.enterRange) return null;
    return { chunk, x, kind: shopAt(this.seed, chunk).kind };
  }

  /** The shop door she's standing at (she can go in), or null. */
  get doorNearby(): { chunk: number; x: number; kind: ShopKind } | null {
    if (this.visit) return null;
    // Miwa pulling for a door: that's the one (within the leash), even if you're nearer another.
    const p = this.pulling ? this.pullDoor : null;
    if (p && Math.abs(p.x - this.owner.x) <= TUNING.leash.length + 0.3) return p;
    return nearestDoor(this.seed, this.owner.x, TUNING.shops.enterRange);
  }

  /** The shop they're standing outside. */
  private doorOf({ chunk }: Ask): { chunk: number; x: number; kind: ShopKind } {
    return { chunk, x: doorAt(this.seed, chunk).x, kind: shopAt(this.seed, chunk).kind };
  }

  /** The door she's refused (no going in till you've been to another shop), if any. */
  /** She'd come into a shop now: she isn't busy fighting you over something. */
  get willComeIn(): boolean {
    const { shiba } = this;
    return (
      !shiba.screaming &&
      (shiba.behavior === 'trot' ||
        shiba.behavior === 'lured' ||
        shiba.behavior === 'snub' ||
        shiba.behavior === 'takeCover' ||
        shiba.behavior === 'shopPull' ||
        shiba.behavior === 'paw' ||
        shiba.behavior === 'pet' ||
        shiba.behavior === 'drill' ||
        shiba.behavior === 'wish')
    );
  }

  get refusedDoorChunk(): number | null {
    return this.refusedDoor;
  }

  /** She's locked onto a shop door and wants in. */
  get pulling(): boolean {
    return this.shiba.behavior === 'shopPull' && this.pullDoor !== null;
  }

  private tryEnter(door: { chunk: number; x: number; kind: ShopKind }): void {
    const { shiba } = this;
    // The door she's refused: it's no, there and then, until you've been to another shop
    // or a treat changes her mind.
    const again = door.chunk === this.refusedDoor;
    if (this.barred.has(door.chunk)) {
      this.events.push({ type: 'doorBarred', kind: door.kind });
      return;
    }
    if (again || !this.willComeIn) {
      this.events.push(
        again
          ? { type: 'doorRefused', kind: door.kind }
          : { type: 'enterBlocked', behavior: shiba.behavior },
      );
      return;
    }
    // Into another shop with the last one's goods: that settles that.
    if (this.theft && this.theft.chunk !== door.chunk) this.getAway();
    // Going in because she asked to: she's delighted. Otherwise she may balk at the door.
    const eager = this.pulling && this.pullDoor!.chunk === door.chunk;
    if (this.paw) this.shaken(); // (nice to have met you)
    if (this.pet) this.petOver();
    if (shiba.behavior === 'takeCover' || shiba.behavior === 'shopPull')
      shiba.loseTarget(this.time);
    if (shiba.behavior !== 'trot') shiba.force('trot');
    this.chasing = null;
    this.chasingBirds = null;
    this.greeting = null;
    this.stoodFor = 0;
    this.pawAt = Math.max(this.pawAt, this.time + TUNING.paw.settle); // (out again: a moment first)
    this.pullDoor = null;
    this.doorsSeen.add(door.chunk);
    const S = TUNING.shops;
    // Back at the one she refused, after another shop (shopping there or not): she goes.
    const forgiven = this.forgivenDoor === door.chunk;
    if (forgiven) this.forgivenDoor = null;
    // (With company, or something in her mouth, she'd follow you anywhere.)
    // (And where they know her, she knows them: she's dying to go in.)
    // (And if you've said you'll help somebody, she won't stand in the way.)
    const { swapping } = this;
    const helping = swapping?.chunk === door.chunk && !swapping.got;
    const cheerful = helping || this.taken || this.regulars.has(door.chunk);
    // (A shiba friend sits and waits outside; a butterfly or a pigeon won't come in.)
    if (this.company && !inMouth(this.company.kind) && !this.company.friend) this.partWith('left');
    const balk =
      this.shopWhims &&
      !cheerful &&
      !eager &&
      !forgiven &&
      this.shopRng.chance(
        S.balkChance[shopClass(door.kind)] * lerp(S.balkMood[0], S.balkMood[1], shiba.mood),
      );
    this.visit = {
      phase: 'approach',
      t: 0,
      doorX: door.x,
      chunk: door.chunk,
      kind: door.kind,
      onward: this.owner.heading,
      eager,
      balk,
      // She waits on whichever side of the door she's already on (no doubling back).
      side: shiba.x >= door.x ? 1 : -1,
    };
  }

  /** Walk to the door; going in, a moment inside, coming out (beats: view/doorChoreo.ts). */
  private stepVisit(dt: number, input: InputFrame): void {
    const v = this.visit!;
    const { owner, shiba, leash } = this;
    const S = TUNING.shops;
    v.t += dt;
    for (const k of ['enter', 'pet', 'act'] as const) this.buffered[k] = 0; // (not saved for after)
    shiba.phaseDuration = Math.max(shiba.phaseDuration, shiba.phaseTime + 1); // no new whims
    // Owner: to the door, walking like a person: a normal pace, then a firm stop over the
    // last step, landing on the door exactly. Miwa: just behind her, then in after her.
    const toDoor = v.doorX - owner.x;
    const far = v.phase === 'approach' && Math.abs(toDoor) > S.enterRange;
    const pace = Math.min(
      far ? TUNING.owner.walkSpeed : S.approachSpeed,
      Math.max(S.approachMinSpeed, Math.sqrt(2 * S.approachDecel * Math.abs(toDoor))),
    );
    // She sets off the way she always does (easing up to speed, owner.accel), not at a
    // standing jump: her legs blend into the stride as she speeds up, and a body already
    // at full speed would glide her first step on straight legs.
    const step = approach(owner.velocity, Math.sign(toDoor) * pace, TUNING.owner.accel * dt);
    const ownerV =
      Math.abs(toDoor) <= Math.abs(step) * dt && Math.sign(step) === Math.sign(toDoor)
        ? toDoor / dt
        : step;
    owner.velocity = v.phase === 'approach' ? ownerV : 0;
    owner.walking = Math.abs(owner.velocity) > 0.05;
    if (owner.walking) owner.heading = owner.velocity > 0 ? 1 : -1;
    // Miwa waits just behind her, then lines up on the door to follow her in.
    const atDoor =
      v.phase === 'inside' || v.phase === 'out' || (v.phase === 'in' && v.t >= S.followAt);
    const outSide =
      v.phase === 'out' && v.t >= S.outAsideAt
        ? v.t >= S.outAheadAt
          ? S.outAhead
          : S.outAside
        : 0;
    // (A few steps along to it first? She trots beside you.)
    const shibaTarget = atDoor
      ? v.doorX + owner.heading * outSide
      : far
        ? owner.x + Math.sign(toDoor) * TUNING.shiba.trotOffset
        : v.doorX + v.side * S.doorGap;
    const wantV = clamp((shibaTarget - shiba.x) * 3, -S.followSpeed, S.followSpeed);
    shiba.velocity = approach(shiba.velocity, wantV, TUNING.shiba.accel * dt);
    owner.x += owner.velocity * dt;
    shiba.x += shiba.velocity * dt;
    shiba.faceWhereGoing(owner.heading);
    leash.distance = Math.abs(shiba.x - owner.x);
    leash.taut = false;
    leash.strain = 0;
    leash.tension = 0;

    switch (v.phase) {
      case 'approach': {
        const settled =
          Math.abs(owner.x - v.doorX) < 0.005 && // (she lands on it exactly: see ownerV)
          Math.abs(shiba.x - shibaTarget) < 0.1 &&
          Math.abs(shiba.velocity) < 0.4;
        if (far) v.t = 0;
        if (settled || v.t > 6) {
          if (settled) owner.x = v.doorX; // (the last few mm: under a pixel)
          v.t = 0;
          if (v.balk) {
            // She won't: plants her feet and looks away from the door.
            v.phase = 'balk';
            shiba.force('plant', 'active');
            this.events.push({ type: 'shopBalk', kind: v.kind });
            this.react('nope');
          } else {
            v.phase = 'in';
            this.events.push({ type: 'shopEnter', kind: v.kind });
          }
        }
        break;
      }
      case 'balk': {
        shiba.facing = v.side; // turned away from the door
        shiba.phaseTime = 0; // (held for as long as the standoff lasts)
        // Counterplay: a treat changes her mind.
        if (input.treatPressed && this.treats > 0) {
          this.giveTreat();
          shiba.force('trot');
          v.phase = 'in';
          v.t = 0;
          this.events.push({ type: 'shopEnter', kind: v.kind });
        } else if (input.move !== 0 || input.enterPressed || v.t >= S.balkTime) {
          // Walk on (or wait her out): the errand's off. You can come back later.
          if (input.treatPressed) this.giveTreat(); // (no treats left: say so)
          shiba.force('trot');
          this.visit = null;
          this.refusedDoor = v.chunk;
          this.events.push({ type: 'shopGiveUp', kind: v.kind });
        } else if (input.treatPressed) {
          this.giveTreat(); // out of treats: the HUD says so
        }
        break;
      }
      case 'in':
        if (v.t >= S.inTime) {
          v.phase = 'inside';
          v.t = 0;
          v.paying = this.theft !== null;
          // (Her eye's on the cheese: nobody gets to feed her first.)
          v.tempted = this.theftRng.chance(TUNING.theft.chance) && this.couldSteal(v);
          v.fed =
            this.feedRng.chance(S.feedChance[shopClass(v.kind)]) &&
            !v.tempted &&
            !inMouth(this.company?.kind) &&
            !v.paying;
          // (They'd have given her something, but word gets round.)
          const wary = this.barred.size > 0;
          // (And some have known her since before today.)
          const knows = this.regulars.get(v.chunk);
          if (knows === 'owed') {
            v.regular = 'owed';
            v.fed = false;
          } else if (knows === 'fond' && !wary && !v.paying && !inMouth(this.company?.kind)) {
            v.regular = 'fond';
            v.fed = true;
          }
          v.snubbed = wary && !v.regular && (v.fed || v.kind === 'pet');
          v.fed &&= !wary;
          v.gift = v.snubbed || v.regular === 'owed' ? 'browse' : this.shopGift(v.kind);
          if (v.regular === 'fond') this.pocketTreats(TUNING.past.savedTreats);
          if (v.fed) {
            shiba.mood = Math.min(1, shiba.mood + S.fedMood);
            shiba.bond = Math.min(100, shiba.bond + S.fedBond);
          }
          shiba.mood = Math.min(1, shiba.mood + S.visitMood[shopClass(v.kind)]);
          // Bought in here (into the basket); it's ticked off the list once they're out.
          // Unless they're out of it: then it's another shop of this kind.
          const needed = this.needs(v.kind);
          const { swapping } = this;
          const forThem = swapping?.chunk === v.chunk && !swapping.got;
          v.soldOut =
            needed &&
            !forThem && // (they've seen it in the window)
            (this.soldOutDoors.has(v.chunk) ||
              (this.outOf.has(v.kind) && !this.soldOutKinds.has(v.kind)));
          if (v.soldOut) {
            this.soldOutDoors.add(v.chunk);
            this.soldOutKinds.add(v.kind);
          }
          v.gag = this.rollGag(v);
          v.turn = this.rollTurn(v);
          v.stolen = v.gag !== null && STOLEN.has(v.gag) && v.kind === gagShop(v.gag);
          v.buying = (needed || forThem) && !v.soldOut && !v.stolen;
          v.forThem = forThem && v.buying;
          const moment = v.fed || v.soldOut || v.regular || v.snubbed || v.paying || v.turn;
          v.pace = v.gag ? 'gag' : moment ? 'moment' : needed || forThem ? 'buying' : 'looking';
          if (v.eager) {
            shiba.mood = Math.min(1, shiba.mood + S.eagerMood);
            shiba.bond = Math.min(100, shiba.bond + S.eagerBond);
          }
        }
        break;
      case 'inside':
        if (v.turn === 'broke' && !v.crashed && v.t >= S.turns.crashAt) {
          v.crashed = true;
          this.events.push({ type: 'shopCrash' });
        }
        if (v.t >= S.insideTime[v.pace ?? 'looking']) {
          v.phase = 'out';
          v.t = 0;
        }
        break;
      case 'out':
        // Squared up to the street, she'll turn the way she's going on (the view turns
        // her at its turnSide beat): onward, or whichever way you're holding.
        owner.heading = input.move !== 0 ? input.move : v.onward;
        if (v.t >= S.outTime) {
          const also = v.turn && this.takeTurn(v, v.turn);
          if (v.buying) this.buy(v.kind);
          const { swapping } = this;
          if (v.forThem && swapping) {
            swapping.got = true;
            this.askEvent(swapping, 'bought');
          }
          if (v.soldOut) this.events.push({ type: 'soldOut', kind: v.kind });
          this.events.push({
            type: 'shopExit',
            kind: v.kind,
            chunk: v.chunk,
            gift: v.gift ?? 'browse',
            fed: v.fed === true,
            gag: v.gag ?? null,
            snubbed: v.snubbed === true,
            turn: v.turn ?? undefined,
            also: also ?? undefined,
            regular: v.regular,
          });
          if (v.regular) this.regulars.delete(v.chunk);
          if (v.regular === 'owed') shiba.delight(TUNING.past.settleMood, TUNING.past.settleBond);
          this.visit = null;
          shiba.force('trot');
          if (v.paying) this.settle('paid');
          if (v.stolen) this.steal(v);
          if (v.turn === 'stays') this.stayPut(v.chunk);
        }
        break;
    }
  }

  /** Something comes of most visits, good or bad: what it'll be this time (once a shop). */
  private rollTurn(v: ShopVisit): ShopTurn | null {
    const T = TUNING.shops.turns;
    // (Always the same rolls a visit, so one walk's luck doesn't shift another's.)
    const roll = this.turnRng.next();
    const pick = this.turnRng.next();
    const more = this.seconds === v.chunk;
    this.seconds = this.backTo = null;
    if (more) {
      v.fed = true;
      return 'meal';
    }
    if (this.nextTurn) {
      const turn = this.nextTurn;
      this.nextTurn = v.gag = null;
      v.fed = turn in T.fed;
      return turn;
    }
    const been = this.turned.has(v.chunk);
    this.turned.add(v.chunk);
    if (!this.shopWhims || been || v.paying || v.stolen) return null;
    if (v.regular || v.snubbed || v.soldOut || (v.gift !== 'browse' && !v.fed)) return null;
    const odds = new Map(Object.entries(v.fed ? T.fed : T.other)) as Map<ShopTurn, number>;
    if (!v.fed && roll >= T.chance) return null;
    if (this.treats >= TUNING.shops.treatsMax) odds.delete('gift');
    if (!this.other(v.kind)) odds.delete('item');
    if (this.minutesLeft < T.lateAt) odds.delete('chat');
    let at = pick * [...odds.values()].reduce((a, b) => a + b, 0);
    const turn = [...odds].find(([, w]) => (at -= w) < 0)?.[0] ?? null;
    if (turn && v.gag) {
      this.gagsDone.delete(v.gag); // (one thing at a time)
      v.gag = null;
    }
    return turn;
  }

  /** Something else you still need: what they might have in here too. */
  private other(kind: ShopKind): ShopKind | null {
    return this.list.find((e) => !e.got && e.kind !== kind)?.kind ?? null;
  }

  /** …and what it does for you, or costs. Returns what else they had for you, if anything. */
  private takeTurn(v: ShopVisit, turn: ShopTurn): ShopKind | null {
    const { shiba, owner } = this;
    const T = TUNING.shops.turns;
    const minute = this.deadline / this.deadlineMinutes;
    if (turn === 'meal') shiba.heelLeft = Math.max(shiba.heelLeft, T.heel);
    else if (turn === 'gift') this.pocketTreats(1);
    else if (turn === 'clock') this.lost -= T.minutes.clock * minute;
    else if (turn === 'chat') this.lost += T.minutes.chat * minute;
    else if (turn === 'broke')
      owner.strength = Math.max(
        Math.min(owner.strength, T.strengthLeft),
        owner.strength - T.strength,
      );
    else if (turn === 'back') this.backTo = { chunk: v.chunk, x: v.doorX, kind: v.kind };
    else if (turn === 'item') {
      const kind = this.other(v.kind);
      if (kind) this.buy(kind);
      return kind;
    }
    return null;
  }

  /** That was the best meal of her life, and she's not going anywhere. */
  private stayPut(chunk: number): void {
    this.shiba.force('plant', 'active');
    this.shiba.phaseDuration = TUNING.shops.turns.stays;
    this.staysAt = chunk;
  }

  /** Won't leave the place that fed her. */
  get staying(): boolean {
    return this.staysAt !== null && this.shiba.behavior === 'plant';
  }

  /** Pulling to go back in for more. */
  get wantsSeconds(): boolean {
    return this.pulling && this.pullDoor!.chunk === this.seconds;
  }

  /** A little way on, and she's still thinking about it. */
  private perceiveBack(): void {
    const { shiba, owner, backTo: door } = this;
    if (this.staysAt !== null && shiba.behavior !== 'plant') this.staysAt = null;
    if (this.seconds !== null && shiba.behavior === 'trot') this.seconds = null;
    if (!door) return;
    const T = TUNING.shops.turns;
    const off = Math.abs(shiba.x - door.x);
    if (off > T.backAt[1]) this.backTo = null;
    if (off < T.backAt[0] || off > T.backAt[1] || Math.abs(owner.x - door.x) < T.backOwner) return;
    if (shiba.behavior !== 'trot' || shiba.recovering || shiba.screaming || shiba.focused) return;
    this.backTo = null;
    this.pullDoor = door;
    this.seconds = door.chunk;
    shiba.fixate(door.x, 'shopPull');
    this.events.push({ type: 'shopPull', kind: door.kind, chunk: door.chunk });
    this.react('excited');
  }

  /** She has it in her mouth and they're out on the street: now what? */
  private steal(v: ShopVisit): void {
    const { kind, chunk } = v;
    this.theft = { kind, chunk, x: v.doorX, needed: this.needs(kind) };
    this.shiba.absorbed = true;
    this.events.push({ type: 'theft', kind, chunk, needed: this.theft.needed });
  }

  /** Far enough from the shop and nobody's coming: they've got away with it. */
  private stepTheft(): void {
    const { theft, owner } = this;
    const H = TUNING.theft;
    const away = theft !== null && !this.visit && owner.heading * (owner.x - theft.x) > 0;
    owner.hurry = away || this.police?.state === 'chasing' ? H.hurry : 1;
    if (away && Math.abs(owner.x - theft.x) >= H.awayAt) this.getAway();
  }

  private getAway(): void {
    if (!this.theft) return;
    const { chunk, kind, needed } = this.theft;
    this.barred.add(chunk);
    this.settle('away');
    if (this.policeRng.chance(TUNING.police.chance))
      this.policeAt = this.time + this.policeRng.range(...TUNING.police.after);
    if (needed) this.buy(kind); // (in a manner of speaking)
  }

  /** Debug, tests: here they come. */
  callPolice(): void {
    this.policeAt = this.time;
  }

  /** Stopped by the Shiba police: nothing to do but stand there, find a treat, or run. */
  get halted(): boolean {
    return this.police?.state === 'stop';
  }

  /** While they are, that's all the buttons do. */
  private stopped(input: InputFrame): InputFrame {
    const { police, asking } = this;
    if (asking) {
      if (input.move === 0 || asking.t > TUNING.asks.grace) asking.holding = false;
      const screamPressed = this.chatting && input.screamPressed;
      const { actPressed } = input;
      return { ...EMPTY_INPUT, move: asking.holding ? 0 : input.move, screamPressed, actPressed };
    }
    if (!police || !this.halted) return input;
    if (input.move === 0 || police.t > TUNING.police.grace) police.holding = false;
    if (input.treatPressed && this.treats > 0) {
      this.treats--;
      this.treatAt = this.time;
      this.letGo('bribed');
    }
    return { ...EMPTY_INPUT, move: police.holding ? 0 : input.move };
  }

  private letGo(how: 'ticket' | 'bribed' | 'ran'): void {
    this.police?.go(how === 'ran' ? 'chasing' : 'leaving', this.shiba.x);
    this.shiba.absorbed = this.taken;
    this.events.push({ type: 'police', how });
  }

  /** Nothing else going on. */
  private get calm(): boolean {
    const { shiba, owner } = this;
    return !this.visit && !owner.exhausted && !shiba.screaming && shiba.behavior === 'trot';
  }

  /** The gossip's got hold of you. */
  get chatting(): boolean {
    return this.asking?.ask.kind === 'gossip';
  }

  /** What they've got to spare, if it's still on the list (else the next thing that is). */
  spare(ask: Ask): ShopKind | null {
    const here = shopAt(this.seed, ask.chunk).kind;
    if (!ask.what || !this.needs(ask.what))
      ask.what = this.list.find((e) => !e.got && e.kind !== here)?.kind ?? null;
    return ask.what;
  }

  /** Whoever you've said you'd help, till that's settled. */
  get swapping(): Ask | null {
    return this.asks.find((a) => a.told && !a.done && this.spare(a) !== null) ?? null;
  }

  /** …and you have it, to take to them. */
  get owed(): Ask | null {
    const { swapping } = this;
    return swapping?.got && !this.visit && !this.won && !this.timeUp ? swapping : null;
  }

  /** …and you haven't been in for it yet: that door. */
  get errandDoor(): { chunk: number; x: number; kind: ShopKind } | null {
    const { swapping } = this;
    if (!swapping || swapping.got || this.visit || this.won || this.timeUp) return null;
    return this.doorOf(swapping);
  }

  /** You'll help him! Only words: the shop's for you to walk to. (And Miwa won't stand in the way.) */
  private agree(ask: Ask): void {
    ask.told = true;
    this.agreedAt = this.time;
    if (this.refusedDoor === ask.chunk) this.refusedDoor = null;
    this.askEvent(ask, 'agreed');
  }

  private agreedAt = -Infinity;

  private beginAsk(ask: Ask): void {
    this.asking = { ask, t: 0, spot: this.owner.x, holding: true, heardAt: null };
    this.shiba.absorbed = true;
    this.askEvent(ask, 'start');
  }

  private askEvent(ask: Ask, how: AskHow, treats?: number): void {
    if (how !== 'start' && how !== 'agreed' && how !== 'bought') ask.done = true;
    const { kind, chunk, what } = ask;
    this.events.push({ type: 'ask', kind, how, chunk, what, treats });
  }

  private endAsk(how: AskHow, treats?: number): void {
    const { asking } = this;
    if (!asking) return;
    this.asking = null;
    this.shiba.absorbed = this.taken;
    this.askEvent(asking.ask, how, treats);
  }

  /** Theirs for them, and yours for you. */
  private swap(ask: Ask): void {
    const what = this.spare(ask);
    if (!what) return;
    this.askEvent(ask, 'done');
    this.buy(what);
  }

  private stepAsks(dt: number): void {
    const { owner, shiba, asking } = this;
    const A = TUNING.asks;
    if (this.tip && !this.needs(this.tip.kind)) this.tip = null;
    if (!asking) {
      for (const ask of this.asks) {
        if (ask.done) continue;
        const off = Math.abs(ask.x - owner.x);
        // (Walked off without going in: he'll ask again, if you're back.)
        if (ask.kind === 'swap' && !ask.got && !this.visit && off > A.swap.leftAt) ask.told = false;
        if (ask.kind !== 'gossip') continue;
        if (shiba.screaming && off < TUNING.finds.tellFrom) this.askEvent(ask, 'shooed');
        else if (off < A.gossip.near && this.askable && !shiba.recovering) this.beginAsk(ask);
      }
      return;
    }
    asking.t += dt;
    if (this.won || this.timeUp) return this.endAsk('left');
    if (shiba.screaming) return this.endAsk('shooed');
    if (shiba.behavior !== 'trot') shiba.force('trot', 'active');
    if (asking.holding) asking.spot = owner.x;
    const chat = this.chatting;
    if (Math.abs(owner.x - asking.spot) > A.leftAt) {
      const G = A.gossip;
      if (chat)
        owner.strength = Math.max(
          Math.min(owner.strength, G.strengthLeft),
          owner.strength - G.strength,
        );
      this.endAsk('left');
    } else if (asking.t >= (chat ? (asking.heardAt ?? Infinity) + A.gossip.takes : A.photo.takes)) {
      this.lost += (A[chat ? 'gossip' : 'photo'].minutes * this.deadline) / this.deadlineMinutes;
      const treats = chat ? undefined : this.pocketTreats(A.photo.treats);
      if (chat) this.takeTip(); // (she'd know)
      this.endAsk('done', treats);
    }
  }

  /** Free to stop for somebody: nothing in her mouth, nobody after you, nothing else going on. */
  private get askable(): boolean {
    const { company } = this;
    const free = !company || company.kind === 'butterfly' || company.kind === 'friend';
    return free && this.calm && !this.play && !this.theft && !this.police && !this.pet && !this.paw;
  }

  /** The nearest shop with something still on the list, that will have her. */
  private nearestNeeded(): { chunk: number; x: number; kind: ShopKind } | null {
    let best: { chunk: number; x: number; kind: ShopKind } | null = null;
    for (let chunk = 1; chunk * FACADE_CHUNK_M < this.routeLength; chunk++) {
      const { kind } = shopAt(this.seed, chunk);
      if (!this.needs(kind) || this.soldOutDoors.has(chunk) || this.barred.has(chunk)) continue;
      const { x } = doorAt(this.seed, chunk);
      if (!best || Math.abs(x - this.owner.x) < Math.abs(best.x - this.owner.x))
        best = { chunk, x, kind };
    }
    return best;
  }

  /** Debug hook: this one, at the next person along. */
  spawnAsk(kind: AskKind): Ask | null {
    const { shiba } = this;
    const p = this.people
      .filter((o) => (o.x - shiba.x) * shiba.heading > 6) // (still off the screen)
      .sort((a, b) => Math.abs(a.x - shiba.x) - Math.abs(b.x - shiba.x))[0];
    if (!p) return null;
    // (There's only ever one of each kind about.)
    for (const old of this.asks.filter((a) => a.chunk === p.chunk || a.kind === kind))
      this.asks.splice(this.asks.indexOf(old), 1);
    this.pawSeen.add(p.chunk);
    const what = kind === 'swap' ? (this.list.find((e) => !e.got)?.kind ?? null) : null;
    const ask = { kind, chunk: p.chunk, x: p.x, done: false, what, told: false, got: false };
    this.spare(ask);
    this.asks.push(ask);
    return ask;
  }

  private stepPolice(dt: number): void {
    const { shiba, owner } = this;
    const P = TUNING.police;
    const calm = this.calm && !this.asking;
    if (this.policeAt !== null && this.time >= this.policeAt && calm && !this.theft) {
      this.policeAt = null;
      if (this.minutesLeft > P.lateAt && !this.won)
        this.police = new Officer(shiba.x + owner.heading * P.from, owner.heading);
    }
    const { police } = this;
    if (!police) return;
    police.step(dt, shiba.x, shiba.velocity, owner.x);
    const over = this.won || this.timeUp;
    if (police.state === 'coming') {
      if (over) police.go('leaving', shiba.x);
      else if (calm && !this.pet && !this.paw && !shiba.recovering && police.near(shiba.x)) {
        police.go('stop');
        shiba.absorbed = true;
        this.events.push({ type: 'police', how: 'halt' });
      }
    } else if (police.state === 'stop') {
      if (shiba.behavior !== 'trot') shiba.force('trot', 'active'); // (this comes first)
      if (police.holding || police.spot === null) police.spot = owner.x;
      if (Math.abs(owner.x - police.spot) > P.ranAt) {
        owner.strength = Math.max(
          Math.min(owner.strength, P.strengthLeft),
          owner.strength - P.strength,
        );
        this.letGo('ran');
      } else if (police.t >= P.write) {
        this.lost += (P.minutes * this.deadline) / this.deadlineMinutes;
        this.barred.clear();
        this.letGo('ticket');
      }
    } else if (police.state === 'chasing' && police.t >= P.chase) police.go('leaving', shiba.x);
    else if (police.state === 'leaving' && Math.abs(police.x - shiba.x) > P.gone)
      this.police = null;
  }

  private settle(how: 'paid' | 'away'): void {
    const { theft, shiba } = this;
    const H = TUNING.theft;
    if (!theft) return;
    this.theft = null;
    this.owner.hurry = 1;
    shiba.absorbed = this.taken;
    if (how === 'paid') shiba.delight(H.paidMood, H.paidBond);
    this.events.push({ type: 'theftEnd', kind: theft.kind, chunk: theft.chunk, how });
  }

  /** There's something in here she'd walk off with (once a walk; and not with her mouth full). */
  private couldSteal({ kind, chunk, paying }: ShopVisit): boolean {
    if (!this.shopWhims || paying || inMouth(this.company?.kind)) return false;
    if (this.regulars.has(chunk) || [...this.gagsDone].some((g) => STOLEN.has(g))) return false;
    return GAGS[kind].some((g) => STOLEN.has(g));
  }

  /** Does she get up to something in here? Not if she's been fed, or has her mouth full. */
  private rollGag(v: ShopVisit): GagId | null {
    // (Always the same two rolls a visit, so one walk's luck doesn't shift another's.)
    const roll = this.gagRng.next();
    const pick = this.gagRng.next();
    const stole = [...this.gagsDone].some((g) => STOLEN.has(g));
    const left = GAGS[v.kind].filter((g) => !this.gagsDone.has(g) && !(stole && STOLEN.has(g)));
    let gag: GagId | null = null;
    if (this.nextGag) gag = this.nextGag;
    else if (!v.fed && !v.soldOut && !v.paying && !inMouth(this.company?.kind) && left.length) {
      gag = left[Math.floor(pick * left.length)]!;
      // (Where she's done it before, they've got their eye on her.)
      const does = STOLEN.has(gag)
        ? v.tempted === true && v.regular !== 'owed'
        : roll < TUNING.shops.gagChance;
      if (!does) gag = null;
    }
    this.nextGag = null;
    if (gag) this.gagsDone.add(gag);
    return gag;
  }

  /** Back out of a shop on the list: tick it off; the last one wins the walk. */
  private buy(kind: ShopKind): void {
    const entry = this.list.find((e) => e.kind === kind && !e.got);
    if (!entry) return;
    entry.got = true;
    const left = this.list.filter((e) => !e.got).length;
    this.events.push({ type: 'bought', kind, left });
    if (left === 0 && !this.won && !this.timeUp) {
      this.won = true;
      this.wonAt = this.time;
      this.events.push({ type: 'listDone', time: this.time });
    }
  }

  /**
   * Debug: end the walk now, the way it really ends. Won: everything left on the list
   * is bought (each ticked off, then listDone). Not: the clock runs out (timeUp).
   */
  debugFinish(won: boolean): void {
    if (this.won || this.timeUp) return;
    if (won) for (const e of this.list.filter((x) => !x.got)) this.buy(e.kind);
    else {
      this.timeUp = true;
      this.events.push({ type: 'timeUp' });
    }
  }

  /** What the shop does for them (applied once they're inside). */
  private shopGift(kind: ShopKind): ShopGift {
    const S = TUNING.shops;
    switch (kind) {
      case 'pet':
        this.treats = Math.max(this.treats, S.treatsMax);
        return 'treats';
      case 'cafe':
      case 'tea':
        this.owner.strength = this.owner.endurance; // a hot drink: back on her feet
        return 'coffee';
      default:
        return 'browse';
    }
  }

  /** Walking past a shop she loves, she may lock onto its door (shopPull). */
  private perceiveShops(): void {
    const { shiba } = this;
    const S = TUNING.shops;
    if (
      !this.shopWhims ||
      shiba.behavior !== 'trot' ||
      shiba.recovering ||
      shiba.screaming ||
      shiba.focused ||
      this.weather.raining
    )
      return;
    const door = nearestDoor(
      this.seed,
      shiba.x + shiba.heading * S.pullPerceive * 0.5,
      S.pullPerceive * 0.5,
    );
    if (!door || this.doorsSeen.has(door.chunk) || this.barred.has(door.chunk)) return;
    if ((door.x - shiba.x) * shiba.heading <= 0) return;
    this.doorsSeen.add(door.chunk);
    if (shiba.heelLeft > 0) return; // (walking nicely: straight past)
    const moodK = lerp(S.pullMood[0], S.pullMood[1], this.shiba.mood);
    if (!this.shopRng.chance(S.pullChance[shopClass(door.kind)] * moodK)) return;
    this.pullDoor = door;
    shiba.fixate(door.x, 'shopPull');
    this.events.push({ type: 'shopPull', kind: door.kind, chunk: door.chunk });
    this.react('excited');
  }

  /**
   * A fresh scent on a post just ahead: she goes over and reads it (one at a time, with
   * a rest between). Not in the rain (she has other worries) or mid-anything else.
   */
  private perceiveScents(): void {
    const { shiba } = this;
    const K = TUNING.scent;
    if (
      shiba.behavior === 'scent' &&
      shiba.phase === 'active' &&
      shiba.targetX !== null &&
      Math.abs(shiba.x - shiba.targetX) < K.readAt
    )
      shiba.sniffedTarget = true; // (there: reading it)
    if (shiba.behavior !== 'trot' || shiba.recovering || shiba.screaming || this.weather.raining)
      return;
    for (const spot of this.scentSpots) {
      if (!spot.fresh || spot.read) continue;
      const ahead = (spot.x - shiba.x) * shiba.heading;
      if (ahead <= 0 || ahead >= K.perceive) continue;
      // (Somebody's glove will keep till she's done with whatever she's thinking about.)
      if (shiba.focused && (spot.find === 'glove' || spot.find === 'wallet')) continue;
      spot.read = true; // (noticed: she reads it now, or lets it go)
      // (Something lying there is worth a look however lately she read one.)
      const nicely = shiba.heelLeft > 0 || this.time - this.lastScentAt < K.rest;
      if ((nicely && !spot.find) || shiba.focused) return;
      this.goToRead(spot);
      return;
    }
  }

  private goToRead(spot: ScentSpot): void {
    const { shiba } = this;
    if (shiba.behavior === 'scent' && this.reading === spot) return; // (on it)
    spot.read = true;
    this.reading = spot;
    this.noseTime = 0;
    this.lastScentAt = this.time;
    const side = Math.sign(spot.x - shiba.x) || shiba.heading;
    shiba.fixate(spot.x - side * TUNING.scent.noseGap, 'scent');
    this.events.push({ type: 'scentSpotted', x: spot.x, find: spot.find });
  }

  private goToKittens(cat: Cat): void {
    const { shiba } = this;
    if (shiba.behavior === 'greet' && this.visiting === cat) return;
    cat.noticed = true;
    const side = Math.sign(cat.x - shiba.x) || shiba.heading;
    shiba.fixate(cat.x - side * TUNING.finds.boxGap, 'greet');
    shiba.lookX = cat.x;
    this.visiting = cat;
    this.events.push({ type: 'kittensSpotted', id: cat.id });
    this.react('curious');
  }

  /** Lost, or too shy to come out: somebody who needs her. */
  private goToHelp(dog: NpcDog): void {
    const { shiba } = this;
    if (shiba.behavior === 'greet' && this.greeting === dog) return;
    dog.noticed = true;
    const alone = dog.lost ? 'lost' : 'shy';
    this.events.push({ type: 'dogSpotted', id: dog.id, temperament: dog.temperament, alone });
    shiba.fixate(dog.noseSpot(shiba.x), 'greet');
    shiba.lookX = dog.x;
    this.greeting = dog;
    this.shyWait = 0;
    this.react('curious');
  }

  /** She'd leave what she's doing for something special (and you've the breath for it). */
  private get ready(): boolean {
    const { shiba, owner } = this;
    return !this.visit && !owner.exhausted && !shiba.screaming && DROPS.has(shiba.behavior);
  }

  /** Whatever's worth stopping for close by: anything out of the ordinary first, then the nearest. */
  private specials(): { it: Special; go: () => void }[] {
    const { x } = this.shiba;
    // (On an errand for somebody, there's a way to go: the hellos can wait.)
    const errand = this.takeBack !== null || this.errandDoor !== null;
    const far = (s: { it: Special }) => Math.abs(s.it.x - x);
    const { tellFrom } = TUNING.finds;
    return this.things()
      .filter((s) => (s.it.passer !== undefined || far(s) < tellFrom) && !(errand && isHello(s.it)))
      .sort((a, b) => Number(isHello(a.it)) - Number(isHello(b.it)) || far(a) - far(b));
  }

  /** …and anywhere on the street, if Miwa's free to go and see. */
  private things(): { it: Special; go: () => void }[] {
    if (this.theft || this.won || this.timeUp || !this.ready) return [];
    const all: { it: Special; go: () => void }[] = [];
    for (const cat of this.cats)
      if (cat.kittens && !cat.kittensOut)
        all.push({
          it: { kind: 'kittens', x: cat.x, hiding: cat.kittensHid },
          go: () => this.goToKittens(cat),
        });
    // (Anybody can look at kittens. But she can't pick up one thing while seeing to another,
    // or in the middle of a game; a friend who's just along for the walk can go home.)
    const { company } = this;
    const free = !company || company.kind === 'butterfly' || company.kind === 'friend';
    const spots = free && !this.play ? this.scentSpots : [];
    for (const spot of spots)
      if (spot.find && !spot.found && !this.weather.raining && isLying(spot.find))
        all.push({ it: { kind: spot.find, x: spot.x }, go: () => this.goToRead(spot) });
    for (const stick of free && !this.play && !this.weather.raining ? this.sticks : [])
      if (!stick.taken)
        all.push({ it: { kind: 'stick', x: stick.x }, go: () => this.goToStick(stick) });
    for (const dog of free && !this.play ? this.dogs : [])
      if ((dog.lost || dog.shy) && dog.treatAt === null)
        all.push({
          it: { kind: dog.lost ? 'puppy' : 'shy', x: dog.x },
          go: () => this.goToHelp(dog),
        });
    if (free && !this.play && !this.police)
      for (const ask of this.asks) {
        if (ask.done || ask.kind === 'swap') continue;
        const go = () => {
          if (!this.asking) this.beginAsk(ask);
          if (this.chatting) this.asking!.heardAt = this.asking!.t; // (you've said you'll listen)
        };
        all.push({ it: { kind: ask.kind, x: ask.x, ask }, go });
      }
    if (free && !this.play) this.hellos(all);
    if (free && !this.play) this.traces(all);
    // (What you have for him changes hands whatever Miwa's carrying.)
    const { owed } = this;
    if (owed) all.push({ it: { kind: 'swap', x: owed.x, ask: owed }, go: () => this.swap(owed) });
    return all;
  }

  /** Everybody there is to say hi to: people, dogs, her friends, and any cat who's still there. */
  private hellos(all: { it: Special; go: () => void }[]): void {
    const { owner, shiba, friends } = this;
    const H = TUNING.hello;
    const about = (x: number) =>
      Math.abs(x - shiba.x) < TUNING.finds.tellFrom && (x - owner.x) * owner.heading > -H.past;
    // (Nobody's shaking hands with a shop's thief.)
    for (const p of this.barred.size ? [] : this.people) {
      if (!about(p.x) || this.greeted.has(p.chunk)) continue;
      if (this.regulars.get(p.chunk) === 'owed') continue;
      if (this.asks.some((a) => a.chunk === p.chunk && !a.done)) continue;
      if (this.unasked === p.chunk) continue; // (they've something to tell you: see `traces`)
      const go = () => {
        if (this.paw?.chunk !== p.chunk) this.offerPaw(p.chunk, p.x, p.side, TUNING.paw.gap);
      };
      all.push({ it: { kind: 'person', x: p.x, gift: this.giftFrom(p) }, go });
    }
    // (Somebody walking by, while they're still coming this way.)
    const { passer: p } = this;
    const { passer: P } = H;
    const off = p ? (p.x - shiba.x) * -p.dir : 0;
    const coming = p?.dir === -shiba.heading && off > P.gap && off < P.tellFrom;
    if (p && !p.met && !this.barred.size && (coming || p.stopAt !== null))
      all.push({
        it: { kind: 'person', x: p.stopAt ?? p.x, gift: this.giftFrom(p), passer: p.n },
        go: () => this.goToPasser(p),
      });
    for (const dog of this.dogs) {
      if (dog.lost || dog.shy || dog.met || !about(dog.x)) continue;
      const { friend } = dog;
      if (friend) {
        const f = friends.find((o) => o.dog === dog)!;
        if (f.walked || f.state !== 'sitting') continue;
      }
      const it: Special = { kind: friend ? 'friend' : 'dog', x: dog.x };
      if (friend) it.friend = friend;
      all.push({ it, go: () => this.goToDog(dog) });
    }
    for (const cat of this.cats)
      if (cat.state === 'sitting' && !cat.kittens && !cat.friend && about(cat.x))
        all.push({ it: { kind: 'cat', x: cat.x }, go: () => this.goToCat(cat) });
  }

  /** Whoever's seen the kitten, if you haven't heard yet. */
  private get unasked(): number | null {
    const { hunt } = this;
    return hunt && !hunt.told ? hunt.witness : null;
  }

  /** Where it's hiding, for all you know. */
  get kittenHides(): number | null {
    const { hunt } = this;
    if (!hunt || hunt.gone || hunt.carried || hunt.owner?.happy) return null;
    return hunt.step === 'hiding' || hunt.told ? hunt.planter : null;
  }

  /** Where the girl who's lost it is, once you've got it. */
  get kittenHome(): { x: number } | null {
    const { hunt } = this;
    return hunt?.carried ? hunt.owner : null;
  }

  /** What there is of the missing kitten today. */
  private traces(all: { it: Special; go: () => void }[]): void {
    const { hunt, unasked, kittenHides } = this;
    if (!hunt) return;
    const p = this.people.find((o) => o.chunk === unasked);
    if (p && !this.barred.size) {
      const go = () => {
        if (this.paw?.chunk !== p.chunk) this.offerPaw(p.chunk, p.x, p.side, TUNING.paw.gap);
      };
      all.push({ it: { kind: 'witness', x: p.x }, go });
    }
    if (this.weather.raining) return; // (it washes the prints away, and nobody's out in it)
    const { clue, step } = hunt;
    if (clue !== null && !hunt.told && (step === 'poster' || step === 'prints'))
      all.push({ it: { kind: step, x: clue }, go: () => this.noseTo(clue) });
    if (kittenHides !== null)
      all.push({ it: { kind: 'hiding', x: kittenHides }, go: () => this.noseTo(kittenHides) });
  }

  /** Over goes Miwa's nose: at the foot of the poster, in the prints, or at the planter. */
  private noseTo(x: number): void {
    const { shiba } = this;
    if (shiba.behavior === 'scent' && this.tracking?.x === x) return;
    this.reading = null;
    this.tracking = { x, for: x === this.kittenHides ? TUNING.kitten.waits : TUNING.kitten.looks };
    this.noseTime = 0;
    const side = Math.sign(x - shiba.x) || shiba.heading;
    const gap = x === this.kittenHides ? TUNING.kitten.standsOff : TUNING.scent.noseGap;
    shiba.fixate(x - side * gap, 'scent');
    this.react('curious');
  }

  /** How near it is to daring to come out (0..1). */
  get kittenDares(): number {
    const { tracking } = this;
    if (!tracking || tracking.x !== this.kittenHides) return 0;
    return Math.min(1, this.noseTime / tracking.for);
  }

  /** You're near enough to put a treat down for it. */
  private get kittenNear(): number | null {
    const { kittenHides: x, tracking } = this;
    if (x === null) return null;
    if (tracking?.x === x || this.saidYes?.it.kind === 'hiding') return x;
    const { special: it } = this;
    return it?.kind === 'hiding' && this.inReach(it) ? x : null;
  }

  private tempt(x: number): void {
    this.treats--;
    this.treatAt = this.time;
    this.kittenTreat = true;
    this.events.push({ type: 'kitten', what: 'treat', x });
    if (!this.saidYes && this.tracking?.x !== x)
      this.sayYes({ kind: 'hiding', x }, () => this.noseTo(x));
  }

  private stepHunt(dt: number): void {
    const { hunt, shiba, tracking } = this;
    if (!hunt) return;
    const K = TUNING.kitten;
    if (hunt.hopsDown > 0 && (hunt.hopsDown -= dt) <= 0) {
      const cat = kittenAt(hunt.landsAt, 0);
      cat.friend = true;
      this.cats.push(cat);
    }
    const hides = this.kittenHides;
    if (shiba.screaming && hides !== null && Math.abs(hides - shiba.x) < K.hears) {
      hunt.gone = true;
      this.tracking = null;
      const cat = kittenAt(hides, 0);
      this.cats.push(cat);
      cat.scare(shiba.x);
      this.events.push({ type: 'kitten', what: 'scared', x: hides });
      return;
    }
    if (!tracking) return;
    if (shiba.behavior !== 'scent') {
      this.tracking = null; // (walked on, or something came up: back down it goes)
      return;
    }
    if (!shiba.sniffedTarget) return;
    if (this.kittenTreat && tracking.x === hides) {
      this.kittenTreat = false;
      this.noseTime = Math.max(this.noseTime, tracking.for - K.tempted);
    }
    if ((this.noseTime += dt) < tracking.for) return;
    this.tracking = null;
    shiba.satisfied(this.time);
    if (tracking.x === hides) {
      hunt.carried = true;
      shiba.delight(K.foundMood, K.foundBond);
      this.events.push({ type: 'kitten', what: 'found', x: hides });
    } else {
      hunt.told = true;
      shiba.delight(K.clueMood, K.clueBond);
      const what = hunt.step === 'poster' ? 'poster' : 'prints';
      this.events.push({ type: 'kitten', what, x: tracking.x });
    }
  }

  /** The girl who's lost it, right here; and there it is in your basket. */
  private handingOver(): Job | null {
    const { kittenHome: home, owner, theft } = this;
    if (!home || theft || Math.abs(home.x - owner.x) > TUNING.kitten.calls) return null;
    const it: Special = { kind: 'witness', x: home.x };
    // (From further off, you walk up to her first.)
    return { id: 'give', x: home.x, it, go: () => this.sayYes(it, () => this.bringHome()) };
  }

  private bringHome(): void {
    const { shiba } = this;
    const hunt = this.hunt!;
    const girl = hunt.owner!;
    const K = TUNING.kitten;
    // (Down beside her, on the far side from Miwa if that's clear of the door.)
    const clear = (s: number) =>
      clearOfDoors(this.seed, girl.x + s * K.besideHer, 0.2, 0) !== null ? s : 0;
    const far = shiba.x > girl.x ? -1 : 1;
    hunt.landsAt = girl.x + (clear(far) || clear(-far) || far) * K.besideHer;
    hunt.carried = false;
    girl.happy = true;
    hunt.hopsDown = K.hops;
    shiba.delight(K.homeMood, K.homeBond);
    this.events.push({ type: 'kitten', what: 'home', x: girl.x });
  }

  /** What somebody has for you just now: always something you've a use for. */
  private giftFrom({ gift = 'cheer' }: Pick<Stander, 'gift'>): HelloGift {
    const useless =
      (gift === 'treat' && this.treats >= TUNING.shops.treatsMax) ||
      (gift === 'rest' && this.owner.strength > TUNING.hello.restBelow) ||
      (gift === 'tip' && (this.tip !== null || !this.nearestNeeded()));
    return useless ? 'cheer' : gift;
  }

  /** Hi! And there it is. */
  private meet(chunk: number): void {
    if (this.greeted.has(chunk)) return;
    this.greeted.add(chunk);
    this.pawSeen.add(chunk);
    const p = this.people.find((o) => o.chunk === chunk);
    if (p && this.unasked === chunk) {
      const { hunt, shiba } = this;
      hunt!.told = true;
      shiba.delight(TUNING.kitten.clueMood, TUNING.kitten.clueBond);
      this.events.push({ type: 'kitten', what: 'told', x: p.x, chunk, known: hunt!.known });
    } else if (p) this.gets(p, chunk);
  }

  /** What they had for you is yours. */
  private gets(p: Pick<Stander, 'gift'>, chunk: number | null): void {
    const { owner, shiba } = this;
    const H = TUNING.hello;
    const gift = this.giftFrom(p);
    const treats = gift === 'treat' ? this.pocketTreats(1) : 0;
    if (gift === 'rest') owner.strength = Math.min(owner.endurance, owner.strength + H.rest);
    if (gift === 'tip') this.takeTip();
    if (gift === 'cheer') {
      shiba.delight(H.cheer, 0);
      shiba.heelLeft = Math.max(shiba.heelLeft, H.heel);
    }
    this.events.push({ type: 'hello', chunk, gift, treats });
  }

  /** Over to whoever's stopped for her. */
  private goToPasser(p: Passer): void {
    const { shiba } = this;
    if (shiba.behavior === 'greet' && this.withPasser === p) return;
    p.hail(shiba.x);
    const side = Math.sign(p.stopAt! - shiba.x) || shiba.heading;
    shiba.fixate(p.stopAt! - side * TUNING.hello.passer.gap, 'greet');
    shiba.lookX = p.stopAt!;
    this.withPasser = p;
    this.noseTime = 0;
    this.react('love');
  }

  /** People walking by: along they come, round anybody at a door, and off again. */
  private stepPasser(dt: number): void {
    const { owner, shiba, visit, passer: p } = this;
    const P = TUNING.hello.passer;
    if (!p) {
      this.atDoor = visit?.phase === 'in';
      if (!this.sociable || visit || (this.nextPasser -= dt) > 0) return;
      const n = this.passers++;
      const kinds = Object.keys(P.gifts) as HelloGift[];
      const gift = kinds[this.passRng.weightedIndex(kinds.map((k) => P.gifts[k]))]!;
      const { heading } = owner;
      const x = owner.x + heading * P.from;
      this.passer = new Passer(n, walkerRole(this.seed, n), x, -heading as -1 | 1, gift);
      return;
    }
    // (She's about to step up to a door: does she wait for them?)
    const going = visit?.phase === 'in';
    if (going && !this.atDoor) this.doorHold = holdFor(visit, p.x, p.dir, p.pace);
    this.atDoor = going;
    p.step(dt, paceBy(p.x, p.dir, p.pace, doorTraffic(visit, owner.x, this.doorHold)));
    if (this.withPasser === p) {
      if (shiba.behavior !== 'greet') this.withPasser = null;
      else if (Math.abs(shiba.x - shiba.targetX!) < TUNING.dogs.noseTolerance && p.v === 0) {
        shiba.sniffedTarget = true;
        if ((this.noseTime += dt) >= P.sniffFor) {
          p.met = true;
          this.withPasser = null;
          this.gets(p, null);
          shiba.satisfied(this.time);
        }
      }
    }
    if (this.withPasser !== p && this.saidYes?.it.passer !== p.n) p.goOn();
    if (Math.abs(p.x - owner.x) <= P.gone) return;
    this.passer = null;
    this.doorHold = 0;
    this.nextPasser = this.passRng.range(...P.every);
  }

  /** Debug: somebody comes along now. */
  spawnPasser(): void {
    this.nextPasser = 0;
  }

  /** Where the next shop you need is; and it isn't out of it. */
  private takeTip(): void {
    this.tip = this.nearestNeeded();
    if (this.tip) this.outOf.delete(this.tip.kind);
  }

  /** Over to say hello, because you've stopped for it. */
  private goToDog(dog: NpcDog): void {
    const { shiba } = this;
    if (shiba.behavior === 'greet' && this.greeting === dog) return;
    if (!dog.noticed) {
      dog.noticed = true;
      this.events.push({ type: 'dogSpotted', id: dog.id, temperament: dog.temperament });
    }
    dog.answered = true; // (no screaming match: she's come in peace)
    shiba.fixate(dog.noseSpot(shiba.x), 'greet');
    shiba.lookX = dog.x;
    this.greeting = dog;
    this.react(dog.friend || !dog.big ? 'love' : 'curious');
  }

  private goToCat(cat: Cat): void {
    const { shiba } = this;
    if (shiba.behavior === 'greet' && this.visiting === cat) return;
    cat.noticed = true;
    const side = Math.sign(cat.x - shiba.x) || shiba.heading;
    shiba.fixate(cat.x - side * TUNING.hello.cat.gap, 'greet');
    shiba.lookX = cat.x;
    this.visiting = cat;
    this.noseTime = 0;
    this.react('curious');
  }

  /** Taken up with somebody, or something in her mouth: nothing else matters to her. */
  private get taken(): boolean {
    const { company } = this;
    if (this.theft) return true;
    if (!company) return false;
    // (Most of her friends are just good company. Mochi's the one who keeps her calm.)
    return company.kind !== 'friend' || company.friend?.id === 'mochi';
  }

  /** The friend who's along, if one is, and what that does for you. */
  get pal(): FriendId | null {
    const { company } = this;
    return company?.kind === 'friend' ? (company.friend?.id ?? null) : null;
  }

  private stepPal(dt: number): void {
    const { company, owner, shiba, pal } = this;
    const P = TUNING.finds.powers;
    if (!pal || this.visit) return;
    if (pal === 'goma') {
      if (!this.tip) this.takeTip();
    } else if (pal === 'kinako') {
      shiba.mood = Math.min(1, shiba.mood + P.kinako.mood * dt);
      if (!owner.exhausted)
        owner.strength = Math.min(owner.endurance, owner.strength + P.kinako.strength * dt);
    } else if (pal === 'kuro') {
      const { x } = company!.friend!;
      const near = (o: { x: number }) => Math.abs(o.x - x) < P.kuro.guards;
      for (const cat of this.cats)
        if (near(cat) && !friendly(cat) && !cat.meeting && !cat.kittens && cat.scare(x)) {
          this.events.push({ type: 'catFled', id: cat.id }, { type: 'guarded', what: 'cat' });
        }
      for (const birds of this.birds)
        if (near(birds) && !birds.rider && birds.flush(x)) {
          this.events.push({ type: 'birdsFlew', id: birds.id }, { type: 'guarded', what: 'birds' });
        }
      for (const dog of this.dogs)
        if (near(dog) && dog.temperament === 'yappy' && !dog.met) {
          dog.met = dog.noticed = true;
          this.events.push({ type: 'guarded', what: 'dog' });
        }
    }
  }

  /** What you've said yes to, till it's seen to. */
  private saidYes: Seeing | null = null;
  get seeing(): Special | null {
    return this.saidYes?.it ?? null;
  }

  /** Yes to that! There and then if it's close, else as soon as you've walked up to it. */
  private sayYes(it: Special, go: () => void): void {
    const { passer } = this;
    if (passer && it.passer === passer.n) {
      passer.hail(this.shiba.x);
      it = { ...it, x: passer.stopAt! };
    }
    this.saidYes = { it, go, held: this.pressing !== 0, doing: null, t: 0 };
    // (She's been told who it's for: it's no surprise when she gets there ahead of you.)
    for (const cat of this.cats) if (cat.x === it.x) cat.noticed = true;
    for (const dog of this.dogs) if (dog.x === it.x) dog.noticed = dog.answered = true;
    if (this.closeTo(it) || this.owner.exhausted) this.beginSeeing(this.saidYes);
    else {
      if (!this.isAt(it)) this.dropIt(); // (come on, this way)
      this.keepToIt();
    }
  }

  /** Nothing else on her mind on the way there. */
  private keepToIt(): void {
    const { shiba } = this;
    const { onTheWay } = TUNING.finds;
    shiba.heelLeft = Math.max(shiba.heelLeft, onTheWay);
    shiba.focusLeft = Math.max(shiba.focusLeft, onTheWay);
  }

  /** Close enough to start on it. (The gossip likes you right there.) */
  private closeTo(it: Special): boolean {
    const near =
      it.kind === 'gossip'
        ? TUNING.asks.gossip.near
        : it.x === this.kittenHome?.x
          ? TUNING.kitten.reach
          : TUNING.finds.standWithin;
    return Math.abs(it.x - this.owner.x) <= near;
  }

  private beginSeeing(s: Seeing): void {
    const { shiba } = this;
    if (!this.isAt(s.it)) this.dropIt();
    s.go();
    const { behavior } = shiba;
    if (behavior === 'scent' || behavior === 'greet' || behavior === 'wish' || behavior === 'paw')
      s.doing = behavior;
    else this.saidYes = null; // (that's that; or whoever it is has you now)
  }

  /** She's gone to it already, off her own bat. */
  private isAt(it: Special): boolean {
    const { shiba, wish } = this;
    const at = (o: { x: number } | null | undefined) => o?.x === it.x;
    if (shiba.behavior === 'scent') return at(this.reading) || at(this.tracking);
    if (shiba.behavior === 'greet')
      return at(this.greeting) || at(this.visiting) || this.withPasser?.stopAt === it.x;
    if (shiba.behavior === 'paw') return at(this.paw);
    return shiba.behavior === 'wish' && wish?.showing?.at === 'stick' && at(wish.stick);
  }

  /** Whatever she was up to, that's enough of it. */
  private dropIt(): void {
    const { shiba } = this;
    if (this.paw) this.shaken();
    if (this.pet) this.petOver();
    if (shiba.behavior !== 'trot') shiba.force('trot');
    shiba.recoverLeft = 0;
    shiba.recoverKind = null;
    this.greeting = this.visiting = this.reading = this.withPasser = null;
    this.tracking = null;
    if (this.wish) this.wish.showing = null;
  }

  /**
   * You've pressed the button for something: the owner walks up to it and waits there while Miwa
   * sees to it. The walk still held down from before doesn't count; pressed again, you're off.
   */
  private seeTo(dt: number, input: InputFrame): InputFrame {
    const { saidYes: s, owner, shiba } = this;
    if (!s) return input;
    const F = TUNING.finds;
    s.t += dt;
    const off = s.it.x - owner.x;
    if (input.move === 0) s.held = false;
    const leaving = !s.held && input.move !== 0 && (s.doing !== null || input.move * off < 0);
    const winded = owner.exhausted && !s.doing; // (else she's leading you there)
    const over = s.doing
      ? shiba.behavior !== s.doing
      : s.it.x !== this.kittenHome?.x &&
        !this.things().some(({ it }) => it.kind === s.it.kind && it.x === s.it.x);
    if (leaving || over || this.visit || this.halted || winded || s.t > F.seeFor) {
      this.saidYes = null;
      return input;
    }
    // (Pressing it twice is still one yes. And the door can wait.)
    const rest = { ...input, actPressed: false, enterPressed: false };
    if (!s.doing) {
      if (!this.closeTo(s.it)) {
        this.keepToIt();
        return { ...rest, move: off > 0 ? 1 : -1 };
      }
      this.beginSeeing(s);
      if (!s.doing) return { ...rest, move: 0 };
    }
    // She takes as long as it takes, and you give her the leash to get there.
    const met = !this.visiting && !this.withPasser && shiba.sniffedTarget;
    if (shiba.phase === 'active' && !(s.doing === 'greet' && met))
      shiba.phaseDuration = Math.max(shiba.phaseDuration, shiba.phaseTime + 0.5);
    const short = (shiba.targetX ?? owner.x) - owner.x;
    const reaches = Math.abs(short) <= TUNING.leash.length - F.slack;
    return { ...rest, move: reaches ? 0 : short > 0 ? 1 : -1 };
  }

  /** What the arrow and the words are about, if it isn't a door. */
  get special(): Special | null {
    if (this.saidYes) return this.saidYes.it;
    // (While the button's for a door, or for whoever's missing something, that's all there is to it.)
    const job = this.job();
    return job ? (job.it ?? null) : (this.specials()[0]?.it ?? null);
  }

  /** Where to take what she's found, till that's settled. */
  get takeBack(): { kind: 'glove' | 'puppy'; x: number } | null {
    const { company, pupOwner, gloveOwner } = this;
    if (this.visit) return null;
    if (company?.kind === 'puppy' && pupOwner && !pupOwner.happy)
      return { kind: 'puppy', x: pupOwner.x };
    if (company?.kind === 'glove' && gloveOwner && !gloveOwner.happy)
      return { kind: 'glove', x: gloveOwner.x };
    return null;
  }

  /** Near enough to it to stop: she can get there on her leash. */
  inReach(it: Special): boolean {
    return Math.abs(it.x - this.owner.x) <= TUNING.finds.standWithin;
  }

  /** What the action button would do now, if anything (the view has the words for it). */
  get deed(): Pick<Job, 'id' | 'x' | 'off' | 'it'> | null {
    return this.job();
  }

  /** …and what going in would, at the door you're at. The two never get in each other's way. */
  get doorDeed(): { id: DoorDeed; chunk: number; x: number } | null {
    if (this.visit || this.won || this.timeUp || this.halted || this.saidYes || this.asking)
      return null;
    const door = this.doorNearby;
    // (Not in there: she's refused it, or they won't have her. And not if she's busy.)
    if (!door || door.chunk === this.refusedDoor || this.barred.has(door.chunk)) return null;
    if (!this.willComeIn) return null;
    const { swapping, theft } = this;
    const errand = swapping?.chunk === door.chunk && !swapping.got;
    const id = theft?.chunk === door.chunk ? 'pay' : errand ? 'buy' : 'enter';
    return { id, chunk: door.chunk, x: door.x };
  }

  /**
   * The one thing there is to do out here; the mark's over it. Somebody to help (or with something to
   * give them) comes before anything, from as far off as you can see the mark; then whatever's out of
   * the ordinary; then whoever there is to say hi to.
   */
  private job(): Job | null {
    const { owner, asking } = this;
    if (this.visit || this.won || this.timeUp || this.halted || this.saidYes) return null;
    if (asking) {
      const hear = () => (asking.heardAt = asking.t);
      return this.chatting && asking.heardAt === null
        ? { id: 'listen', x: asking.ask.x, go: hear }
        : null;
    }
    const { shyMet } = this;
    if (shyMet) return this.sharing(shyMet);
    const handing = this.handingOver();
    if (handing) return handing;
    if (this.gloveInReach) return { id: 'give', x: this.gloveOwner!.x, go: () => this.giveBack() };
    const who = this.stranger;
    if (who) return { id: 'ask', x: who.x, go: () => this.askWhose(who) };
    const help = this.gentlemanJob() ?? this.puppyJob();
    if (help) return help;
    const off = (x: number) => Math.abs(x - owner.x);
    const all = this.specials().filter(({ it }) => !it.hiding);
    const near = all
      .filter(({ it }) => this.inReach(it))
      .sort(
        (a, b) => Number(isHello(a.it)) - Number(isHello(b.it)) || off(a.it.x) - off(b.it.x),
      )[0];
    // (With something to take back, that's where you're off to.)
    const next = near ?? (this.takeBack ? undefined : all[0]);
    if (!next) return null;
    const { it, go } = next;
    if (it.kind === 'shy') return this.sharing(this.dogs.find((d) => d.x === it.x)!);
    return { id: DEEDS[it.kind], x: it.x, it, go: () => this.sayYes(it, go) };
  }

  /**
   * The gentleman who can't go in himself: Help (he tells you what he's after), and once you have
   * it, Give. It's between you and him, so it's there whatever Miwa's up to and however tired you
   * are; and before any door, so the arrow never hops off him as you pass one.
   */
  private gentlemanJob(): Job | null {
    const { owner, shiba } = this;
    const ask = this.asks.find((a) => a.kind === 'swap' && !a.done);
    if (!ask || this.theft || (ask.told && !ask.got)) return null;
    if (!this.spare(ask) || (!ask.got && this.barred.has(ask.chunk))) return null;
    const off = Math.abs(ask.x - owner.x);
    if (Math.min(off, Math.abs(ask.x - shiba.x)) >= TUNING.finds.tellFrom) return null;
    const it: Special = { kind: 'swap', x: ask.x, ask };
    const give = () => {
      if (this.closeTo(it) || !this.ready) this.swap(ask);
      else this.sayYes(it, () => this.swap(ask));
    };
    const go = ask.got ? give : () => this.agree(ask);
    return { id: ask.got ? 'give' : 'help', x: ask.x, it, go };
  }

  /**
   * A lost puppy: Miwa would leave anything for her, a sulk or a cat too, and let go of whatever
   * she's carrying. (Not somebody's glove or wallet: one errand at a time.) Out of breath, she leads.
   */
  private puppyJob(): Job | null {
    const { owner, shiba, company } = this;
    const dog = this.dogs.find((d) => d.lost && d.treatAt === null);
    if (!dog || this.theft || this.police || (company && LOST.has(company.kind))) return null;
    const off = Math.abs(dog.x - owner.x);
    if (Math.min(off, Math.abs(dog.x - shiba.x)) >= TUNING.finds.tellFrom) return null;
    const it: Special = { kind: 'puppy', x: dog.x };
    const go = () => {
      this.play?.end(false);
      this.play = null;
      if (this.company) this.partWith('left');
      this.sayYes(it, () => this.goToHelp(dog));
    };
    return { id: 'help', x: dog.x, it, go };
  }

  /** The door you're at, if there's no going in just now: Miwa won't, or they won't have her. */
  get noGo(): number | null {
    // (Digging her heels in on the step.)
    if (this.visit) return this.visit.phase === 'balk' ? this.visit.chunk : null;
    if (this.won || this.timeUp || this.halted || this.asking || this.saidYes) return null;
    const door = this.doorNearby;
    return door && !this.doorDeed ? door.chunk : null;
  }

  private sharing(dog: NpcDog): Job {
    const off = this.treats === 0;
    const it: Special = { kind: 'shy', x: dog.x };
    const hello = () => {
      if (this.greeting !== dog) this.goToHelp(dog);
    };
    const go = () => (off ? hello() : this.sayYes(it, () => this.shareTreat(dog)));
    return { id: 'share', x: dog.x, off, it, go };
  }

  /** Returns and clears events produced since the last call. */
  drainEvents(): SimEvent[] {
    const out = this.events;
    this.events = [];
    return out;
  }

  snapshotInto(s: SimSnapshot): SimSnapshot {
    s.ownerX = this.owner.x;
    s.shibaX = this.shiba.x;
    return s;
  }

  /** A cat or pigeons `ahead` m off: you see them first; has she, by now? */
  private sees(it: Cat | Birds, ahead: number, within: number, dt: number): boolean {
    const V = TUNING.sight;
    if (ahead <= 0 || ahead >= V.from) return false;
    if (it.seen === 0) it.warned = ahead >= V.warnFrom;
    it.seen += dt;
    this.shiba.unaware ||= it.warned;
    return ahead < V.close || (ahead < within && (it.seen >= V.notice || !it.warned));
  }

  /** Sitting cats ahead of her (in the walking direction) can set her off. */
  private perceive(dt: number): void {
    const { shiba } = this;
    // (In her recover beat she lets things pass: they're noticed once she's over it.)
    shiba.unaware = false;
    if (shiba.behavior !== 'trot' || shiba.recovering || shiba.screaming) return;
    for (const cat of this.cats) {
      if (cat.state !== 'sitting' || cat.noticed) continue;
      const ahead = (cat.x - shiba.x) * shiba.heading;
      if (this.sees(cat, ahead, TUNING.cats.perceive, dt)) {
        if (cat.kittens && !cat.kittensHid && !shiba.focused) {
          this.goToKittens(cat);
          return;
        }
        cat.noticed = true;
        // (This one likes dogs: she's coming over herself, unless it's one in a mood.)
        if (friendly(cat) && shiba.moodState !== 'grumpy') {
          this.goToCat(cat);
          cat.comeOver();
          this.events.push({ type: 'catComes', id: cat.id });
          return;
        }
        // (Just had a treat: she only has eyes for your pocket.)
        const tempting = cat.traits.tempting && !shiba.focused && !cat.kittens && !friendly(cat);
        if (tempting) {
          shiba.fixate(cat.x);
          this.chasing = cat;
        } else {
          shiba.force('snub', 'active'); // a cat? beneath her
        }
        this.events.push({ type: 'catSpotted', id: cat.id, ignored: !tempting });
        this.react(tempting ? 'excited' : 'ignore');
        return;
      }
    }
    for (const birds of this.birds) {
      if (birds.state !== 'pecking' || birds.noticed) continue;
      const ahead = (birds.x - shiba.x) * shiba.heading;
      if (!this.sees(birds, ahead, TUNING.birds.perceive, dt)) continue;
      birds.noticed = true;
      const tempting = birds.traits.tempting && !shiba.focused;
      if (tempting) {
        shiba.fixate(birds.x); // a lunge: the same chase, cut short once they're up
        this.chasingBirds = birds;
      }
      this.events.push({ type: 'birdsSpotted', id: birds.id, ignored: !tempting });
      this.react(tempting ? 'excited' : 'ignore');
      return;
    }
    for (const dog of this.dogs) {
      if (dog.noticed) continue;
      // (In the middle of a game: she'll leave them to it, and say hello if they're back in time.)
      if (dog.friend && this.friends.find((f) => f.dog === dog)?.state !== 'sitting') continue;
      const ahead = (dog.x - shiba.x) * shiba.heading;
      if (ahead <= 0 || ahead >= TUNING.dogs.perceive) continue;
      // Somebody who needs her: that beats a treat, if she isn't seeing to somebody already.
      const alone = dog.lost ? 'lost' : dog.shy ? 'shy' : undefined;
      if (alone && shiba.absorbed) continue;
      if (alone) {
        this.goToHelp(dog);
        return;
      }
      dog.noticed = true;
      this.events.push({ type: 'dogSpotted', id: dog.id, temperament: dog.temperament });
      if (dog.temperament === 'friendly') {
        const D = TUNING.dogs;
        const like =
          D.greetBase + shiba.mood * D.greetMoodWeight + (D.sizeRef - dog.size) * D.sizeWeight;
        if ((this.dogRng.chance(like) || dog.friend) && !shiba.focused) {
          shiba.fixate(dog.noseSpot(shiba.x), 'greet');
          shiba.lookX = dog.x;
          this.greeting = dog;
          this.react(dog.friend || dog.size < D.loveMaxSize ? 'love' : 'curious');
        } else if (dog.friend) {
          this.react('love'); // (busy, or in company already: a friend's never snubbed)
        } else {
          shiba.force('snub', 'active');
          if (dog.big && !shiba.focused) {
            // Big dogs make her uneasy: ears back, a grumble, a little mood lost.
            shiba.mood = Math.max(0, shiba.mood - D.waryMood);
            this.react('wary');
          } else {
            this.react('ignore');
          }
        }
      }
      return;
    }
  }

  /** All that snow! Every so often it's too much for her. */
  private perceiveSnow(): void {
    const { shiba, time } = this;
    const N = TUNING.snow;
    if (!this.snowy || time < this.snowAt) return;
    if (shiba.behavior !== 'trot' || shiba.focused || shiba.recovering || shiba.screaming) return;
    if (this.doorNearby) return; // (not on your way into a shop)
    this.snowAt = time + this.snowRng.range(...N.every);
    // (The first time, always the zoomies.)
    const zoom = !this.snowed || this.snowRng.chance(N.zoomies);
    this.snowed = true;
    shiba.force(zoom ? 'zoomies' : 'snowDive');
  }

  /** The puppy who's come along wants to play: a bow, and off they both go, round and round. */
  private perceivePuppy(): void {
    const { shiba, time, tagalong } = this;
    if (!tagalong || tagalong.state !== 'tagging' || time < this.playAt) return;
    if (shiba.behavior !== 'trot' || shiba.focused || shiba.recovering || shiba.screaming) return;
    if (this.doorNearby || this.weather.raining) return;
    this.playAt = time + this.pupRng.range(...TUNING.puppy.playEvery);
    this.events.push({ type: 'playBow', id: tagalong.dog.id });
    shiba.force('zoomies');
  }

  /** Somebody standing there! She likes to give people her paw; or you, if you're not going anywhere. */
  private perceivePeople(dt: number): void {
    if (this.backTo) return; // (all she can think about is that bowl)
    const { shiba, owner, time, weather } = this;
    const K = TUNING.paw;
    const standing = this.pressing === 0 && Math.abs(owner.velocity) < 0.05;
    this.stoodFor = standing ? this.stoodFor + dt : 0;
    if (!this.sociable) return;
    if (shiba.behavior !== 'trot' || shiba.recovering || shiba.screaming) return;
    if (shiba.focused || weather.raining || owner.exhausted) return;
    const { special } = this;
    if (special && !isHello(special) && this.inReach(special)) return; // (see to that first)
    for (const p of this.people) {
      if (this.pawSeen.has(p.chunk)) continue;
      const ahead = (p.x - shiba.x) * shiba.heading;
      if (ahead <= 0 || ahead >= K.perceive || time < this.pawAt) continue;
      // (Standing, you'd have her on too short a leash to get there: not till you come along.)
      const reach = Math.abs(p.x + p.side * K.gap - owner.x);
      if (reach > TUNING.leash.length - 0.1 && !(this.pressing * shiba.heading > 0)) continue;
      this.pawSeen.add(p.chunk);
      // (Not to a shopkeeper who's shaking a fist at her.)
      if (this.barred.size || this.regulars.get(p.chunk) === 'owed') return;
      if (!this.pawRng.chance(K.chance[shiba.moodState])) return;
      this.offerPaw(p.chunk, p.x, p.side, K.gap);
      return;
    }
    if (this.stoodFor < K.you.after || time < this.yourPawAt) return;
    this.offerPaw(null, owner.x, shiba.x >= owner.x ? 1 : -1, K.you.gap);
  }

  private offerPaw(chunk: number | null, x: number, side: -1 | 1, gap: number): void {
    this.paw = { chunk, x, side, given: false, t: 0 };
    this.shiba.fixate(x + side * gap, 'paw');
    this.shiba.lookX = x;
    this.shiba.sweet = chunk === null; // (for you: that's worth a word)
  }

  /** Debug hook: she'll give her paw to the next person she comes to, whoever it is. */
  nextPaw(): void {
    const { shiba } = this;
    const p = this.people
      .filter((o) => (o.x - shiba.x) * shiba.heading > 0.4)
      .sort((a, b) => Math.abs(a.x - shiba.x) - Math.abs(b.x - shiba.x))[0];
    if (p && Math.abs(p.x - shiba.x) < 4) this.offerPaw(p.chunk, p.x, p.side, TUNING.paw.gap);
  }

  /** Over she goes, down she sits, and up comes the paw. */
  private stepPaw(dt: number): void {
    const { paw, shiba, time } = this;
    if (!paw) return;
    const K = TUNING.paw;
    if (shiba.behavior !== 'paw') {
      this.paw = null; // (walked on, or something came up)
      return;
    }
    if (paw.chunk === null && this.pressing !== 0) {
      this.shaken(); // (you're off: so is she)
      return;
    }
    if (shiba.phase !== 'active') return;
    if (paw.given) {
      paw.t += dt;
      if (paw.t >= K.shakeFor) this.shaken();
    } else if (
      Math.abs(shiba.x - shiba.targetX!) < K.tolerance &&
      shiba.facing === (paw.x > shiba.x ? 1 : -1) // (turned round to them)
    ) {
      paw.given = true;
      shiba.sweet = true;
      this.stoodFor = 0;
      if (paw.chunk === null) this.yourPawAt = time + K.you.rest;
      else this.pawAt = time + K.rest;
      this.events.push({ type: 'pawGiven', chunk: paw.chunk });
    }
  }

  /** That's that: everybody's happier (if she got as far as giving it). */
  private shaken(): void {
    const { paw, shiba } = this;
    if (!paw) return;
    const { mood, bond } = paw.chunk === null ? TUNING.paw.you : TUNING.paw;
    if (paw.given) shiba.delight(mood, bond);
    if (paw.given && paw.chunk !== null) this.meet(paw.chunk);
    shiba.sniffedTarget = paw.given;
    this.paw = null;
    const due = shiba.praiseDue;
    shiba.satisfied(this.time);
    if (paw.given && due) shiba.earnPraise(); // (unless you've said so already)
  }

  /** She'd come and be stroked: any time but on strike (or with her mind on running). */
  get canPet(): boolean {
    const { shiba, owner, paw } = this;
    if (this.visit || this.pet || this.saidYes || this.asking || this.halted) return false;
    if (owner.exhausted || shiba.screaming) return false;
    if (shiba.behavior === 'paw') return paw?.given || paw?.chunk === null; // (what a good girl)
    return LEAVES.has(shiba.behavior);
  }

  /** A stroke would do her good (it's been a while since the last). */
  get petCounts(): boolean {
    return this.time >= this.petCountsAt;
  }

  /** Pressing her would get an answer, if only a "nope": she's in the middle of something. */
  get petMinded(): boolean {
    const { shiba } = this;
    if (this.canPet || this.pet) return true;
    if (this.visit || shiba.screaming || this.owner.exhausted) return false;
    return shiba.misbehaving;
  }

  /** Stroking her, you're standing: the walk still held down from before doesn't count. */
  private standFor(input: InputFrame): InputFrame {
    const { pet } = this;
    if (!pet) return input;
    if (input.move === 0) pet.held = false;
    return pet.held ? { ...input, move: 0 } : input;
  }

  /** You've pressed her, or the button. True if that settles it (else it's tried again, for a moment). */
  private askToPet(): boolean {
    const { shiba, owner, time, pet } = this;
    const K = TUNING.pet;
    if (pet) {
      // (More! It goes on a little longer.)
      if (pet.given && !pet.ducks && pet.t < K.most) pet.left = Math.max(pet.left, K.forS / 2);
      return true;
    }
    if (!this.canPet) {
      if (!this.petMinded) return false;
      if (time >= this.petNoAt) this.events.push({ type: 'petNo' });
      this.petNoAt = time + K.noEvery;
      return true;
    }
    const due = shiba.praiseDue;
    // (She's shaking hands with somebody: that's nicely done, and then over to you.)
    if (this.paw && this.paw.chunk !== null) this.shaken();
    // (Her paw's on your knee: she'd hardly duck now.)
    const asked = this.paw?.given === true;
    if (asked) shiba.delight(TUNING.paw.you.mood, TUNING.paw.you.bond);
    this.paw = null;
    // (Nor if it's what she's been asking for all along.)
    const longed = this.wish?.id === 'stroke' && this.wish.level > 0 && !this.wish.granted;
    const willing = asked || longed || due || shiba.focusLeft > 0;
    const ducks = this.petRng.chance(K.ducks[shiba.moodState]) && !willing;
    this.pet = {
      side: shiba.x >= owner.x ? 1 : -1,
      given: false,
      t: 0,
      left: ducks ? K.duckFor : K.forS,
      ducks,
      due,
      held: this.pressing !== 0,
      after: null,
    };
    this.events.push({ type: 'petStart', ducks });
    shiba.force('pet', asked ? 'active' : 'tell');
    this.aimPet();
    return true;
  }

  /** In front of you, looking up at you (you may still be coming to a stop). */
  private aimPet(): void {
    this.shiba.targetX = this.owner.x + this.pet!.side * TUNING.pet.gap;
    this.shiba.lookX = this.owner.x;
  }

  /** Over she comes and down she sits, and there's your hand. */
  private stepPet(dt: number, input: InputFrame): void {
    const { pet, shiba, owner, time } = this;
    if (!pet) return;
    const K = TUNING.pet;
    if (shiba.behavior !== 'pet') {
      this.pet = null;
      return;
    }
    const off = this.pressing !== 0 && !pet.held;
    if (off || shiba.screaming || owner.exhausted) {
      this.petOver();
      return;
    }
    this.aimPet();
    if (pet.ducks && !pet.given && shiba.focusLeft > 0) {
      pet.ducks = false; // (oh, well, if there's biscuits)
      pet.left = K.forS;
    }
    if (shiba.phase !== 'active') return;
    if (!pet.given) {
      const there =
        Math.abs(shiba.x - shiba.targetX!) < K.tolerance &&
        shiba.facing === -pet.side &&
        Math.abs(owner.velocity) < 0.05;
      if (!there || time - this.treatAt < K.afterTreat) return;
      pet.given = true;
      this.events.push({ type: 'petGiven', ducks: pet.ducks, mood: shiba.moodState });
      if (!pet.ducks) pet.after = shiba.praise(pet.due);
      return;
    }
    const before = pet.t;
    pet.t += dt;
    pet.left -= dt;
    if (!pet.ducks) {
      if (input.petHeld && pet.t < K.most) pet.left = Math.max(pet.left, K.reach);
      if (before < K.countsAt && pet.t >= K.countsAt) {
        const fresh = this.petCounts;
        if (fresh) {
          shiba.delight(K.mood, K.bond);
          this.petCountsAt = time + K.rest;
        }
        this.events.push({ type: 'petted', fresh, praised: pet.after !== null });
      }
    }
    if (pet.left <= 0) this.petOver();
  }

  private petOver(): void {
    const { pet, shiba, time } = this;
    if (!pet) return;
    this.pet = null;
    this.stoodFor = 0;
    this.yourPawAt = Math.max(this.yourPawAt, time + TUNING.paw.you.after * 2);
    this.events.push({ type: 'petEnd', ducks: pet.ducks });
    shiba.satisfied(time);
    if (pet.after) shiba.fussedOver(pet.after);
  }

  // ---------------------------------------------------------------- her secret wish

  /** Now's a good time to show you: she's trotting along, dry, with nothing in her mouth. */
  private get wishful(): boolean {
    const { shiba } = this;
    if (this.visit || this.won || this.timeUp || this.theft || this.owner.exhausted) return false;
    if (shiba.behavior !== 'trot' || shiba.recovering || shiba.screaming) return false;
    return !shiba.absorbed && !shiba.unaware && !this.weather.raining && !this.saidYes;
  }

  /** Something else coming up that she (and you) would be looking at. */
  private get diverted(): boolean {
    const { shiba } = this;
    const near = (x: number) => {
      const ahead = (x - shiba.x) * shiba.heading;
      return ahead > 0 && ahead < TUNING.wish.quiet;
    };
    return (
      this.cats.some((c) => c.state === 'sitting' && !c.noticed && near(c.x)) ||
      this.birds.some((b) => b.state === 'pecking' && !b.noticed && near(b.x)) ||
      this.dogs.some((d) => !d.noticed && near(d.x)) ||
      this.scentSpots.some((s) => s.fresh && !s.read && near(s.x))
    );
  }

  private stepWish(dt: number, input: InputFrame, from: number): void {
    const { wish: w, shiba, owner, time } = this;
    const W = TUNING.wish;
    if (!w) return;
    if (w.showing && shiba.behavior !== 'wish') w.showing = null;
    if (w.granted && w.showing?.at !== 'stick') return; // (another stick's still a stick)
    if (this.visit) w.nextAt = Math.max(w.nextAt, time + W.settle);
    if (w.level > 0) this.heed(w, input, from);
    if (!w.granted && time >= w.dueAt) return this.grant(w);
    const standing = this.pressing === 0 && Math.abs(owner.velocity) < 0.05;
    if (w.showing) return this.stepShowing(w, dt, standing);
    if (!this.wishful) return;
    if (w.id === 'stick') return this.stepStick(w);
    // (You've stopped? Then let's sit down and watch the world go by.)
    const settles = w.id === 'sit' && w.level > 0 && standing && this.stoodFor > W.sitAfter;
    if (settles) return this.show(w, null, false);
    if (time < w.nextAt || (this.diverted && time < w.nextAt + W.patience)) return;
    this.show(w, null);
    w.nextAt = time + this.wishRng.range(...W.every);
  }

  /** She shows you: a pose of her own for each wish (the view's job), standing where she is. */
  private show(w: Wish, at: 'stick' | 'back' | null, hint = true): void {
    const { shiba, owner, time } = this;
    w.showing = { at, still: 0 };
    w.asked = false;
    w.sat = 0;
    const h = shiba.heading;
    const { stickGap, lean } = TUNING.wish;
    if (at && w.stick) {
      const side = Math.sign(w.stick.x - shiba.x) || h;
      shiba.targetX = at === 'stick' ? w.stick.x - side * stickGap : null;
      shiba.lookX = w.stick.x;
    } else {
      shiba.targetX = w.id === 'stroke' ? owner.x + h * lean : null;
      shiba.lookX = shiba.x + h * 9;
    }
    shiba.force('wish');
    if (!hint) return;
    w.hintedAt = time;
    w.level = Math.min(3, w.level + 1) as 1 | 2 | 3;
    this.events.push({ type: 'wishHint', wish: w.id, level: w.level });
  }

  private stepShowing(w: Wish, dt: number, standing: boolean): void {
    const { shiba, owner, leash, time } = this;
    const W = TUNING.wish;
    const { showing } = w;
    if (!showing) return;
    // (Come on, then: she won't be dragged along sitting down.)
    const dragged = leash.taut && owner.walking && w.id !== 'stroke' && !this.saidYes;
    if (dragged || this.weather.raining || owner.exhausted) return shiba.satisfied(time);
    if (w.id === 'stroke') {
      shiba.targetX = owner.x + shiba.heading * W.lean;
      shiba.lookX = shiba.x + shiba.heading * 9;
    }
    if (shiba.phase !== 'active') return;
    if (w.id === 'sit') {
      if (!standing) {
        if (w.sat > 0) shiba.satisfied(time);
        return;
      }
      shiba.phaseDuration = Math.max(shiba.phaseDuration, shiba.phaseTime + 0.5);
      w.sat += dt;
      if (w.sat < W.sitFor) return;
      this.grant(w);
      shiba.phaseDuration = shiba.phaseTime + W.linger;
    }
    if (showing.at === 'stick' && w.stick) {
      // Hers, if you say so.
      const there = Math.abs(shiba.x - shiba.targetX!) < 0.06;
      if (w.asked) shiba.phaseDuration = Math.max(shiba.phaseDuration, shiba.phaseTime + 0.5);
      showing.still = there && w.asked ? showing.still + dt : 0;
      if (showing.still < W.stickWait) return;
      w.stick.taken = true;
      shiba.satisfied(time);
      this.found('stick');
      if (!w.granted) this.grant(w);
    }
  }

  /** Fetch! Whichever way you came: over she goes, and it's hers. */
  private goToStick(stick: Stick): void {
    const { wish: w } = this;
    if (!w) return;
    stick.seen = true;
    if (w.showing?.at !== 'stick' || w.stick !== stick) {
      w.stick = stick;
      this.show(w, 'stick', false);
    }
    w.asked = true;
  }

  /** The way you were going when she first saw it. */
  private stickWay: 1 | -1 = 1;

  /** There's a stick! Walked past it, she looks back; take her back, and it's hers. */
  private stepStick(w: Wish): void {
    const { shiba, time } = this;
    const W = TUNING.wish;
    const h = shiba.heading;
    const ahead = (s: Stick) => (s.x - shiba.x) * h;
    const next = this.sticks.find(
      (s) => !s.taken && ahead(s) > W.stickGap && ahead(s) < W.stickSee,
    );
    if (next && (!next.seen || h !== this.stickWay)) {
      if (!next.seen) this.stickWay = h;
      const hint = !next.seen;
      next.seen = true;
      w.stick = next;
      this.show(w, 'stick', hint);
      w.nextAt = time + this.wishRng.range(...W.stickBack);
      return;
    }
    const s = w.stick;
    if (!s || h !== this.stickWay || time < w.nextAt) return;
    if (-ahead(s) > W.stickFar)
      w.stick = null; // (ah, well. There'll be another)
    else if (-ahead(s) > W.stickSee * 2) {
      this.show(w, 'back');
      w.nextAt = time + this.wishRng.range(...W.stickBack);
    }
  }

  /** What you've just tried: was that it? */
  private heed(w: Wish, input: InputFrame, from: number): void {
    const { shiba, time } = this;
    const W = TUNING.wish;
    for (let i = from; i < this.events.length; i++) {
      const e = this.events[i]!;
      const tried: Guess | null =
        e.type === 'petted'
          ? 'pet'
          : e.type === 'scream' && input.screamPressed
            ? 'scream'
            : e.type === 'treat' && e.kind !== 'lure'
              ? 'treat'
              : null;
      if (!tried || w.granted) continue;
      if (tried === RIGHT[w.id]) {
        if (tried !== 'scream') return this.grant(w);
        if (shiba.behavior === 'wish') shiba.satisfied(time);
        w.dueAt = time + TUNING.scream.duration; // (let her finish)
      } else if (time - w.hintedAt < W.guessFor && !w.tried.has(tried)) {
        w.tried.add(tried);
        w.nextAt = Math.min(w.nextAt, time + W.afterNo);
        this.events.push({ type: 'wishNo', wish: w.id, tried });
      }
    }
  }

  private grant(w: Wish): void {
    const { shiba } = this;
    const W = TUNING.wish;
    w.granted = true;
    shiba.delight(W.mood, W.bond);
    shiba.heelLeft = Math.max(shiba.heelLeft, W.heel);
    this.events.push({ type: 'wishGranted', wish: w.id });
  }

  /** Debug hook: wishing for something else (the next one along), and about to show it. */
  nextWish(): WishId {
    const { shiba } = this;
    const i = this.wish ? WISH_IDS.indexOf(this.wish.id) + 1 : 0;
    const id = WISH_IDS[i % WISH_IDS.length]!;
    this.wish = newWish(id, this.time + 0.3);
    if (id === 'stick')
      this.sticks.push({ x: shiba.x + shiba.heading * 3, seen: false, taken: false });
    return id;
  }

  /** Where the puppy who's come along would like to be. */
  private get heel(): Heel {
    const P = TUNING.puppy;
    const { owner, shiba, visit, tagalong } = this;
    if (visit) {
      // (She waits by the door, on whichever side of it she's on.)
      const side = (tagalong?.x ?? 0) >= visit.doorX ? 1 : -1;
      return { x: visit.doorX + side * P.atDoor, v: 0, move: null };
    }
    const h = owner.heading;
    if (shiba.behavior === 'zoomies') {
      const move = shiba.phase === 'tell' ? 'bow' : 'run';
      return { x: shiba.x - h * P.onHerTail, v: 0, move };
    }
    const back = Math.max(h * (owner.x - shiba.x) + P.behindMiwa, P.behindOwner);
    return { x: owner.x - h * back, v: owner.actualVelocity, move: null };
  }

  /** The shy dog Miwa's waiting with, if it still wants bringing out. */
  get shyOne(): NpcDog | null {
    const { greeting: dog, shiba } = this;
    if (!dog?.shy || dog.treatAt !== null) return null;
    if (shiba.behavior !== 'greet' || shiba.phase !== 'active') return null;
    return Math.abs(shiba.x - dog.noseSpot(shiba.x)) < 0.2 ? dog : null;
  }

  /** …or on her way to it. */
  private get shyMet(): NpcDog | null {
    const { greeting: dog, shiba } = this;
    return dog?.shy && dog.treatAt === null && shiba.behavior === 'greet' ? dog : null;
  }

  /** …or it's right here, and that's what there is to read about: a treat's for them, not for Miwa. */
  get shyNear(): NpcDog | null {
    const { shyMet, special: it } = this;
    if (shyMet) return shyMet;
    if (it?.kind !== 'shy' || it.hiding) return null;
    return this.dogs.find((d) => d.shy && d.treatAt === null && d.x === it.x) ?? null;
  }

  /** One of your treats, for somebody who needs it more; the last one means the most. */
  private shareTreat(dog: NpcDog): void {
    const S = TUNING.shy;
    const last = --this.treats === 0;
    this.treatAt = dog.treatAt = this.time;
    this.shiba.delight(last ? S.lastMood : S.mood, last ? S.lastBond : S.bond);
    this.events.push({ type: 'treatShared', id: dog.id, last });
    if (this.greeting !== dog && this.shiba.behavior === 'trot') this.goToHelp(dog); // (over she goes)
  }

  /** Is Miwa out of the rain right now (under an awning or the owner's umbrella, or in a shop)? */
  get sheltered(): boolean {
    return (
      underAwning(this.seed, this.shiba.x, TUNING.rain.shelterMargin) ||
      this.underUmbrella ||
      this.visit?.phase === 'inside'
    );
  }

  /** The owner's umbrella is up and Miwa is beneath it. */
  get underUmbrella(): boolean {
    const R = TUNING.rain;
    const centre = this.owner.x + this.owner.heading * R.umbrellaAhead;
    return this.weather.raining && Math.abs(this.shiba.x - centre) <= R.umbrellaReach;
  }

  /**
   * Rain: she runs for the nearest awning and sits tight until it stops. Pulled
   * out (treat, walked on), she tries again after a beat while it's still pouring.
   */
  private stepRain(dt: number): void {
    const { weather, shiba } = this;
    const R = TUNING.rain;
    const wasRaining = weather.raining;
    weather.step(this.time);
    if (weather.raining && !wasRaining) this.events.push({ type: 'rainStart' });
    if (!weather.raining && wasRaining) {
      this.events.push({ type: 'rainStop' });
      this.sharingUmbrella = false;
      if (shiba.behavior === 'takeCover') shiba.loseTarget(this.time);
      if (this.soaked >= R.shakeAfter) this.wet = true;
      this.soaked = 0;
    }
    if (!weather.raining) return;
    // Walk up to her with the umbrella: she's covered, she loves it, and she sticks close.
    if (!this.sharingUmbrella && this.underUmbrella && !shiba.screaming) {
      this.sharingUmbrella = true;
      if (shiba.behavior === 'takeCover') shiba.loseTarget(this.time);
      shiba.mood = Math.min(1, shiba.mood + R.shareMood);
      shiba.bond = Math.min(100, shiba.bond + R.shareBond);
      this.events.push({ type: 'umbrellaShare' });
      this.react('love');
    }
    const exposed = !this.sheltered;
    if (exposed) {
      this.soaked += dt * weather.intensity;
      shiba.mood = Math.max(0, shiba.mood - R.wetMood * weather.intensity * dt);
    }
    if (this.wasTakingCover && shiba.behavior !== 'takeCover')
      this.coverRetryAt = this.time + R.recheck;
    this.wasTakingCover = shiba.behavior === 'takeCover';
    if (
      this.visit ||
      shiba.behavior !== 'trot' ||
      shiba.screaming ||
      this.sharingUmbrella || // she heads back under the umbrella instead (close trot)
      !exposed ||
      this.time < this.coverRetryAt
    )
      return;
    const spot = nearestShelter(this.seed, shiba.x, R.seekRange);
    if (spot === null) {
      this.coverRetryAt = this.time + R.recheck; // nowhere to hide: she trudges on
      return;
    }
    shiba.fixate(spot, 'takeCover');
    this.wasTakingCover = true;
    this.react('wet');
  }

  private react(feeling: Feeling): void {
    if (feeling === 'ignore') this.shiba.earnPraise(); // (a cat, and she let it be)
    this.events.push({ type: 'reaction', feeling });
  }

  /** Every dog in earshot of her scream answers it, the nearest first. */
  private stepReplies(): void {
    const { shiba, time } = this;
    const D = TUNING.dogs;
    const began = shiba.screaming && !this.wasScreaming;
    this.wasScreaming = shiba.screaming;
    for (const dog of this.dogs) {
      const friend = dog.friend && this.friends.find((f) => f.dog === dog);
      if (began) {
        const far = Math.abs((friend ? friend.x : dog.x) - shiba.x);
        if (far < D.earshot) dog.answersAt = time + D.answerAfter + far * D.answerPerM;
      }
      if (dog.answersAt === null || time < dog.answersAt) continue;
      dog.answersAt = null;
      const size = friend ? TUNING.finds.friends[friend.id].size : dog.size;
      this.events.push({ type: 'dogHeard', id: dog.id, how: dog.reply, size });
    }
  }

  private stepDogs(dt: number): void {
    const { shiba } = this;
    const D = TUNING.dogs;
    this.stepReplies();
    for (const dog of this.dogs) {
      if (dog.temperament !== 'yappy' || dog.met) continue;
      dog.barkCooldown = Math.max(0, dog.barkCooldown - dt);
      if (Math.abs(shiba.x - dog.x) > D.barkRadius || dog.barkCooldown > 0) continue;
      dog.barkCooldown = D.barkCooldown;
      this.events.push({ type: 'dogBark', id: dog.id });
      shiba.mood = Math.max(0, shiba.mood - D.barkMood); // (yap, yap, yap…)
      if (!dog.answered) {
        dog.answered = true;
        // Shibas don't take that lying down: she screams back, or is at least startled.
        const screams = this.dogRng.chance(D.screamBackChance) && !shiba.absorbed;
        if (!(screams && shiba.scream(TUNING.scream.answerCooldown))) this.react('startled');
      }
    }
    this.stepNeedy();
    this.stepPaw(dt);
    const dog = this.greeting;
    if (!dog) return;
    if (shiba.behavior !== 'greet') {
      this.greeting = null; // finished, lured or pulled away
      // (Said hello properly? Then they're coming too.)
      const met = shiba.recoverKind === 'content';
      if (met && !dog.friend && !dog.shy && !dog.met && dog.treatAt === null) {
        dog.met = true;
        this.events.push({ type: 'dogFriend', id: dog.id, hushed: dog.temperament === 'yappy' });
      }
      // (One friend at a time: this one instead of whoever's along.)
      if (dog.friend && met && (dog.lost || !this.company || this.pal))
        this.found(dog.lost ? 'puppy' : 'friend', dog);
      return;
    }
    if (dog.shy) this.waitForShy(dt, dog);
    shiba.targetX = dog.noseSpot(shiba.x);
    shiba.lookX = dog.x;
    if (dog.shy) return; // (no nose to sniff yet)
    if (!shiba.sniffedTarget && Math.abs(shiba.x - shiba.targetX) < D.noseTolerance) {
      shiba.sniffedTarget = true;
      if (dog.treatAt !== null) shiba.phaseDuration = shiba.phaseTime + TUNING.shy.hello;
      this.events.push({ type: 'greetSniff', id: dog.id });
    }
  }

  /** The shy one, a moment after its treat: out it comes. And who's still there to go back to. */
  private stepNeedy(): void {
    for (const dog of this.dogs) {
      if (dog.shy && dog.treatAt !== null && this.time - dog.treatAt >= TUNING.shy.comesOut) {
        dog.shy = false;
        this.events.push({ type: 'shyOut', id: dog.id });
      }
      if (!dog.noticed || dog === this.greeting || dog.treatAt !== null) continue;
      const again = dog.shy ? TUNING.shy.again : TUNING.puppy.again;
      if ((dog.shy || dog.lost) && Math.abs(this.shiba.x - dog.x) > again) dog.noticed = false;
    }
  }

  /** Rained on, or face to face with somebody: once it's over, she shakes it off. */
  private stepDrill(before: number): void {
    const { shiba, time } = this;
    const D = TUNING.drill;
    for (const e of this.events.slice(before)) {
      const met =
        (e.type === 'behaviorEnd' &&
          (e.behavior === 'chase' || (e.behavior === 'greet' && e.reason === 'finished'))) ||
        (e.type === 'reaction' && (e.feeling === 'startled' || e.feeling === 'wary'));
      if (met && time - this.drilledAt > D.rest && this.drillRng.chance(D.chance))
        this.rattledTill = time + D.within;
    }
    if (!this.wet && time >= this.rattledTill) return;
    if (this.visit || shiba.absorbed || this.pet || this.weather.raining) return;
    if (shiba.behavior !== 'trot' || shiba.recovering || shiba.screaming) return;
    if (shiba.phaseTime < TUNING.drill.settle) return; // (not while she's still coming round)
    this.events.push({ type: 'shakeOff', wet: this.wet });
    this.wet = false;
    this.rattledTill = 0;
    this.drilledAt = time;
    shiba.force('drill', 'active');
    shiba.mood = Math.min(1, shiba.mood + D.mood);
  }

  /** By its planter: she'll wait a while for you to think of something. */
  private waitForShy(dt: number, dog: NpcDog): void {
    const { shiba } = this;
    if (shiba.phase !== 'active') return;
    shiba.phaseDuration = Math.max(shiba.phaseDuration, shiba.phaseTime + 1);
    if (!this.shyOne) return; // (not there yet, or its treat's on the way)
    const S = TUNING.shy;
    if (this.shyWait === 0) this.events.push({ type: 'shyWaiting', id: dog.id, left: this.treats });
    this.shyWait += dt * (this.pressing !== 0 ? S.hurry : 1);
    if (this.shyWait >= S.waits) shiba.satisfied(this.time);
  }

  /**
   * Miwa's saying hello to a dog ahead: walking on, the owner comes up behind her and
   * waits there, as people do, instead of walking in between the two dogs.
   */
  private waitForGreeting(): void {
    const { owner, shiba } = this;
    const met = this.greeting ?? this.visiting ?? this.withPasser;
    if (owner.exhausted) return;
    const h = owner.heading;
    if (h * (shiba.x - owner.x) <= 0) return;
    // (Shaking hands with somebody, she may be on the far side of them: still, wait.)
    const shaking = shiba.behavior === 'paw' && this.paw !== null;
    const saying = shiba.behavior === 'greet' && met !== null && h * (met.x - shiba.x) > 0;
    if (!shaking && !saying && shiba.behavior !== 'drill') return;
    const D = TUNING.dogs;
    const room = Math.max(0, h * (shiba.x - h * D.greetWaitGap - owner.x));
    const allowed = room * D.greetWaitEase;
    if (h * owner.velocity > allowed) {
      owner.velocity = h * allowed;
      if (allowed < 0.05) owner.walking = false;
    }
  }

  /** Surprises: turning them up, and what she has with her since. */
  private stepFinds(dt: number): void {
    const { shiba, company } = this;
    const F = TUNING.finds;
    const spot = this.reading;
    if (spot && shiba.behavior !== 'scent') this.reading = null;
    else if (spot?.find && shiba.sniffedTarget && (this.noseTime += dt) >= F.noseFor) {
      this.reading = null;
      spot.found = true;
      shiba.satisfied(this.time);
      this.found(spot.find);
    }
    const cat = this.visiting;
    const off = cat?.state === 'fleeing' || cat?.state === 'gone';
    if (cat && (shiba.behavior !== 'greet' || cat.kittensHid || off)) {
      this.visiting = null; // (called away: then she's off, if Miwa's that close)
    } else if (cat) {
      if (!cat.kittens) {
        // (She may be on her way over, too: they meet in the middle.)
        const side = Math.sign(cat.x - shiba.x) || shiba.heading;
        const spot = cat.x - side * TUNING.hello.cat.gap;
        // (…or as near as the leash lets her: she knows how long it is, with nobody running.)
        const slack = TUNING.leash.length - F.slack;
        const { x } = this.owner;
        shiba.targetX = cat.state === 'coming' ? clamp(spot, x - slack, x + slack) : spot;
        shiba.lookX = cat.x;
      }
      if (
        cat.state === 'sitting' &&
        Math.abs(shiba.x - shiba.targetX!) < TUNING.dogs.noseTolerance
      ) {
        this.noseTime = shiba.sniffedTarget ? this.noseTime + dt : 0;
        shiba.sniffedTarget = true;
      }
      if (!cat.kittens) {
        const C = TUNING.hello.cat;
        if (shiba.sniffedTarget && this.noseTime >= C.noseFor) {
          cat.friend = true;
          shiba.delight(C.mood, C.bond);
          shiba.satisfied(this.time);
          this.events.push({ type: 'catFriend', id: cat.id });
        }
      } else if (shiba.sniffedTarget && !cat.kittensOut && this.noseTime >= F.kittensAfter) {
        cat.kittensOut = true;
        this.found('kittens');
      }
    }
    this.stepHunt(dt);
    this.stepFriends(dt);
    this.stepPal(dt);
    this.stepFan();
    if (this.visit) return;
    // (Come back this way with her after all, and she goes home just the same.)
    if (this.tagalong && this.byPupOwner) this.puppyHome(this.tagalong);
    if (!company) return;
    if (company.friend?.state !== 'playing') company.t += dt; // (they'll be back when they've played)
    const { kind } = company;
    if (kind === 'puppy') {
      this.seeToPuppy(company);
      return;
    }
    const waiting = this.gloveOwner;
    if (
      kind === 'glove' &&
      waiting &&
      Math.abs(shiba.x - waiting.x) >= Math.abs(company.from - waiting.x) + F.keepAfter
    ) {
      shiba.delight(0, -F.keepBond);
      this.partWith('kept');
    } else if (this.walletKept) {
      shiba.delight(0, -F.keepBond);
      this.partWith('kept', this.pocketTreats(F.walletTreats));
    } else if (!inMouth(kind) && this.weather.raining) this.partWith('left');
    else if (company.t >= company.stay) this.partWith('done');
  }

  /** With a wallet to give back: somebody right here who hasn't been asked about it. */
  private get stranger(): Stander | null {
    const { company, wallet, shiba } = this;
    if (company?.kind !== 'wallet' || !wallet || !this.ready) return null;
    const off = (p: Stander) => Math.abs(shiba.x - p.x);
    const near = this.strangers().filter(
      (p) => off(p) < TUNING.finds.reach && !wallet.asked.has(p.chunk),
    );
    return near.sort((a, b) => off(a) - off(b))[0] ?? null;
  }

  /** "Is this yours?" */
  private askWhose({ chunk }: Stander): void {
    const F = TUNING.finds;
    const wallet = this.wallet!;
    wallet.asked.add(chunk);
    if (chunk === wallet.chunk) {
      this.shiba.delight(F.mood, F.walletBond);
      this.partWith('returned');
      return;
    }
    this.lost += (F.walletWrong * this.deadline) / this.deadlineMinutes;
    this.events.push({ type: 'notTheirs', chunk });
  }

  /** Walked on past whoever's it is, or right away from them: it's theirs to keep, then. */
  private get walletKept(): boolean {
    const { company, wallet, shiba } = this;
    if (company?.kind !== 'wallet' || !wallet) return false;
    const past = shiba.x - wallet.x;
    return Math.max(past, company.from - shiba.x) >= TUNING.finds.keepAfter;
  }

  /** Whoever lost the glove, right here, and she's got it. */
  private get gloveInReach(): boolean {
    const { company, gloveOwner: who, shiba } = this;
    if (company?.kind !== 'glove' || !who || who.happy || !this.ready) return false;
    return Math.abs(shiba.x - who.x) < TUNING.finds.reach;
  }

  private giveBack(): void {
    const F = TUNING.finds;
    this.gloveOwner!.happy = true;
    const treats = this.pocketTreats(F.gloveThanks);
    this.shiba.delight(F.mood, F.gloveBond);
    this.partWith('returned', treats);
  }

  private get byPupOwner(): boolean {
    const { pupOwner, shiba } = this;
    return !!pupOwner && !pupOwner.happy && Math.abs(shiba.x - pupOwner.x) < TUNING.puppy.reach;
  }

  /** The lost puppy: home to whoever's calling her, or on with the two of you. */
  private seeToPuppy(c: Company): void {
    const { shiba, pupOwner } = this;
    const P = TUNING.puppy;
    const puppy = c.friend!;
    if (puppy.state === 'playing') return; // (that can wait)
    if (this.byPupOwner) this.puppyHome(puppy);
    else if (
      !pupOwner ||
      Math.abs(shiba.x - pupOwner.x) >= Math.abs(c.from - pupOwner.x) + P.keepAfter
    ) {
      this.partWith('kept');
      this.tagalong = puppy;
      puppy.state = 'tagging';
      this.playAt = this.time + this.pupRng.range(...P.playFirst);
    }
  }

  private puppyHome(puppy: Friend): void {
    const { pupOwner, shiba } = this;
    const P = TUNING.puppy;
    if (!pupOwner) return;
    pupOwner.happy = true;
    // (Beside them, on the side that's clear of any door.)
    const side = Math.sign(puppy.x - pupOwner.x) || 1;
    const clear = (s: number) =>
      clearOfDoors(this.seed, pupOwner.x + s * P.besideThem, 0.3, 0) !== null;
    puppy.home = pupOwner.x + (clear(side) || !clear(-side) ? side : -side) * P.besideThem;
    const treats = this.pocketTreats(P.thanks);
    shiba.delight(P.homeMood, P.homeBond);
    if (this.company?.friend === puppy) this.partWith('returned', treats);
    else {
      this.tagalong = null;
      puppy.move = null;
      puppy.state = 'home';
      const { id: friend } = puppy;
      this.events.push({ type: 'findEnd', kind: 'puppy', how: 'returned', friend, treats });
    }
  }

  /** What whoever got their wallet back has for you: the last thing on the list, if there's more than that to get. */
  get savedForYou(): ShopKind | null {
    const { fan } = this;
    if (fan?.from !== 'wallet' || fan.how !== 'returned') return null;
    const left = this.list.filter((e) => !e.got);
    return left.length > 1 ? left.at(-1)!.kind : null;
  }

  /** Somebody who hasn't forgotten: a biscuit as she comes by, if she'll take it. */
  private stepFan(): void {
    const { fan, shiba } = this;
    const P = TUNING.past;
    if (!fan || fan.met || this.visit || shiba.misbehaving) return;
    if (inMouth(this.company?.kind) || this.theft) return;
    if (Math.abs(shiba.x - fan.x) > P.fanReach) return;
    fan.met = true;
    const { from, how } = fan;
    if (how === 'kept') shiba.delight(-P.crossMood, -P.crossBond);
    else shiba.delight(P.fanMood, P.fanBond);
    const what = this.savedForYou;
    this.events.push({ type: 'metAgain', from, how, what });
    if (what) this.buy(what);
  }

  /** Her friends about their business, and playing when two of them meet. */
  private stepFriends(dt: number): void {
    const { shiba, friends } = this;
    const P = TUNING.finds.play;
    const heel = this.tagalong ? this.heel : null;
    for (const f of friends) f.step(dt, shiba.x, shiba.actualVelocity, shiba.heading, heel);
    if (this.play) {
      const { guest } = this.play;
      const over =
        this.weather.raining ||
        guest.state !== 'playing' ||
        !this.play.step(dt, shiba.x, (e) => {
          this.events.push(e);
          if (e.type !== 'friendsMeet') return;
          shiba.delight(P.mood, P.bond);
          this.react('love');
        });
      if (over) {
        this.play.end(this.company?.friend === guest);
        this.play = null;
      }
      return;
    }
    if (this.weather.raining || this.visit) return;
    const h = shiba.heading;
    // The next one up the street, sitting there with nobody to play with.
    const host = friends
      .filter((f) => f.state === 'sitting' && !f.played && h * (f.x - shiba.x) > 0)
      .sort((a, b) => h * (a.x - b.x))[0];
    const follower = friends.find((f) => f.state === 'following');
    if (!host && follower) follower.state = 'home';
    if (!host || this.greeting === host.dog) return;
    const off = h * (host.x - shiba.x);
    const along = this.company?.friend;
    if (along) {
      if (along.state === 'along' && h * (host.x - along.x) < P.spotAt)
        this.play = new Play(along, host, h);
      return;
    }
    if (follower) {
      if (off < P.callAt) this.play = new Play(follower, host, h);
      return;
    }
    // Somebody she's passed: tagging along behind till she's nearly there, or, with the
    // two of them close together, straight up and over.
    if (off < P.callAtLeast || off > P.followFor) return;
    const soon = off < P.callAt;
    const guest = friends
      .filter((f) => (f.state === 'sitting' || f.state === 'home') && !f.played)
      .filter((f) => f.dog.noticed && this.greeting !== f.dog)
      .filter((f) => h * (shiba.x - f.x) >= (soon ? P.passedBy : P.followGap))
      .sort((a, b) => h * (b.x - a.x))[0];
    if (guest && soon) this.play = new Play(guest, host, h);
    else guest?.follow(h);
  }

  private found(kind: FindKind, dog?: NpcDog): void {
    const { shiba } = this;
    const F = TUNING.finds;
    shiba.delight(kind === 'kittens' ? F.kittensMood : F.mood, F.bond);
    const friend = dog && this.friends.find((f) => f.dog === dog);
    this.events.push({ type: 'find', kind, x: shiba.x, friend: friend?.id });
    if (kind === 'biscuits') this.pocketTreats();
    else if (kind === 'kittens') shiba.heelLeft = Math.max(shiba.heelLeft, F.kittensHeel);
    else {
      this.partWith('done'); // (whoever was along)
      this.company = { kind, t: 0, stay: F.stay[kind], friend, from: shiba.x };
      shiba.absorbed = this.taken;
      if (friend) friend.state = 'along';
      if (friend) friend.walked = true;
      if (friend) friend.dog.lost = false;
    }
  }

  private partWith(how: FindEnd, treats?: number): void {
    const c = this.company;
    if (!c) return;
    if (this.pal === 'goma') this.tip = null; // (she's taken her nose with her)
    this.company = null;
    this.shiba.absorbed = this.theft !== null;
    if (c.friend) c.friend.state = 'home';
    this.events.push({ type: 'findEnd', kind: c.kind, how, friend: c.friend?.id, treats });
  }

  /** Into the bag, as many as there's room for: how many that was. */
  private pocketTreats(n: number = TUNING.finds.treats): number {
    const max = TUNING.shops.treatsMax;
    const before = this.treats;
    this.treats = Math.max(before, Math.min(max, before + n));
    return this.treats - before;
  }

  private stepCats(dt: number): void {
    const { shiba } = this;
    const scareR = TUNING.cats.screamScare;
    for (const cat of this.cats) {
      if (cat.state === 'gone') continue;
      const { saidYes } = this;
      cat.meeting = this.visiting === cat || (saidYes?.it.kind === 'cat' && saidYes.it.x === cat.x);
      // A shiba scream carries: every sitting cat in earshot bolts away from the noise.
      const scared = shiba.screaming && Math.abs(cat.x - shiba.x) < scareR && cat.scare(shiba.x);
      if (cat.step(dt, shiba.x, this.owner.x) || scared)
        this.events.push({ type: 'catFled', id: cat.id });
    }
    this.stepBirds(dt);
    const cat = this.chasing;
    if (!cat) return;
    if (shiba.behavior !== 'chase') {
      this.chasing = null; // lured or pulled out of it
    } else if (cat.state === 'gone') {
      // Gone, but not forgotten: she keeps straining after it for a while.
      shiba.strainAfter(Math.sign(cat.x - shiba.x) || shiba.facing, TUNING.cats.lingerAfter);
      this.chasing = null;
    } else {
      shiba.targetX = cat.x;
    }
  }

  private stepBirds(dt: number): void {
    const { shiba } = this;
    const B = TUNING.birds;
    for (const birds of this.birds) {
      if (birds.state === 'gone') continue;
      const scared =
        shiba.screaming && Math.abs(birds.x - shiba.x) < B.screamScare && birds.flush(shiba.x);
      if (birds.step(dt, shiba.x, this.owner.x) || scared)
        this.events.push({ type: 'birdsFlew', id: birds.id });
    }
    const birds = this.chasingBirds;
    if (!birds) return;
    if (shiba.behavior !== 'chase') {
      this.chasingBirds = null; // lured or pulled out of it
    } else if (
      birds.state === 'gone' ||
      (birds.state === 'flying' && birds.flyTime > B.giveUpAfter)
    ) {
      shiba.loseTarget(this.time); // they're up and away: she can't follow
      if (birds.rider && !this.company) this.found('pigeon'); // (though one's coming back)
      this.chasingBirds = null;
    } else {
      shiba.targetX = birds.x;
    }
  }

  /**
   * The answer to a chase: stop before she bolts, and the lunge ends at the end of the
   * leash. (Still walking, or stopping late, she drags you along after it.)
   */
  private checkHold(): void {
    const { shiba, owner, leash } = this;
    const O = TUNING.owner;
    if (shiba.behavior !== 'chase' || shiba.phase !== 'active' || !owner.firm) return;
    const away = (shiba.x - owner.x) * Math.sign(shiba.velocity) > 0; // (bolting off, not back)
    const hit = this.snapped || (leash.taut && shiba.phaseTime <= O.holdWindow);
    if (!hit || !away || shiba.phaseTime > O.holdWindow + 1.2) return;
    owner.strength = Math.max(0, owner.strength - O.holdCost);
    shiba.heldFirm(this.time);
    this.events.push({ type: 'heldFirm' });
  }

  private solveLeash(dt: number): void {
    const { owner, shiba, leash } = this;
    const L = TUNING.leash.length;
    const dx = shiba.x - owner.x;
    const excess = Math.abs(dx) - L;

    if (excess > 0) {
      const wo = owner.anchor();
      const ws = shiba.anchor;
      const dir = sign(dx);
      if (!this.wasTaut) {
        this.snapped = true;
        const closing = (shiba.velocity - owner.velocity) * dir;
        const { snapMinSpeed, snapFullSpeed } = TUNING.leash;
        if (closing > snapMinSpeed) {
          this.events.push({
            type: 'leashSnap',
            intensity: clamp01((closing - snapMinSpeed) / (snapFullSpeed - snapMinSpeed)),
            shibaAhead: dir > 0,
          });
        }
      }
      owner.x += (dir * excess * ws) / (wo + ws);
      shiba.x -= (dir * excess * wo) / (wo + ws);
      leash.strain = clamp01(excess / (dt * TUNING.leash.strainVelocityRef));
    } else {
      leash.strain = 0;
    }

    this.wasTaut = excess > 0;
    leash.distance = Math.abs(shiba.x - owner.x);
    leash.taut = leash.distance >= L * 0.97;
    const target = leash.taut ? Math.max(0.3, leash.strain) : 0;
    leash.tension = damp(leash.tension, target, TUNING.leash.tensionResponse, dt);
  }

  /**
   * A treat at the door she's refused: she may reconsider there and then (a chance,
   * better when she's happy), or eat it and still say no.
   */
  private reconsider(door: { chunk: number; x: number; kind: ShopKind }): void {
    if (!this.treatPersuades(door)) return;
    this.forgivenDoor = door.chunk; // (changed her mind: no balking now)
    this.tryEnter(door);
  }

  /**
   * She eats the treat; does it change her mind about the door she refused? (Says so
   * either way, and on a yes the door's no longer refused.)
   */
  private treatPersuades(door: { chunk: number; kind: ShopKind }): boolean {
    this.giveTreat();
    if (!this.shopRng.chance(this.persuadeChance(this.shiba.mood))) {
      this.events.push({ type: 'doorRefused', kind: door.kind, treat: true });
      return false;
    }
    this.refusedDoor = null;
    this.events.push({ type: 'reconsidered', kind: door.kind });
    return true;
  }

  private persuadeChance(mood: number): number {
    const S = TUNING.shops;
    return Math.min(
      0.95,
      S.reconsiderChance * lerp(S.reconsiderMood[0], S.reconsiderMood[1], mood),
    );
  }

  /** How likely a treat is to get her through the door she's refused (it cheers her up, too). */
  get treatPersuadeChance(): number {
    return this.persuadeChance(Math.min(1, this.shiba.mood + TUNING.treats.mood));
  }

  /** Seconds until another treat can be given (she's still on the last one). */
  get treatCooldown(): number {
    return Math.max(0, this.treatAt + TUNING.treats.cooldown - this.time);
  }

  private giveTreat(): void {
    if (this.treats <= 0) {
      this.events.push({ type: 'treatEmpty' });
      return;
    }
    this.treats--;
    this.treatAt = this.time;
    if (inMouth(this.company?.kind)) this.partWith('dropped'); // (one thing at a time)
    const lasts = this.shiba.treatFocus;
    const kind = this.shiba.giveTreat(this.time);
    this.events.push({ type: 'treat', kind, left: this.treats, lasts });
  }
}

export interface ShopVisit {
  /** balk: at the door she won't go in (treat → in; walk on → the errand's off). */
  phase: 'approach' | 'balk' | 'in' | 'inside' | 'out';
  /** Seconds in the current phase. */
  t: number;
  doorX: number;
  chunk: number;
  kind: ShopKind;
  /**
   * The way she was walking when she decided to go in. Coming out she turns straight
   * that way (or the way you're holding): a quarter turn off the doorstep, not a turn
   * back toward a door she'd just passed and then round again.
   */
  onward: 1 | -1;
  gift?: ShopGift;
  /** Somebody in there gave Miwa a little something. */
  fed?: boolean;
  /** …or she's getting up to something (see sim/gags.ts). */
  gag?: GagId | null;
  /** She means to walk off with something. */
  tempted?: boolean;
  /** What else comes of it, good or bad. */
  turn?: ShopTurn | null;
  crashed?: boolean;
  /** …with something that isn't paid for, or they're here to pay for it. */
  stolen?: boolean;
  paying?: boolean;
  /** She'd have been fed, if they hadn't heard about her. */
  snubbed?: boolean;
  /** They know them from an earlier walk: settling up, or something saved for her. */
  regular?: Regular;
  /** Which sort of visit it is: how long they're inside (TUNING.shops.insideTime). */
  pace?: keyof typeof TUNING.shops.insideTime;
  /** She asked to go in (pulled for the door): extra happy about it. */
  eager?: boolean;
  /** She'll refuse at the door. */
  balk?: boolean;
  /** Inside, she's buying something on the list (ticked off on the way out). */
  buying?: boolean;
  /** …for whoever's outside, who'll swap something for it. */
  forThem?: boolean;
  /** …or they're out of it. */
  soldOut?: boolean;
  /** Which side of the door she waits on (where she was when you went for it). */
  side: 1 | -1;
}

/**
 * The morning's list: `count` (by walk duration) different kinds of shop, each with a shop
 * within TUNING.errands.within m of home (so every list can be done on this street).
 * Its own random stream, so it doesn't shift anything else the seed decides.
 */
/**
 * This walk's time limit, fitted to its list (TUNING.deadline): out to the furthest
 * shop it takes (the next one along where the first is sold out) at an easy pace plus a
 * visit per shop, with some time to spare, shown as a round number of story minutes.
 */
export function fitDeadline(
  seed: number,
  list: readonly ShopKind[],
  outOf: ReadonlySet<ShopKind> = new Set(),
  spare: number = TUNING.deadline.spare,
): { seconds: number; minutes: number } {
  const D = TUNING.deadline;
  let furthest = 0;
  let visits = 0;
  for (const kind of list) {
    const tries = outOf.has(kind) ? 2 : 1;
    let i = 0;
    for (let n = 0; n < tries; n++) {
      i++;
      while (shopAt(seed, i).kind !== kind && i < 1000) i++;
    }
    furthest = Math.max(furthest, doorAt(seed, i).x);
    visits += tries;
  }
  const seconds = furthest / D.pace + visits * D.perShop + spare;
  const minutes = Math.max(
    D.roundTo,
    Math.round(seconds / D.secondsPerMinute / D.roundTo) * D.roundTo,
  );
  return { seconds, minutes };
}

export function rollList(seed: number, count: number = TUNING.durations.normal.count): ShopKind[] {
  const E = TUNING.errands;
  const kinds: ShopKind[] = [];
  // (Further along the street only if there aren't enough kinds of shop close by.)
  for (let i = 1; i * FACADE_CHUNK_M < E.within || (kinds.length < count && i < 200); i++) {
    const k = shopAt(seed, i).kind;
    if (!kinds.includes(k)) kinds.push(k);
  }
  const rng = new Rng(seed ^ 0x115715);
  const list: ShopKind[] = [];
  const n = Math.min(count, kinds.length); // (kinds shrinks as they're picked)
  while (list.length < n) {
    const k = kinds.splice(rng.int(0, kinds.length - 1), 1)[0]!;
    list.push(k);
  }
  return list;
}

/** What the player can do; each has its button. */
export type Verb = 'walk' | 'treat' | 'scream' | 'enter' | 'act' | 'pet';
