import { describe, expect, it } from 'vitest';
import { planSightings, SIGHTINGS } from './plan';

const HOUSES = 33;
const seeds = Array.from({ length: 200 }, (_, i) => i * 37 + 1);

describe('strange sightings', () => {
  it('are few, spread out, and never the same one twice', () => {
    for (const seed of seeds) {
      const plan = planSightings(seed, HOUSES, { evening: true, snowy: false });
      expect(new Set(plan.map((s) => s.id)).size).toBe(plan.length);
      // (As far as anybody gets on a walk.)
      expect(plan.filter((s) => s.chunk < 16).length).toBeLessThanOrEqual(4);
      expect(plan.filter((s) => s.chunk < 16).length).toBeGreaterThanOrEqual(3);
      plan.forEach((s, i) => {
        if (i) expect(s.chunk - plan[i - 1]!.chunk).toBeGreaterThanOrEqual(4);
      });
    }
  });

  it('are the same every time you walk that street, and all turn up somewhere', () => {
    const seen = new Set<string>();
    for (const seed of seeds)
      for (const snowy of [true, false]) {
        const plan = planSightings(seed, HOUSES, { evening: true, snowy });
        expect(planSightings(seed, HOUSES, { evening: true, snowy })).toEqual(plan);
        for (const s of plan.slice(0, 2)) seen.add(s.id);
      }
    expect(seen.size).toBe(SIGHTINGS.length);
  });

  it('keep to their season: footprints want snow, wings want dusk', () => {
    for (const seed of seeds) {
      const day = planSightings(seed, HOUSES, { evening: false, snowy: false }).map((s) => s.id);
      expect(day).not.toContain('wings');
      expect(day).not.toContain('prints');
    }
  });
});
