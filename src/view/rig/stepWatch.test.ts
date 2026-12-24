import { describe, expect, it } from 'vitest';
import { StepWatch } from './stepWatch';

describe('StepWatch', () => {
  it('one print a step: as the sole comes down flat, not at the heel nor off the toe', () => {
    const w = new StepWatch();
    // Standing, up off the toe, through the air, heel first, flat, and on.
    const step: [number, number][] = [
      [0, 0],
      [0, 0.4],
      [8, 0.7],
      [15, 0],
      [4, -0.3],
      [0, -0.3],
      [0, 0],
      [0, 0],
      [0, 0.3],
    ];
    const at = () => step.flatMap(([l, p], i) => (w.landed(l, p) ? [i] : []));
    expect(at()).toEqual([6]);
    expect(at()).toEqual([6]);
  });
});
