import { clamp, clamp01, lerp } from '@/core/math';
import type { Rng } from '@/core/Rng';
import {
  BEHAVIORS,
  type BehaviorDef,
  type MotionContext,
  SELECTABLE_BEHAVIORS,
  SNOW_BEHAVIORS,
  SULKS,
} from './behaviors';
import { TUNING } from './tuning';
import type {
  BehaviorId,
  BehaviorPhase,
  CallMiss,
  EndReason,
  MoodState,
  RecoverKind,
  SimEvent,
  TreatKind,
} from './types';

const S = TUNING.shiba;
const V = TUNING.voice;
const P = TUNING.pull;
const TR = TUNING.treats;
const SC = TUNING.scream;
const M = TUNING.mood;

/**
 * The shiba: body state, drives, and the decision layer ("brain").
 *
 * Behaviors run as tell -> active. The tell is the readable wind-up the
 * player can react to (ears, head turn, emote). Calling during a tell is the
 * skill shot: it's the moment a real dog is easiest to redirect.
 */
export class Shiba {
  x: number;
  prevX: number;
  velocity = 0;
  actualVelocity = 0;
  facing: 1 | -1 = 1;
  /** Mirrors the owner's heading; set by the sim each tick. */
  heading: 1 | -1 = 1;

  behavior: BehaviorId = 'trot';
  /** World x she's heading for (a cat, a nose spot), or null. */
  targetX: number | null = null;
  /** World x she's looking at, when it differs from where she's going (the other dog). */
  lookX: number | null = null;
  phase: BehaviorPhase = 'active';
  phaseTime = 0;
  phaseDuration: number;
  resolve = 0;

  mood: number = S.startMood;
  /** Her mood as a state (with hysteresis): see TUNING.mood. */
  moodState: MoodState = 'okay';
  energy = 1;
  /** Called back: at heel, no new whims, for this long (s). */
  heelLeft = 0;
  /** After a treat: eyes on your pocket, ignoring every distraction, for this long (s). */
  focusLeft = 0;
  /** There's a cat (or pigeons) ahead she hasn't seen: nothing of her own till she has. */
  unaware = false;
  /** How much she fancies a treat (0..1): full up, one doesn't hold her for long. */
  appetite = 1;
  /** She has something in her mouth, or somebody with her: nothing else matters. */
  absorbed = false;
  /** There's snow about: she's a different dog. */
  snowy = false;
  /** 0..100, persistent across walks (saved in the meta layer). */
  bond: number;

  /** Seconds left in a scream (0 = not screaming), and until the next one is allowed. */
  screamTime = 0;
  /** The recover beat after a strike: how long is left, and which (null: none). */
  recoverLeft = 0;
  recoverKind: RecoverKind | null = null;
  screamCooldown = 0;

  /** 0..1: how much notice she takes of your voice. Calls use it up; quiet brings it back. */
  heed = 1;
  /** How long you've to be quiet yet (s) before it starts to. */
  private quietLeft = 0;
  /** Giving somebody her paw: nothing to call her off, only to praise (`told`: you have). */
  sweet = false;
  private told = false;
  /** She's just done something worth praising: how long that's fresh (s). */
  private earnedLeft = 0;
  /** Trotting along nicely, this long since she was last naughty or praised (s). */
  private goodFor = 0;
  private lastComplianceAt = -Infinity;
  private voiceCooldown = 0;

  constructor(
    private readonly rng: Rng,
    private readonly emit: (e: SimEvent) => void,
    opts: { x: number; bond: number },
  ) {
    this.x = this.prevX = opts.x;
    this.bond = opts.bond;
    this.phaseDuration = this.rng.range(...BEHAVIORS.trot.duration);
    this.syncMoodState();
  }

  /** Sets the mood state straight from the mood, without an event (a walk's start). */
  syncMoodState(): void {
    this.moodState = this.mood >= M.happyAt ? 'happy' : this.mood < M.grumpyAt ? 'grumpy' : 'okay';
  }

  /** Too taken with your pocket to notice anything else. */
  get focused(): boolean {
    return this.focusLeft > 0 || this.absorbed;
  }

  get def(): BehaviorDef {
    return BEHAVIORS[this.behavior];
  }

  get misbehaving(): boolean {
    return !this.def.cooperative;
  }

  /** In her recover beat: trotting along, not to be set off by anything new. */
  get recovering(): boolean {
    return this.recoverLeft > 0;
  }

  get screaming(): boolean {
    return this.screamTime > 0;
  }

  /** Leash resistance; during a tell she's still trotting. A scream digs her in. */
  get anchor(): number {
    const base = this.phase === 'tell' ? BEHAVIORS.trot.anchor : this.def.anchor;
    return this.screaming ? Math.max(base, SC.anchor) : base;
  }

  desiredVelocity(ctx: MotionContext): number {
    if (this.screaming) return 0;
    const trot = BEHAVIORS.trot.desiredVelocity(ctx);
    if (this.phase === 'tell') return lerp(trot, this.def.desiredVelocity(ctx), S.tellMotionBlend);
    return this.def.desiredVelocity(ctx);
  }

  // ---------------------------------------------------------------- brain

  /**
   * `strain`: how hard she's being dragged (0 unless the owner is walking her on);
   * `against`: the owner's walking away from her, pulling her out of it.
   */
  think(dt: number, strain: number, against: boolean, time: number): void {
    this.voiceCooldown = Math.max(0, this.voiceCooldown - dt);
    this.screamTime = Math.max(0, this.screamTime - dt);
    this.screamCooldown = Math.max(0, this.screamCooldown - dt);
    this.quietLeft = Math.max(0, this.quietLeft - dt);
    if (this.quietLeft === 0) this.heeds(V.recover * dt);
    this.earnedLeft = this.misbehaving ? 0 : Math.max(0, this.earnedLeft - dt);
    this.goodFor = this.misbehaving ? 0 : this.goodFor + dt;
    this.recoverLeft = Math.max(0, this.recoverLeft - dt);
    this.heelLeft = Math.max(0, this.heelLeft - dt);
    this.focusLeft = Math.max(0, this.focusLeft - dt);
    this.appetite = clamp01(this.appetite + TR.hungrier * dt);
    if (this.recoverLeft === 0) this.recoverKind = null;
    this.energy = clamp01(this.energy - S.energyDecay * dt);

    const baseline = S.moodBase + (this.bond / 100) * S.moodBondWeight;
    this.mood += clamp(baseline - this.mood, -S.moodDrift * dt, S.moodDrift * dt);
    if (this.misbehaving && this.phase === 'active' && strain > 0.4) {
      this.mood -= S.dragMoodPenalty * strain * dt;
    }
    this.mood = clamp01(this.mood);
    this.updateMoodState();
    if (against) this.pulled(strain * dt, time);

    this.phaseTime += dt;
    if (this.phase === 'tell') {
      if (this.phaseTime >= this.def.tell) this.activate();
    } else if (this.phaseTime >= this.phaseDuration) {
      if (this.behavior !== 'trot') this.end('finished', time);
      else if (this.heelLeft > 0 || this.absorbed || this.unaware)
        this.setTrot(); // (at heel: no whims)
      else this.chooseNext();
    }

    const f = this.def.facing;
    if (this.phase !== 'active') this.facing = this.heading;
    else if (f === 'target') {
      this.facing = (this.lookX ?? this.targetX ?? this.x) >= this.x ? 1 : -1;
    } else this.facing = (f * this.heading) as 1 | -1;
    this.restFacing = this.facing;
  }

  private updateMoodState(): void {
    const m = this.mood;
    const h = M.hysteresis;
    const was = this.moodState;
    let next: MoodState;
    if (was === 'happy') next = m < M.happyAt - h ? (m < M.grumpyAt ? 'grumpy' : 'okay') : 'happy';
    else if (was === 'grumpy')
      next = m >= M.grumpyAt + h ? (m >= M.happyAt ? 'happy' : 'okay') : 'grumpy';
    else next = m >= M.happyAt ? 'happy' : m < M.grumpyAt ? 'grumpy' : 'okay';
    if (next !== was) {
      this.moodState = next;
      this.emit({ type: 'moodShift', state: next, from: was });
    }
  }

  /** How she'd face standing still this tick (her behavior's choice). */
  restFacing: 1 | -1 = 1;

  /** Dug in: she skids backward on purpose when dragged instead of turning round. */
  get dugIn(): boolean {
    return (
      this.screaming ||
      this.behavior === 'plant' ||
      this.behavior === 'flop' ||
      this.behavior === 'pullBack' ||
      this.behavior === 'sniff' ||
      (this.behavior === 'scent' && this.phase === 'active')
    );
  }

  /** Set while she's trotting somewhere under her own steam (which way), else 0. */
  private goingDir: -1 | 0 | 1 = 0;

  /**
   * She never walks backward: moving on her own, she turns to face where she's going
   * (with hysteresis, so slowing down near a spot doesn't flicker her round).
   * `rest` is how she'd face standing still; `free` = false while she's dug in.
   */
  faceWhereGoing(rest: 1 | -1, free = true): void {
    const v = this.velocity;
    if (!free) this.goingDir = 0;
    else if (Math.abs(v) > S.faceMoveSpeed) this.goingDir = v > 0 ? 1 : -1;
    else if (Math.abs(v) < S.faceRestSpeed || Math.sign(v) !== this.goingDir) this.goingDir = 0;
    this.facing = this.goingDir !== 0 ? this.goingDir : rest;
  }

  /** Whether she reached her greet target and sniffed it (pays off when the greet finishes). */
  sniffedTarget = false;

  /** A stimulus grabbed her attention: tell first, then she goes for it. */
  fixate(
    targetX: number,
    behavior: 'chase' | 'greet' | 'takeCover' | 'shopPull' | 'scent' | 'paw' = 'chase',
  ): void {
    this.targetX = targetX;
    this.force(behavior, 'tell');
  }

  /** She's found something: that's the scent read, there and then. */
  satisfied(time: number): void {
    this.end('finished', time);
  }

  /** Something lovely: happier, and closer to you. */
  delight(mood: number, bond: number): void {
    this.mood = clamp01(this.mood + mood);
    this.bond = clamp(this.bond + bond, 0, 100);
  }

  /** Her target vanished (the cat ran off screen): the chase fizzles out. */
  loseTarget(time: number): void {
    this.targetX = null;
    if (this.behavior === 'chase' || this.behavior === 'takeCover' || this.behavior === 'shopPull')
      this.end('finished', time);
  }

  /** Her quarry got away that way: she keeps pulling after it for `seconds`, then gives up. */
  strainAfter(dir: number, seconds: number): void {
    if (this.behavior !== 'chase') return;
    this.targetX = this.x + dir * 50;
    this.phaseDuration = Math.min(this.phaseDuration, this.phaseTime + seconds);
  }

  /** Forces a behavior (debug hotkeys, tests, scripted moments). */
  force(id: BehaviorId, phase: BehaviorPhase = 'tell'): void {
    if (id === 'trot') return this.setTrot();
    this.behavior = id;
    this.sweet = this.told = false;
    this.phase = 'tell';
    this.phaseTime = 0;
    this.emit({ type: 'behaviorTell', behavior: id });
    if (phase === 'active' || this.def.tell <= 0) this.activate();
  }

  // ---------------------------------------------------------- player verbs

  /**
   * Scream button: the infamous shiba scream. She stops dead and yells. It
   * overlays whatever she's doing (it never cancels a strike), so it's pure
   * expression, with a cooldown so it stays special. Asked for, it `deafens` her.
   */
  scream(): boolean {
    if (!this.canScream) return false;
    this.screamTime = SC.duration;
    this.screamCooldown = SC.cooldown;
    this.emit({ type: 'scream', duration: SC.duration });
    return true;
  }

  /** She can't hear you over herself: a scream you asked for costs you some of her attention. */
  deafen(): void {
    this.heeds(-SC.heed);
    this.quietLeft = V.quiet;
  }

  get canScream(): boolean {
    return !this.screaming && this.screamCooldown <= 0;
  }

  /** She's been good, just now or for a while, and hasn't been told. */
  get praiseDue(): boolean {
    if (this.sweet) return !this.told;
    if (this.misbehaving) return false;
    return this.earnedLeft > 0 || this.goodFor >= V.goodAfter;
  }

  /** What your voice is for just now: calling her back, or (if she's earned it) praise. */
  get callable(): boolean {
    return this.misbehaving && !this.sweet;
  }

  /** Something worth a "good girl": it's fresh for a few seconds. */
  earnPraise(): void {
    this.earnedLeft = V.praiseFor;
  }

  /** She listens better (or, below 0, worse). */
  heeds(more: number): void {
    this.heed = clamp01(this.heed + more);
  }

  /** Whether she'd react to a call now: there's something to call her off, or praise due. */
  get canVoice(): boolean {
    if (this.voiceCooldown > 0) return false;
    // (Wishing for something, she'll listen to anything you suggest.)
    return this.callable || this.praiseDue || this.behavior === 'wish';
  }

  /** Voice button: "Come on!" when she misbehaves, praise when she's earned it. */
  voice(time: number): void {
    if (!this.canVoice) return;
    this.voiceCooldown = V.cooldown;
    if (this.callable) return this.call(time);
    const bondGain = this.praiseDue ? V.praiseBond : 0;
    if (this.praiseDue) {
      this.delight(V.praiseMood, bondGain);
      this.heeds(V.praiseHeed);
    }
    this.earnedLeft = this.goodFor = 0;
    this.told = this.sweet;
    this.emit({ type: 'praise', bondGain });
  }

  /** How likely she is to come if you called her now. */
  get callChance(): number {
    const odds =
      V.callBase +
      (this.bond / 100) * V.callBondWeight +
      this.mood * V.callMoodWeight +
      (this.phase === 'tell' ? V.callTellBonus : 0) +
      M[this.moodState].call -
      this.resolve * V.callResolvePenalty;
    return clamp(odds, 0.05, 0.95) * lerp(V.tunedOut, 1, this.heed);
  }

  /** About how long (s) till she's done with this by herself. */
  get waitLeft(): number {
    if (this.phase === 'active') return Math.max(0, this.phaseDuration - this.phaseTime);
    const [least, most] = this.def.duration;
    const whim = SELECTABLE_BEHAVIORS.includes(this.behavior);
    const lasts = ((least + most) / 2) * (whim ? M[this.moodState].length : 1);
    return this.def.tell - this.phaseTime + lasts;
  }

  private call(time: number): void {
    const chance = this.callChance;
    const success = this.rng.chance(chance);
    const nagged = this.heed < V.nagBelow;
    this.heeds(-V.callCost);
    this.quietLeft = V.quiet;
    if (nagged && !success) this.mood = clamp01(this.mood - V.nagMood);
    let why: CallMiss | null = null;
    if (!success) {
      if (nagged) why = 'nagged';
      else if (this.phase === 'tell') why = 'cheek';
      else why = this.behavior === 'plant' || this.behavior === 'flop' ? 'dugIn' : 'late';
    }
    this.emit({ type: 'call', success, chance, why });
    if (!success) return;
    this.end('called', time);
    this.heelLeft = Math.max(this.heelLeft, V.heelTime);
    this.earnPraise();
  }

  /** How long (s) she'd ignore everything for a treat now: less, the fuller she is. */
  get treatFocus(): number {
    return TR.focusTime * lerp(TR.fullFocus, 1, this.appetite);
  }

  /** Caller has already checked and decremented the treat supply. */
  giveTreat(time: number): TreatKind {
    this.mood = clamp01(this.mood + TR.mood);
    this.focusLeft = this.heelLeft = this.treatFocus;
    this.appetite = clamp01(this.appetite - TR.fill);
    this.heeds(V.treatHeed);
    if (this.misbehaving) {
      this.end('treat', time);
      this.behavior = 'lured';
      this.phase = 'active';
      this.phaseTime = 0;
      this.phaseDuration = TR.lureDuration;
      return 'lure';
    }
    const kind: TreatKind = time - this.lastComplianceAt <= TR.rewardWindow ? 'reward' : 'snack';
    this.bond = clamp(this.bond + (kind === 'reward' ? TR.rewardBond : TR.snackBond), 0, 100);
    return kind;
  }

  /**
   * Your feet were planted when she hit the end of the leash mid-bolt: stopped dead. No mood
   * lost (you didn't yank her), and a little trust gained for staying calm and firm.
   */
  heldFirm(time: number): void {
    this.bond = clamp(this.bond + TUNING.owner.holdBond, 0, 100);
    this.end('held', time);
  }

  /** Walked on against: her resolve wears down until she gives in, none too pleased. */
  private pulled(effort: number, time: number): void {
    if (!this.misbehaving || this.phase !== 'active' || effort <= 0) return;
    this.resolve -= P.wear * effort;
    if (this.resolve > 0) return;
    this.mood = clamp01(this.mood - P.breakMoodCost);
    this.bond = clamp(this.bond - P.breakBondCost, 0, 100);
    this.end('pulled', time);
  }

  // -------------------------------------------------------------- internals

  private chooseNext(): void {
    const ctx = { mood: this.mood, energy: this.energy, bond01: this.bond / 100 };
    const odds = M[this.moodState].odds;
    const weights = SELECTABLE_BEHAVIORS.map(
      (id) =>
        BEHAVIORS[id].utility(ctx) *
        (id === 'trot' ? 1 : odds) *
        (this.snowy && SULKS.includes(id) ? TUNING.snow.sulks : 1),
    );
    const next = SELECTABLE_BEHAVIORS[this.rng.weightedIndex(weights)] ?? 'trot';
    if (next === 'trot') this.setTrot();
    else this.force(next, 'tell');
  }

  private activate(): void {
    this.phase = 'active';
    this.phaseTime = 0;
    const m = M[this.moodState];
    // (Her own whims last longer when she's grumpy; a cat or a door sets its own end.)
    const whim = SELECTABLE_BEHAVIORS.includes(this.behavior);
    this.phaseDuration = this.rng.range(...this.def.duration) * (whim ? m.length : 1);
    this.resolve = this.def.resolve * m.resolve;
    this.emit({ type: 'behaviorStart', behavior: this.behavior });
  }

  private end(reason: EndReason, time: number): void {
    const ended = this.behavior;
    this.emit({ type: 'behaviorEnd', behavior: ended, reason });
    if (reason === 'finished' && ended === 'sniff') {
      this.mood = clamp01(this.mood + S.sniffSatisfiedMood);
    }
    // You let her read the post all the way through: a good sniff is a happy shiba.
    if (reason === 'finished' && ended === 'scent' && this.sniffedTarget) {
      this.mood = clamp01(this.mood + TUNING.scent.mood);
    }
    if (reason === 'finished' && SNOW_BEHAVIORS.includes(ended))
      this.delight(TUNING.snow.mood, TUNING.snow.bond);
    if (reason === 'finished' && ended === 'greet' && this.sniffedTarget) {
      // You let her say hi: happier, and she trusts you a little more.
      this.mood = clamp01(this.mood + TUNING.dogs.greetMood);
      this.bond = clamp(this.bond + TUNING.dogs.greetBond, 0, 100);
    }
    if (reason === 'called' || (reason === 'finished' && this.def.cooperative === false)) {
      this.lastComplianceAt = time;
    }
    const kind = this.def.cooperative ? null : recoverKind(ended, reason, this.sniffedTarget);
    this.setTrot();
    if (kind) {
      this.recoverKind = kind;
      this.recoverLeft = TUNING.recover[kind];
      this.phaseDuration = Math.max(this.phaseDuration, this.recoverLeft); // (no whim mid-beat)
      this.emit({ type: 'recover', kind, behavior: ended });
    }
  }

  private setTrot(): void {
    this.behavior = 'trot';
    this.targetX = null;
    this.lookX = null;
    this.sniffedTarget = false;
    this.sweet = this.told = false;
    this.phase = 'active';
    this.phaseTime = 0;
    this.phaseDuration = this.rng.range(...BEHAVIORS.trot.duration);
    this.resolve = 0;
  }
}

/** How she takes the end of a strike (a treat needs no beat: she's off after it). */
function recoverKind(ended: BehaviorId, reason: EndReason, gotThere: boolean): RecoverKind | null {
  if (reason === 'treat') return null;
  if (reason === 'called') return 'proud';
  if (reason === 'pulled') return 'huff';
  if (reason === 'held') return 'deflated'; // (it got away, and she knows it)
  switch (ended) {
    case 'sniff':
    case 'greet':
    case 'scent':
    case 'paw':
      return gotThere || ended === 'sniff' ? 'content' : 'deflated';
    case 'zoomies':
    case 'snowDive':
      return 'content';
    case 'plant':
    case 'flop':
      return 'shake';
    case 'chase':
    case 'shopPull':
      return 'deflated';
    default:
      return null; // (pulling ahead or back, sheltering: she just carries on)
  }
}
