import type { InputFrame } from '@/sim/types';

export const ACTIONS = ['walk', 'walkBack', 'enter', 'pet', 'act', 'treat', 'scream'] as const;
export type Action = (typeof ACTIONS)[number];

/**
 * The arrows are for where you go and who you're with: ← → along the street, ↑ in at a door, ↓ to pet
 * Miwa. E (or Enter) is for whatever's marked out on the pavement.
 * Physical key codes (KeyboardEvent.code), so bindings survive non-QWERTY layouts.
 */
export const DEFAULT_BINDINGS: Record<Action, readonly string[]> = {
  walk: ['ArrowRight', 'KeyD'],
  walkBack: ['ArrowLeft', 'KeyA'],
  treat: ['Space', 'KeyT', 'KeyL'],
  scream: ['KeyS', 'KeyI'],
  enter: ['ArrowUp', 'KeyW'],
  pet: ['ArrowDown', 'KeyC', 'KeyK'],
  act: ['KeyE', 'Enter', 'KeyJ'],
};

/**
 * Device-agnostic action layer. Keyboard, pointer/touch (via HUD buttons and
 * the hold-to-walk area) and later gamepad all feed `press`/`release` with a
 * source id, so two devices holding the same action never fight.
 *
 * Edges (pressed this tick) are latched until the next sim tick samples them,
 * so a tap shorter than a frame is never lost at high refresh rates.
 */
export class InputManager {
  private readonly holders = new Map<Action, Set<string>>();
  private readonly pressed = new Set<Action>();
  /** The door that was pressed, until the tick that takes it. */
  private door: number | null = null;
  private readonly keyToAction = new Map<string, Action>();
  private detachFns: (() => void)[] = [];

  constructor(bindings: Record<Action, readonly string[]> = DEFAULT_BINDINGS) {
    for (const a of ACTIONS) this.holders.set(a, new Set());
    for (const a of ACTIONS) for (const code of bindings[a]) this.keyToAction.set(code, a);
  }

  attach(target: Window): void {
    const down = (e: KeyboardEvent) => {
      const action = this.keyToAction.get(e.code);
      if (!action) return;
      e.preventDefault();
      if (!e.repeat) this.press(action, `key:${e.code}`);
    };
    const up = (e: KeyboardEvent) => {
      const action = this.keyToAction.get(e.code);
      if (action) this.release(action, `key:${e.code}`);
    };
    const blur = () => this.releaseAll();
    const visibility = () => document.hidden && this.releaseAll();
    target.addEventListener('keydown', down);
    target.addEventListener('keyup', up);
    target.addEventListener('blur', blur);
    document.addEventListener('visibilitychange', visibility);
    this.detachFns.push(
      () => target.removeEventListener('keydown', down),
      () => target.removeEventListener('keyup', up),
      () => target.removeEventListener('blur', blur),
      () => document.removeEventListener('visibilitychange', visibility),
    );
  }

  detach(): void {
    for (const fn of this.detachFns) fn();
    this.detachFns = [];
  }

  /** Enter, by pressing this building's door. */
  pressDoor(chunk: number, source: string): void {
    this.door = chunk;
    this.press('enter', source);
  }

  press(action: Action, source: string): void {
    const set = this.holders.get(action)!;
    if (set.size === 0) this.pressed.add(action);
    set.add(source);
  }

  release(action: Action, source: string): void {
    this.holders.get(action)!.delete(source);
  }

  /** Releases every action held by sources with this prefix (e.g. one pointer id). */
  releaseSource(source: string): void {
    for (const set of this.holders.values()) set.delete(source);
  }

  releaseAll(): void {
    for (const set of this.holders.values()) set.clear();
  }

  isDown(action: Action): boolean {
    return this.holders.get(action)!.size > 0;
  }

  /** Builds one tick of input and consumes latched edges. */
  sample(): InputFrame {
    const frame: InputFrame = {
      move: move(this.isDown('walk'), this.isDown('walkBack')),
      treatPressed: this.pressed.has('treat'),
      screamPressed: this.pressed.has('scream'),
      enterPressed: this.pressed.has('enter'),
      petPressed: this.pressed.has('pet'),
      petHeld: this.isDown('pet'),
      actPressed: this.pressed.has('act'),
    };
    if (frame.enterPressed && this.door !== null) frame.enterDoor = this.door;
    this.door = null;
    this.pressed.clear();
    return frame;
  }
}

/** Both directions held = stand still (no jitter between them). */
const move = (forward: boolean, back: boolean): -1 | 0 | 1 =>
  forward === back ? 0 : forward ? 1 : -1;
