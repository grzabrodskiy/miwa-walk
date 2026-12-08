import { describe, expect, it } from 'vitest';
import { TUNING } from '@/sim/tuning';
import type { ShopVisit } from '@/sim/WalkSim';
import { doorBeat, IN_BEATS, INSIDE_BEATS, OUT_BEATS } from './doorChoreo';

const S = TUNING.shops;
const DT = 1 / 120;

/** Every frame of a whole visit (in → inside → out), in order. */
function frames(): NonNullable<ReturnType<typeof doorBeat>>[] {
  const out = [];
  for (const [phase, len] of [
    ['in', S.inTime],
    ['inside', S.insideTime],
    ['out', S.outTime],
  ] as const) {
    for (let t = 0; t <= len; t += DT) {
      const v: ShopVisit = { phase, t, doorX: 0, chunk: 0, kind: 'cafe', side: -1 };
      out.push(doorBeat(v)!);
    }
  }
  return out;
}

describe('door choreography', () => {
  it('fits inside the sim timings', () => {
    expect(IN_BEATS.miwaIn[1]).toBeLessThanOrEqual(S.inTime);
    expect(IN_BEATS.miwaTurn).toBeGreaterThanOrEqual(S.followAt);
    expect(INSIDE_BEATS.miwaFaceOut).toBeLessThanOrEqual(S.insideTime);
    expect(OUT_BEATS.close[1]).toBeLessThanOrEqual(S.outTime);
  });

  it('nobody pops: depths and the door move continuously across all phases', () => {
    const f = frames();
    for (let i = 1; i < f.length; i++) {
      for (const k of [
        'ownerDepth',
        'shibaDepth',
        'door',
        'reach',
        'ownerShift',
        'shibaShift',
        'lit',
      ] as const) {
        expect(Math.abs(f[i]![k] - f[i - 1]![k])).toBeLessThan(0.05);
      }
    }
  });

  it('starts and ends on the sidewalk in profile with the door shut', () => {
    const f = frames();
    const first = f[0]!;
    const last = f[f.length - 1]!;
    expect(first.ownerDepth).toBe(0);
    expect(first.door).toBe(0);
    expect(last.ownerDepth).toBeCloseTo(0, 5);
    expect(last.shibaDepth).toBe(0);
    expect(last.ownerView).toBeNull();
    expect(last.shibaYaw).toBeNull();
    expect(last.door).toBeCloseTo(0, 5);
  });

  it('the door is open whenever someone is passing through it', () => {
    for (const b of frames()) {
      const passing = (d: number) => d > 0.45 && d < 0.95;
      if (passing(b.ownerDepth) || passing(b.shibaDepth)) expect(b.door).toBeGreaterThan(0.6);
    }
  });

  it('inside, they go over to the window and are back at the door before coming out', () => {
    const f = frames();
    expect(Math.max(...f.map((b) => b.ownerShift))).toBe(1);
    expect(Math.max(...f.map((b) => b.shibaShift))).toBe(1);
    const at = (phase: 'inside' | 'out', t: number) =>
      doorBeat({ phase, t, doorX: 0, chunk: 0, kind: 'cafe', side: -1 })!;
    expect(at('inside', S.insideTime).ownerShift).toBe(0);
    expect(at('inside', S.insideTime).shibaShift).toBe(0);
    expect(at('inside', S.insideTime).ownerView).toBe('front');
    // The door stays shut while they're at the window.
    expect(at('inside', 3.6).door).toBe(0);
    // Walking sideways she's in profile, facing where she's going.
    expect(at('inside', 2.0).ownerFacing).toBe(1);
    expect(at('inside', 5.4).ownerFacing).toBe(-1);
  });
});
