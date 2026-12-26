import { describe, expect, it } from 'vitest';
import { doorAt, shopAt, type ShopKind } from './street';
import { TUNING } from './tuning';
import { EMPTY_INPUT, type InputFrame, type ShopTurn, type SimEvent } from './types';
import { WalkSim } from './WalkSim';

const DT = 1 / TUNING.sim.hz;
const T = TUNING.shops.turns;

function start(opts: Partial<ConstructorParameters<typeof WalkSim>[0]> = {}) {
  const sim = new WalkSim({
    seed: 7,
    list: ['books', 'toys'],
    soldOuts: false,
    shopWhims: false,
    finds: false,
    scents: false,
    people: false,
    wish: null,
    snow: false,
    ...opts,
  });
  sim.weather.step = () => {};
  sim.cats.length = sim.dogs.length = sim.birds.length = 0;
  return sim;
}
function run(sim: WalkSim, s: number, input: Partial<InputFrame> = {}, until?: () => boolean) {
  const seen: SimEvent[] = [];
  for (let t = 0; t < s && !until?.(); t += DT) {
    sim.step(DT, { ...EMPTY_INPUT, ...input });
    seen.push(...sim.drainEvents());
  }
  return seen;
}
const shop = (kind: ShopKind) => {
  let i = 1;
  while (shopAt(7, i).kind !== kind) i++;
  return i;
};
function visit(sim: WalkSim, kind: ShopKind, turn: ShopTurn | null = null) {
  const { x } = doorAt(sim.seed, shop(kind));
  sim.owner.x = sim.owner.prevX = x;
  sim.shiba.x = sim.shiba.prevX = x + 0.5;
  sim.shiba.force('trot');
  sim.nextTurn = turn;
  const seen = [...run(sim, DT, { enterPressed: true }), ...run(sim, 20, {}, () => !sim.visit)];
  return seen.find((e) => e.type === 'shopExit')!;
}

describe('what comes of a visit, the right shop or not', () => {
  it('a treat, or time: some shops help', () => {
    const sim = start();
    visit(sim, 'garden', 'gift');
    expect(sim.treats).toBe(TUNING.treats.start + 1);
    const plain = start();
    visit(plain, 'garden');
    const lucky = start();
    visit(lucky, 'garden', 'clock');
    expect(lucky.minutesLeft - plain.minutesLeft).toBeCloseTo(T.minutes.clock, 0);
  });

  it('something else you needed: off the list', () => {
    const sim = start();
    expect(visit(sim, 'garden', 'item')).toMatchObject({ turn: 'item', also: 'books' });
    expect(sim.needs('books')).toBe(false);
    expect(visit(sim, 'garden', 'item')).toMatchObject({ also: 'toys' });
    expect(sim.won).toBe(true);
  });

  it('talk costs time, a shelf costs strength: some don’t', () => {
    const plain = start();
    visit(plain, 'garden');
    const kept = start();
    visit(kept, 'garden', 'chat');
    expect(plain.minutesLeft - kept.minutesLeft).toBeGreaterThan(T.minutes.chat - 0.1);
    const crash = start();
    visit(crash, 'garden', 'broke');
    expect(crash.owner.strength).toBeLessThan(plain.owner.strength - T.strength + 5);
    expect(crash.owner.exhausted).toBe(false);
  });

  it('fed, she’s an angel for a while', () => {
    const sim = start();
    expect(visit(sim, 'ramen', 'meal')).toMatchObject({ fed: true });
    expect(sim.shiba.heelLeft).toBeGreaterThan(T.heel - 1);
  });

  it('or won’t leave: wait, or a treat', () => {
    for (const treatPressed of [false, true]) {
      const sim = start();
      visit(sim, 'ramen', 'stays');
      expect(sim.staying).toBe(true);
      const t = sim.time;
      run(sim, 1.2);
      run(sim, 30, { treatPressed }, () => !sim.staying);
      if (treatPressed) expect(sim.time - t).toBeLessThan(2);
      else expect(sim.time - t).toBeGreaterThan(T.stays - 1);
    }
  });

  it('or wants to go back in: seconds, and then she’s an angel; or walk on, and that’s that', () => {
    for (const again of [true, false]) {
      const sim = start();
      visit(sim, 'ramen', 'back');
      run(sim, 6, { move: 1 }, () => sim.pulling);
      expect(sim.wantsSeconds).toBe(true);
      if (again) {
        run(sim, 3, {}, () => sim.allows('enter'));
        run(sim, DT, { enterPressed: true });
        const out = run(sim, 25, {}, () => !sim.visit).find((e) => e.type === 'shopExit');
        expect(out).toMatchObject({ turn: 'meal', fed: true });
        expect(sim.shiba.heelLeft).toBeGreaterThan(T.heel - 1);
      } else run(sim, 15, { move: 1 }, () => !sim.pulling);
      run(sim, 5, { move: 1 });
      expect(sim.wantsSeconds).toBe(false);
    }
  });

  it('happens on most visits, both ways about as often, and once a shop', () => {
    const n: Record<string, number> = {};
    const go = (sim: WalkSim) => {
      const { x } = doorAt(sim.seed, 3);
      sim.shiba.mood = 1; // (no refusing)
      sim.owner.x = sim.owner.prevX = x;
      sim.shiba.x = sim.shiba.prevX = x + 0.5;
      sim.shiba.force('trot');
      const seen = [...run(sim, DT, { enterPressed: true }), ...run(sim, 25, {}, () => !sim.visit)];
      return seen.find((e) => e.type === 'shopExit') ?? null;
    };
    let visits = 0;
    for (let seed = 1; seed <= 150; seed++) {
      const sim = start({ seed, shopWhims: true, deadline: 1e6 });
      const out = go(sim);
      if (!out) continue;
      visits++;
      n[out.turn ?? 'none'] = (n[out.turn ?? 'none'] ?? 0) + 1;
      // (Except that where she wants to go back, she's fed again.)
      const again = out.turn === 'back' ? null : go(sim);
      if (again) expect(again.turn).toBeUndefined();
    }
    const of = (...k: string[]) => k.reduce((a, b) => a + (n[b] ?? 0), 0) / visits;
    expect(of('none')).toBeLessThan(0.55);
    const good = of('meal', 'gift', 'clock', 'item');
    const bad = of('stays', 'back', 'chat', 'broke');
    expect(good).toBeGreaterThan(0.15);
    expect(bad).toBeGreaterThan(0.15);
    expect(Math.abs(good - bad)).toBeLessThan(0.15);
  });
});
