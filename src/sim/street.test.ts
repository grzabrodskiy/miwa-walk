import { describe, expect, it } from 'vitest';
import { awningAt, facadeLayout, FACADE_CHUNK_M, nearestShelter, underAwning } from './street';

describe('street layout', () => {
  it('is deterministic per seed and chunk', () => {
    expect(facadeLayout(5, 12)).toEqual(facadeLayout(5, 12));
  });

  it('awnings sit over the shop window, inside the chunk', () => {
    for (let i = 0; i < 60; i++) {
      const l = facadeLayout(9, i);
      expect(l.width).toBeLessThan(FACADE_CHUNK_M);
      if (!l.awning) continue;
      expect(l.awning.x0).toBeLessThan(l.windowX);
      expect(l.awning.x1).toBeGreaterThan(l.windowX + l.windowW);
      expect(l.awning.x1).toBeLessThan(l.width);
    }
  });

  it('most chunks have an awning, some do not', () => {
    const n = Array.from({ length: 100 }, (_, i) => awningAt(3, i)).filter(Boolean).length;
    expect(n).toBeGreaterThan(45);
    expect(n).toBeLessThan(85);
  });

  it('nearestShelter returns a spot under an awning', () => {
    for (let x = 0; x < 200; x += 7.3) {
      const s = nearestShelter(3, x, 8);
      if (s !== null) expect(underAwning(3, s, 0.3)).toBe(true);
    }
  });
});
