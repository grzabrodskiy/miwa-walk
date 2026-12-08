import { describe, expect, it } from 'vitest';
import { createTwoBoneSolution, solveTwoBone } from './ik';

describe('solveTwoBone', () => {
  const s = createTwoBoneSolution();

  it('reaches a reachable target and preserves bone lengths', () => {
    solveTwoBone(0, 0, 30, 140, 84, 84, 1, s);
    expect(s.reached).toBe(true);
    expect(s.endX).toBeCloseTo(30, 4);
    expect(s.endY).toBeCloseTo(140, 4);
    expect(Math.hypot(s.jointX, s.jointY)).toBeCloseTo(84, 4);
    expect(Math.hypot(s.endX - s.jointX, s.endY - s.jointY)).toBeCloseTo(84, 4);
  });

  it('bends the knee forward (+x) for a downward leg with bend = +1', () => {
    solveTwoBone(0, 0, 0, 140, 84, 84, 1, s);
    expect(s.jointX).toBeGreaterThan(0);
    solveTwoBone(0, 0, 0, 140, 84, 84, -1, s);
    expect(s.jointX).toBeLessThan(0);
  });

  it('fully extends toward an out-of-reach target', () => {
    solveTwoBone(0, 0, 0, 500, 84, 84, 1, s);
    expect(s.reached).toBe(false);
    expect(s.endX).toBeCloseTo(0, 2);
    expect(s.endY).toBeCloseTo(168, 2);
  });
});
