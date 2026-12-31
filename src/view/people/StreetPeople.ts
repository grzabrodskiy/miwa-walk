import { type Container, type Point } from 'pixi.js';
import { hash2, Rng } from '@/core/Rng';
import { FACADE_CHUNK_M, type ShopKind } from '@/sim/street';
import type { HelloGift, SimEvent } from '@/sim/types';
import type { WalkSim } from '@/sim/WalkSim';
import type { LineMemory } from '../LineMemory';
import { personScale, laneY, PX_PER_M } from '../projection';
import { approach } from '@/core/math';
import type { Ask, AskHow } from '@/sim/asks';
import { TUNING } from '@/sim/tuning';
import { drawnItem } from '../shopItems';
import {
  ASKERS,
  gloveOwnerAt,
  pupOwnerAt,
  type Look,
  standingAt,
  type StandingPerson,
  type StandingRole,
  walkerAt,
  walletOwnerAt,
  type WalkerRole,
} from './cast';
import { doorTraffic, holdFor, PACE_ACCEL, paceBy } from './giveWay';
import { linesFor, type PeopleMoment } from './lines';
import type { SpeechBubble } from './SpeechBubble';
import { StandingView } from './StandingView';
import { WalkerView } from './WalkerView';

/** They stand by the building line, like the cats and dogs; passers-by just out from it. */
const STAND_LANE = 0.12;
const WALK_BY_LANE = 0.5;
/** Seconds between passers-by (one on the street at a time). */
const GAP_S = [9, 20] as const;
/** They come on from this far past the edge of the screen (m), and go off as far. */
const OFF_M = 0.9;
/** How near Miwa is when they say hello (m). */
const HELLO_M = 2.3;
const NEAR_M = 3;
/** Least time between two people speaking (s): a street, not a chorus. */
const HUSH_S = 5;
/** Lines wait this long for the owner to finish talking, then go unsaid (s). */
const PATIENCE_S = 1.6;

/** This close (m), whoever lost the glove sees who's got it, and holds out a hand. */
const ASK_M = 2.9;
/** Whoever lost the glove, among the buildings' people. */
const GLOVE_OWNER = -999;
/** Whoever got theirs back on an earlier walk. */
const FAN = -998;
const FAN_WAVE_S = 0.9;
/** Whoever's calling for a lost puppy. */
const PUP_OWNER = -997;

/** The shopkeeper's side of a theft: that's what there's a choice about. */
const MUST_SAY: ReadonlySet<PeopleMoment> = new Set<PeopleMoment>([
  'stolen',
  'away',
  'paid',
  'settled',
  ...(['giftTreat', 'giftRest', 'giftTip', 'giftCheer'] as const),
  ...(['notMine', 'walletBack', 'friend', 'robbed', 'swapAgreed'] as const),
]);
/** …which keeps the choices and messages waiting for this long (s), at most. */
const ANSWER_S = 2.8;
/** …and these wait for the choices to clear, rather than go unsaid. */
const WORTH_WAITING: ReadonlySet<PeopleMoment> = new Set<PeopleMoment>([
  ...(['photoAsk', 'photoDone', 'swapAsk', 'swapped'] as const),
  ...(['chat', 'chatDone', 'shooed', 'askLeft'] as const),
]);
/** What they say, giving you what they have for you. */
const GIFT_LINES: Readonly<Record<HelloGift, PeopleMoment>> = {
  treat: 'giftTreat',
  rest: 'giftRest',
  tip: 'giftTip',
  cheer: 'giftCheer',
};
/** What they say when they see you coming, and once it's done. */
const ASK_LINES = {
  photo: ['photoAsk', 'photoDone'],
  swap: ['swapAsk', 'swapped'],
  gossip: ['chat', 'chatDone'],
} as const;
/** Their words clear the owner's head (px up from their feet). */
const TALK_OVER = 415;
/** The camera goes up this long before the picture's taken (s). */
const AIM_S = 0.75;
/** What they're holding out (figure scale). */
const GOODS_SIZE = 1.25;

export interface PeopleFrame {
  anchorX: number;
  cameraPx: number;
  viewW: number;
  /** Miwa on the street (m), or null in a shop. */
  miwaX: number | null;
  tint: number;
  /** The paw Miwa's holding out (global), once it's up; null: not. */
  paw: Point | null;
  /** The owner's in the middle of saying something. */
  ownerTalking: boolean;
  /** There's a choice or a sign to read: no chatting now. */
  busy: boolean;
  /** Something's up there now: even an answer waits for that. */
  crowded: boolean;
  /** Bubbles grow on phones, as hers do. */
  textScale: number;
  dt: number;
}

interface Someone {
  x: number;
  greeted: boolean;
  role: Parameters<typeof linesFor>[1];
  kind?: Parameters<typeof linesFor>[2];
  view: StandingView | WalkerView;
  bubble: SpeechBubble;
}

/** What Miwa's done today gets talked about this often: every shopkeeper's heard of a theft. */
const HERO_TALK = 0.6;
/** With a puppy tagging along, this many hellos are about the pair of them. */
const PAIR_TALK = 0.65;
/** On a snowy day this many hellos are about that. */
const SNOW_TALK = 0.5;

/**
 * The people on the street: whoever's outside the shops, and the odd passer-by. They
 * watch Miwa, wave and say things. Scenery: they read the walk and never touch it, stand
 * clear of doors, dogs and cats, and stay behind the walkers.
 */
export class StreetPeople {
  private readonly standing = new Map<number, Someone & { view: StandingView }>();
  private walker: (Someone & { view: WalkerView; v: number }) | null = null;
  /** She waits this long for a passer-by before stepping up to the door she's at (s). */
  hold = 0;
  private atDoor = false;
  private walkers = 0;
  private nextWalker: number;
  private readonly rng: Rng;
  private readonly busy: readonly number[];
  private quiet = 0;
  /** Till they wave, once Miwa has her biscuit (s). */
  private fanWaves = 0;
  /** What whoever stands there is holding out. */
  private readonly goods = new Map<number, ShopKind>();
  private waiting: { who: Someone; text: string; left: number; must: boolean } | null = null;

  constructor(
    private readonly sim: WalkSim,
    private readonly parent: Container,
    private readonly memory: LineMemory,
    /** A passer-by's shoe came down here (global). */
    private readonly onStep: ((p: Point, who: WalkerView, side: 1 | -1) => void) | null = null,
  ) {
    this.rng = new Rng(hash2(sim.seed, 0x9e091e));
    this.busy = sim.busy;
    this.nextWalker = this.rng.range(5, 10);
  }

  /** Debug: send a passer-by along now. */
  walkerNow(): void {
    this.nextWalker = 0;
  }

  onEvent(e: SimEvent): void {
    if (e.type === 'scream') {
      for (const s of this.standing.values()) s.view.startle();
      this.nearestSays('scream', 7);
    } else if (e.type === 'behaviorStart' && e.behavior === 'flop') this.nearestSays('flop', 4.5);
    else if (e.type === 'behaviorStart' && (e.behavior === 'zoomies' || e.behavior === 'snowDive'))
      this.nearestSays(this.sim.snowy ? 'snow' : 'pair', 5);
    else if (e.type === 'treatShared') this.nearestSays('kind', 7);
    else if (e.type === 'heldFirm') this.nearestSays('held', 5);
    else if (e.type === 'pawGiven' && e.chunk !== null) {
      const s = this.standing.get(e.chunk);
      if (!s) return;
      s.greeted = true;
      this.quiet = Math.min(this.quiet, 0.8); // (once they've got hold of it)
      this.say(s, 'paw');
    } else if (e.type === 'hello') {
      const s = this.standing.get(e.chunk);
      if (!s) return;
      s.greeted = true;
      if (e.gift !== 'treat') s.view.wave();
      s.bubble.hush();
      this.quiet = 0;
      this.say(s, GIFT_LINES[e.gift]);
    } else if (e.type === 'ask') this.asked(e.chunk, e.kind, e.how);
    else if (e.type === 'metAgain') this.fanWaves = FAN_WAVE_S;
    else if (e.type === 'notTheirs') {
      const s = this.standing.get(e.chunk);
      if (!s) return;
      s.greeted = true;
      this.quiet = Math.min(this.quiet, 0.3);
      this.say(s, 'notMine');
    } else if (e.type === 'findEnd' && e.how === 'returned') {
      const puppy = e.kind === 'puppy';
      const wallet = e.kind === 'wallet';
      const s = puppy ? this.standing.get(PUP_OWNER) : this.loser(wallet ? 'wallet' : 'glove');
      if (!s) return;
      if (puppy) s.view.wave(); // (jumping up and down)
      s.greeted = true;
      this.quiet = Math.min(this.quiet, 0.7); // (it has to reach them first)
      this.say(s, puppy ? 'pupHome' : wallet ? 'walletBack' : 'thanks');
    } else if ((e.type === 'theft' || e.type === 'theftEnd') && this.keeperOut(e.chunk)) {
      const s = this.standing.get(e.chunk)!;
      s.view.cross = !(e.type === 'theftEnd' && e.how === 'paid');
      s.view.wave();
      s.greeted = true;
      this.quiet = Math.min(this.quiet, 0.5);
      this.say(s, e.type === 'theft' ? 'stolen' : e.how);
    } else if (e.type === 'shopExit' && e.regular === 'owed' && this.keeperOut(e.chunk)) {
      const s = this.standing.get(e.chunk)!;
      s.view.cross = false;
      s.view.wave();
      s.greeted = true;
      this.say(s, 'settled');
    }
  }

  private asked(chunk: number, kind: Ask['kind'], how: AskHow): void {
    const s = this.standing.get(chunk);
    if (!s || how === 'bought' || (how === 'start' && kind === 'photo')) return;
    s.greeted = true;
    this.quiet = Math.min(this.quiet, 0.3);
    if (how === 'agreed') {
      s.view.wave();
      this.say(s, 'swapAgreed');
      return;
    }
    const [ask, done] = ASK_LINES[kind];
    this.say(s, how === 'start' ? ask : how === 'done' ? done : how === 'left' ? 'askLeft' : how);
  }

  /** …and it's yours: where from (global), if they're about. */
  handOver = (chunk: number, out: Point): Point | null => {
    const at = this.standing.get(chunk)?.view.tossBiscuit(out) ?? null;
    this.goods.delete(chunk);
    return at;
  };

  /** Something for them, into the hand they hold out: where that is (global)… */
  handOf = (chunk: number, out: Point): Point | null =>
    this.standing.get(chunk)?.view.handGlobal(out) ?? null;
  /** …and they have it. */
  give(chunk: number, what: ShopKind): void {
    this.standing.get(chunk)?.view.bring(drawnItem(what, this.sim.seed), GOODS_SIZE);
  }

  /** Whoever has something for you: holding it out, or lining up the picture. */
  private attend(s: Someone & { view: StandingView }, ask: Ask, d: number | null): void {
    const { asking } = this.sim;
    s.view.talkOver = TALK_OVER;
    if (asking?.ask === ask && ask.kind === 'photo' && asking.t > TUNING.asks.photo.takes - AIM_S)
      s.view.wave();
    if (ask.kind !== 'swap') return;
    const what = ask.done ? null : ask.what;
    if (what && this.goods.get(ask.chunk) !== what) {
      this.goods.set(ask.chunk, what);
      s.view.bring(drawnItem(what, this.sim.seed), GOODS_SIZE);
    }
    s.view.askFor(what !== null && d !== null && Math.abs(d) < ASK_M + 1.5);
  }

  /** The biscuit's away: where from (global), if whoever brought it is about. */
  tossBiscuit = (out: Point): Point | null => this.standing.get(FAN)?.view.tossBiscuit(out) ?? null;

  /** …or whatever else they had for you. */
  fanGift = this.tossBiscuit;

  /** Whoever keeps this shop is standing out in front of it. */
  keeperOut = (chunk: number): boolean => this.standing.get(chunk)?.role === 'keeper';

  /** Where whoever lost the glove has a hand out (global), if they're about. */
  gloveHand = (out: Point, kind: 'glove' | 'wallet'): Point | null =>
    this.loser(kind)?.view.handGlobal(out) ?? null;
  private loser(kind: 'glove' | 'wallet') {
    return this.standing.get(kind === 'wallet' ? (this.sim.wallet?.chunk ?? NaN) : GLOVE_OWNER);
  }

  /** …and they have it. */
  gloveTaken = (size: number, dir: 1 | -1, kind: 'glove' | 'wallet'): void =>
    this.loser(kind)?.view.takeGlove(size, dir, kind);

  update(f: PeopleFrame): void {
    const left = (f.cameraPx - f.anchorX) / PX_PER_M;
    const right = left + f.viewW / PX_PER_M;
    this.placeStanding(f, left, right);
    this.minding();
    if (this.fanWaves > 0 && (this.fanWaves -= f.dt) <= 0) this.standing.get(FAN)?.view.wave();
    this.placeWalker(f, left, right);
    this.speak(f);
  }

  /** She's at a door, about to step up: does she wait for whoever's passing? */
  private minding(): void {
    const v = this.sim.visit;
    const going = v?.phase === 'in';
    if (going && !this.atDoor) {
      const w = this.walker;
      this.hold = w ? holdFor(v, w.x, w.view.dir, w.view.look.pace ?? 1.1) : 0;
    }
    this.atDoor = going;
  }

  /** Somebody's in the middle of saying something. */
  get talking(): boolean {
    return this.everyone().some((s) => s.bubble.talking);
  }

  hush(): void {
    for (const s of this.everyone()) s.bubble.hush();
  }

  private everyone(): Someone[] {
    return [...this.standing.values(), ...(this.walker ? [this.walker] : [])];
  }

  private placeStanding(f: PeopleFrame, left: number, right: number): void {
    for (const [chunk, s] of this.standing)
      if (s.x < left - OFF_M || s.x > right + OFF_M) {
        s.view.root.destroy({ children: true });
        this.standing.delete(chunk);
        this.goods.delete(chunk);
        if (this.waiting?.who === s) this.waiting = null;
      }
    const last = Math.floor((right + OFF_M) / FACADE_CHUNK_M);
    for (let i = Math.floor((left - OFF_M) / FACADE_CHUNK_M); i <= last; i++) {
      if (this.standing.has(i)) continue;
      const ask = this.sim.asks.find((a) => a.chunk === i);
      const who = ask && ASKERS[ask.kind];
      this.stand(i, this.whoAt(i, who), left, right);
    }
    const { gloveOwner, fan, gloveWho, pupOwner, seed } = this.sim;
    if (pupOwner && !this.standing.has(PUP_OWNER))
      this.stand(PUP_OWNER, pupOwnerAt(seed, pupOwner.x), left, right);
    if (gloveOwner && !this.standing.has(GLOVE_OWNER))
      this.stand(GLOVE_OWNER, gloveOwnerAt(gloveWho, gloveOwner.x), left, right);
    if (fan && !this.standing.has(FAN)) {
      const them = fan.from === 'wallet' ? walletOwnerAt : gloveOwnerAt;
      this.stand(FAN, them(fan.who, fan.x), left, right);
      const view = this.standing.get(FAN)?.view;
      if (view) view.cross = fan.how === 'kept';
      const what = this.sim.savedForYou;
      if (!fan.met && what) view?.bring(drawnItem(what, seed), GOODS_SIZE);
      else if (!fan.met && fan.how === 'returned') view?.bringBiscuit();
    }
    const raining = this.sim.weather.intensity > 0.2;
    const { paw } = this.sim;
    const shaking = paw?.given && paw.chunk !== null ? this.standing.get(paw.chunk) : undefined;
    for (const [key, s] of this.standing) {
      s.view.takePaw(s === shaking ? f.paw : null);
      put(s.view.root, f, s.x, STAND_LANE);
      const d = f.miwaX === null ? null : f.miwaX - s.x;
      if (f.dt > 0) s.view.update(d, raining, f.textScale, f.dt);
      if (s === this.standing.get(GLOVE_OWNER))
        s.view.askFor(this.sim.company?.kind === 'glove' && d !== null && Math.abs(d) < ASK_M);
      if (fan && s === this.standing.get(FAN))
        s.view.askFor(!fan.met && fan.how === 'returned' && d !== null && Math.abs(d) < ASK_M);
      const ask = this.sim.asks.find((a) => a.chunk === key);
      if (ask) this.attend(s, ask, d);
      // (Somebody looking for a glove speaks up sooner: Miwa may well have it. So does
      // somebody who's been hoping to see her.)
      const eager = [GLOVE_OWNER, FAN, PUP_OWNER].some((k) => s === this.standing.get(k)) || ask;
      const within = eager ? HELLO_M + 1 : HELLO_M;
      if (d !== null && !s.greeted && Math.abs(d) < within) this.greet(s);
    }
  }

  /** Whoever's outside this building. (Whose wallet it is, there's no mistaking: nobody else looks like that.) */
  private whoAt(chunk: number, who?: StandingRole): StandingPerson | null {
    const { seed, wallet } = this.sim;
    const p = standingAt(seed, chunk, this.busy, who);
    if (!p || !wallet) return p;
    const owner = walletOwnerAt(seed, p.x, p.side);
    if (chunk === wallet.chunk) return owner;
    return p.role === owner.role ? standingAt(seed, chunk, this.busy, 'keeper') : p;
  }

  /** (Nobody's in shorts in the snow.) */
  private dressed(look: Look): Look {
    return this.sim.snowy ? { ...look, shorts: false } : look;
  }

  /** Out they come, if they're on (or nearly on) screen. */
  private stand(key: number, p: StandingPerson | null, left: number, right: number): void {
    if (!p || p.x < left - OFF_M || p.x > right + OFF_M) return;
    const view = new StandingView({ ...p, look: this.dressed(p.look) }, this.sim.seed);
    this.parent.addChild(view.root);
    this.standing.set(key, {
      x: p.x,
      greeted: false,
      role: p.role,
      kind: p.kind,
      view,
      bubble: view.bubble,
    });
  }

  private placeWalker(f: PeopleFrame, left: number, right: number): void {
    const w = this.walker;
    if (!w) {
      this.nextWalker -= f.dt;
      if (this.nextWalker > 0 || this.sim.visit || f.dt <= 0) return;
      // Toward them, from off the screen ahead.
      const { look, role } = walkerAt(this.sim.seed, this.walkers++);
      const dir = -this.sim.owner.heading as -1 | 1;
      const view = new WalkerView(this.dressed(look), dir);
      view.onStep = this.onStep;
      this.parent.addChild(view.root);
      const x = dir < 0 ? right + OFF_M : left - OFF_M;
      const kind: WalkerRole = role;
      const v = look.pace ?? 1.1;
      this.walker = { x, v, greeted: false, role: kind, view, bubble: view.bubble };
      put(view.root, f, x, WALK_BY_LANE);
      view.update(0, 0, true, this.sim.weather.intensity > 0.2, f.textScale, f.dt);
      return;
    }
    // (They mind the door: nobody walks through anybody going in or out.)
    const pace = w.view.look.pace ?? 1.1;
    const { visit, owner } = this.sim;
    const want = paceBy(w.x, w.view.dir, pace, doorTraffic(visit, owner.x, this.hold));
    w.v = approach(w.v, want, PACE_ACCEL * f.dt);
    const moved = w.view.dir * w.v * f.dt;
    w.x += moved;
    put(w.view.root, f, w.x, WALK_BY_LANE);
    const d = f.miwaX === null ? null : f.miwaX - w.x;
    const ahead = d !== null && d * w.view.dir > -0.3 && Math.abs(d) < NEAR_M;
    if (f.dt > 0)
      w.view.update(
        (moved * PX_PER_M) / personScale(WALK_BY_LANE),
        ahead || want === 0 ? 1 : 0, // (a smile for whoever they've stopped for)
        want > 0.15,
        this.sim.weather.intensity > 0.2,
        f.textScale,
        f.dt,
      );
    if (ahead && !w.greeted && Math.abs(d) < HELLO_M + 0.5) this.greet(w);
    if (w.x < left - OFF_M - 0.1 || w.x > right + OFF_M + 0.1) {
      w.view.root.destroy({ children: true });
      if (this.waiting?.who === w) this.waiting = null;
      this.walker = null;
      this.nextWalker = this.rng.range(...GAP_S);
    }
  }

  private greet(s: Someone): void {
    s.greeted = true;
    const ask =
      s.view instanceof StandingView &&
      this.sim.asks.find((a) => a.chunk === (s.view as StandingView).person.chunk && !a.done);
    if (ask && s === this.standing.get(ask.chunk) && !this.sim.theft) {
      if (ask.kind !== 'gossip') this.say(s, ASK_LINES[ask.kind][0]);
      return;
    }
    if (s === this.standing.get(GLOVE_OWNER) && !this.sim.gloveOwner!.happy) {
      this.say(s, this.sim.past.glove?.how === 'kept' ? 'lostAgain' : 'lost');
      return;
    }
    if (s === this.standing.get(PUP_OWNER) && !this.sim.pupOwner!.happy) {
      this.say(s, 'lostPup');
      return;
    }
    if (s === this.standing.get(FAN)) {
      const { from, how } = this.sim.fan!;
      this.say(s, how === 'kept' ? 'robbed' : from === 'wallet' ? 'friend' : 'again');
      return;
    }
    // A shop that remembers them.
    const how =
      s.role === 'keeper' && s.view instanceof StandingView
        ? this.sim.regulars.get(s.view.person.chunk)
        : undefined;
    if (how === 'owed' || (how === 'fond' && !this.sim.barred.size)) {
      const view = s.view as StandingView;
      view.cross = how === 'owed';
      view.wave();
      this.say(s, how);
      return;
    }
    // Word gets round.
    if (this.sim.barred.size && s.role === 'keeper') {
      if (s.view instanceof StandingView) s.view.cross = true;
      this.say(s, 'thief');
      return;
    }
    if (this.sim.gloveOwner?.happy && this.rng.chance(HERO_TALK)) {
      s.view.wave();
      this.say(s, 'hero');
      return;
    }
    if (this.sim.pupOwner?.happy && this.rng.chance(HERO_TALK)) {
      s.view.wave();
      this.say(s, 'escort');
      return;
    }
    if (this.sim.tagalong && this.rng.chance(PAIR_TALK)) {
      s.view.wave();
      this.say(s, 'pair');
      return;
    }
    const mood = this.sim.shiba.moodState;
    if (mood !== 'grumpy') s.view.wave();
    const raining = this.sim.weather.intensity > 0.2;
    const own = mood === 'grumpy' ? 'grumpy' : mood === 'happy' ? 'happy' : 'hello';
    const snow = this.sim.snowy && mood !== 'grumpy' && this.rng.chance(SNOW_TALK);
    this.say(s, raining ? 'rain' : snow ? 'snow' : own);
  }

  private nearestSays(moment: PeopleMoment, within: number): void {
    const x = this.sim.shiba.x;
    const near = this.everyone()
      .filter((s) => Math.abs(s.x - x) < within)
      .sort((a, b) => Math.abs(a.x - x) - Math.abs(b.x - x))[0];
    if (!near) return;
    this.quiet = Math.min(this.quiet, 0.35); // (worth speaking up for, a beat after)
    this.say(near, moment);
  }

  /**
   * Somebody's answering what you just did: their words first, then what there is to do about it.
   * (Never for longer than it takes to read.)
   */
  get answering(): boolean {
    return this.answer > 0 && (this.waiting?.must === true || this.talking);
  }
  private answer = 0;

  private say(who: Someone, moment: PeopleMoment): void {
    if (MUST_SAY.has(moment)) this.answer = ANSWER_S;
    const { own, others } = linesFor(moment, who.role, who.kind);
    this.waiting = {
      who,
      text: this.memory.pick(own, others),
      left: WORTH_WAITING.has(moment) ? 2 * PATIENCE_S : PATIENCE_S,
      must: MUST_SAY.has(moment),
    };
  }

  private speak(f: PeopleFrame): void {
    this.quiet = Math.max(0, this.quiet - f.dt);
    this.answer = Math.max(0, this.answer - f.dt);
    for (const s of this.everyone()) {
      s.view.root.tint = f.tint;
      if (f.miwaX === null) s.bubble.hush();
    }
    const w = this.waiting;
    if (!w) return;
    w.left -= f.dt;
    if (w.left <= 0 || f.miwaX === null) this.waiting = null;
    else if (this.quiet <= 0 && !f.ownerTalking && !(w.must ? f.crowded : f.busy)) {
      w.who.bubble.say(w.text);
      this.memory.said(w.text);
      this.quiet = HUSH_S;
      this.waiting = null;
    }
  }
}

function put(c: Container, f: PeopleFrame, x: number, lane: number): void {
  c.position.set(f.anchorX + x * PX_PER_M - f.cameraPx, laneY(lane));
  c.scale.set(personScale(lane));
  c.zIndex = 10 + lane * 10 - 0.2;
}
