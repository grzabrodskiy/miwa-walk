import { describe, expect, it } from 'vitest';
import { GAIT_KEYS, legFK, legSpan, sampleGait, supportWeight } from './humanGait';

describe('human gait data', () => {
  const g = { thigh: 0, knee: 0, ankle: 0 };

  it('passes exactly through the published key values', () => {
    for (const [pct, thigh, knee, ankle] of GAIT_KEYS) {
      sampleGait(pct / 100, g);
      expect(g.thigh).toBeCloseTo(thigh, 6);
      expect(g.knee).toBeCloseTo(knee, 6);
      expect(g.ankle).toBeCloseTo(ankle, 6);
    }
  });

  it('is smooth and periodic (no pops at the cycle seam)', () => {
    const prev = { thigh: 0, knee: 0, ankle: 0 };
    sampleGait(-0.001, prev);
    for (let i = 0; i <= 2000; i++) {
      sampleGait(i / 2000, g);
      expect(Math.abs(g.thigh - prev.thigh)).toBeLessThan(0.5);
      expect(Math.abs(g.knee - prev.knee)).toBeLessThan(0.5);
      expect(Math.abs(g.ankle - prev.ankle)).toBeLessThan(0.5);
      Object.assign(prev, g);
    }
  });

  it('has the documented peaks: knee ~60° early swing, hip extension before toe-off', () => {
    let maxKnee = 0;
    let maxKneeAt = 0;
    let minThighAt = 0;
    let minThigh = Infinity;
    for (let i = 0; i < 1000; i++) {
      sampleGait(i / 1000, g);
      if (g.knee > maxKnee) [maxKnee, maxKneeAt] = [g.knee, i / 1000];
      if (g.thigh < minThigh) [minThigh, minThighAt] = [g.thigh, i / 1000];
    }
    expect(maxKnee).toBeGreaterThan(58);
    expect(maxKneeAt).toBeGreaterThan(0.68);
    expect(maxKneeAt).toBeLessThan(0.78);
    expect(minThighAt).toBeGreaterThan(0.45);
    expect(minThighAt).toBeLessThan(0.6);
  });

  it('computes forward kinematics and leg span', () => {
    const fk = legFK({ thigh: 0, knee: 0, ankle: 0 }, 90, 90, { x: 0, y: 0, pitch: 0 });
    expect(fk.x).toBeCloseTo(0, 6);
    expect(fk.y).toBeCloseTo(180, 6);
    expect(legSpan(0, 90, 90)).toBeCloseTo(180, 6);
    expect(legSpan(60, 90, 90)).toBeCloseTo(180 * Math.cos(Math.PI / 6), 6);
  });

  it('shares body weight between legs through double support', () => {
    for (let i = 0; i < 100; i++) {
      const p = i / 100;
      expect(supportWeight(p) + supportWeight(p + 0.5)).toBeGreaterThan(0.2);
    }
    expect(supportWeight(0.7)).toBe(0);
  });
});
