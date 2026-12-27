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
function caught(list: ShopKind[], deadline = 1e6) {
  const seed = 7;
  const sim = new WalkSim({
    seed,
    list,
    soldOuts: false,
    shopWhims: false,
    finds: false,
    scents: false,
    snow: false,
    deadline,
    asks: false,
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

  it('make a run for it: quicker, and not welcome back', () => {
    const { sim, chunk } = caught(['cheese', 'books']);
    const { bond } = sim.shiba;
    const t = sim.time;
    const seen = run(sim, 10, { move: 1 }, 'theftEnd');
    expect(find(seen, 'theftEnd')).toMatchObject({ how: 'away' });
    expect(sim.time - t).toBeLessThan(5);
    expect(sim.needs('cheese')).toBe(false);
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

describe('the Shiba police', () => {
  const P = TUNING.police;
  /** Got away with it, and stopped for it. */
  function stopped(treats?: number) {
    const { sim, chunk } = caught(['books'], 400);
    run(sim, 20, { move: 1 }, 'theftEnd');
    expect(sim.barred.has(chunk)).toBe(true);
    if (treats !== undefined) sim.treats = treats;
    sim.callPolice();
    // (Walking, with the button held down all the while.)
    const seen = run(sim, 25, { move: 1 }, 'police');
    expect(find(seen, 'police')).toMatchObject({ how: 'halt' });
    expect(sim.halted).toBe(true);
    return { sim, chunk };
  }

  it('come after most who got away, and nobody who paid', () => {
    const { sim: away } = caught(['books']);
    away['policeRng'].chance = (p) => p > 0.5;
    run(away, 20, { move: 1 }, 'theftEnd');
    expect(away['policeAt']).not.toBeNull();
    expect(P.chance).toBeGreaterThan(0.5);
    const { sim } = caught(['books']);
    sim.shiba.x = sim.owner.x + 0.5;
    run(sim, DT, { enterPressed: true });
    run(sim, 20, {}, 'theftEnd');
    expect(sim['policeAt']).toBeNull();
  });

  it('stand still: a ticket, time gone, and every shop friendly again', () => {
    const { sim, chunk } = stopped();
    expect(sim.allows('treat')).toBe(true);
    expect(sim.allows('scream') || sim.allows('pet') || sim.allows('enter')).toBe(false);
    const { minutesLeft } = sim;
    const seen = run(sim, P.write + 1, {}, 'police');
    expect(find(seen, 'police')).toMatchObject({ how: 'ticket' });
    expect(minutesLeft - sim.minutesLeft).toBeGreaterThan(P.minutes);
    expect(sim.barred.has(chunk)).toBe(false);
    run(sim, 10);
    expect(sim.police).toBeNull();
  });

  it('a treat: no ticket, one treat less, and the shops as cross as before', () => {
    const { sim, chunk } = stopped(2);
    run(sim, 1);
    const { minutesLeft } = sim;
    const seen = run(sim, DT, { treatPressed: true });
    expect(find(seen, 'police')).toMatchObject({ how: 'bribed' });
    expect(find(seen, 'treat')).toBeUndefined();
    expect(sim.treats).toBe(1);
    expect(minutesLeft - sim.minutesLeft).toBeLessThan(0.1);
    expect(sim.barred.has(chunk)).toBe(true);
    expect(sim.halted).toBe(false);
  });

  it('run: no ticket and no time lost, but a lot of strength', () => {
    const { sim, chunk } = stopped(0);
    run(sim, 1); // (let go…)
    const { strength } = sim.owner;
    const seen = run(sim, 3, { move: 1 }, 'police'); // (…and off)
    expect(find(seen, 'police')).toMatchObject({ how: 'ran' });
    expect(sim.owner.strength).toBeLessThan(strength - P.strength + 5);
    expect(sim.owner.exhausted).toBe(false);
    expect(sim.barred.has(chunk)).toBe(true);
    run(sim, 14, { move: 1 });
    expect(sim.police).toBeNull();
  });

  it('nothing jumps: the officer comes, stands and goes at a run at most', () => {
    const { sim } = stopped(0);
    let last = sim.police!.x;
    const max = P.speed * DT * 1.05;
    for (let t = 0; t < 18 && sim.police; t += DT) {
      sim.step(DT, { ...EMPTY_INPUT, move: t > 1 ? 1 : 0 });
      if (sim.police) expect(Math.abs(sim.police.x - last)).toBeLessThan(max);
      last = sim.police?.x ?? last;
    }
  });
});
