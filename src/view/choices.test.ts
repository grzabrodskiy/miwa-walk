import { describe, expect, it } from 'vitest';
import type { FindKind } from '@/sim/Finds';
import { TUNING } from '@/sim/tuning';
import type { BehaviorId } from '@/sim/types';
import { EMPTY_INPUT } from '@/sim/types';
import { type Verb, WalkSim } from '@/sim/WalkSim';
import { answerTo, cardsFor, choicesFor, DEED_WORDS, lessonFor } from './choices';
import { Lessons } from './lessons';

const DT = 1 / 60;
const start = () => {
  const sim = new WalkSim({ seed: 31, shopWhims: false, people: false, finds: false, wish: null });
  sim.cats.length = sim.dogs.length = sim.birds.length = 0;
  sim.weather.start = Infinity;
  sim.shiba.force('trot', 'active');
  sim.shiba.phaseDuration = 999;
  return sim;
};
/** How long it takes, in words: longer and longer. */
const TIMES = ['a moment', 'a little time', 'some time', 'a lot of time'];
const long = (cost: string) => TIMES.indexOf(cost);
const key = (verb: Exclude<Verb, 'walk'>) => `<${verb}>`;
const WHIMS: BehaviorId[] = [
  ...(['sniff', 'scent', 'greet', 'paw', 'zoomies', 'snowDive', 'pullAhead'] as const),
  ...(['pullBack', 'plant', 'flop', 'chase', 'takeCover', 'shopPull'] as const),
];

describe('what there is to decide', () => {
  it('isn’t what Miwa does all day: no card for that, the right control glows instead', () => {
    for (const id of WHIMS) {
      const sim = start();
      sim.shiba.force(id, 'active');
      expect(cardsFor(sim), id).toBeNull();
      const help = answerTo(sim);
      if (['plant', 'flop', 'pullBack', 'pullAhead'].includes(id)) expect(help, id).toBe('treat');
      if (id === 'sniff' || id === 'greet') expect(help, id).toBeNull();
    }
  });

  it('only ever lights up something that works', () => {
    let lit = 0;
    for (let seed = 1; seed <= 15; seed++) {
      const sim = new WalkSim({ seed });
      for (let t = 0; t < 60; t += DT) {
        sim.step(DT, { ...EMPTY_INPUT, move: 1 });
        const help = answerTo(sim);
        if (!help) continue;
        lit++;
        expect(sim.allows(help), `${seed}: ${help} at ${sim.shiba.behavior}`).toBe(true);
      }
    }
    expect(lit).toBeGreaterThan(500);
  });

  it('a cat ahead lights Scream, until it’s gone or she’s seen it', () => {
    const sim = start();
    const cat = sim.spawnCat(6, { tempting: true, runsBack: false });
    sim.step(DT, { ...EMPTY_INPUT });
    expect(answerTo(sim)).toBe('scream');
    cat.noticed = true;
    expect(answerTo(sim)).not.toBe('scream');
  });

  it('gives you time: a couple of seconds between seeing a cat and Miwa seeing it', () => {
    const sim = start();
    sim.scentSpots.length = 0;
    for (let i = 0; i < 120; i++) sim.step(DT, { ...EMPTY_INPUT, move: 1 });
    const cat = sim.spawnCat(8, { tempting: true, runsBack: false });
    let shown = 0;
    for (let i = 0; i < 60 * 12 && !cat.noticed; i++) {
      sim.step(DT, { ...EMPTY_INPUT, move: 1 });
      if (answerTo(sim) === 'scream') shown += DT;
    }
    expect(cat.noticed).toBe(true);
    expect(shown).toBeGreaterThan(2.5);
  });

  it('says what you get and what it costs, a few words each: somebody who’d like a picture', () => {
    const sim = new WalkSim({ seed: 42, shopWhims: false, finds: false, wish: null, asks: false });
    sim.cats.length = sim.dogs.length = sim.birds.length = 0;
    sim.weather.start = Infinity;
    const ask = sim.spawnAsk('photo')!;
    sim.owner.x = sim.owner.prevX = ask.x;
    sim.shiba.x = sim.shiba.prevX = ask.x + TUNING.shiba.trotOffset;
    const [pose, ...more] = choicesFor(sim)!;
    expect(more).toEqual([]);
    expect(pose).toMatchObject({ act: 'act', title: 'Pose for a photo' });
    expect(pose!.gain).toMatch(/treat/);
    expect(pose!.cost).toBe('a little time');
  });

  it.each(['glove', 'biscuits', 'ball', 'butterfly', 'kittens', 'puppy'] as FindKind[])(
    'something lying about needs no card: its mark and the button say it, and it works: %s',
    (kind) => {
      const sim = start();
      sim.weather.step = () => {};
      sim.spawnFind(kind);
      // (She hasn't noticed any of it by herself.)
      for (const c of sim.cats) c.noticed = true;
      for (const d of sim.dogs) d.noticed = true;
      for (const p of sim.scentSpots) p.fresh = false;
      const said = new Set<string>();
      let found = false;
      for (let i = 0; i < 60 * 40 && !found; i++) {
        const { deed } = sim;
        const actPressed = deed !== null && !deed.off;
        if (actPressed) said.add(DEED_WORDS[deed.id]);
        const move = actPressed || sim.shiba.misbehaving ? 0 : 1;
        sim.step(DT, { ...EMPTY_INPUT, move, actPressed });
        found = sim.drainEvents().some((e) => e.type === 'find' && e.kind === kind);
      }
      const word = { butterfly: 'Meet', kittens: 'Meet', puppy: 'Help' } as Record<string, string>;
      expect([...said]).toEqual([word[kind] ?? 'Fetch']);
      expect(found).toBe(true);
    },
  );

  it('the gentleman outside a shop: what he’d like, and what you get for it', () => {
    const sim = new WalkSim({ seed: 42, shopWhims: false, finds: false, wish: null, asks: false });
    sim.cats.length = sim.dogs.length = sim.birds.length = 0;
    sim.weather.start = Infinity;
    sim.shiba.force('trot', 'active');
    (sim as unknown as { pawAt: number }).pawAt = Infinity;
    const ask = sim.spawnAsk('swap')!;
    sim.owner.x = sim.owner.prevX = ask.x;
    sim.shiba.x = sim.shiba.prevX = ask.x + TUNING.shiba.trotOffset;
    sim.step(DT, { ...EMPTY_INPUT });
    const [help] = choicesFor(sim)!;
    expect(help).toMatchObject({ act: 'act' });
    expect(help!.title).toMatch(/^Help him: he’d like (a|some) /);
    expect(help!.gain).toMatch(/^your /);
    sim.step(DT, { ...EMPTY_INPUT, actPressed: true });
    expect(cardsFor(sim)![0]!.title).toMatch(/^Get him .* from this shop [◀▶▲]$/);
    ask.got = true;
    expect(cardsFor(sim)).toBeNull(); // (the button says Give, and the mark's over him)
    expect(sim.deed?.id).toBe('give');
  });

  it('with somebody’s puppy: which way is home, which way isn’t, and how long it takes', () => {
    const sim = start();
    sim.weather.step = () => {};
    sim.spawnFind('puppy');
    for (let i = 0; i < 60 * 12 && !sim.company; i++)
      sim.step(DT, { ...EMPTY_INPUT, move: sim.shiba.misbehaving ? 0 : 1 });
    expect(sim.takeBack).toMatchObject({ kind: 'puppy' });
    const [home, on] = choicesFor(sim)!;
    expect(home!.title).toBe('◀ Take her home');
    expect(on!.title).toBe('▶ Walk on');
    const said = long(home!.cost);
    expect(said).toBeGreaterThanOrEqual(0);
    for (let i = 0; i < 60 * 4; i++) sim.step(DT, { ...EMPTY_INPUT, move: -1 });
    expect(long(choicesFor(sim)![0]!.cost)).toBeLessThanOrEqual(said);
    for (let i = 0; i < 60 * 30 && sim.takeBack; i++) sim.step(DT, { ...EMPTY_INPUT, move: -1 });
    expect(sim.pupOwner!.happy).toBe(true);
    expect(sim.takeBack).toBeNull();
  });
});

describe('how it works', () => {
  it('is said once, the first time it comes up, and remembered', () => {
    const kept = new Map<string, string>();
    const storage = {
      getItem: (k: string) => kept.get(k) ?? null,
      setItem: (k: string, v: string) => void kept.set(k, v),
    };
    const lessons = new Lessons(storage);
    const sim = start();
    sim.shiba.force('plant', 'active');
    const now = (l: Lessons) => lessonFor(sim, key, (id) => l.knows(id));
    expect(now(lessons)).toMatchObject({ id: 'strike' });
    expect(now(lessons)!.title).toContain('<treat>');
    lessons.learn('strike');
    expect(now(lessons)).toBeNull();
    expect(now(new Lessons(storage))).toBeNull(); // (another day)
    expect(now(new Lessons(null))).toMatchObject({ id: 'strike' });
  });

  it('is only ever a handful of things, in all', () => {
    const ids = new Set<string>();
    for (let seed = 1; seed <= 25; seed++) {
      const sim = new WalkSim({ seed });
      for (let t = 0; t < 90; t += DT) {
        sim.step(DT, { ...EMPTY_INPUT, move: 1 });
        const it = lessonFor(sim, key, (id) => ids.has(id));
        if (it) ids.add(it.id);
      }
    }
    expect(ids.size).toBeGreaterThan(2);
    expect(ids.size).toBeLessThanOrEqual(5);
  });
});
