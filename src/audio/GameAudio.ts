import type { GagSound } from '@/view/gags/GagView';
import type { SimEvent } from '@/sim/types';
import { AudioEngine } from './AudioEngine';
import { Music, type MusicStyle } from './music';
import * as S from './sfx';

/** Where things are on screen (stereo pans, -1 … 1), refreshed every frame by the scene. */
export interface Pans {
  owner: number;
  shiba: number;
  /** A dog's or cat's pan by its id (0 if it's off screen). */
  dog: (id: number) => number;
  cat: (id: number) => number;
  birds: (id: number) => number;
}

/** What the street sounds like this frame. */
export interface AudioFrame {
  /** Rain, 0 (dry) … 1 (a full shower). */
  rain: number;
  /** Snow underfoot. */
  snow: boolean;
  /** Inside a shop: the street muffled. */
  inside: boolean;
  /** The walk is paused (options screen): no new street sounds. */
  paused: boolean;
  dt: number;
}

/**
 * The game's sound: sim events → sound effects, footfalls from the rigs, the street
 * and rain beds, and the music. Presentation only (it never touches the sim).
 */
export class GameAudio {
  readonly engine = new AudioEngine();
  private readonly music = new Music(this.engine);
  private rainHiss: GainNode | null = null;
  private rainLow: GainNode | null = null;
  private samurai = false;
  private wet = false;
  private snow = false;
  private nextBirds = 6;
  private pans: Pans = {
    owner: 0,
    shiba: 0,
    dog: () => 0,
    cat: () => 0,
    birds: () => 0,
  };

  constructor() {
    this.engine.onReady.push(() => {
      // (A wide band around 2 kHz, not open treble: on phone speakers hiss above
      // that reads as a wall of noise, far louder than its level suggests.)
      this.rainHiss = this.engine.loop(false, 'bandpass', 2200, 'amb', 0.6);
      this.rainLow = this.engine.loop(true, 'lowpass', 900, 'amb');
      this.music.start();
    });
  }

  /** Who's walking her: his footfalls and his music. */
  setOwner(samurai: boolean): void {
    this.samurai = samurai;
    this.music.setStyle((samurai ? 'koto' : 'cozy') satisfies MusicStyle);
  }

  setPans(p: Pans): void {
    this.pans = p;
  }

  /** A foot (or paw) just took weight. */
  footfall(who: 'owner' | 'shiba'): void {
    if (!this.engine.ready) return;
    if (this.snow) S.snowStep(this.engine, this.pans[who], who === 'owner' ? 1 : 0.3);
    else if (who === 'owner') S.ownerStep(this.engine, this.pans.owner, this.samurai, this.wet);
    else S.pawStep(this.engine, this.pans.shiba, this.wet);
  }

  meow(pan: number): void {
    if (this.engine.ready) S.meow(this.engine, pan);
  }

  ui(): void {
    if (this.engine.ready) S.uiTick(this.engine);
  }

  /** Miwa, up to something in a shop (heard through the glass, or out on the street). */
  gag(s: GagSound): void {
    if (this.engine.ready) S[s](this.engine, this.pans.shiba);
  }

  /** Miwa, nose-first into the snow. */
  snowPomf(): void {
    if (this.engine.ready) S.snowPomf(this.engine, this.pans.shiba);
  }

  /** The little bell a friend wears (dog `id`), swung this hard (0..1). */
  friendBell(id: number, hard: number): void {
    if (this.engine.ready) S.littleBell(this.engine, this.pans.dog(id), hard);
  }

  /** A hand over her fur. */
  stroke(): void {
    if (this.engine.ready) S.stroke(this.engine, this.pans.shiba);
  }

  /** Officer Kuma, after them. */
  policeBark(pan: number): void {
    if (this.engine.ready) S.bark(this.engine, pan, false);
  }

  /** A photo was taken. */
  shutter(): void {
    if (this.engine.ready) S.shutter(this.engine);
  }

  update(f: AudioFrame): void {
    const e = this.engine;
    if (!e.ready) return;
    this.wet = f.rain > 0.2;
    this.snow = f.snow;
    const muffle = f.inside ? 0.35 : 1;
    // (Rain sits well under everything: a soft patter, not a wall of hiss.)
    e.setLevel(this.rainHiss, 0.006 * f.rain * muffle, 0.8);
    e.setLevel(this.rainLow, 0.007 * f.rain * muffle, 0.8);
    this.music.setQuiet(f.rain * 0.5); // (a little thinner, not so thin the rain takes over)
    if (f.paused || f.inside) return;
    // No constant background bed (a hum under everything just reads as noise): only
    // birds now and then, when it's dry. Rain is the one bed, and only while it rains.
    this.nextBirds -= f.dt;
    if (this.nextBirds <= 0) {
      this.nextBirds = 5 + Math.random() * 9;
      if (f.rain < 0.1)
        S.chirps(e, Math.random() * 1.6 - 0.8, 2 + Math.floor(Math.random() * 3), 'amb');
    }
  }

  onEvent(ev: SimEvent): void {
    const e = this.engine;
    if (!e.ready) return;
    const { owner, shiba } = this.pans;
    switch (ev.type) {
      case 'leashSnap':
        if (ev.intensity > 0.08) S.leashSnap(e, (owner + shiba) / 2, ev.intensity);
        break;
      case 'behaviorEnd':
        if (ev.reason === 'pulled') S.giveIn(e, (owner + shiba) / 2);
        break;
      case 'heldFirm':
        S.heldFirm(e, shiba);
        break;
      case 'scream':
        S.scream(e, shiba, ev.duration);
        break;
      case 'praise':
        S.whistle(e, owner, this.samurai);
        if (ev.spoiled) S.snort(e, shiba);
        else {
          S.praise(e);
          S.yip(e, shiba, 0.5);
        }
        break;
      case 'treat':
        S.treat(e, shiba);
        break;
      case 'metAgain':
        S.treat(e, shiba);
        break;
      case 'pawGiven':
        S.praise(e);
        break;
      case 'petted':
        S.boof(e, shiba);
        break;
      case 'petNo':
        S.snort(e, shiba);
        break;
      case 'wishHint':
        if (ev.wish === 'howl') S.almostHowl(e, shiba);
        else S.whine(e, shiba);
        break;
      case 'wishNo':
        S.boof(e, shiba, 1.4);
        break;
      case 'wishGranted':
        S.find(e);
        S.yip(e, shiba, 0.3);
        break;
      case 'petEnd':
        if (ev.ducks) S.grumble(e, shiba);
        break;
      case 'treatShared':
        S.treat(e, this.pans.dog(ev.id));
        break;
      case 'shyOut':
        S.yip(e, this.pans.dog(ev.id));
        S.praise(e);
        break;
      case 'treatEmpty':
        S.treatEmpty(e);
        break;
      case 'behaviorTell':
        S.tellBlip(e, shiba);
        break;
      case 'recover':
        if (ev.kind === 'huff') S.snort(e, shiba);
        else if (ev.kind === 'deflated') S.whine(e, shiba);
        else if (ev.kind === 'shake') S.shake(e, shiba);
        else if (ev.kind === 'content') S.boof(e, shiba);
        break;
      case 'shakeOff':
        S.shake(e, shiba, 16);
        break;
      case 'scentSpotted':
      case 'greetSniff':
        S.sniff(e, shiba);
        break;
      case 'find':
        S.find(e);
        if (ev.kind === 'kittens') S.mews(e, shiba);
        else if (ev.kind === 'pigeon' || ev.kind === 'butterfly') S.flutter(e, shiba);
        else if (ev.kind === 'ball') S.squeak(e, shiba);
        else if (ev.kind === 'biscuits') S.treat(e, shiba);
        break;
      case 'findEnd':
        if (ev.how === 'returned') S.praise(e);
        else if (ev.kind === 'pigeon') S.flutter(e, shiba);
        break;
      case 'theftEnd':
        if (ev.how === 'paid') S.praise(e);
        else S.boof(e, shiba);
        break;
      case 'doorBarred':
      case 'doorRefused':
      case 'shopBalk':
        S.grumble(e, shiba);
        break;
      case 'catFled':
        S.catBolt(e, this.pans.cat(ev.id));
        break;
      case 'dogBark':
        S.bark(e, this.pans.dog(ev.id), true);
        break;
      case 'playBow':
        S.yip(e, this.pans.dog(ev.id));
        break;
      case 'dogHeard': {
        const pan = this.pans.dog(ev.id);
        if (ev.how === 'yap') S.bark(e, pan, true);
        else if (ev.how === 'startle') S.boof(e, pan);
        else S.dogHowl(e, pan, ev.size, ev.how === 'join');
        break;
      }
      case 'dogSpotted':
        if (ev.alone) S.whine(e, this.pans.dog(ev.id));
        else if (ev.temperament === 'friendly') S.bark(e, this.pans.dog(ev.id), false);
        break;
      case 'birdsSpotted':
        S.chirps(e, this.pans.birds(ev.id), 4);
        break;
      case 'birdsFlew':
        S.flutter(e, this.pans.birds(ev.id));
        break;
      case 'umbrellaShare':
        S.umbrella(e, owner);
        break;
      case 'ownerExhausted':
        S.puff(e, owner);
        break;
      case 'police':
        if (ev.how === 'halt') S.policeWhistle(e, shiba);
        break;
      case 'ask':
        if (ev.kind === 'photo' && ev.how === 'done') S.shutter(e);
        break;
      case 'shopCrash':
        S.crash(e, shiba);
        break;
      case 'shopEnter':
      case 'shopExit':
        S.doorBell(e, owner);
        break;
      case 'bought':
        S.bought(e);
        break;
      case 'timeWarn':
        S.timeWarn(e);
        break;
      case 'timeUp':
        S.timeUp(e);
        break;
      case 'listDone':
        S.fanfare(e);
        break;
      default:
        break;
    }
  }
}
