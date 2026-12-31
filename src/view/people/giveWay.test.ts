import { describe, expect, it } from 'vitest';
import { approach } from '@/core/math';
import { TUNING } from '@/sim/tuning';
import type { ShopVisit } from '@/sim/WalkSim';
import { doorBeat } from '../doorChoreo';
import { doorTraffic, holdFor, PACE_ACCEL, paceBy } from '@/sim/giveWay';

const DT = 1 / 30;
/** On the passers-by's own line, or near enough to touch (depth from the walking line). */
const onTheirLine = (depth: number) => depth > 0.1 && depth < 0.38;

/** One visit with somebody coming the other way; how close it got (m), and their speeds. */
function meet(x0: number, pace: number, ownerFrom: number, dir: -1 | 1, wait = 0) {
  const S = TUNING.shops;
  const v: ShopVisit = {
    phase: 'approach',
    t: 0,
    doorX: 0,
    chunk: 0,
    kind: 'cafe',
    side: -dir as -1 | 1,
    onward: -dir as -1 | 1,
    pace: 'looking',
  };
  let owner = ownerFrom;
  let x = x0;
  let speed = pace;
  let hold = 0;
  let closest = Infinity;
  let stood = 0;
  const speeds: number[] = [];
  for (let t = 0; t < 25; t += DT) {
    v.t += DT;
    if (v.phase === 'approach') {
      owner = approach(owner, 0, S.approachSpeed * DT);
      if (owner === 0) {
        v.phase = 'in';
        v.t = 0;
        hold = holdFor(v, x, dir, pace);
      }
    } else if (v.phase === 'in' && v.t >= S.inTime) [v.phase, v.t] = ['inside', 0];
    else if (v.phase === 'inside' && v.t >= S.insideTime.looking) [v.phase, v.t] = ['out', 0];
    else if (v.phase === 'out' && v.t >= S.outTime) break;
    if (t >= wait) {
      speed = approach(speed, paceBy(x, dir, pace, doorTraffic(v, owner, hold)), PACE_ACCEL * DT);
      x += dir * speed * DT;
      speeds.push(speed);
      if (speed === 0) stood += DT;
    }
    if (x * dir > 2) break; // (well past)
    const b = doorBeat(v, hold);
    if (b && (onTheirLine(b.ownerDepth) || onTheirLine(b.shibaDepth)))
      closest = Math.min(closest, Math.abs(x));
  }
  return { closest, speeds, stood, x };
}

describe('passers-by at a door', () => {
  // (Thousands of meetings in all: a test for each direction and pace.)
  const ways = ([-1, 1] as const).flatMap((dir) =>
    [0.75, 1.1, 1.45].map((pace) => ({ dir, pace })),
  );
  it.each(ways)('never walk through anybody at the door: $dir at $pace m/s', ({ dir, pace }) => {
    const tight: string[] = [];
    for (const from of [0, 0.5, 1.6])
      for (let d = -0.6; d < 9; d += 0.1) {
        const { closest } = meet(-dir * d, pace, from * dir, dir);
        if (closest < 0.42) tight.push(`${from} ${d.toFixed(1)}: ${closest}`);
      }
    expect(tight).toEqual([]);
  });

  it('change pace like people, and always go on their way', () => {
    for (let d = 0; d < 9; d += 0.3) {
      const { speeds, x, stood } = meet(d, 1.1, 0.5, -1);
      expect(Math.max(...speeds)).toBeLessThanOrEqual(1.1 * 1.7);
      expect(Math.min(...speeds)).toBeGreaterThanOrEqual(0);
      expect(stood).toBeLessThan(3.2);
      expect(x).toBeLessThan(-2); // (well past the door)
    }
  });

  it('take no notice when the way is clear', () => {
    expect(paceBy(5, -1, 1.1, null)).toBe(1.1);
    expect(meet(9, 1.1, 0, -1).stood).toBe(0);
  });
});
