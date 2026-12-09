import { describe, expect, it } from 'vitest';
import { createFootPose, footAt, STANCE } from './gait';

describe('footAt', () => {
  const STRIDE = 234;
  const a = createFootPose();
  const b = createFootPose();
  const FOOT = { heel: 14, toe: 32, ankleHeight: 12 };

  it('keeps a flat planted foot fixed in world space while the body moves', () => {
    // Body moves 10 px forward -> phase advances 10 / stride; foot must move 10 px back relative to hip.
    footAt(0.25, STRIDE, 15, a, 0.42, FOOT);
    footAt(0.25 + 10 / STRIDE, STRIDE, 15, b, 0.42, FOOT);
    expect(a.planted && b.planted).toBe(true);
    expect(b.x - a.x).toBeCloseTo(-10, 6);
    expect(a.lift).toBeCloseTo(0, 6);
  });

  it('pins the toe to the ground during push-off (toe rocker)', () => {
    // At late stance the toe contact = ankle + toe offset rotated by pitch; its height stays 0
    // and it moves back exactly with the body.
    const toeY = (f: typeof a) =>
      -f.lift -
      FOOT.ankleHeight +
      Math.sin(f.pitch) * FOOT.toe +
      Math.cos(f.pitch) * FOOT.ankleHeight;
    const toeX = (f: typeof a) =>
      f.x + Math.cos(f.pitch) * FOOT.toe - Math.sin(f.pitch) * FOOT.ankleHeight;
    footAt(0.57, STRIDE, 15, a, 0.42, FOOT);
    footAt(0.57 + 5 / STRIDE, STRIDE, 15, b, 0.42, FOOT);
    expect(a.pitch).toBeGreaterThan(0.1);
    expect(toeY(a)).toBeCloseTo(0, 4);
    expect(toeX(b) - toeX(a)).toBeCloseTo(-5, 4);
  });

  it('lifts the foot only during swing, highest early', () => {
    footAt(STANCE + (1 - STANCE) * 0.3, STRIDE, 15, a, 0.42, FOOT);
    footAt(STANCE + (1 - STANCE) * 0.8, STRIDE, 15, b, 0.42, FOOT);
    expect(a.planted).toBe(false);
    expect(a.lift).toBeGreaterThan(b.lift);
  });

  it('keeps the sole off the ground through mid-swing (no toe scuffing)', () => {
    const p = createFootPose();
    for (let i = 0; i <= 100; i++) {
      const q = 0.2 + 0.6 * (i / 100);
      footAt(STANCE + (1 - STANCE) * q, STRIDE, 15, p, 0.42, FOOT);
      const c = Math.cos(p.pitch);
      const sn = Math.sin(p.pitch);
      const drop = Math.max(
        FOOT.ankleHeight * c + FOOT.toe * sn,
        FOOT.ankleHeight * c - FOOT.heel * sn,
      );
      expect(FOOT.ankleHeight + p.lift - drop).toBeGreaterThan(3.9);
    }
  });

  it('is continuous across the whole cycle (no pops)', () => {
    let prev = footAt(0, STRIDE, 15, createFootPose(), 0.42, FOOT);
    for (let i = 1; i <= 4000; i++) {
      const cur = footAt(i / 4000, STRIDE, 15, createFootPose(), 0.42, FOOT);
      expect(Math.abs(cur.x - prev.x)).toBeLessThan(1);
      expect(Math.abs(cur.lift - prev.lift)).toBeLessThan(0.5);
      expect(Math.abs(cur.pitch - prev.pitch)).toBeLessThan(0.01);
      prev = cur;
    }
  });
});
