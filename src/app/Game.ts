import { Application, Container } from 'pixi.js';
import { FixedStepLoop } from '@/core/FixedStepLoop';
import { DebugOverlay } from '@/debug/DebugOverlay';
import { InputManager } from '@/input/InputManager';
import { SceneManager } from '@/scenes/SceneManager';
import { WalkScene } from '@/scenes/WalkScene';
import { OWNER_IDS, type OwnerId } from '@/scenes/voices';
import type { BehaviorId } from '@/sim/types';
import { TUNING } from '@/sim/tuning';
import { PALETTE } from '@/view/palette';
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

function savedOwner(): OwnerId | null {
  try {
    return OWNER_IDS.find((id) => id === localStorage.getItem(OWNER_KEY)) ?? null;
  } catch {
    return null; // (storage blocked)
  }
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
  private scenes!: SceneManager;
  private walk!: WalkScene;
  private debug: DebugOverlay | null = null;

  private timeScaleIndex = TIME_SCALES.indexOf(1);
  private isTouch = false;
  private seed = 0;
  private owner: OwnerId = 'woman';
  /** A new walk was asked for (swapped in between frames, never mid-update). */
  private newWalkPending = false;
  private paused = false;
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

    this.app.stage.addChild(this.designRoot);
    this.input.attach(window);
    this.scenes = new SceneManager(this.designRoot);
    this.layout();

    // (`?touch` previews the touch layout on a desktop.)
    const isTouch =
      window.matchMedia('(pointer: coarse)').matches ||
      new URLSearchParams(window.location.search).has('touch');
    this.isTouch = isTouch;
    this.owner = this.flags.owner ?? savedOwner() ?? 'woman';
    this.startWalk(this.flags.seed);
    // O hands the leash to the other owner (as does tapping the portrait).
    window.addEventListener('keydown', (e) => {
      if (e.code === 'KeyO' && !e.repeat) this.walk.switchOwner();
    });

    if (this.flags.debugTools) {
      this.debug = new DebugOverlay(this.flags.showOverlay, [
        {
          label: () => (this.walk.sim.weather.raining ? 'Stop rain (8)' : 'Rain (8)'),
          run: () => this.toggleRain(),
        },
        { label: () => 'Cat (5)', run: () => this.walk.sim.spawnCat(4.5) },
        { label: () => 'Friendly dog (6)', run: () => this.walk.sim.spawnDog(4.5, 'friendly') },
        { label: () => 'Yappy dog (7)', run: () => this.walk.sim.spawnDog(4.5, 'yappy') },
      ]);
      window.addEventListener('keydown', (e) => this.onDebugKey(e));
      console.info(
        `[shiba-walk] seed=${this.flags.seed} (reload with ?seed=${this.flags.seed} to replay)`,
      );
    }

    this.app.ticker.add((ticker) => this.frame(ticker.deltaMS / 1000));
  }

  /** A fresh walk: new seed, new street, new shopping list. */
  private startWalk(seed: number): void {
    this.seed = seed;
    this.walk = new WalkScene({
      seed,
      input: this.input,
      isTouch: this.isTouch,
      onNewWalk: () => (this.newWalkPending = true),
      owner: this.owner,
      onOwnerChange: (id) => {
        this.owner = id;
        try {
          localStorage.setItem(OWNER_KEY, id);
        } catch {
          // (storage blocked: the choice lasts this visit)
        }
      },
    });
    this.scenes.change(this.walk);
  }

  private frame(realDt: number): void {
    if (this.newWalkPending) {
      this.newWalkPending = false;
      this.startWalk((this.seed + 1) >>> 0);
      if (this.flags.debugTools) console.info(`[shiba-walk] new walk: seed=${this.seed}`);
    }
    this.layout();
    const scale = TIME_SCALES[this.timeScaleIndex] ?? 1;
    let simDt = this.paused ? 0 : realDt * scale;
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
    this.scenes.resize(width / scale, height / scale);
  }

  /** Debug: start a shower now, or wind the current one down. */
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
    }
    const behavior = DEBUG_BEHAVIOR_KEYS[e.code];
    if (behavior) this.walk.debugForce(behavior);
  }
}
