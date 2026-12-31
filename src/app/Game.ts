import { ASK_KINDS } from '@/sim/asks';
import { GameAudio } from '@/audio/GameAudio';
import { Haptics } from './haptics';
import {
  enterFullscreen,
  fullscreenSupported,
  isFullscreen,
  isStandalone,
  toggleFullscreen,
} from './fullscreen';
import { Application, Container, type Texture } from 'pixi.js';
import type { AlbumKind } from '@/view/photos/pages';
import { ENDING_IDS } from '@/view/endings/endings';
import { clamp } from '@/core/math';
import { FixedStepLoop } from '@/core/FixedStepLoop';
import { DebugOverlay } from '@/debug/DebugOverlay';
import { InputManager } from '@/input/InputManager';
import { SceneManager } from '@/scenes/SceneManager';
import { WalkScene } from '@/scenes/WalkScene';
import { OWNER_IDS, type OwnerId } from '@/scenes/voices';
import type { BehaviorId } from '@/sim/types';
import { DURATIONS, TUNING, type Duration } from '@/sim/tuning';
import { RotateHint } from '@/view/RotateHint';
import { OptionsMenu, type MenuAction, type MenuChoice } from '@/view/OptionsMenu';
import { PALETTE } from '@/view/palette';
import { AlbumPanel } from '@/view/AlbumPanel';
import { Lessons } from '@/view/lessons';
import { Album, deviceStorage } from './album';
import { FriendsBook } from './friendsBook';
import { StreetMemory } from './StreetMemory';
import { meetAgain, NO_PAST, type Past } from '@/sim/past';
import { FRIEND_IDS } from '@/sim/Friend';
import { KITTEN_STEPS } from '@/sim/Kitten';
import { FIND_KINDS } from '@/sim/Finds';
import type { WishId } from '@/sim/Wish';
import { GAG_IDS } from '@/sim/gags';
import { LineMemory } from '@/view/LineMemory';
import { photoSharer } from './sharePhoto';
import { DESIGN_HEIGHT, MIN_DESIGN_WIDTH, type LaunchFlags } from './config';

const DEBUG_BEHAVIOR_KEYS: Record<string, BehaviorId> = {
  Digit0: 'trot',
  Digit1: 'pullAhead',
  Digit2: 'sniff',
  Digit3: 'plant',
  Digit4: 'pullBack',
  Digit9: 'flop',
};
const TIME_SCALES = [0.1, 0.25, 0.5, 1, 2, 4];
/** Remembers who walked Miwa last (the player's choice), across visits. */
const OWNER_KEY = 'shiba-walk.owner';

/** …and the walk duration they last picked. */
const DURATION_KEY = 'shiba-walk.duration';
/** Phone vibration on or off ('on' / 'off'). */
const VIBRATION_KEY = 'shiba-walk.vibration';
/** Sound and music on or off ('on' / 'off'). */
const SOUND_KEY = 'shiba-walk.sound';
const MUSIC_KEY = 'shiba-walk.music';

function saved<T extends string>(key: string, ids: readonly T[]): T | null {
  try {
    return ids.find((id) => id === localStorage.getItem(key)) ?? null;
  } catch {
    return null; // (storage blocked)
  }
}

function save(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // (storage blocked: the choice lasts this visit)
  }
}

/** Debug: what might have happened last time (K). */
const PASTS: readonly { name: string; past: Past }[] = [
  { name: 'ran off with cheese', past: { ...NO_PAST, owed: 'cheese' } },
  { name: 'paid at the bakery', past: { ...NO_PAST, fond: 'bakery' } },
  { name: 'gave the glove back', past: { ...NO_PAST, glove: { who: 1, how: 'returned' } } },
  { name: 'kept the glove', past: { ...NO_PAST, glove: { who: 1, how: 'kept' } } },
  { name: 'gave the wallet back', past: { ...NO_PAST, wallet: { who: 1, how: 'returned' } } },
  { name: 'kept the wallet', past: { ...NO_PAST, wallet: { who: 1, how: 'kept' } } },
  ...KITTEN_STEPS.slice(1).map((step) => ({
    name: `kitten: ${step}`,
    past: { ...NO_PAST, kitten: { step, walks: 2 } },
  })),
];

/** YYYY-MM-DD, by the player's own clock. */
function today(): string {
  const d = new Date();
  const two = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
}

/**
 * Composition root: renderer, fixed-step loop, input, scenes, debug tools.
 * Rendering runs at display rate; the sim runs at TUNING.sim.hz.
 */
export class Game {
  readonly app = new Application();
  readonly input = new InputManager();
  private readonly loop = new FixedStepLoop(1 / TUNING.sim.hz);
  private readonly designRoot = new Container();
  /** Over the scenes, same design space: the options screen. */
  private readonly overlayRoot = new Container();
  private readonly menu = new OptionsMenu();
  private readonly album = new Album(deviceStorage());
  private readonly memory = new LineMemory(deviceStorage());
  private readonly lessons = new Lessons(deviceStorage());
  /** What Miwa wished for last time: something else today. */
  private lastWish: WishId | undefined;
  private readonly street = new StreetMemory(deviceStorage());
  /** Debug: walk as if this had happened last time (null: as it really was). */
  private staged: number | null = null;
  /** Debug: which friend that is, when it's one of those. */
  private nextFriend = 0;
  /** Debug: which surprise F puts down next. */
  private nextFind = 0;
  private nextGag = 0;
  private nextAsk = 0;
  private readonly friends = new FriendsBook(deviceStorage());
  private readonly albumPanel = new AlbumPanel(this.album, this.friends);
  private readonly haptics = new Haptics();
  private readonly audio = new GameAudio();
  private scenes!: SceneManager;
  private walk!: WalkScene;
  private debug: DebugOverlay | null = null;

  private timeScaleIndex = TIME_SCALES.indexOf(1);
  private isTouch = false;
  private seed = 0;
  private owner: OwnerId = 'woman';
  private duration: Duration = 'normal';
  /** A new walk was asked for (swapped in between frames, never mid-update). */
  private newWalkPending = false;
  private paused = false;
  private readonly rotateHint = new RotateHint();
  /** The system's reduce-motion setting (live: it can change mid-walk). */
  private readonly reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  private stepRequested = false;
  private screenW = 0;
  private screenH = 0;

  constructor(private readonly flags: LaunchFlags) {}

  async start(host: HTMLElement): Promise<void> {
    await this.app.init({
      resizeTo: window,
      background: PALETTE.bg,
      antialias: true,
      autoDensity: true,
      resolution: Math.min(window.devicePixelRatio || 1, 2),
      preference: 'webgl',
    });
    host.appendChild(this.app.canvas);
    this.app.canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    this.app.stage.addChild(this.designRoot, this.overlayRoot, this.rotateHint.root);
    this.overlayRoot.addChild(this.menu.root, this.albumPanel.root);
    this.menu.onAlbum = () => this.albumPanel.open();
    this.menu.covered = () => this.albumPanel.isOpen;
    this.albumPanel.onTick = () => this.audio.ui();
    this.albumPanel.onClosed = () => {
      // (The key or tap that closed it mustn't reach the walk.)
      this.input.releaseAll();
      this.input.sample();
    };
    this.menu.onChoose = (choice, action) => this.onMenu(choice, action);
    // Sound: the browser only starts audio from a tap or a key. On touch screens
    // pointerdown doesn't count (iOS needs the finger lifted), so listen to all
    // of them; unlock() is a no-op once audio is running.
    const unlock = () => this.audio.engine.unlock();
    for (const type of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'])
      window.addEventListener(type, unlock, true);
    document.addEventListener('visibilitychange', () => {
      this.audio.engine.suspend(document.hidden);
      if (document.hidden && this.scenes?.active) this.walk.keepPhotos(); // (the page may never come back)
    });
    const engine = this.audio.engine;
    engine.setSound(saved(SOUND_KEY, ['on', 'off'] as const) !== 'off');
    engine.setMusic(saved(MUSIC_KEY, ['on', 'off'] as const) !== 'off');
    this.menu.setAudio({
      sound: {
        get: () => engine.sound,
        set: (on) => {
          engine.setSound(on);
          save(SOUND_KEY, on ? 'on' : 'off');
        },
      },
      music: {
        get: () => engine.music && engine.sound,
        set: (on) => {
          if (on && !engine.sound) {
            engine.setSound(true); // (music on means sound on)
            save(SOUND_KEY, 'on');
          }
          engine.setMusic(on);
          save(MUSIC_KEY, on ? 'on' : 'off');
        },
      },
    });
    this.menu.onTick = () => this.audio.ui();
    this.haptics.enabled = saved(VIBRATION_KEY, ['on', 'off'] as const) !== 'off';
    if (this.haptics.supported) {
      this.menu.setVibration({
        get: () => this.haptics.enabled,
        set: (on) => {
          this.haptics.enabled = on;
          save(VIBRATION_KEY, on ? 'on' : 'off');
          if (on) navigator.vibrate?.(30); // (so you feel what you switched on)
        },
      });
    }
    this.input.attach(window);
    // (Turned the other way up, the size is the same but the notch has changed sides.)
    screen.orientation?.addEventListener?.('change', () => (this.screenW = 0));
    this.scenes = new SceneManager(this.designRoot);
    this.layout();

    // (`?touch` previews the touch layout on a desktop.)
    const isTouch =
      window.matchMedia('(pointer: coarse)').matches ||
      new URLSearchParams(window.location.search).has('touch');
    this.setTouch(isTouch);
    // A finger on the screen means touch, whatever the browser said at load (a tablet
    // with a trackpad, a phone asking for the desktop site, a window switched to a phone
    // view): the menu, About and the next walk's buttons speak of taps from then on.
    window.addEventListener(
      'pointerdown',
      (e) => {
        if (e.pointerType === 'touch' && !this.isTouch) this.setTouch(true);
      },
      true,
    );
    this.owner = this.flags.owner ?? saved(OWNER_KEY, OWNER_IDS) ?? 'woman';
    this.duration = this.flags.duration ?? saved(DURATION_KEY, DURATIONS) ?? 'normal';
    this.startWalk(this.flags.seed);
    // The options screen first (the street waits behind it), then over a paused walk:
    // O or Esc (or tapping the owner's portrait).
    if (!this.flags.skipMenu) this.openMenu(true);
    window.addEventListener('keydown', (e) => {
      if ((e.code === 'KeyO' || e.code === 'Escape') && !e.repeat && !this.menu.isOpen)
        this.openMenu(false);
      if (e.code === 'KeyF' && !e.repeat && fullscreenSupported()) toggleFullscreen();
      if (e.code === 'KeyM' && !e.repeat) {
        const on = !this.audio.engine.sound;
        this.audio.engine.setSound(on);
        save(SOUND_KEY, on ? 'on' : 'off');
      }
    });

    if (this.flags.debugTools) {
      this.debug = new DebugOverlay(this.flags.showOverlay, [
        {
          label: () => (this.walk.sim.weather.raining ? 'Stop rain (8)' : 'Rain (8)'),
          run: () => this.toggleRain(),
        },
        {
          label: () => (this.walk.sim.snowy ? 'No snow (B)' : 'Snowy day (B)'),
          run: () => this.toggleSnow(),
        },
        { label: () => `Light: ${this.walk.lightLabel} (N)`, run: () => this.walk.debugLight() },
        { label: () => 'Cat (5)', run: () => this.walk.sim.spawnCat(4.5) },
        { label: () => 'Friendly dog (6)', run: () => this.walk.sim.spawnDog(4.5, 'friendly') },
        { label: () => 'Shy dog (H)', run: () => this.walk.debugShyDog() },
        { label: () => 'Give a paw (Y)', run: () => this.walk.debugPaw() },
        {
          label: () => `Wish: ${this.walk.sim.wish?.id ?? 'none'} (X)`,
          run: () => this.walk.sim.nextWish(),
        },
        { label: () => 'Yappy dog (7)', run: () => this.walk.sim.spawnDog(4.5, 'yappy') },
        {
          label: () => `Ending: ${this.walk.nextEnding ?? 'as it comes'} (J)`,
          run: () => this.debugEnding(),
        },
        {
          label: () =>
            `Last time: ${this.staged === null ? 'as it was' : PASTS[this.staged]!.name} (K)`,
          run: () => this.debugPast(),
        },
        { label: () => 'Win walk (=)', run: () => this.walk.debugFinish(true) },
        { label: () => 'Time up (-)', run: () => this.walk.debugFinish(false) },
      ]);
      window.addEventListener('keydown', (e) => this.onDebugKey(e));
      console.info(
        `[shiba-walk] seed=${this.flags.seed} (reload with ?seed=${this.flags.seed} to replay)`,
      );
    }

    this.app.ticker.add((ticker) => this.frame(ticker.deltaMS / 1000));
  }

  private setTouch(touch: boolean): void {
    this.isTouch = touch;
    this.menu.setTouch(touch);
    this.albumPanel.setTouch(touch);
    this.albumPanel.sharer = photoSharer(this.app.renderer, touch);
    this.screenW = 0; // (lay out again: the menu picks its touch layout)
    this.layout();
  }

  /** Snow's likelier in winter (but a walk replayed by its seed is the same all year). */
  private get snowOdds(): number {
    const winter = !this.flags.seedPinned && [11, 0, 1].includes(new Date().getMonth());
    return winter ? TUNING.snow.winterChance : TUNING.snow.chance;
  }

  /** Debug: the same street again, with snow or without. */
  private toggleSnow(): void {
    this.startWalk(this.seed, !this.walk.sim.snowy);
  }

  /**
   * What the street remembers. (Not on a walk pinned by its seed: that's the same walk
   * every time, and leaves nothing behind.)
   */
  private get past(): Past {
    if (this.staged !== null) return PASTS[this.staged]!.past;
    return this.flags.seedPinned ? NO_PAST : this.street.past;
  }

  /** Debug: this street again, as if something had happened there last time (cycles). */
  private debugPast(): void {
    const next = this.staged === null ? 0 : this.staged + 1;
    this.staged = next < PASTS.length ? next : null;
    this.startWalk(this.seed);
  }

  /** A fresh walk: new seed, new street, new shopping list. */
  private startWalk(seed: number, snow = this.flags.snow ?? this.snowOdds): void {
    const { past } = this;
    this.seed = seed = meetAgain(seed, past);
    const remembers = this.staged === null && !this.flags.seedPinned;
    this.walk = new WalkScene({
      seed,
      past,
      input: this.input,
      memory: this.memory,
      lessons: this.lessons,
      isTouch: this.isTouch,
      onNewWalk: () => (this.newWalkPending = true),
      owner: this.owner,
      duration: this.duration,
      light: this.flags.light ?? undefined,
      snow,
      lastWish: this.flags.seedPinned ? undefined : this.lastWish,
      // (At the size it's shown: sharp on a big screen, small in a phone's memory.)
      bake: (target, frame, resolution) =>
        this.app.renderer.generateTexture({
          target,
          frame,
          resolution:
            resolution ?? clamp(this.designRoot.scale.x * this.app.renderer.resolution, 0.75, 2),
          antialias: true,
        }),
      onOwnerChange: (id) => {
        this.owner = id;
        save(OWNER_KEY, id);
      },
      onOptions: () => {
        if (!this.menu.isOpen) this.openMenu(false);
      },
      onSimEvent: (e, sim) => {
        this.haptics.onEvent(e);
        if (remembers) this.street.onEvent(e, sim.gloveWho, sim.seed);
      },
      reducedMotion: () => this.reducedMotion.matches,
      friends: {
        meet: (key) => this.friends.meet(key, today()),
        knows: (key) => this.friends.get(key) !== null,
        open: () => {
          this.input.releaseAll();
          this.albumPanel.openFriends();
        },
      },
      album: {
        has: (kind) => this.album.has(kind),
        count: () => this.album.count,
        put: (kind, photo, owner) => this.keepPhoto(kind, photo, owner),
        open: (kind) => {
          this.input.releaseAll();
          this.albumPanel.open(kind);
        },
      },
      audio: this.audio,
      // (No button once it's launched from the home screen: it's full screen already.)
      fullscreen: isStandalone() ? undefined : { toggle: toggleFullscreen, isOn: isFullscreen },
    });
    this.lastWish = this.walk.sim.wish?.id;
    this.scenes.change(this.walk);
  }

  /** The options screen: before the first walk (`first`), else over the paused walk. */
  private openMenu(first: boolean): void {
    this.input.releaseAll();
    this.walk.hudVisible = !first; // (a title screen over the street, before the walk)
    this.walk.paused = true;
    this.menu.open(
      { owner: this.owner, duration: this.duration },
      first ? null : this.walk.sim.duration,
    );
  }

  private onMenu(choice: MenuChoice, action: MenuAction): void {
    // (Keys and taps that went to the menu mustn't reach the walk as a treat or a step.)
    this.input.releaseAll();
    this.input.sample();
    this.duration = choice.duration;
    save(DURATION_KEY, choice.duration);
    // On a phone, the walk itself goes full screen (this is a tap, so the browser lets it).
    if (this.isTouch && fullscreenSupported() && !isFullscreen() && !isStandalone())
      enterFullscreen();
    this.walk.hudVisible = true;
    this.walk.paused = false;
    if (action === 'newWalk') {
      this.owner = choice.owner;
      save(OWNER_KEY, choice.owner);
      this.newWalkPending = true;
    } else if (
      action === 'start' &&
      (choice.owner !== this.owner ||
        choice.duration !== this.walk.sim.duration ||
        this.isTouch !== this.walk.isTouch)
    ) {
      // Before the walk starts: the same street, set up for this owner, walk length and
      // screen (touch buttons or keys).
      this.owner = choice.owner;
      save(OWNER_KEY, choice.owner);
      this.startWalk(this.seed);
    } else if (choice.owner !== this.owner) {
      this.walk.switchOwner(); // (a puff of dust, and hello; saves the choice)
    }
  }

  /** Develops a photo (reads it back from the graphics card) and sticks it in the album. */
  private keepPhoto(kind: AlbumKind, photo: Texture, owner: OwnerId): void {
    try {
      const canvas = this.app.renderer.extract.canvas(photo);
      const img = canvas.toDataURL?.('image/jpeg', 0.85);
      if (!img) return;
      this.album.put(kind, { img, owner, day: today() });
    } catch {
      // (The graphics card's gone away: no photo, no harm.)
    }
  }

  private frame(realDt: number): void {
    if (this.newWalkPending) {
      this.newWalkPending = false;
      this.startWalk((this.seed + 1) >>> 0);
      if (this.flags.debugTools) console.info(`[shiba-walk] new walk: seed=${this.seed}`);
    }
    this.layout();
    const scale = TIME_SCALES[this.timeScaleIndex] ?? 1;
    this.menu.update(realDt);
    this.albumPanel.update(realDt);
    // A phone held upright: ask for landscape, and hold the walk until then.
    const upright = this.isTouch && this.screenH > this.screenW * 1.05;
    this.rotateHint.update(realDt, upright);
    let simDt =
      this.paused || this.menu.isOpen || this.albumPanel.isOpen || upright ? 0 : realDt * scale;
    if (this.paused && this.stepRequested) {
      simDt = this.loop.step;
      this.stepRequested = false;
    }
    const alpha = this.loop.advance(simDt, (dt) =>
      this.scenes.fixedUpdate(dt, this.input.sample()),
    );
    this.scenes.render(simDt, alpha);
    this.debug?.update(realDt, () => ({
      seed: this.seed,
      speed: this.paused ? 'PAUSED' : `${scale}×`,
      ...this.walk.debugInfo(),
    }));
  }

  /** Fits the 1080-tall logical space to the window; narrow screens gain sky, not lose street. */
  private layout(): void {
    const { width, height } = this.app.screen;
    if (width === this.screenW && height === this.screenH) return;
    this.screenW = width;
    this.screenH = height;
    const scale = Math.min(height / DESIGN_HEIGHT, width / MIN_DESIGN_WIDTH);
    this.designRoot.scale.set(scale);
    this.overlayRoot.scale.set(scale);
    this.scenes.resize(width / scale, height / scale);
    this.menu.resize(width / scale, height / scale);
    this.albumPanel.resize(width / scale, height / scale);
    this.rotateHint.resize(width, height);
  }

  /** Debug: start a shower now, or wind the current one down. */
  private debugFind(): void {
    const kind = FIND_KINDS[this.nextFind++ % FIND_KINDS.length]!;
    const who = FRIEND_IDS[this.nextFriend % FRIEND_IDS.length]!;
    if (kind === 'friend') this.nextFriend++;
    this.walk.sim.spawnFind(kind, who);
  }

  /** Debug: which ending the next end card shows, whatever happened (then: as it comes). */
  private debugEnding(): void {
    const at = this.walk.nextEnding ? ENDING_IDS.indexOf(this.walk.nextEnding) : -1;
    this.walk.nextEnding = ENDING_IDS[at + 1] ?? null;
  }

  private toggleRain(): void {
    const { weather, time } = this.walk.sim;
    if (weather.intensity > 0.05 && time < weather.end) weather.stop(time);
    else weather.forceShower(time);
  }

  private onDebugKey(e: KeyboardEvent): void {
    if (e.repeat) return;
    switch (e.code) {
      case 'Backquote':
        this.debug?.toggle();
        return;
      case 'BracketLeft':
        this.timeScaleIndex = Math.max(0, this.timeScaleIndex - 1);
        return;
      case 'BracketRight':
        this.timeScaleIndex = Math.min(TIME_SCALES.length - 1, this.timeScaleIndex + 1);
        return;
      case 'Backslash':
        this.paused = !this.paused;
        return;
      case 'Period':
        if (this.paused) this.stepRequested = true;
        return;
      case 'Digit5':
        this.walk.sim.spawnCat(4.5);
        return;
      case 'Digit6':
        this.walk.sim.spawnDog(4.5, 'friendly');
        return;
      case 'Digit7':
        this.walk.sim.spawnDog(4.5, 'yappy');
        return;
      case 'Digit8':
        this.toggleRain();
        return;
      case 'KeyB':
        this.toggleSnow();
        return;
      case 'KeyF':
        this.debugFind();
        return;
      case 'KeyG':
        this.walk.sim.nextGag = GAG_IDS[this.nextGag++ % GAG_IDS.length]!;
        return;
      case 'KeyH':
        this.walk.debugShyDog();
        return;
      case 'KeyX':
        this.walk.sim.nextWish();
        return;
      case 'KeyY':
        this.walk.debugPaw();
        return;
      case 'KeyJ':
        this.debugEnding();
        return;
      case 'KeyK':
        this.debugPast();
        return;
      case 'KeyZ':
        this.walk.debugSighting();
        return;
      case 'KeyU':
        this.walk.sim.spawnAsk(ASK_KINDS[this.nextAsk++ % ASK_KINDS.length]!);
        return;
      case 'KeyV':
        this.walk.sim.callPolice();
        return;
      case 'KeyN':
        this.walk.debugLight();
        return;
      case 'KeyP':
        this.walk.debugPasserBy();
        return;
      case 'Equal':
        this.walk.debugFinish(true);
        return;
      case 'Minus':
        this.walk.debugFinish(false);
        return;
    }
    const behavior = DEBUG_BEHAVIOR_KEYS[e.code];
    if (behavior) this.walk.debugForce(behavior);
  }
}
