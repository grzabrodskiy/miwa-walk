import { describe, expect, it } from 'vitest';
import { learn, NO_PAST, type Past } from './past';
import { TUNING } from './tuning';
import { EMPTY_INPUT, type InputFrame, type SimEvent } from './types';
import { WalkSim } from './WalkSim';

const DT = 1 / TUNING.sim.hz;
const F = TUNING.finds;

function run(
  sim: WalkSim,
  s: number,
  input: () => Partial<InputFrame>,
  until: (es: SimEvent[]) => boolean = () => false,
): SimEvent[] {
  const seen: SimEvent[] = [];
  for (let t = 0; t < s; t += DT) {
    sim.step(DT, { ...EMPTY_INPUT, ...input() });
    const now = sim.drainEvents();
    seen.push(...now);
    if (until(now)) break;
  }
  return seen;
}
const has = (type: SimEvent['type']) => (es: SimEvent[]) => es.some((e) => e.type === type);
const get = <T extends SimEvent['type']>(es: SimEvent[], type: T) =>
  es.find((e): e is Extract<SimEvent, { type: T }> => e.type === type);

const quiet = (seed: number, past: Past = NO_PAST) => {
  const sim = new WalkSim({ seed, shopWhims: false, snow: false, deadline: 1e6, past });
  sim.weather.step = () => {};
  sim.cats.length = sim.birds.length = 0;
  sim.dogs.length = sim.friends.length = 0;
  sim.wish = null;
  return sim;
};

/** Streets with somebody's wallet on them, and Miwa just picking it up. */
function* withWallet(n = 6): Generator<WalkSim> {
  for (let seed = 1, found = 0; found < n; seed++) {
    const sim = quiet(seed);
    const post = sim.scentSpots.find((s) => s.find === 'wallet');
    expect(sim.wallet === null).toBe(!post);
    if (!post) continue;
    found++;
    sim.owner.x = sim.owner.prevX = post.x - 2.5;
    sim.shiba.x = sim.shiba.prevX = post.x - 2;
    sim.shiba.force('trot');
    run(sim, 14, () => ({}), has('find'));
    expect(sim.company?.kind).toBe('wallet');
    yield sim;
  }
}
/** Walks on, and at each person: asks (true), or doesn't. */
const onward = (sim: WalkSim, ask: (chunk: number) => boolean, until: SimEvent['type']) =>
  run(
    sim,
    60,
    () => {
      const at = sim.deed?.id === 'ask' ? sim.people.find((p) => p.x === sim.deed!.x)! : null;
      return { move: 1, enterPressed: at !== null && ask(at.chunk) };
    },
    has(until),
  );

describe('a lost wallet', () => {
  it('is somebody’s who’s further on, and never on a day something else is lost', () => {
    let wallets = 0;
    let days = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const sim = new WalkSim({ seed });
      days++;
      if (!sim.wallet) continue;
      wallets++;
      expect(sim.gloveOwner).toBeNull();
      expect(sim.pupOwner).toBeNull();
      const post = sim.scentSpots.find((s) => s.find === 'wallet')!;
      expect(sim.wallet.x - post.x).toBeGreaterThanOrEqual(F.walletOwnerOn[0]);
      expect(sim.wallet.x - post.x).toBeLessThanOrEqual(F.walletOwnerOn[1]);
      expect(sim.asks.some((a) => a.chunk === sim.wallet!.chunk)).toBe(false);
    }
    expect(wallets / days).toBeGreaterThan(0.15);
    expect(wallets / days).toBeLessThan(0.5);
  });

  it('back with whoever’s in the photo: a friend, and Miwa’s trust', () => {
    for (const sim of withWallet()) {
      const { chunk } = sim.wallet!;
      const { bond } = sim.shiba;
      const seen = onward(sim, (c) => c === chunk, 'findEnd');
      expect(get(seen, 'findEnd')).toMatchObject({ kind: 'wallet', how: 'returned' });
      expect(get(seen, 'notTheirs')).toBeUndefined();
      expect(sim.shiba.bond).toBeGreaterThan(Math.min(99, bond + F.walletBond - 1));
      expect(sim.company).toBeNull();
      expect(sim.deed?.id).not.toBe('ask');
    }
  });

  it('asking the wrong person costs time, and you only ask them once', () => {
    let wrong = 0;
    for (const sim of withWallet(12)) {
      const { lost } = sim;
      const seen = onward(sim, () => true, 'findEnd');
      const no = seen.filter((e) => e.type === 'notTheirs');
      wrong += no.length;
      expect(new Set(no.map((e) => e.chunk)).size).toBe(no.length);
      const minutes = ((sim.lost - lost) * sim.deadlineMinutes) / sim.deadline;
      expect(minutes).toBeCloseTo(no.length * F.walletWrong);
      expect(get(seen, 'findEnd')?.how).toBe('returned');
    }
    expect(wrong).toBeGreaterThan(0);
  });

  it('walked on with, or off the other way: treats, and she trusts you less', () => {
    for (const move of [1, -1] as const)
      for (const sim of withWallet(4)) {
        sim.treats = 0;
        const { bond } = sim.shiba;
        const seen = run(sim, 60, () => ({ move }), has('findEnd'));
        expect(get(seen, 'findEnd')).toMatchObject({ how: 'kept', treats: F.walletTreats });
        expect(sim.treats).toBe(F.walletTreats);
        expect(sim.shiba.bond).toBeLessThan(bond);
      }
  });

  it('is remembered on the next walk: something off the list, or a grudge', () => {
    for (const how of ['returned', 'kept'] as const) {
      const past = learn(NO_PAST, { type: 'findEnd', kind: 'wallet', how }, 3, 77);
      expect(past.wallet).toEqual({ who: 77, how });
      let met = 0;
      for (let seed = 1; seed <= 20; seed++) {
        const sim = quiet(seed, past);
        expect(sim.wallet).toBeNull(); // (one at a time)
        if (!sim.fan) continue;
        expect(sim.fan).toMatchObject({ from: 'wallet', who: 77, how });
        const { bond } = sim.shiba;
        const left = sim.list.filter((e) => !e.got).length;
        const what = sim.savedForYou;
        const e = get(
          run(sim, 60, () => ({ move: 1 }), has('metAgain')),
          'metAgain',
        );
        if (!e) continue;
        met++;
        expect(e).toMatchObject({ from: 'wallet', how, what });
        expect(what !== null).toBe(how === 'returned');
        expect(sim.list.filter((l) => !l.got).length).toBe(left - (how === 'returned' ? 1 : 0));
        if (how === 'returned') expect(sim.shiba.bond).toBeGreaterThan(bond);
        else expect(sim.shiba.bond).toBeLessThan(bond + 1);
        expect(learn(past, e, 1)).toEqual(NO_PAST);
      }
      expect(met).toBeGreaterThan(8);
    }
  });

  it('never wins the walk for you', () => {
    const past: Past = { ...NO_PAST, wallet: { who: 5, how: 'returned' } };
    const sim = quiet(4, past);
    for (const e of sim.list.slice(1)) e.got = true;
    expect(sim.savedForYou).toBeNull();
  });
});
