import type { Container } from 'pixi.js';
import type { InputFrame } from '@/sim/types';
import type { Scene } from './Scene';

/** Owns the active scene. Transitions (fades, iris wipes) will hang off `change`. */
export class SceneManager {
  private current: Scene | null = null;
  private size = { width: 0, height: 0 };

  constructor(private readonly stage: Container) {}

  get active(): Scene | null {
    return this.current;
  }

  change(next: Scene): void {
    if (this.current) {
      this.current.exit();
      this.stage.removeChild(this.current.root);
      this.current.root.destroy({ children: true });
    }
    this.current = next;
    this.stage.addChild(next.root);
    next.resize(this.size.width, this.size.height);
    next.enter();
  }

  fixedUpdate(dt: number, input: InputFrame): void {
    this.current?.fixedUpdate(dt, input);
  }

  render(frameDt: number, alpha: number): void {
    this.current?.render(frameDt, alpha);
  }

  resize(width: number, height: number): void {
    this.size = { width, height };
    this.current?.resize(width, height);
  }
}
