import { describe, expect, it } from 'vitest';
import { learn, meetAgain, NO_PAST, type Past, regularsOn } from './past';
import { doorAt, FACADE_CHUNK_M, shopAt } from './street';
import { TUNING } from './tuning';
import { EMPTY_INPUT, type InputFrame, type SimEvent } from './types';
import { WalkSim } from './WalkSim';

const DT = 1 / TUNING.sim.hz;
const P = TUNING.past;

function run(sim: WalkSim, s: number, input: Partial<InputFrame> = {}, until?: SimEvent['type']) {
  const seen: SimEvent[] = [];
  for (let t = 0; t < s; t += DT) {
    sim.step(DT, { ...EMPTY_INPUT, ...input });
    const now = sim.drainEvents();
    seen.push(...now);
    if (until && now.some((e) => e.type === until)) break;
  }
  return seen;
}
const find = <T extends SimEvent['type']>(es: SimEvent[], type: T) =>
  es.find((e): e is Extract<SimEvent, { type: T }> => e.type === type);

function putAt(sim: WalkSim, x: number) {
  sim.owner.x = sim.owner.prevX = x;
  sim.shiba.x = sim.shiba.prevX = x + 0.5;
  sim.shiba.force('trot');
}
function visit(sim: WalkSim, chunk: number, until: SimEvent['type'] = 'shopExit') {
  putAt(sim, doorAt(sim.seed, chunk).x);
  return [...run(sim, DT, { enterPressed: true }), ...run(sim, 20, {}, until)];
}
/** A quiet street that remembers this. */
function street(past: Past) {
  const sim = new WalkSim({
    seed: meetAgain(7, past),
    list: ['books'],
    soldOuts: false,
    shopWhims: false,
    snow: false,
    deadline: 1e6,
    past,
  });
  sim.weather.step = () => {};
  sim.cats.length = sim.dogs.length = sim.birds.length = 0;
  sim.friends.length = 0;
  return sim;
}
const known = (sim: WalkSim) => [...sim.regulars.keys()][0]!;

describe('a street that remembers', () => {
  it('keeps what you did till it’s put right, and forgets it then', () => {
    const e = (how: 'paid' | 'away', kind: 'cheese' | 'bakery'): SimEvent => ({
      type: 'theftEnd',
      kind,
      chunk: 1,
      how,
    });
    const ran = learn(NO_PAST, e('away', 'cheese'), 1);
    expect(ran.owed).toBe('cheese');
    // Paid there after all: they're friends now, not wary.
    expect(learn(ran, e('paid', 'cheese'), 1)).toMatchObject({ owed: null, fond: 'cheese' });
    // One shop's opinion is its own.
    const both = learn(ran, e('paid', 'bakery'), 1);
    expect(both).toMatchObject({ owed: 'cheese', fond: 'bakery' });
    const kept = learn(both, { type: 'findEnd', kind: 'glove', how: 'kept' }, 99);
    expect(kept.glove).toEqual({ who: 99, how: 'kept' });
    expect(learn(kept, { type: 'findEnd', kind: 'ball', how: 'done' }, 5)).toBe(kept);
  });

  it('puts the shops that know her where you’ll walk past them', () => {
    const past: Past = { ...NO_PAST, owed: 'cheese', fond: 'bakery' };
    for (let seed = 1; seed < 40; seed++) {
      const s = meetAgain(seed, past);
      const shops = [...regularsOn(s, past)];
      expect(shops.length).toBe(2);
      for (const [chunk, how] of shops) {
        expect(shopAt(s, chunk).kind).toBe(past[how]);
        expect((chunk + 1) * FACADE_CHUNK_M).toBeLessThanOrEqual(P.within);
      }
      expect(meetAgain(s, past)).toBe(s); // (the same street, asked again)
    }
    expect(meetAgain(5, NO_PAST)).toBe(5);
  });

  it('a shop you never paid: no titbits, an eye on her, and trust for settling up', () => {
    const past = { ...NO_PAST, owed: 'cheese' as const };
    const sim = street(past);
    const { bond } = sim.shiba;
    const exit = find(visit(sim, known(sim)), 'shopExit')!;
    expect(exit).toMatchObject({ regular: 'owed', fed: false, gag: null });
    expect(sim.shiba.bond).toBeGreaterThanOrEqual(bond + P.settleBond);
    expect(sim.theft).toBeNull();
    expect(sim.regulars.size).toBe(0); // (all square)
    expect(learn(past, exit, 1)).toEqual(NO_PAST);
  });

  it('a shop you went back to pay: something for her, and one for your pocket', () => {
    const past = { ...NO_PAST, fond: 'cheese' as const };
    const sim = street(past);
    sim.treats = 1;
    const chunk = known(sim);
    const exit = find(visit(sim, chunk), 'shopExit')!;
    expect(exit).toMatchObject({ regular: 'fond', fed: true });
    expect(sim.treats).toBe(1 + P.savedTreats);
    expect(learn(past, exit, 1)).toEqual(NO_PAST);
    // Once.
    expect(find(visit(sim, chunk), 'shopExit')!.regular).toBeUndefined();
  });

  it('never balks at the door of a shop that knows her', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const past = { ...NO_PAST, owed: 'cheese' as const };
      const sim = new WalkSim({ seed: meetAgain(seed * 50, past), past, deadline: 1e6, mood: 0 });
      expect(find(visit(sim, known(sim), 'shopEnter'), 'shopBalk')).toBeUndefined();
    }
  });

  it('…but not on the day you’ve robbed somebody else', () => {
    const sim = street({ ...NO_PAST, fond: 'cheese' });
    sim.barred.add(500);
    const exit = find(visit(sim, known(sim)), 'shopExit')!;
    expect(exit.regular).toBeUndefined();
    expect(exit.fed).toBe(false);
    expect(sim.regulars.size).toBe(1); // (it'll keep)
  });

  it('whoever got their glove back is out with a biscuit, and has none to lose', () => {
    let out = 0;
    for (let seed = 1; seed <= 30; seed++) {
      const past: Past = { ...NO_PAST, glove: { who: 42, how: 'returned' } };
      const sim = new WalkSim({ seed, past });
      expect(sim.gloveOwner).toBeNull();
      if (!sim.fan) continue;
      out++;
      expect(sim.gloveWho).toBe(42);
      for (const a of [...sim.cats, ...sim.dogs])
        expect(Math.abs(a.x - sim.fan.x)).toBeGreaterThan(1);
    }
    expect(out).toBeGreaterThan(27);

    const past: Past = { ...NO_PAST, glove: { who: 42, how: 'returned' } };
    const sim = street(past);
    putAt(sim, sim.fan!.x - 4);
    sim.shiba.phaseDuration = 1e6; // (no whims of her own on the way)
    let { mood } = sim.shiba;
    let met = false;
    for (let t = 0; t < 10 && !met; t += DT) {
      ({ mood } = sim.shiba);
      met = find(run(sim, DT, { move: 1 }), 'metAgain') !== undefined;
    }
    expect(met).toBe(true);
    expect(sim.shiba.mood).toBeGreaterThan(mood + P.fanMood * 0.9);
    expect(find(run(sim, 5, { move: 1 }), 'metAgain')).toBeUndefined(); // (one each)
    expect(
      learn(past, { type: 'metAgain', from: 'glove', how: 'returned', what: null }, 42),
    ).toEqual(NO_PAST);
  });

  it('whoever didn’t has lost the other one now: a second chance', () => {
    let lost = 0;
    for (let seed = 1; seed <= 30; seed++) {
      const past: Past = { ...NO_PAST, glove: { who: 42, how: 'kept' } };
      const sim = new WalkSim({ seed, past });
      expect(sim.fan).toBeNull();
      expect(sim.gloveWho).toBe(42);
      if (sim.gloveOwner) lost++;
    }
    expect(lost).toBeGreaterThan(24);
  });

  it('a street with nothing to remember is the street it always was', () => {
    const now = new WalkSim({ seed: 42 });
    expect(now.fan).toBeNull();
    expect(now.regulars.size).toBe(0);
    expect(now.gloveWho).toBe(42);
  });
});
