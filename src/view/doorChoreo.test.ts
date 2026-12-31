import { describe, expect, it } from 'vitest';
import { TUNING } from '@/sim/tuning';
import type { ShopVisit } from '@/sim/WalkSim';
import { IN_BEATS, OUT_BEATS } from '@/sim/doorBeats';
import { doorBeat, insideClock, INSIDE_BEATS } from './doorChoreo';

const S = TUNING.shops;
const DT = 1 / 120;
const PACES = Object.keys(S.insideTime) as (keyof typeof S.insideTime)[];
const VISIT: ShopVisit = {
  phase: 'in',
  t: 0,
  doorX: 0,
  chunk: 0,
  kind: 'cafe',
  side: -1,
  onward: 1,
};

/** Every frame of a whole visit (in → inside → out), in order. */
function frames(
  pace: keyof typeof S.insideTime = 'looking',
  extra: Partial<ShopVisit> = {},
): NonNullable<ReturnType<typeof doorBeat>>[] {
  const out = [];
  for (const [phase, len] of [
    ['in', S.inTime],
    ['inside', S.insideTime[pace]],
    ['out', S.outTime],
  ] as const) {
    for (let t = 0; t <= len; t += DT) {
      const v: ShopVisit = {
        phase,
        t,
        doorX: 0,
        chunk: 0,
        kind: 'cafe',
        side: -1,
        onward: 1,
        pace,
        ...extra,
      };
      out.push(doorBeat(v)!);
    }
  }
  return out;
}

describe('door choreography', () => {
  it('fits inside the sim timings', () => {
    expect(IN_BEATS.miwaIn[1]).toBeLessThanOrEqual(S.inTime);
    expect(IN_BEATS.miwaTurn).toBeGreaterThanOrEqual(S.followAt);
    for (const pace of PACES) {
      const end = insideClock({ ...VISIT, phase: 'inside', t: S.insideTime[pace], pace });
      expect(INSIDE_BEATS.miwaFaceOut).toBeLessThanOrEqual(end);
    }
    expect(OUT_BEATS.close[1]).toBeLessThanOrEqual(S.outTime);
  });

  it('nobody pops: depths and the door move continuously across all phases', () => {
    const f = PACES.flatMap((p) => frames(p));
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
      doorBeat({ phase, t, doorX: 0, chunk: 0, kind: 'cafe', side: -1, onward: 1 })!;
    expect(at('inside', S.insideTime.looking).ownerShift).toBe(0);
    expect(at('inside', S.insideTime.looking).shibaShift).toBe(0);
    expect(at('inside', S.insideTime.looking).ownerView).toBe('front');
    // The door stays shut while they're at the window.
    expect(at('inside', 1.8).door).toBe(0);
    // Walking sideways she's in profile, facing where she's going.
    expect(at('inside', 1.0).ownerFacing).toBe(1);
    expect(at('inside', 2.8).ownerFacing).toBe(-1);
  });
});

describe('browsing inside', () => {
  it('never turns Miwa so far away at the shelves that her nose is out of sight', () => {
    for (const pace of PACES)
      for (const fed of [false, true])
        for (let t = 0; t < TUNING.shops.insideTime[pace]; t += 1 / 60) {
          const v: ShopVisit = {
            phase: 'inside',
            t,
            doorX: 0,
            chunk: 3,
            kind: 'cafe',
            side: -1,
            onward: 1,
            pace,
            fed,
            buying: pace === 'buying',
          };
          const b = doorBeat(v)!;
          if (b.shibaShift < 0.99) continue; // (on her way over, or back to the door)
          const yaw = (b.shibaYaw ?? 0) + (b.shibaScript?.look ?? 0);
          expect(Math.sin(yaw)).toBeGreaterThan(-0.66); // (−1 = facing straight away from us)
        }
  });

  /** The inside phase, frame by frame, for a visit of this sort. */
  const inside = (extra: Partial<ShopVisit>, chunk = 3) => {
    const out = [];
    // (`t` in the results is the story's time, as in INSIDE_BEATS, whatever the pace.)
    const pace = extra.gag
      ? 'gag'
      : extra.soldOut || extra.fed
        ? 'moment'
        : extra.buying
          ? 'buying'
          : 'looking';
    for (let t = 0; t <= S.insideTime[pace]; t += DT) {
      const v: ShopVisit = {
        pace,
        phase: 'inside',
        t,
        doorX: 0,
        chunk,
        kind: 'bakery',
        side: -1,
        onward: 1,
        ...extra,
      };
      out.push({ t: insideClock(v), b: doorBeat(v)! });
    }
    return out;
  };
  const handOut = (b: ReturnType<typeof doorBeat>) =>
    b!.hand ? b!.hand.shelf + b!.hand.inspect + b!.hand.basket : 0;

  it('her head and hand move smoothly (no snaps), whatever the visit', () => {
    for (const extra of [
      { buying: true },
      { soldOut: true },
      {},
      { fed: true },
      { gag: 'nap' as const },
    ]) {
      const f = inside(extra);
      for (let i = 1; i < f.length; i++) {
        const a = f[i - 1]!.b;
        const b = f[i]!.b;
        for (const k of ['ownerNod', 'ownerScan', 'ownerShrug', 'ownerTurn', 'lookMiwa'] as const) {
          // (ownerTurn steps when she swaps profile ↔ facing; the view turns it gradually.)
          const lim = k === 'ownerTurn' ? 0.4 : 0.06;
          expect(Math.abs((b[k] ?? 0) - (a[k] ?? 0)), `${k} at ${f[i]!.t.toFixed(3)}`).toBeLessThan(
            lim,
          );
        }
        expect(Math.abs(handOut(b) - handOut(a))).toBeLessThan(0.06); // (a reach takes ~0.25 s)
        expect(handOut(b)).toBeLessThanOrEqual(1 + 1e-9);
      }
    }
  });

  it('the thing is only ever in her hand while the hand is out', () => {
    const f = inside({ buying: true });
    expect(f.some(({ b }) => b.holding)).toBe(true);
    for (const { b } of f) if (b.holding) expect(handOut(b)).toBeGreaterThan(0.5);
    // Sold out: a shrug.
    const out = inside({ soldOut: true });
    expect(Math.max(...out.map(({ b }) => b.ownerShrug ?? 0))).toBeGreaterThan(0.9);
  });

  it('not buying, her hand stays down: no reaching as if she took something', () => {
    for (const extra of [{ soldOut: true }, {}, { fed: true }]) {
      for (const { b } of inside(extra)) {
        expect(handOut(b)).toBe(0);
        expect(b.reach).toBe(0);
        expect(b.holding ?? false).toBe(false);
      }
    }
    // …but she does look: along the shelves one way and the other.
    const scans = inside({}).map(({ b }) => b.ownerScan ?? 0);
    expect(Math.max(...scans)).toBeGreaterThan(0.15);
    expect(Math.min(...scans)).toBeLessThan(-0.15);
  });

  it('buying, it goes into the basket as the basket gets it (not before)', () => {
    const f = inside({ buying: true });
    const lastHeld = Math.max(...f.filter(({ b }) => b.holding).map(({ t }) => t));
    // (The scene drops it in at drop[0] + 0.25: the hand is over the basket then.)
    expect(Math.abs(lastHeld - (INSIDE_BEATS.drop[0] + 0.25))).toBeLessThan(0.05);
    const atDrop = f.find(({ t }) => t >= INSIDE_BEATS.drop[0] + 0.25)!.b;
    expect(atDrop.hand!.basket).toBeGreaterThan(0.9);
  });

  it('Miwa sniffs her way in, sits and watches, and is up before they turn to go', () => {
    const f = inside({ buying: true });
    const at = (t: number) => f.find((x) => x.t >= t)!.b.shibaScript!;
    expect(at(0.3).snuffle).toBe(true);
    expect(at(3.2).snuffle).toBe(true);
    expect(at(4.0).sit).toBe(1);
    expect(at(4.0).look).toBeGreaterThan(0); // (toward her, at the window end)
    expect(at(INSIDE_BEATS.miwaTurnBack).sit).toBe(0);
  });
});
