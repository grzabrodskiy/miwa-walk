import { describe, expect, it } from 'vitest';
import type { BehaviorId } from '@/sim/types';
import { EMPTY_INPUT } from '@/sim/types';
import { WalkSim } from '@/sim/WalkSim';
import { TUNING } from '@/sim/tuning';
import type { FindKind } from '@/sim/Finds';
import { cardsFor, choicesFor } from './choices';

const start = () => {
  const sim = new WalkSim({ seed: 31, shopWhims: false, people: false, finds: false, wish: null });
  sim.cats.length = sim.dogs.length = sim.birds.length = 0;
  sim.weather.start = Infinity;
  sim.shiba.force('trot', 'active');
  sim.shiba.phaseDuration = 999;
  return sim;
};
/** The minutes in "takes 3 min". */
const min = (cost: string) => parseInt(cost.replace('takes ', ''));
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
    expect(during(start(), 'scent')[0]!.gain).toBe('she’s happier');
    expect(during(start(), 'plant')[0]!.gain).not.toContain('happier');
  });

  it('tells the truth about a scream: scares it off; out of breath, it’s a treat', () => {
    const sim = start();
    sim.spawnCat(6, { tempting: true, runsBack: false });
    sim.step(1 / 60, { ...EMPTY_INPUT });
    expect(choicesFor(sim)![1]).toMatchObject({
      gain: 'scares it off',
      cost: 'can’t scream again for 2 min',
    });
    sim.shiba.screamCooldown = 7;
    expect(choicesFor(sim)![1]).toMatchObject({ act: 'treat' });
  });

  it('counts the treats, down to the last', () => {
    const sim = start();
    expect(during(sim, 'plant')[1]!.cost).toBe(`uses 1 of your ${sim.treats} treats`);
    sim.treats = 1;
    expect(during(sim, 'plant')[1]!.cost).toBe('uses your last treat');
    sim.treats = 0;
    expect(during(sim, 'plant')[1]!.off).toBe(true);
  });

  it('the minutes it says are about the minutes it takes', () => {
    const sim = start();
    sim.shiba.force('plant', 'active');
    const said = min(choicesFor(sim)![0]!.cost);
    const before = sim.minutesLeft;
    for (let i = 0; i < 60 * 30 && sim.shiba.behavior === 'plant'; i++)
      sim.step(1 / 60, { ...EMPTY_INPUT });
    expect(sim.shiba.behavior).not.toBe('plant');
    expect(Math.abs(before - sim.minutesLeft - said)).toBeLessThan(0.75);
  });

  it('says how long a treat lasts, and it’s less the fuller she is', () => {
    const sim = start();
    expect(during(sim, 'plant')[1]!.gain).toBe('she behaves for 2 min');
    sim.shiba.appetite = 0.5;
    expect(during(sim, 'plant')[1]!.gain).toBe('she behaves for 1 min');
    sim.shiba.appetite = 0;
    expect(during(sim, 'plant')[1]!.gain).toBe('she behaves for ½ min');
  });

  it('a cat she hasn’t seen: scream or chance it; nothing to say once she’s seen it', () => {
    const sim = start();
    const cat = sim.spawnCat(6, { tempting: true, runsBack: false });
    sim.step(1 / 60, { ...EMPTY_INPUT });
    expect(choicesFor(sim)!.map((c) => c.title)).toEqual(['Cat ahead: walk on', 'Scream']);
    cat.noticed = true;
    expect(choicesFor(sim)).toBeNull();
  });

  it('never offers two ways to the same thing: what one card gives, the other costs', () => {
    const all: BehaviorId[] = [
      ...(['sniff', 'scent', 'greet', 'paw', 'zoomies', 'snowDive', 'pullAhead'] as const),
      ...(['pullBack', 'plant', 'flop', 'chase', 'shopPull'] as const),
    ];
    for (const id of all) {
      const cards = during(start(), id);
      expect(new Set(cards.map((c) => c.gain)).size, id).toBe(cards.length);
      expect(new Set(cards.map((c) => c.cost)).size, id).toBe(cards.length);
      expect(cards.filter((c) => c.gain.includes('happier')).length, id).toBeLessThan(2);
    }
  });

  it('walking on while she hangs back is called what it is, and costs what it says', () => {
    const sim = start();
    sim.shiba.force('plant', 'active');
    sim.shiba.phaseDuration = 999;
    const { mood } = sim.shiba;
    const { strength } = sim.owner;
    for (let i = 0; i < 60 * 4; i++) sim.step(1 / 60, { ...EMPTY_INPUT, move: 1 });
    expect(choicesFor(sim)![0]!.title).toBe('Drag her along');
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
      title: 'Let her say hello',
      gain: 'kittens! she’s much happier',
    });
  });

  it.each(['glove', 'biscuits', 'ball', 'butterfly', 'kittens', 'puppy'] as FindKind[])(
    'says which button as soon as there’s an arrow, and pressing it there works: %s',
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
        const card = cardsFor(sim)?.[0];
        const says = card && !('act' in card) ? card.title.replace(/^.*! /, '') : '';
        if (says.includes(' and Miwa will')) said.add(says.replace(/ and Miwa will.*/, ''));
        const enterPressed = says.startsWith('Press');
        const move = enterPressed || sim.shiba.misbehaving ? 0 : 1;
        sim.step(1 / 60, { ...EMPTY_INPUT, move, enterPressed });
        found = sim.drainEvents().some((e) => e.type === 'find' && e.kind === kind);
      }
      const word = { butterfly: 'Meet', kittens: 'Meet', puppy: 'Help' } as Record<string, string>;
      expect([...said]).toEqual([`Press ${word[kind] ?? 'Fetch'}`]);
      expect(found).toBe(true);
    },
  );

  it('the gentleman outside a shop: what he has, what he’d like, and to take it to him', () => {
    const sim = new WalkSim({ seed: 42, shopWhims: false, finds: false, wish: null, asks: false });
    sim.cats.length = sim.dogs.length = sim.birds.length = 0;
    sim.weather.start = Infinity;
    sim.shiba.force('trot', 'active');
    (sim as unknown as { pawAt: number }).pawAt = Infinity;
    const ask = sim.spawnAsk('swap')!;
    sim.owner.x = sim.owner.prevX = ask.x;
    sim.shiba.x = sim.shiba.prevX = ask.x + TUNING.shiba.trotOffset;
    sim.step(1 / 60, { ...EMPTY_INPUT });
    const [buy, on] = choicesFor(sim)!;
    expect(buy).toMatchObject({ act: 'enter' });
    expect(buy!.title).toMatch(/^Help him: he’d like (a|some) /);
    expect(buy!.gain).toMatch(/^you get your /);
    expect(on!.title).toBe('Walk on');
    expect(sim.allows('enter')).toBe(true);
    sim.step(1 / 60, { ...EMPTY_INPUT, enterPressed: true });
    expect(cardsFor(sim)![0]!.title).toMatch(
      /^(He’d like .* Go to the door [◀▶]|Press Buy to get him .*)$/,
    );
    ask.got = true;
    expect(cardsFor(sim)![0]).toMatchObject({
      title: expect.stringMatching(/^Press Give to swap the .* for your /) as string,
      press: true,
    });
  });

  it('with somebody’s puppy: which way is home, which way isn’t, and how long it takes', () => {
    const sim = start();
    sim.weather.step = () => {};
    sim.spawnFind('puppy');
    for (let i = 0; i < 60 * 12 && !sim.company; i++)
      sim.step(1 / 60, { ...EMPTY_INPUT, move: sim.shiba.misbehaving ? 0 : 1 });
    expect(sim.takeBack).toMatchObject({ kind: 'puppy' });
    const [home, on] = choicesFor(sim)!;
    expect(home!.title).toBe('◀ Take the puppy home');
    expect(on!.title).toBe('▶ Walk on with the puppy');
    const said = min(home!.cost);
    for (let i = 0; i < 60 * 4; i++) sim.step(1 / 60, { ...EMPTY_INPUT, move: -1 });
    expect(min(choicesFor(sim)![0]!.cost)).toBeLessThanOrEqual(said);
    for (let i = 0; i < 60 * 30 && sim.takeBack; i++)
      sim.step(1 / 60, { ...EMPTY_INPUT, move: -1 });
    expect(sim.pupOwner!.happy).toBe(true);
    expect(sim.takeBack).toBeNull();
  });
});
