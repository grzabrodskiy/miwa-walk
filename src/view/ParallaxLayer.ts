import { Container } from 'pixi.js';
import { hash2, Rng } from '@/core/Rng';

export type ChunkBuilder = (index: number, rng: Rng, chunkWidth: number) => Container;

/**
 * Infinite, deterministic parallax strip. Content is generated per chunk from
 * hash(seed, index), so walking back reproduces exactly the same street.
 * Graybox builds Graphics on demand; the art pass swaps builders for pooled sprites.
 */
export class ParallaxLayer {
  readonly container = new Container();
  private readonly chunks = new Map<number, Container>();

  constructor(
    readonly factor: number,
    readonly chunkWidth: number,
    private readonly seed: number,
    private readonly build: ChunkBuilder,
  ) {}

  update(cameraPx: number, anchorX: number, viewWidth: number): void {
    const offset = cameraPx * this.factor;
    this.container.x = anchorX - offset;
    const left = offset - anchorX;
    const first = Math.floor(left / this.chunkWidth) - 1;
    const last = Math.floor((left + viewWidth) / this.chunkWidth) + 1;

    for (const [i, chunk] of this.chunks) {
      if (i < first || i > last) {
        chunk.destroy({ children: true });
        this.chunks.delete(i);
      }
    }
    for (let i = first; i <= last; i++) {
      if (this.chunks.has(i)) continue;
      const chunk = this.build(i, new Rng(hash2(this.seed, i)), this.chunkWidth);
      chunk.x = i * this.chunkWidth;
      this.container.addChild(chunk);
      this.chunks.set(i, chunk);
    }
  }
}
