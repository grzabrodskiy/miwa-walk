import { describe, expect, it } from 'vitest';
import { Rng } from '@/core/Rng';
import { doorAt, DOOR_W, facadeLayout } from '@/sim/street';
import { shopFor, streetProp } from './streetGraybox';

describe('shop signs', () => {
  it('never repeats a name along a long street (both directions from home)', () => {
    for (const seed of [1, 7, 42, 1234]) {
      const names = new Set<string>();
      for (let i = -100; i < 100; i++) names.add(shopFor(seed, i).name);
      expect(names.size).toBe(200);
    }
  });

  it('every game has its own street: the shops are in a different order', () => {
    const street = (seed: number) =>
      Array.from({ length: 20 }, (_, i) => shopFor(seed, i).kind).join();
    expect(street(1)).not.toBe(street(2));
    expect(street(1)).toBe(street(1)); // (and the same game is the same street)
  });

  it('a pet shop comes along every so often', () => {
    for (const seed of [1, 7, 42]) {
      const pets = Array.from({ length: 100 }, (_, i) => shopFor(seed, i).kind);
      expect(pets.filter((k) => k === 'pet').length).toBeGreaterThanOrEqual(10);
    }
  });

  it('neighbours never share a word or a shop type', () => {
    for (let seed = 1; seed <= 40; seed++) {
      for (let i = -50; i < 50; i++) {
        const [a1, ...ta] = shopFor(seed, i).name.split(' ');
        const [b1, ...tb] = shopFor(seed, i + 1).name.split(' ');
        expect(a1, `seed ${seed} at ${i}`).not.toBe(b1);
        expect(ta.join(' '), `seed ${seed} at ${i}`).not.toBe(tb.join(' '));
      }
    }
  });
});

describe('street furniture', () => {
  it('never stands in front of a shop door or window', () => {
    for (const seed of [1, 42, 777]) {
      let props = 0;
      for (let i = -200; i < 200; i++) {
        const p = streetProp(seed, i, new Rng(seed * 1000 + i));
        if (!p) continue;
        props++;
        for (let j = Math.floor(p.x / 6) - 1; j <= Math.floor(p.x / 6) + 1; j++) {
          const d = doorAt(seed, j).x0;
          expect(p.x <= d - 0.5 || p.x >= d + DOOR_W + 0.5).toBe(true);
          // (Lamp head 0.13 m either side, the frame 0.045 m: clear of the glass.)
          const l = facadeLayout(seed, j);
          const w0 = j * 6 + l.windowX;
          expect(p.x <= w0 - 0.18 || p.x >= w0 + l.windowW + 0.18).toBe(true);
        }
      }
      expect(props).toBeGreaterThan(60); // still a well-furnished street
    }
  });

  it('never two in one gap between buildings', () => {
    for (const seed of [1, 42, 777]) {
      let last = -Infinity;
      for (let i = -200; i < 200; i++) {
        const p = streetProp(seed, i);
        if (!p) continue;
        expect(p.x - last).toBeGreaterThanOrEqual(2);
        last = p.x;
      }
    }
  });
});
