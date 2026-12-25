import { describe, expect, it } from 'vitest';
import { GAG_IDS, GAGS, gagShop, type GagId } from './gags';
import { doorAt, shopAt, SHOP_KINDS, type ShopKind } from './street';
import { TUNING } from './tuning';
import { EMPTY_INPUT, type SimEvent } from './types';
import { WalkSim } from './WalkSim';

const DT = 1 / TUNING.sim.hz;
type Pace = keyof typeof TUNING.shops.insideTime;
type Exit = Extract<SimEvent, { type: 'shopExit' }>;

/** Goes into the nth shop of a street and comes back out: how it went, and how long it took. */
function visit(sim: WalkSim, i: number): { exit: Exit; inside: number; pace: Pace } {
  sim.cats.length = sim.dogs.length = sim.birds.length = 0;
  sim.weather.step = () => {};
  const { x } = doorAt(sim.seed, i);
  sim.owner.x = sim.owner.prevX = x - 0.4;
  sim.shiba.x = sim.shiba.prevX = x + 0.5;
  sim.shiba.force('trot', 'active');
  sim.shiba.phaseDuration = 999;
  let inside = 0;
  let pace: Pace = 'looking';
  for (let t = 0; t < 30; t += DT) {
    sim.step(DT, { ...EMPTY_INPUT, enterPressed: !sim.visit });
    if (sim.visit?.phase === 'inside') {
      inside += DT;
      pace = sim.visit.pace!;
    }
    for (const e of sim.drainEvents()) if (e.type === 'shopExit') return { exit: e, inside, pace };
  }
  throw new Error('never came out');
}
const street = (seed: number, list: ShopKind[] = []) =>
  new WalkSim({ seed, scents: false, finds: false, shopWhims: false, deadline: 1e6, list });

describe('shop gags', () => {
  it('every kind of shop has one, and every one has its shop', () => {
    for (const kind of SHOP_KINDS) expect(GAGS[kind].length).toBeGreaterThan(0);
    for (const id of GAG_IDS) expect(GAGS[gagShop(id)] as readonly GagId[]).toContain(id);
    expect(new Set(GAG_IDS).size).toBe(GAG_IDS.length);
  });

  it('she gets up to the right thing for the shop, often but not always, and never twice', () => {
    let visits = 0;
    let gags = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const sim = street(seed);
      const done = new Set<string>();
      for (let i = 1; i <= 12; i++) {
        const { exit } = visit(sim, i);
        expect(exit.kind).toBe(shopAt(seed, i).kind);
        visits++;
        if (!exit.gag) continue;
        gags++;
        expect(gagShop(exit.gag)).toBe(exit.kind);
        expect(exit.fed).toBe(false);
        expect(done.has(exit.gag)).toBe(false);
        done.add(exit.gag);
      }
    }
    expect(gags / visits).toBeGreaterThan(0.3);
    expect(gags / visits).toBeLessThan(0.7);
  });

  it('a visit with nothing going on is over sooner', () => {
    const T = TUNING.shops.insideTime;
    expect(T.looking).toBeLessThan(T.buying);
    expect(T.buying).toBeLessThan(T.moment);
    expect(T.moment).toBeLessThan(T.gag);
    const sim = street(3);
    const seen = new Set<number>();
    for (let i = 1; i <= 12; i++) {
      const { exit, inside, pace } = visit(sim, i);
      if (exit.gag) expect(pace).toBe('gag');
      else if (exit.fed) expect(pace).toBe('moment');
      expect(inside).toBeCloseTo(T[pace], 1);
      seen.add(T[pace]);
    }
    expect(seen.size).toBeGreaterThan(1);
  });

  it('not with her mouth full', () => {
    const sim = street(5);
    sim.company = { kind: 'ball', t: -1e6, stay: 1, from: 0 };
    for (let i = 1; i <= 8; i++) expect(visit(sim, i).exit.gag).toBeNull();
  });
});
