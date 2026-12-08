import type { Container } from 'pixi.js';
import type { InputFrame } from '@/sim/types';

export interface Scene {
  readonly root: Container;
  enter(): void;
  exit(): void;
  /** Fixed-rate simulation tick. */
  fixedUpdate(dt: number, input: InputFrame): void;
  /** Per-frame presentation; `alpha` interpolates between the last two sim ticks. */
  render(frameDt: number, alpha: number): void;
  resize(width: number, height: number): void;
}
