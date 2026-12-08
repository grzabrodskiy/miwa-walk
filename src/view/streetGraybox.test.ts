import { describe, expect, it } from 'vitest';
import { Rng } from '@/core/Rng';
import { doorAt, DOOR_W } from '@/sim/street';
import { shopFor, streetProp } from './streetGraybox';

describe('shop signs', () => {
  it('never repeats a name along a long street (both directions from home)', () => {
    const names = new Set<string>();
    for (let i = -100; i < 100; i++) names.add(shopFor(i).name);
    expect(names.size).toBe(200);
  });

  it('a pet shop comes along every so often', () => {
    const pets = Array.from({ length: 100 }, (_, i) => shopFor(i).kind).filter((k) => k === 'pet');
    expect(pets.length).toBeGreaterThanOrEqual(6);
  });

  it('neighbours never share a word or a shop type', () => {
    for (let i = -50; i < 50; i++) {
      const [a1, ...ta] = shopFor(i).name.split(' ');
      const [b1, ...tb] = shopFor(i + 1).name.split(' ');
      expect(a1).not.toBe(b1);
      expect(ta.join(' ')).not.toBe(tb.join(' '));
    }
  });
});

describe('street furniture', () => {
  it('never stands in front of a shop door', () => {
    for (const seed of [1, 42, 777]) {
      let props = 0;
      for (let i = -200; i < 200; i++) {
        const p = streetProp(seed, i, new Rng(seed * 1000 + i));
        if (!p) continue;
        props++;
        for (let j = Math.floor(p.x / 6) - 1; j <= Math.floor(p.x / 6) + 1; j++) {
          const d = doorAt(seed, j).x0;
          expect(p.x <= d - 0.5 || p.x >= d + DOOR_W + 0.5).toBe(true);
        }
      }
      expect(props).toBeGreaterThan(60); // still a well-furnished street
    }
  });
});
