import { describe, expect, it } from 'vitest';
import type { AskKind } from './asks';
import { doorAt, shopAt } from './street';
import { TUNING } from './tuning';
import { EMPTY_INPUT, type InputFrame, type SimEvent } from './types';
import { WalkSim } from './WalkSim';

const DT = 1 / 60;
const A = TUNING.asks;

/** A quiet street with one person on it who has something for you, and you beside them. */
function meet(kind: AskKind, from = 0) {
  const sim = new WalkSim({ seed: 42, shopWhims: false, finds: false, wish: null, asks: false });
  (sim as unknown as { pawAt: number }).pawAt = Infinity; // (nobody else's hand to shake)
  sim.cats.length = sim.dogs.length = sim.birds.length = 0;
  sim.weather.start = Infinity;
  sim.shiba.force('trot', 'active');
  sim.shiba.phaseDuration = 999;
  const ask = sim.spawnAsk(kind)!;
  sim.owner.x = sim.owner.prevX = ask.x - from;
  sim.shiba.x = sim.shiba.prevX = ask.x - from + 0.9;
  const seen: Extract<SimEvent, { type: 'ask' }>[] = [];
  const run = (seconds: number, input: Partial<InputFrame> = {}) => {
    for (let t = 0; t < seconds; t += DT) {
      sim.step(DT, { ...EMPTY_INPUT, ...input });
      for (const e of sim.drainEvents()) if (e.type === 'ask') seen.push(e);
    }
  };
  return { sim, ask, run, seen, how: () => seen.map((e) => e.how) };
}

describe('people with something for you', () => {
  it('are a few to a street, each kind once, well apart', () => {
    const kinds = new Set<AskKind>();
    for (let seed = 1; seed <= 20; seed++) {
      const { asks, people } = new WalkSim({ seed });
      expect(new Set(asks.map((a) => a.kind)).size).toBe(asks.length);
      asks.forEach((a, i) => {
        kinds.add(a.kind);
        expect(people.some((p) => p.chunk === a.chunk && p.x === a.x)).toBe(true);
        if (i) expect(a.x - asks[i - 1]!.x).toBeGreaterThanOrEqual(A.apart[0]);
      });
    }
    expect(kinds.size).toBe(3);
  });

  it('a photo: stand still, and it’s minutes for treats', () => {
    const { sim, run, how } = meet('photo');
    const [treats, left] = [sim.treats, sim.minutesLeft];
    run(TUNING.finds.standFor + A.photo.takes + 0.5);
    expect(how()).toEqual(['start', 'done']);
    expect(sim.treats).toBe(treats + A.photo.treats);
    expect(left - sim.minutesLeft).toBeGreaterThan(A.photo.minutes);
  });

  it('…walk on in the middle of it, and there’s neither', () => {
    const { sim, run, how } = meet('photo');
    const treats = sim.treats;
    run(TUNING.finds.standFor + 1);
    run(1.5, { move: 1 });
    expect(how()).toEqual(['start', 'left']);
    expect(sim.treats).toBe(treats);
    expect(sim.shiba.absorbed).toBe(false);
  });

  it('a swap: two treats and it’s off the list, but only if you say so', () => {
    const { sim, ask, run, how } = meet('swap');
    const treats = sim.treats;
    run(3);
    expect(how()).toEqual([]);
    expect(sim.treats).toBe(treats);
    const what = ask.what!;
    sim.step(DT, { ...EMPTY_INPUT, treatPressed: true });
    expect(sim.needs(what)).toBe(false);
    expect(sim.treats).toBe(treats - A.swap.treats);
  });

  it('…not enough treats, no swap: Miwa gets it, as ever', () => {
    const { sim, ask } = meet('swap');
    sim.treats = 1;
    sim.step(DT, { ...EMPTY_INPUT, treatPressed: true });
    expect(ask.done).toBe(false);
    expect(sim.treats).toBe(0);
  });

  it('the gossip stops you, even walking on; hear her out and she knows a shop', () => {
    const { sim, run, how } = meet('gossip', 1.6);
    const left = sim.minutesLeft;
    run(2.4, { move: 1 });
    expect(how()).toEqual(['start']);
    run(A.gossip.takes);
    expect(how()).toEqual(['start', 'done']);
    expect(left - sim.minutesLeft).toBeGreaterThan(A.gossip.minutes);
    const { tip } = sim;
    expect(sim.needs(tip!.kind)).toBe(true);
    expect(shopAt(42, tip!.chunk).kind).toBe(tip!.kind);
    expect(doorAt(42, tip!.chunk).x).toBe(tip!.x);
  });

  it('…a scream sends her off, there or before you get there', () => {
    for (const from of [0, 3]) {
      const { sim, run, how } = meet('gossip', from);
      run(0.2);
      sim.step(DT, { ...EMPTY_INPUT, screamPressed: true });
      run(0.3);
      expect(how().at(-1)).toBe('shooed');
      expect(sim.asking).toBeNull();
    }
  });

  it('…and walking off always works, for some strength', () => {
    const { sim, run, how } = meet('gossip');
    run(0.4);
    const { strength } = sim.owner;
    run(1.6, { move: 1 });
    expect(how()).toEqual(['start', 'left']);
    expect(strength - sim.owner.strength).toBeGreaterThan(A.gossip.strength * 0.6);
    run(2, { move: 1 });
    expect(sim.asking).toBeNull(); // (she doesn't grab you again)
  });
});
