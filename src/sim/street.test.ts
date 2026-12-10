import { describe, expect, it } from 'vitest';
import {
  awningAt,
  doorAt,
  facadeLayout,
  FACADE_CHUNK_M,
  nearestDoor,
  nearestShelter,
  underAwning,
} from './street';
import { TUNING } from './tuning';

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

describe('shop doors', () => {
  it('the enter range is generous; between two close doors you get the nearer one', () => {
    const range = TUNING.shops.enterRange;
    expect(range).toBeGreaterThanOrEqual(1.5);
    for (let seed = 1; seed <= 30; seed++) {
      for (let i = 0; i < 40; i++) {
        const a = doorAt(seed, i).x;
        const b = doorAt(seed, i + 1).x;
        // Either side of the midpoint, the door on that side (when it's in range).
        const mid = (a + b) / 2;
        for (const [x, want] of [
          [mid - 0.05, i],
          [mid + 0.05, i + 1],
        ] as const) {
          const near = nearestDoor(seed, x, range);
          if (Math.abs((want === i ? a : b) - x) <= range) expect(near?.chunk).toBe(want);
        }
      }
    }
  });
});
