import type { AskHow, AskKind } from './asks';
import type { GagId } from './gags';
import type { FindKind } from './Finds';
import type { FriendId } from './Friend';
import type { DogReply } from './NpcDog';
import type { Regular } from './past';
import type { ShopKind } from './street';
import type { Guess, WishId } from './Wish';

/** One fixed tick of player intent. Produced by the input layer, consumed by the sim. */
export interface InputFrame {
  /** Walk direction: 1 = on along the street, -1 = back toward home, 0 = stand. */
  move: -1 | 0 | 1;
  treatPressed: boolean;
  screamPressed: boolean;
  /** Go in at the door they're at: that's all this ever does. */
  enterPressed: boolean;
  /** …or this one (its building), if it's in reach: the door that was pressed. */
  enterDoor?: number;
  /** Miwa was pressed: stroke her; and still is (you carry on for as long as you like). */
  petPressed?: boolean;
  petHeld?: boolean;
  /** Whatever's marked on the pavement (WalkSim.deed): say hi, fetch it, help… Never a door. */
  actPressed?: boolean;
}

export const EMPTY_INPUT: Readonly<InputFrame> = Object.freeze({
  move: 0,
  treatPressed: false,
  screamPressed: false,
  enterPressed: false,
});

export type BehaviorId =
  | 'trot'
  | 'pullAhead'
  | 'sniff'
  | 'plant'
  | 'flop'
  | 'pullBack'
  | 'lured'
  | 'chase'
  | 'greet'
  | 'snub'
  | 'takeCover'
  | 'shopPull'
  | 'scent'
  /** Snowy days: racing to and fro on the leash, and a pounce nose-first into the snow. */
  | 'zoomies'
  | 'snowDive'
  | 'paw'
  /** Come over to be stroked, because you asked. */
  | 'pet'
  | 'drill'
  /** Showing you what she's wishing for. */
  | 'wish';

/** Every non-trivial behavior has a readable wind-up ("tell") before it takes effect. */
export type BehaviorPhase = 'tell' | 'active';

export type EndReason = 'finished' | 'treat' | 'pulled' | 'held';

/**
 * The recover beat after a misbehaviour, by how it ended: pulled out of it (`huff`), let her finish something she enjoys
 * (`content`), the thing got away (`deflated`), or getting up from a strike (`shake`).
 * Or being praised (`proud`: a glance up, a wag).
 */
export type RecoverKind = 'proud' | 'smug' | 'huff' | 'content' | 'deflated' | 'shake';

/** Her mood, read as a state (TUNING.mood): it changes how she handles. */
export type MoodState = 'happy' | 'okay' | 'grumpy';

/** lure = bribe mid-misbehaviour, reward = right after compliance, snack = for no reason. */
export type TreatKind = 'lure' | 'reward' | 'snack';

/**
 * Her reaction to a distraction: love (small friendly dog), curious (a dog to
 * sniff), excited (a cat to chase), ignore (beneath her), wary (a big dog),
 * startled (a yappy dog's bark), wet (rain: she wants cover), nope (won't go
 * through that door).
 */
export type Feeling =
  'love' | 'curious' | 'excited' | 'ignore' | 'wary' | 'startled' | 'wet' | 'nope';

export type FindEnd = 'done' | 'returned' | 'kept' | 'dropped' | 'left';

/** Sim -> presentation messages (audio, VFX, HUD toasts, analytics). */
export type SimEvent =
  | { type: 'behaviorTell'; behavior: BehaviorId }
  /** `ignored`: she noticed it but couldn't care less (a snub instead of a chase). */
  | { type: 'catSpotted'; id: number; ignored: boolean }
  | { type: 'catFled'; id: number }
  /** Pigeons pecking ahead; `ignored`: she can't be bothered. */
  | { type: 'birdsSpotted'; id: number; ignored: boolean }
  /** Up they go. */
  | { type: 'birdsFlew'; id: number }
  /** `alone`: she's lost, or it's too shy to come out. */
  | {
      type: 'dogSpotted';
      id: number;
      temperament: 'friendly' | 'yappy';
      alone?: 'lost' | 'shy';
    }
  | { type: 'dogBark'; id: number }
  /** A dog answers her scream (`size`: how deep it sounds). */
  | { type: 'dogHeard'; id: number; how: DogReply; size: number }
  /** How she feels about a distraction she just met (drives her reaction bubble). */
  | { type: 'reaction'; feeling: Feeling }
  | { type: 'rainStart' }
  | { type: 'rainStop' }
  /** The owner got Miwa under her umbrella: she loves it and sticks close. */
  | { type: 'umbrellaShare' }
  /** The drill: a full-body shake, after the rain (`wet`), or a dog, a cat, a fright. */
  | { type: 'shakeOff'; wet: boolean }
  | { type: 'greetSniff'; id: number }
  | { type: 'behaviorStart'; behavior: BehaviorId }
  /** A fresh scent on a lamp post or hydrant ahead: she's going to go and read it. */
  | { type: 'scentSpotted'; x: number; find: FindKind | null }
  /** You let her, and look what she's found. */
  | { type: 'find'; kind: FindKind; x: number; friend?: FriendId }
  /** Two of her friends nose to nose: the start of a game. */
  | { type: 'friendsMeet'; guest: FriendId; host: FriendId }
  /** Miwa's waiting by the shy one's planter: has anybody got a treat? (`left`: this many.) */
  | { type: 'shyWaiting'; id: number; left: number }
  /** You have, and it's away (`last`: your last one); and out it comes. */
  | { type: 'treatShared'; id: number; last: boolean }
  | { type: 'shyOut'; id: number }
  /** You've said hi, Miwa's shaken hands, and this is what came of it (`treats`: how many). */
  /** (`chunk` null: to somebody walking by.) */
  | { type: 'hello'; chunk: number | null; gift: HelloGift; treats: number }
  /** A cat who likes dogs has got up, and is coming over. */
  | { type: 'catComes'; id: number }
  /** Nose to nose with a cat, and nobody ran. */
  | { type: 'catFriend'; id: number }
  /** Said hello to a dog; `hushed`: it was yapping, and now it isn't. */
  | { type: 'dogFriend'; id: number; hushed: boolean }
  /** Kuro's seen something off before Miwa could chase it, or be yapped at. */
  | { type: 'guarded'; what: 'cat' | 'birds' | 'dog' }
  /** Sat down in front of somebody and gave them her paw: whoever's outside building `chunk`, or you (null). */
  | { type: 'pawGiven'; chunk: number | null }
  /** You've asked to stroke her, and over she comes; `ducks`: she isn't in the mood for it. */
  | { type: 'petStart'; ducks: boolean }
  /** Your hand's out: she's having it, or she leans away from it. */
  | { type: 'petGiven'; ducks: boolean; mood: MoodState }
  /** A proper stroke, enjoyed (`fresh`: it's a while since the last, so it means more). */
  | { type: 'petted'; fresh: boolean; praised: boolean }
  | { type: 'petEnd'; ducks: boolean }
  /** Pressed while she's busy being difficult: no. */
  | { type: 'petNo' }
  /** She's showing you what she'd love today (`level` 1..3: how plainly). */
  | { type: 'wishHint'; wish: WishId; level: 1 | 2 | 3 }
  /** You tried this. It wasn't that. */
  | { type: 'wishNo'; wish: WishId; tried: Guess }
  /** That was it! */
  | { type: 'wishGranted'; wish: WishId }
  /** …and one of them (dog `id`) goes down in a play-bow. */
  | { type: 'playBow'; id: number }
  /** A cat ahead with a box of kittens. */
  | { type: 'kittensSpotted'; id: number }
  /**
   * What she had with her has gone: it stayed its time (`done`), the glove's back with
   * whoever lost it, or the puppy with whoever was calling her (`returned`), or it's hers for
   * good, or she's coming along for the day (`kept`), she let go of it for a treat or a scream (`dropped`), or
   * it took fright, or they went indoors (`left`).
   */
  /** (`treats`: how many you got for it, as far as there was room.) */
  | { type: 'findEnd'; kind: FindKind; how: FindEnd; friend?: FriendId; treats?: number }
  /** She bolted and hit the end of the leash with your feet planted: stopped dead. */
  | { type: 'heldFirm' }
  /** A strike's over: how she takes it, for a beat (see RecoverKind). */
  | { type: 'recover'; kind: RecoverKind; behavior: BehaviorId }
  | { type: 'behaviorEnd'; behavior: BehaviorId; reason: EndReason }
  /** (`spoiled`: once too often, and it's gone to her head.) */
  | { type: 'praise'; bondGain: number; spoiled?: boolean }
  /** Her mood crossed into a new state. */
  | { type: 'moodShift'; state: MoodState; from: MoodState }
  /** Slack leash went taut at speed. `intensity` 0..1 drives jolt, shake, twang. */
  | { type: 'leashSnap'; intensity: number; shibaAhead: boolean }
  | { type: 'treat'; kind: TreatKind; left: number; /** Holds her this long (s). */ lasts: number }
  | { type: 'treatEmpty' }
  | { type: 'scream'; duration: number }
  | { type: 'ownerExhausted' }
  | { type: 'ownerRecovered' }
  /** Back out of a shop with something on the list: ticked off (`left` still to get). */
  | { type: 'bought'; kind: ShopKind; left: number }
  /** Came out empty-handed: the shop was out of the thing on the list. */
  | { type: 'soldOut'; kind: ShopKind }
  /** The clock: this many (story) minutes left to get home in time. */
  | { type: 'timeWarn'; minutesLeft: number }
  /** Out of time before the list was done: the walk is over (home, shop another day). */
  | { type: 'timeUp' }
  /** The last thing on the list: the walk is won. */
  | { type: 'listDone'; time: number }
  /** Owner and Miwa head into a shop / come back out (with what the visit gave them). */
  | { type: 'shopEnter'; kind: ShopKind }
  /** `fed`: somebody in there gave Miwa a little something (a café, restaurant or pet shop). */
  /** `gag`: …or she got up to something. */
  /** `snubbed`: they'd have given her something, if they hadn't heard about the last shop. */
  | {
      type: 'shopExit';
      kind: ShopKind;
      chunk: number;
      gift: ShopGift;
      fed: boolean;
      gag: GagId | null;
      snubbed?: boolean;
      /** …and what else came of it, good or bad (`also`: what they had that you needed). */
      turn?: ShopTurn;
      also?: ShopKind;
      /** They knew them from last time: settled up, or given what they'd saved for her. */
      regular?: Regular;
    }
  /**
   * The Shiba police: they're stopped; and they took the ticket, gave the officer a treat, or ran.
   */
  | { type: 'police'; how: 'halt' | 'ticket' | 'bribed' | 'ran' }
  /** Somebody with something for you (sim/asks.ts), and how that's going. */
  | {
      type: 'ask';
      kind: AskKind;
      how: AskHow;
      chunk: number;
      what: ShopKind | null;
      treats?: number;
    }
  /** In the shop: there goes a shelf. */
  | { type: 'shopCrash' }
  /** Whoever got their glove back on an earlier walk: a biscuit for Miwa. */
  /** …or somebody whose wallet it was: with something off the list (`what`), or a grudge (`kept`). */
  | {
      type: 'metAgain';
      from: 'glove' | 'wallet';
      how: 'returned' | 'kept';
      what: ShopKind | null;
    }
  /**
   * The missing kitten (sim/Kitten.ts): the poster's been read, the prints found; somebody's told you
   * where it goes (`chunk`; `known`: just where, being an old friend); a treat put down for it;
   * it's come out, and into your basket; it's home; or you've frightened it off.
   */
  | {
      type: 'kitten';
      what: 'poster' | 'prints' | 'told' | 'treat' | 'found' | 'home' | 'scared';
      x: number;
      chunk?: number;
      known?: boolean;
    }
  /** Asked if it's their wallet, and it isn't. */
  | { type: 'notTheirs'; chunk: number }
  /** Out with something unpaid for in her mouth (`needed`: it's what you came for). */
  | { type: 'theft'; kind: ShopKind; chunk: number; needed: boolean }
  /** …and you went back and paid, or got away with it. */
  | { type: 'theftEnd'; kind: ShopKind; chunk: number; how: 'paid' | 'away' }
  /** Enter at the shop she stole from: not today. */
  | { type: 'doorBarred'; kind: ShopKind }
  /** Tried to go in, but Miwa is busy with something (sort her out first). */
  | { type: 'enterBlocked'; behavior: BehaviorId }
  /**
   * Enter at a door she's refused: still no (until you've been to another shop).
   * `treat`: you offered one and she ate it, but no.
   */
  | { type: 'doorRefused'; kind: ShopKind; treat?: boolean }
  /** A treat at the door she'd refused, and she's changed her mind: in you go. */
  | { type: 'reconsidered'; kind: ShopKind }
  /** She's locked onto a shop door and wants in. */
  | { type: 'shopPull'; kind: ShopKind; chunk: number }
  /** At the door she won't go in (a treat might change her mind). */
  | { type: 'shopBalk'; kind: ShopKind }
  /** She held out: the errand is off. */
  | { type: 'shopGiveUp'; kind: ShopKind };

/**
 * What came of a visit, besides the shopping. Good: Miwa's fed and walks nicely after (`meal`), a
 * treat (`gift`), your watch was fast (`clock`), they had something else on the list (`item`).
 * Not so good: fed so well she won't leave (`stays`), or wants to go back (`back`), they
 * wouldn't stop talking (`chat`), or she's had a shelf over and you've tidied up (`broke`).
 */
export type ShopTurn = 'meal' | 'gift' | 'clock' | 'item' | 'stays' | 'back' | 'chat' | 'broke';

/**
 * What somebody on the street has for whoever stops to say hi (there's a little picture of it over
 * them): a treat, a sit-down (strength), where a shop you need is, or a fuss for Miwa.
 */
export type HelloGift = 'treat' | 'rest' | 'tip' | 'cheer';

/** What a shop visit did for the owner: restocked treats, a hot drink, or nothing. */
export type ShopGift = 'treats' | 'coffee' | 'browse';

/** Interpolatable state, copied every tick so rendering can blend prev -> current. */
export interface SimSnapshot {
  ownerX: number;
  shibaX: number;
}

export const createSnapshot = (): SimSnapshot => ({
  ownerX: 0,
  shibaX: 0,
});
