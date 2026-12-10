import { describe, expect, it } from 'vitest';
import { Spring } from './Spring';

describe('Spring.pop', () => {
  it('a bubble that closes stays shut (no sliver bouncing back)', () => {
    const bouncy = () => {
      const s = new Spring(0, 260, 16);
      s.impulse(8);
      for (let i = 0; i < 84; i++) s.update(1, 1 / 60);
      return s;
    };
    // (The plain update swings past 0 and back up: the bug.)
    const plain = bouncy();
    const popped = bouncy();
    let plainBack = 0;
    let poppedBack = 0;
    let plainShut = false;
    let poppedShut = false;
    for (let i = 0; i < 90; i++) {
      const a = plain.update(0, 1 / 60);
      const b = popped.pop(0, 1 / 60);
      if (a <= 0) plainShut = true;
      else if (plainShut) plainBack = Math.max(plainBack, a);
      if (b <= 0) poppedShut = true;
      else if (poppedShut) poppedBack = Math.max(poppedBack, b);
    }
    expect(plainBack).toBeGreaterThan(0.01);
    expect(poppedShut).toBe(true);
    expect(poppedBack).toBe(0);
  });

  it('still pops in with its overshoot', () => {
    const s = new Spring(0, 260, 16);
    s.impulse(8);
    let peak = 0;
    for (let i = 0; i < 60; i++) peak = Math.max(peak, s.pop(1, 1 / 60));
    expect(peak).toBeGreaterThan(1);
  });
});
