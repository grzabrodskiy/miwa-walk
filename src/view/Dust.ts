import { Container, Graphics } from 'pixi.js';

const POOL = 48;

interface Puff {
  g: Graphics;
  life: number;
  maxLife: number;
  vx: number;
  vy: number;
  size: number;
}

/**
 * Pooled dust puffs for skids and scuffs. Fixed pool and no per-frame
 * allocation; when the pool is exhausted the oldest puff is recycled.
 */
export class Dust {
  readonly container = new Container();
  private readonly puffs: Puff[] = [];
  private next = 0;
  private carry = 0;

  constructor(color = 0x9a8b78) {
    for (let i = 0; i < POOL; i++) {
      const g = new Graphics().circle(0, 0, 10).fill(color);
      g.visible = false;
      this.container.addChild(g);
      this.puffs.push({ g, life: 0, maxLife: 1, vx: 0, vy: 0, size: 1 });
    }
  }

  /**
   * Emits at a steady rate (puffs per second) while called every frame.
   * @param dir -1 or 1: the direction the dust is kicked (opposite to the skid)
   */
  stream(x: number, y: number, rate: number, dir: number, dt: number, scale = 1): void {
    this.carry += rate * dt;
    while (this.carry >= 1) {
      this.carry -= 1;
      this.burst(x, y, 1, dir, scale);
    }
  }

  burst(x: number, y: number, count: number, dir: number, scale = 1): void {
    for (let k = 0; k < count; k++) {
      const p = this.puffs[this.next]!;
      this.next = (this.next + 1) % POOL;
      // Cheap deterministic-enough variation without allocating an RNG.
      const r1 = fract(Math.sin((this.next + k) * 12.9898) * 43758.5453);
      const r2 = fract(Math.sin((this.next + k) * 78.233) * 12345.6789);
      p.life = p.maxLife = 0.45 + r1 * 0.35;
      p.vx = dir * (60 + r2 * 120) * scale;
      p.vy = -(30 + r1 * 60) * scale;
      p.size = (0.6 + r2 * 0.7) * scale;
      p.g.position.set(x + (r1 - 0.5) * 24 * scale, y);
      p.g.visible = true;
    }
  }

  update(dt: number): void {
    for (const p of this.puffs) {
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.g.visible = false;
        continue;
      }
      const t = 1 - p.life / p.maxLife;
      p.vx *= Math.exp(-4 * dt);
      p.vy *= Math.exp(-3 * dt);
      p.g.x += p.vx * dt;
      p.g.y += p.vy * dt;
      p.g.scale.set(p.size * (0.6 + t * 1.6));
      p.g.alpha = 0.55 * (1 - t) * Math.min(1, t * 6);
    }
  }
}

const fract = (v: number) => v - Math.floor(v);
