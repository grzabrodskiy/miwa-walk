import { describe, expect, it } from 'vitest';
import { FixedStepLoop } from './FixedStepLoop';

describe('FixedStepLoop', () => {
  it('runs whole steps and returns the leftover as alpha', () => {
    const loop = new FixedStepLoop(0.01);
    let ticks = 0;
    const alpha = loop.advance(0.035, () => ticks++);
    expect(ticks).toBe(3);
    expect(alpha).toBeCloseTo(0.5, 5);
  });

  it('carries the remainder into the next frame', () => {
    const loop = new FixedStepLoop(0.01);
    let ticks = 0;
    loop.advance(0.006, () => ticks++);
    loop.advance(0.006, () => ticks++);
    expect(ticks).toBe(1);
  });

  it('caps steps per frame to avoid the spiral of death', () => {
    const loop = new FixedStepLoop(0.01, 5);
    let ticks = 0;
    loop.advance(10, () => ticks++);
    expect(ticks).toBe(5);
    ticks = 0;
    loop.advance(0, () => ticks++);
    expect(ticks).toBeLessThanOrEqual(1);
  });
});
