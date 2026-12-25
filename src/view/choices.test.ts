import { describe, expect, it } from 'vitest';
import type { BehaviorId } from '@/sim/types';
import { EMPTY_INPUT } from '@/sim/types';
import { WalkSim } from '@/sim/WalkSim';
import { cardsFor, choicesFor } from './choices';

const start = () => {
  const sim = new WalkSim({ seed: 31, shopWhims: false, people: false, finds: false, wish: null });
  sim.cats.length = sim.dogs.length = sim.birds.length = 0;
  sim.weather.start = Infinity;
  sim.shiba.force('trot', 'active');
  sim.shiba.phaseDuration = 999;
  return sim;
};
const during = (sim: WalkSim, id: BehaviorId) => {
  sim.shiba.force(id, 'active');
  return choicesFor(sim)!;
};

describe('what you can do about her', () => {
  it('is only up while there’s something to decide', () => {
    const sim = start();
    expect(choicesFor(sim)).toBeNull();
    expect(during(sim, 'sniff')).toHaveLength(2);
  });

  it('gives every choice something gained and something paid', () => {
    const all: BehaviorId[] = [
      ...(['sniff', 'scent', 'greet', 'paw', 'zoomies', 'snowDive', 'pullAhead'] as const),
      ...(['pullBack', 'plant', 'flop', 'chase', 'takeCover', 'shopPull'] as const),
    ];
    for (const id of all)
      for (const c of during(start(), id)) {
        expect(c.gain, id).not.toBe('');
        expect(c.cost, id).not.toBe('');
      }
    expect(during(start(), 'scent')[0]!.gain).toBe('happier');
    expect(during(start(), 'plant')[0]!.gain).not.toContain('happier');
  });

  it('tells the truth about a scream: scares it off; out of breath, how long yet', () => {
    const sim = start();
    sim.spawnCat(6, { tempting: true, runsBack: false });
    sim.step(1 / 60, { ...EMPTY_INPUT });
    expect(choicesFor(sim)![1]).toMatchObject({
      gain: 'scares it off',
      cost: 'no breath for 2 min',
    });
    sim.shiba.screamCooldown = 7;
    expect(choicesFor(sim)![1]).toMatchObject({
      gain: 'out of breath',
      cost: '1 min yet',
      off: true,
    });
  });

  it('counts the treats, down to the last', () => {
    const sim = start();
    expect(during(sim, 'plant')[1]!.cost).toBe(`1 of your ${sim.treats}`);
    sim.treats = 1;
    expect(during(sim, 'plant')[1]!.cost).toBe('your last');
    sim.treats = 0;
    expect(during(sim, 'plant')[1]!.off).toBe(true);
  });

  it('the minutes it says are about the minutes it takes', () => {
    const sim = start();
    sim.shiba.force('plant', 'active');
    const said = parseInt(choicesFor(sim)![0]!.cost);
    const before = sim.minutesLeft;
    for (let i = 0; i < 60 * 30 && sim.shiba.behavior === 'plant'; i++)
      sim.step(1 / 60, { ...EMPTY_INPUT });
    expect(sim.shiba.behavior).not.toBe('plant');
    expect(Math.abs(before - sim.minutesLeft - said)).toBeLessThan(0.75);
  });

  it('says how long a treat lasts, and it’s less the fuller she is', () => {
    const sim = start();
    expect(during(sim, 'plant')[1]!.gain).toBe('works for 2 min');
    sim.shiba.appetite = 0.5;
    expect(during(sim, 'plant')[1]!.gain).toBe('works for 1 min');
    sim.shiba.appetite = 0;
    expect(during(sim, 'plant')[1]!.gain).toBe('works for ½ min');
  });

  it('a cat she hasn’t seen: scream, treat or chance it; nothing to say once she’s seen it', () => {
    const sim = start();
    const cat = sim.spawnCat(6, { tempting: true, runsBack: false });
    sim.step(1 / 60, { ...EMPTY_INPUT });
    expect(choicesFor(sim)!.map((c) => c.title)).toEqual(['Cat ahead: walk on', 'Scream', 'Treat']);
    cat.noticed = true;
    expect(choicesFor(sim)).toBeNull();
  });

  it('offers a stroke when you stand with her, till she’s had one; it takes as long as it says', () => {
    const sim = start();
    for (let i = 0; i < 90; i++) sim.step(1 / 60, { ...EMPTY_INPUT });
    const card = choicesFor(sim)![0]!;
    expect(card).toMatchObject({ act: 'pet', cost: '½ min' });
    const before = sim.minutesLeft;
    sim.shiba.mood = 0.9;
    sim.shiba.moodState = 'happy';
    sim.step(1 / 60, { ...EMPTY_INPUT, petPressed: true });
    while (sim.pet) sim.step(1 / 60, { ...EMPTY_INPUT });
    expect(before - sim.minutesLeft).toBeGreaterThan(0.25);
    expect(before - sim.minutesLeft).toBeLessThan(0.85);
    expect(choicesFor(sim)).toBeNull();
  });

  it('walking on while she hangs back is called what it is, and costs what it says', () => {
    const sim = start();
    sim.shiba.force('plant', 'active');
    sim.shiba.phaseDuration = 999;
    const { mood } = sim.shiba;
    const { strength } = sim.owner;
    for (let i = 0; i < 60 * 4; i++) sim.step(1 / 60, { ...EMPTY_INPUT, move: 1 });
    expect(choicesFor(sim)![0]!.title).toBe('Drag her');
    expect(sim.shiba.mood).toBeLessThan(mood - 0.05);
    expect(sim.owner.strength).toBeLessThan(strength - 10);
  });

  it('gives you time: a couple of seconds between seeing a cat and Miwa seeing it', () => {
    const sim = start();
    sim.scentSpots.length = 0;
    for (let i = 0; i < 120; i++) sim.step(1 / 60, { ...EMPTY_INPUT, move: 1 });
    const cat = sim.spawnCat(8, { tempting: true, runsBack: false });
    let shown = 0;
    for (let i = 0; i < 60 * 12 && !cat.noticed; i++) {
      sim.step(1 / 60, { ...EMPTY_INPUT, move: 1 });
      if (choicesFor(sim)?.[0]!.title.startsWith('Cat')) shown += 1 / 60;
    }
    expect(cat.noticed).toBe(true);
    expect(shown).toBeGreaterThan(2.5);
  });

  it('says what to do, not just what for: a box of kittens', () => {
    const sim = start();
    sim.spawnFind('kittens');
    for (let i = 0; i < 60 * 6 && sim.shiba.behavior !== 'greet'; i++)
      sim.step(1 / 60, { ...EMPTY_INPUT, move: 1 });
    expect(choicesFor(sim)![0]).toMatchObject({
      title: 'Stand still: let her say hello',
      gain: 'kittens! much happier',
    });
  });

  it('says what to do next from where you are, and doing just that works', () => {
    const sim = start();
    sim.spawnFind('kittens');
    sim.cats[0]!.noticed = true;
    const line = () => {
      const card = cardsFor(sim)?.[0];
      return card && 'line' in card ? card.line : null;
    };
    const did = new Set<string>();
    for (let i = 0; i < 60 * 30 && !sim.cats[0]!.kittensOut; i++) {
      const says = line();
      if (says) did.add(says);
      const move = says?.startsWith('Stand') || sim.shiba.misbehaving ? 0 : 1;
      sim.step(1 / 60, { ...EMPTY_INPUT, move });
    }
    expect([...did]).toEqual(['Walk up to it', 'Stand still: Miwa says hello']);
    expect(sim.cats[0]!.kittensOut).toBe(true);
  });

  it('with somebody’s puppy: which way is home, which way isn’t, and how long it takes', () => {
    const sim = start();
    sim.weather.step = () => {};
    sim.spawnFind('puppy');
    for (let i = 0; i < 60 * 12 && !sim.company; i++)
      sim.step(1 / 60, { ...EMPTY_INPUT, move: sim.shiba.misbehaving ? 0 : 1 });
    expect(sim.takeBack).toMatchObject({ kind: 'puppy' });
    const [home, on] = choicesFor(sim)!;
    expect(home!.title).toBe('◀ Take Kinako home');
    expect(on!.title).toBe('▶ Walk on: she comes too');
    const said = parseInt(home!.cost);
    for (let i = 0; i < 60 * 4; i++) sim.step(1 / 60, { ...EMPTY_INPUT, move: -1 });
    expect(parseInt(choicesFor(sim)![0]!.cost)).toBeLessThanOrEqual(said);
    for (let i = 0; i < 60 * 30 && sim.takeBack; i++)
      sim.step(1 / 60, { ...EMPTY_INPUT, move: -1 });
    expect(sim.pupOwner!.happy).toBe(true);
    expect(sim.takeBack).toBeNull();
  });
});
