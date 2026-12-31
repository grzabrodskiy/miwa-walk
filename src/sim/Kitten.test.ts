import { describe, expect, it } from 'vitest';
import { grownBy, KITTEN_ID, KITTEN_STEPS, type KittenStep } from './Kitten';
import { learn, NO_PAST, type Past } from './past';
import { doorAt, DOOR_W } from './street';
import { TUNING } from './tuning';
import { EMPTY_INPUT, type InputFrame, type SimEvent } from './types';
import { WalkSim, type WalkSimOptions } from './WalkSim';

const DT = 1 / TUNING.sim.hz;
const K = TUNING.kitten;
const at = (step: KittenStep, walks = 0): Past => ({ ...NO_PAST, kitten: { step, walks } });

/** A dry street with the kitten's story on it, and nothing else to get in the way. */
function street(step: KittenStep, seed = 4, more: Partial<WalkSimOptions> = {}): WalkSim {
  const sim = new WalkSim({
    seed,
    past: at(step),
    shopWhims: false,
    snow: false,
    asks: false,
    wish: null,
    list: ['bakery'],
    deadline: 1e6,
    ...more,
  });
  sim.weather.step = () => {};
  sim.cats.length = sim.dogs.length = sim.birds.length = sim.friends.length = 0;
  for (const s of sim.scentSpots) s.fresh = false;
  for (const s of sim.scentSpots) s.find = null;
  return sim;
}
function putAt(sim: WalkSim, x: number) {
  sim.owner.x = sim.owner.prevX = x;
  sim.shiba.x = sim.shiba.prevX = x + TUNING.shiba.trotOffset;
  sim.shiba.force('trot');
  sim.shiba.phaseDuration = 1e6;
  for (const p of sim.people) if (p.chunk !== sim.hunt?.witness) sim['pawSeen'].add(p.chunk);
}
type Input = (s: WalkSim, t: number) => Partial<InputFrame>;
function run(sim: WalkSim, s: number, input: Input = () => ({}), until?: string) {
  const seen: SimEvent[] = [];
  for (let t = 0; t < s; t += DT) {
    sim.step(DT, { ...EMPTY_INPUT, ...input(sim, t) });
    const now = sim.drainEvents();
    seen.push(...now);
    if (until && now.some((e) => e.type === 'kitten' && e.what === until)) break;
  }
  return seen;
}
const said = (es: SimEvent[]) => es.flatMap((e) => (e.type === 'kitten' ? [e.what] : []));
const press: Input = (_, t) => ({ actPressed: t < DT });

describe('the missing kitten', () => {
  it('has something to do with it on nearly every walk, clear of doors, till it’s home', () => {
    for (const step of KITTEN_STEPS) {
      let n = 0;
      for (let seed = 1; seed <= 120; seed++) {
        const { hunt, cats } = new WalkSim({ seed, past: at(step), knows: () => seed % 2 === 0 });
        if (step === 'home') {
          expect(hunt).toBeNull();
          n += Number(cats.some((c) => c.id === KITTEN_ID));
          continue;
        }
        if (!hunt) continue;
        n++;
        for (const x of [hunt.planter, hunt.owner?.x]) {
          if (x === null || x === undefined) continue;
          const f = Math.floor(x / 6);
          for (let i = f - 2; i <= f + 2; i++) {
            const d = doorAt(seed, i).x0;
            expect(x < d || x > d + DOOR_W).toBe(true);
          }
        }
        if (hunt.planter !== null) expect(hunt.owner!.x - hunt.planter).toBeGreaterThan(9);
      }
      expect(n, step).toBeGreaterThan(105);
    }
  });

  it('a step a walk: the poster, the prints, a witness, there it is, and home', () => {
    let past = NO_PAST;
    const story: string[] = [];
    for (const step of ['poster', 'prints', 'witness', 'hiding'] as const) {
      expect(past.kitten.step).toBe(step);
      const sim = street(step, 4, { past });
      const { hunt } = sim;
      const x = hunt!.clue ?? hunt!.planter ?? sim.people.find((p) => p.chunk === hunt!.witness)!.x;
      putAt(sim, x - 1.6);
      expect(sim.deed?.id).toBe(
        { poster: 'look', prints: 'sniff', witness: 'ask', hiding: 'wait' }[step],
      );
      const es = run(sim, 14, press);
      story.push(...said(es));
      for (const e of es) past = learn(past, e, 1);
    }
    expect(story).toEqual(['poster', 'prints', 'told', 'found']);
    // (Another day: it's still in your basket.)
    const sim = street('basket', 4, { past });
    expect(sim.kittenHome).toEqual(sim.hunt!.owner);
    putAt(sim, sim.hunt!.owner!.x - 1);
    expect(sim.deed?.id).toBe('give');
    const { bond } = sim.shiba;
    const es = run(sim, 2, press);
    expect(said(es)).toEqual(['home']);
    expect(sim.shiba.bond).toBeGreaterThan(bond + 5);
    expect(sim.cats).toMatchObject([{ id: KITTEN_ID, grown: 0, friend: true }]);
    for (const e of es) past = learn(past, e, 1);
    expect(past.kitten).toEqual({ step: 'home', walks: 0 });
  });

  it('found and home on the same walk, if you get that far', () => {
    const sim = street('hiding');
    putAt(sim, sim.hunt!.planter! - 1.6);
    run(sim, 14, press, 'found');
    expect(sim.hunt).toMatchObject({ carried: true });
    putAt(sim, sim.hunt!.owner!.x - 1);
    expect(said(run(sim, 2, press))).toEqual(['home']);
  });

  it('hands her over from as far off as you can see her owner: you walk up first', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const past = { ...NO_PAST, kitten: { step: 'basket' as const, walks: 0 } };
      const sim = new WalkSim({ seed, deadline: 1e6, past });
      if (!sim.hunt?.owner) continue;
      const { x } = sim.hunt.owner;
      sim.owner.x = sim.owner.prevX = x - TUNING.kitten.calls + 0.2;
      sim.shiba.x = sim.shiba.prevX = sim.owner.x + 0.7;
      expect(sim.deed).toMatchObject({ id: 'give', x });
      sim.step(DT, { ...EMPTY_INPUT, actPressed: true });
      expect(sim.hunt.carried).toBe(true);
      const seen: SimEvent[] = [];
      for (let t = 0; t < 8; t += DT) {
        sim.step(DT, EMPTY_INPUT);
        seen.push(...sim.drainEvents());
      }
      expect(seen, `${seed}`).toContainEqual(expect.objectContaining({ what: 'home' }));
      expect(Math.abs(sim.owner.x - x)).toBeLessThan(TUNING.kitten.reach + 0.3);
    }
  });

  it('a friend who’s seen it knows just where: it can be found that same day', () => {
    const stranger = street('witness');
    expect(stranger.hunt).toMatchObject({ known: false, planter: null });
    const sim = street('witness', 4, { knows: () => true });
    const { hunt } = sim;
    expect(hunt).toMatchObject({ known: true });
    expect(sim.kittenHides).toBeNull();
    putAt(sim, sim.people.find((p) => p.chunk === hunt!.witness)!.x - 1.6);
    run(sim, 10, press, 'told');
    expect(sim.kittenHides).toBe(hunt!.planter);
  });

  it('waits quietly for longer than it takes with a treat, which is one treat', () => {
    const time = (treat: boolean) => {
      const sim = street('hiding');
      putAt(sim, sim.hunt!.planter! - 1.6);
      const had = sim.treats;
      run(
        sim,
        20,
        (_, t) => ({ actPressed: !treat && t < DT, treatPressed: treat && t < DT }),
        'found',
      );
      expect(sim.hunt!.carried).toBe(true);
      expect(had - sim.treats).toBe(Number(treat));
      return sim.time;
    };
    expect(time(false)).toBeGreaterThan(time(true) + 2.5);
  });

  it('a scream frightens it off for the day, and it’s there again on the next', () => {
    const sim = street('hiding');
    putAt(sim, sim.hunt!.planter! - 1.6);
    const es = run(sim, 6, (_, t) => ({ actPressed: t < DT, screamPressed: t > 2 && t < 2 + DT }));
    expect(said(es)).toEqual(['scared']);
    expect(sim.kittenHides).toBeNull();
    expect(sim.deed).toBeNull();
    expect(sim.cats).toMatchObject([{ id: KITTEN_ID, dir: 1 }]); // (off it ran)
    let past = at('hiding');
    for (const e of es) past = learn(past, e, 1);
    expect(past.kitten.step).toBe('hiding');
  });

  it('walk off before it dares, and it ducks back down', () => {
    const sim = street('hiding');
    putAt(sim, sim.hunt!.planter! - 1.6);
    run(sim, 3, press);
    expect(sim.kittenDares).toBeGreaterThan(0);
    expect(said(run(sim, 8, () => ({ move: 1 })))).toEqual([]);
    expect(sim.kittenDares).toBe(0);
    expect(sim.hunt!.carried).toBe(false);
  });

  it('lives on the street after that, bigger every walk, and comes to say hello', () => {
    let past = at('home');
    for (let i = 0; i < 3; i++) past = learn(past, { type: 'listDone', time: 1 }, 1);
    expect(past.kitten.walks).toBe(3);
    expect(grownBy(3)).toBeCloseTo(3 / K.growsUp);
    expect(grownBy(50)).toBe(1);
    const cat = new WalkSim({ seed: 4, past }).cats.find((c) => c.id === KITTEN_ID)!;
    expect(cat).toMatchObject({ grown: grownBy(3), traits: { friendly: true } });
    expect(learn(NO_PAST, { type: 'listDone', time: 1 }, 1)).toBe(NO_PAST);
  });
});
