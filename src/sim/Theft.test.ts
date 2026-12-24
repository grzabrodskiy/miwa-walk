import { describe, expect, it } from 'vitest';
import type { ShopKind } from './street';
import { doorAt, shopAt } from './street';
import { TUNING } from './tuning';
import { EMPTY_INPUT, type InputFrame, type SimEvent } from './types';
import { WalkSim } from './WalkSim';

const DT = 1 / TUNING.sim.hz;
const H = TUNING.theft;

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

/** Put them at this shop's door, and in they go (and out). */
function visit(sim: WalkSim, chunk: number, until: SimEvent['type'] = 'shopExit') {
  const { x } = doorAt(sim.seed, chunk);
  sim.owner.x = sim.owner.prevX = x;
  sim.shiba.x = sim.shiba.prevX = x + 0.5;
  sim.shiba.force('trot');
  return [...run(sim, DT, { enterPressed: true }), ...run(sim, 20, {}, until)];
}
const shop = (seed: number, kind: ShopKind, from = 1) => {
  let i = from;
  while (shopAt(seed, i).kind !== kind) i++;
  return i;
};

/** Just out of a cheese shop, with a wedge in her mouth. */
function caught(list: ShopKind[]) {
  const seed = 7;
  const sim = new WalkSim({
    seed,
    list,
    soldOuts: false,
    shopWhims: false,
    finds: false,
    scents: false,
    snow: false,
    deadline: 1e6,
  });
  sim.weather.step = () => {};
  sim.cats.length = sim.dogs.length = sim.birds.length = 0;
  const chunk = shop(seed, 'cheese');
  sim.nextGag = 'cheese';
  const seen = visit(sim, chunk);
  return { sim, chunk, seen };
}

describe('a stolen cheese', () => {
  it('walks out unpaid, and off the list it isn’t till that’s settled', () => {
    const { sim, chunk, seen } = caught(['cheese', 'books']);
    expect(find(seen, 'theft')).toMatchObject({ kind: 'cheese', chunk, needed: true });
    expect(find(seen, 'bought')).toBeUndefined();
    expect(sim.needs('cheese')).toBe(true);
    // Dithering on the step settles nothing.
    expect(find(run(sim, 6), 'theftEnd')).toBeUndefined();
    expect(sim.theft).not.toBeNull();
  });

  it('back in and pay: it costs the visit, and she trusts you more', () => {
    const { sim, chunk } = caught(['cheese', 'books']);
    const { bond } = sim.shiba;
    const t = sim.time;
    const seen = visit(sim, chunk, 'theftEnd');
    expect(find(seen, 'theftEnd')).toMatchObject({ how: 'paid' });
    expect(find(seen, 'bought')).toMatchObject({ kind: 'cheese' });
    expect(sim.time - t).toBeGreaterThan(8);
    expect(sim.shiba.bond).toBeGreaterThan(bond + H.paidBond - 1);
    expect(sim.barred.size).toBe(0);
    expect(sim.theft).toBeNull();
  });

  it('make a run for it: quicker, thrilled, and not welcome back', () => {
    const { sim, chunk } = caught(['cheese', 'books']);
    const { bond, mood } = sim.shiba;
    const t = sim.time;
    const seen = run(sim, 10, { move: 1 }, 'theftEnd');
    expect(find(seen, 'theftEnd')).toMatchObject({ how: 'away' });
    expect(sim.time - t).toBeLessThan(5);
    expect(sim.needs('cheese')).toBe(false);
    expect(sim.shiba.mood).toBeGreaterThan(Math.min(0.95, mood + H.awayMood * 0.5));
    expect(sim.shiba.bond).toBeLessThan(bond + 1);
    expect(sim.owner.hurry).toBe(1);
    // That door's shut to them.
    const { x } = doorAt(sim.seed, chunk);
    sim.owner.x = sim.owner.prevX = x;
    sim.shiba.x = sim.shiba.prevX = x + 0.5;
    expect(sim.allows('enter')).toBe(false);
    expect(find(run(sim, 0.5, { enterPressed: true }), 'doorBarred')).toBeDefined();
    expect(sim.visit).toBeNull();
  });

  it('and word gets round: nobody gives her anything for the rest of the day', () => {
    const { sim } = caught(['books']);
    run(sim, 10, { move: 1 }, 'theftEnd');
    sim.treats = 0;
    let snubbed = 0;
    for (const kind of ['pet', 'cafe', 'bento', 'ramen', 'gelato', 'bakery'] as const) {
      const exit = find(visit(sim, shop(sim.seed, kind)), 'shopExit')!;
      expect(exit.fed).toBe(false);
      if (exit.snubbed) snubbed++;
    }
    expect(sim.treats).toBe(0);
    expect(snubbed).toBeGreaterThan(1);
  });

  it('getting away with the last thing on the list wins the walk', () => {
    const { sim } = caught(['cheese']);
    const seen = run(sim, 10, { move: 1 }, 'listDone');
    expect(find(seen, 'listDone')).toBeDefined();
    expect(sim.won).toBe(true);
  });
});
