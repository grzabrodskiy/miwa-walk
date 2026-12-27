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

  it('a photo: only if you say so, and it’s minutes for treats', () => {
    const { sim, run, how } = meet('photo');
    const [treats, left] = [sim.treats, sim.minutesLeft];
    run(3);
    expect(how()).toEqual([]);
    expect(sim.deed?.id).toBe('pose');
    run(DT, { enterPressed: true });
    run(A.photo.takes + 0.5);
    expect(how()).toEqual(['start', 'done']);
    expect(sim.treats).toBe(treats + A.photo.treats);
    expect(left - sim.minutesLeft).toBeGreaterThan(A.photo.minutes);
  });

  it('…walk on in the middle of it, and there’s neither', () => {
    const { sim, run, how } = meet('photo');
    const treats = sim.treats;
    run(DT, { enterPressed: true });
    run(1);
    run(1.5, { move: 1 });
    expect(how()).toEqual(['start', 'left']);
    expect(sim.treats).toBe(treats);
    expect(sim.shiba.absorbed).toBe(false);
  });

  /** In and out of the shop, however long that takes. */
  const errand = (from: number, move: -1 | 0 | 1 = 0) => {
    const m = meet('swap', from);
    const { treats } = m.sim;
    m.run(DT * 2, { move });
    expect(m.sim.deed?.id).toBe('help');
    m.sim.step(DT, { ...EMPTY_INPUT, enterPressed: true });
    expect(m.sim.visit).toBeNull(); // (a word with him, that's all)
    const to = doorAt(42, m.ask.chunk).x;
    for (let t = 0; t < 8 && Math.abs(to - m.sim.owner.x) > 0.3; t += DT)
      m.run(DT, { move: to > m.sim.owner.x ? 1 : -1 });
    m.run(1);
    expect(m.sim.deed?.id).toBe('buy');
    m.sim.step(DT, { ...EMPTY_INPUT, enterPressed: true });
    expect(m.sim.visit?.chunk).toBe(m.ask.chunk);
    const door = m.sim.visit!.doorX;
    let last = m.sim.owner.x;
    for (let t = 0; t < 30 && m.sim.visit; t += DT) {
      m.run(DT);
      expect(Math.abs(m.sim.owner.x - last)).toBeLessThan(0.05); // (on foot, all the way)
      expect(Math.abs(m.sim.shiba.x - m.sim.owner.x)).toBeLessThan(TUNING.leash.length + 0.2);
      if (m.sim.visit?.phase === 'in') expect(m.sim.owner.x).toBeCloseTo(door, 1);
      last = m.sim.owner.x;
    }
    return { ...m, treats };
  };

  it.each([-2.4, 0, 2.4])(
    'a swap: into his shop from beside him (%d m), back, and it’s yours',
    (d) => {
      const { sim, ask, run, how, treats } = errand(d);
      const what = ask.what!;
      expect(how()).toEqual(['agreed', 'bought']);
      expect(sim.needs(what)).toBe(true);
      expect(sim.owed).toBe(ask);
      const back = ask.x > sim.owner.x ? 1 : -1;
      for (let t = 0; t < 8 && sim.deed?.id !== 'give'; t += DT) run(DT, { move: back });
      run(1);
      expect(how()).toEqual(['agreed', 'bought']);
      run(DT, { enterPressed: true });
      for (let t = 0; t < 4 && !ask.done; t += DT) run(DT); // (up to him you walk)
      expect(how()).toEqual(['agreed', 'bought', 'done']);
      expect(sim.needs(what)).toBe(false);
      expect(sim.treats).toBe(treats); // (nothing to do with treats)
      expect(sim.owed).toBeNull();
    },
  );

  it('…only if you say so, and never for what’s sold right there', () => {
    const { sim, run, how } = meet('swap');
    (sim as unknown as { pawAt: number }).pawAt = 0;
    // (However long you stand there thinking, he's still what there is to read about.)
    for (let i = 0; i < 20; i++) {
      run(1);
      expect(sim.special?.ask).toBe(sim.asks[0]);
    }
    expect(how()).toEqual([]);
    expect(sim.visit).toBeNull();
    for (let seed = 1; seed <= 60; seed++)
      for (const a of new WalkSim({ seed }).asks)
        if (a.kind === 'swap') expect(a.what).not.toBe(shopAt(seed, a.chunk).kind);
  });

  it('…and a treat given beside him is Miwa’s, as ever', () => {
    const { sim, ask } = meet('swap');
    const { treats } = sim;
    sim.step(DT, { ...EMPTY_INPUT, treatPressed: true });
    expect(ask.done).toBe(false);
    expect(sim.treats).toBe(treats - 1);
  });

  it('the gossip stops you, even walking on; hear her out and she knows a shop', () => {
    const { sim, run, how } = meet('gossip', 1.6);
    const left = sim.minutesLeft;
    run(2.4, { move: 1 });
    expect(how()).toEqual(['start']);
    // (She's waiting to begin.)
    run(A.gossip.takes + 1);
    expect(how()).toEqual(['start']);
    expect(sim.deed?.id).toBe('listen');
    run(DT, { enterPressed: true });
    expect(sim.deed).toBeNull();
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
