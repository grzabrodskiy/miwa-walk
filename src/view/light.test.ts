import { describe, expect, it } from 'vitest';
import { daylightFor, lightAt, tinted } from './light';

describe('street light', () => {
  it('a good share of walks are in the evening, and a seed always gets the same light', () => {
    const n = 1000;
    let evenings = 0;
    for (let s = 1; s <= n; s++) if (daylightFor(s) === 'evening') evenings++;
    expect(evenings / n).toBeGreaterThan(0.38);
    expect(evenings / n).toBeLessThan(0.52);
    expect(daylightFor(42)).toBe(daylightFor(42));
  });

  it('by day the street keeps its own colours', () => {
    const l = lightAt('day', 0.7);
    for (const k of ['facade', 'ground', 'actors', 'far', 'mid'] as const)
      expect(l[k]).toBe(0xffffff);
    expect(l.lamps).toBe(0);
  });

  it('in the evening it only gets later: the lamps come on and nothing jumps', () => {
    let prev = lightAt('evening', 0);
    expect(prev.lamps).toBe(0);
    for (let c = 0.002; c <= 1; c += 0.002) {
      const l = lightAt('evening', c);
      expect(l.lamps).toBeGreaterThanOrEqual(prev.lamps);
      expect(l.spill).toBeGreaterThanOrEqual(prev.spill);
      expect(l.glass).toBeLessThanOrEqual(prev.glass);
      expect(l.lamps - prev.lamps).toBeLessThan(0.05);
      for (const s of [16, 8, 0])
        expect(Math.abs(((l.facade >> s) & 255) - ((prev.facade >> s) & 255))).toBeLessThan(3);
      prev = l;
    }
    expect(lightAt('evening', 1).lamps).toBe(1);
  });

  it('rain brings out the shop lights, by day too', () => {
    expect(lightAt('day', 0, 1).glass).toBeLessThan(lightAt('day', 0, 0).glass);
    expect(lightAt('day', 0, 1).spill).toBeGreaterThan(0.3);
  });

  it('snow keeps its white in the evening gold, and nothing jumps as it gets dark', () => {
    const blue = (c: number) => lightAt('evening', c, 0, true).ground & 255;
    expect(blue(0)).toBeGreaterThan((lightAt('evening', 0).ground & 255) + 15);
    for (let c = 0.002; c <= 1; c += 0.002)
      expect(Math.abs(blue(c) - blue(c - 0.002))).toBeLessThan(3);
    expect(lightAt('day', 0, 0, true).ground).toBe(0xffffff);
  });

  it('tints like the renderer does', () => {
    expect(tinted(0x804020, 0xffffff)).toBe(0x804020);
    expect(tinted(0xffffff, 0x123456)).toBe(0x123456);
  });
});
