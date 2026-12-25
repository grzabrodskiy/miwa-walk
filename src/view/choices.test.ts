import { describe, expect, it } from 'vitest';
import type { BehaviorId } from '@/sim/types';
import { EMPTY_INPUT } from '@/sim/types';
import { WalkSim } from '@/sim/WalkSim';
import { choicesFor } from './choices';

const start = () => {
  const sim = new WalkSim({ seed: 31, shopWhims: false, people: false, finds: false, wish: null });
  sim.cats.length = sim.dogs.length = sim.birds.length = 0;
  sim.weather.start = Infinity;
  sim.shiba.force('trot', 'active');
  sim.shiba.phaseDuration = 999;
  return sim;
};
const during = (sim: WalkSim, id: BehaviorId) => {
  sim.shiba.force(id, 'active');
  return choicesFor(sim)!;
};

describe('what you can do about her', () => {
  it('is only up while there’s something to decide', () => {
    const sim = start();
    expect(choicesFor(sim)).toBeNull();
    expect(during(sim, 'sniff')).toHaveLength(3);
  });

  it('gives every choice something gained and something paid', () => {
    const all: BehaviorId[] = [
      ...(['sniff', 'scent', 'greet', 'paw', 'zoomies', 'snowDive', 'pullAhead'] as const),
      ...(['pullBack', 'plant', 'flop', 'chase', 'takeCover', 'shopPull'] as const),
    ];
    for (const id of all)
      for (const c of during(start(), id)) {
        expect(c.gain, id).not.toBe('');
        expect(c.cost, id).not.toBe('');
      }
    expect(during(start(), 'scent')[0]!.gain).toBe('happier');
    expect(during(start(), 'plant')[0]!.gain).not.toContain('happier');
  });

  it('tells the truth about a call: a fresh one is worth more than the third in a row', () => {
    const sim = start();
    sim.shiba.force('sniff', 'tell');
    expect(choicesFor(sim)![1]!.gain).toBe('likely works');
    sim.shiba.heeds(-0.8);
    expect(choicesFor(sim)![1]).toMatchObject({ gain: 'rarely works', cost: 'annoys her' });
  });

  it('counts the treats, down to the last', () => {
    const sim = start();
    expect(during(sim, 'plant')[2]!.cost).toBe(`1 of your ${sim.treats}`);
    sim.treats = 1;
    expect(during(sim, 'plant')[2]!.cost).toBe('your last');
    sim.treats = 0;
    expect(during(sim, 'plant')[2]!.off).toBe(true);
  });

  it('the minutes it says are about the minutes it takes', () => {
    const sim = start();
    sim.shiba.force('plant', 'active');
    const said = parseInt(choicesFor(sim)![0]!.cost);
    const before = sim.minutesLeft;
    for (let i = 0; i < 60 * 30 && sim.shiba.behavior === 'plant'; i++)
      sim.step(1 / 60, { ...EMPTY_INPUT });
    expect(sim.shiba.behavior).not.toBe('plant');
    expect(Math.abs(before - sim.minutesLeft - said)).toBeLessThan(0.75);
  });
});
