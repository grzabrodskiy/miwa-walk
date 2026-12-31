import { describe, expect, it } from 'vitest';
import type { FriendId } from './Friend';
import { giftOf } from './people';
import { TUNING } from './tuning';
import { EMPTY_INPUT, type HelloGift, type InputFrame, type SimEvent } from './types';
import { WalkSim } from './WalkSim';

const DT = 1 / TUNING.sim.hz;
const H = TUNING.hello;

/** A quiet street, with nobody about but whoever's outside the shops. */
function street(seed = 7): WalkSim {
  const sim = new WalkSim({ seed, shopWhims: false, asks: false, finds: false, wish: null });
  sim.cats.length = sim.dogs.length = sim.birds.length = sim.scentSpots.length = 0;
  sim.friends.length = 0;
  (sim as unknown as { nextPasser: number }).nextPasser = Infinity;
  sim.weather.step = () => {};
  sim.shiba.force('trot', 'active');
  sim.shiba.phaseDuration = 1e6;
  (sim as unknown as { pawAt: number }).pawAt = Infinity; // (not off her own bat)
  return sim;
}
const at = (sim: WalkSim, x: number) => {
  sim.owner.x = sim.owner.prevX = x;
  sim.shiba.x = sim.shiba.prevX = x + TUNING.shiba.trotOffset;
};
function run(sim: WalkSim, s: number, input: Partial<InputFrame> = {}): SimEvent[] {
  const seen: SimEvent[] = [];
  for (let t = 0; t < s; t += DT) {
    sim.step(DT, { ...EMPTY_INPUT, ...input });
    seen.push(...sim.drainEvents());
  }
  return seen;
}
/** Up to somebody who has this for you, and hi. */
function hello(gift: HelloGift, ready: (sim: WalkSim) => void = () => {}) {
  for (let seed = 1; seed < 60; seed++) {
    const sim = street(seed);
    const who = sim.people.find((p) => p.gift === gift && p.x > 6);
    if (!who) continue;
    ready(sim);
    at(sim, who.x - 1.6);
    const { deed } = sim;
    if (deed?.it?.kind !== 'person') continue;
    const before = {
      ...{ treats: sim.treats, strength: sim.owner.strength, mood: sim.shiba.mood },
    };
    run(sim, DT, { actPressed: true });
    const seen = run(sim, 9);
    return { sim, who, deed, before, hi: seen.find((e) => e.type === 'hello') };
  }
  throw new Error(`nobody with ${gift}`);
}

describe('saying hi', () => {
  it('to anybody outside a shop: they have what the picture over them says', () => {
    const treat = hello('treat', (s) => (s.treats = 1));
    expect(treat.deed.it!.gift).toBe('treat');
    expect(treat.hi).toMatchObject({ gift: 'treat', treats: 1 });
    expect(treat.sim.treats).toBe(2);

    const rest = hello('rest', (s) => (s.owner.strength = 40));
    expect(rest.deed.it!.gift).toBe('rest');
    expect(rest.sim.owner.strength).toBeGreaterThan(40 + H.rest - 1);

    const tip = hello('tip');
    expect(tip.deed.it!.gift).toBe('tip');
    expect(tip.sim.needs(tip.sim.tip!.kind)).toBe(true);

    const cheer = hello('cheer', (s) => (s.shiba.mood = 0.5));
    expect(cheer.sim.shiba.mood).toBeGreaterThan(cheer.before.mood + 0.07);
  });

  it('is never for nothing: what you’ve no use for is a fuss for Miwa instead', () => {
    const full = hello('treat', (s) => (s.treats = TUNING.shops.treatsMax));
    expect(full.deed.it!.gift).toBe('cheer');
    expect(full.hi).toMatchObject({ gift: 'cheer', treats: 0 });
    expect(hello('rest').deed.it!.gift).toBe('cheer'); // (not tired)
  });

  it('is once each, and they’re the same people whatever you do', () => {
    const { sim, who } = hello('cheer');
    expect(sim.deed?.it?.x).not.toBe(who.x);
    expect(giftOf(sim.seed, who.chunk)).toBe('cheer');
    const kinds = new Set(Array.from({ length: 60 }, (_, i) => giftOf(3, i)));
    expect(kinds.size).toBe(4);
  });

  it('to a cat: if you ask, she goes nicely, and it stays; if you don’t, it’s off', () => {
    const sim = street();
    at(sim, 20);
    const cat = sim.spawnCat(4, { tempting: true, runsBack: false });
    run(sim, DT);
    expect(sim.deed).toMatchObject({ id: 'hi', x: cat.x });
    run(sim, DT, { actPressed: true });
    const seen = run(sim, 8);
    expect(seen).toContainEqual({ type: 'catFriend', id: cat.id });
    expect(seen.some((e) => e.type === 'behaviorStart' && e.behavior === 'chase')).toBe(false);
    expect(cat.state).toBe('sitting');

    const other = street();
    at(other, 20);
    const shy = other.spawnCat(4, { tempting: true, runsBack: false });
    run(other, 6, { move: 1 });
    expect(shy.state).not.toBe('sitting');
  });

  it('to a dog that’s yapping: that was all it wanted', () => {
    const sim = street();
    at(sim, 20);
    const dog = sim.spawnDog(4, 'yappy');
    run(sim, DT);
    expect(sim.deed).toMatchObject({ id: 'hi', x: dog.x });
    run(sim, DT, { actPressed: true });
    const seen = run(sim, 9);
    expect(seen).toContainEqual({ type: 'dogFriend', id: dog.id, hushed: true });
    run(sim, 2);
    expect(run(sim, 8).some((e) => e.type === 'dogBark')).toBe(false);
  });
});

describe('a friend along', () => {
  const along = (who: FriendId) => {
    const sim = street();
    at(sim, 20);
    sim.shiba.mood = 0.5;
    expect(sim.spawnFind('friend', who)).toBe(true);
    const { dog } = sim.friends[0]!;
    at(sim, dog.x - 2);
    run(sim, DT, { actPressed: true });
    for (let t = 0; t < 10 && !sim.pal; t += DT) run(sim, DT);
    expect(sim.pal).toBe(who);
    return sim;
  };

  it('Mochi keeps Miwa calm: nothing takes her fancy', () => {
    const calm = along('mochi');
    calm.shiba.phaseDuration = 0;
    expect(run(calm, 25, { move: 1 }).some((e) => e.type === 'behaviorStart')).toBe(false);
    const kuro = along('kuro');
    kuro.shiba.phaseDuration = 0;
    expect(run(kuro, 25, { move: 1 }).some((e) => e.type === 'behaviorStart')).toBe(true);
  });

  it('Kuro sees off a cat before Miwa can go after it, and shuts a yapper up', () => {
    const sim = along('kuro');
    const cat = sim.spawnCat(6, { tempting: true, runsBack: false });
    const seen = run(sim, 5, { move: 1 });
    expect(seen).toContainEqual({ type: 'guarded', what: 'cat' });
    expect(seen.some((e) => e.type === 'behaviorStart' && e.behavior === 'chase')).toBe(false);
    expect(cat.state).not.toBe('sitting');
    sim.spawnDog(6, 'yappy');
    const by = run(sim, 8, { move: 1 });
    expect(by).toContainEqual({ type: 'guarded', what: 'dog' });
    expect(by.some((e) => e.type === 'dogBark')).toBe(false);
  });

  it('Goma knows where the next shop is, and takes that home with her', () => {
    const sim = along('goma');
    run(sim, 0.5);
    expect(sim.needs(sim.tip!.kind)).toBe(true);
    run(sim, TUNING.finds.stay.friend + 1);
    expect([sim.pal, sim.tip]).toEqual([null, null]);
  });

  it('Kinako cheers you both up', () => {
    const [with_, without] = [along('kinako'), along('kuro')];
    for (const sim of [with_, without]) {
      sim.shiba.mood = 0.4;
      sim.owner.strength = 30;
      run(sim, 6, { move: 1 });
    }
    expect(with_.shiba.mood).toBeGreaterThan(without.shiba.mood + 0.03);
    expect(with_.owner.strength).toBeGreaterThan(without.owner.strength + 8);
  });
});

describe('somebody walking by', () => {
  const K = H.passer;
  /** One of them on the way, `off` m ahead of her. */
  function coming(seed = 7, off = 4) {
    const sim = street(seed);
    (sim.people as unknown[]).length = 0;
    at(sim, 20);
    sim.spawnPasser();
    run(sim, DT);
    const p = sim.passer!;
    p.x = p.prevX = sim.shiba.x + off;
    return { sim, p };
  }

  it('comes from off the screen, and goes off it again', () => {
    const sim = street();
    at(sim, 20);
    sim.spawnPasser();
    run(sim, DT);
    expect(sim.passer!.x - sim.owner.x).toBeGreaterThan(K.from - 0.1);
    let last = 0;
    for (let t = 0; t < 40 && sim.passer; t += DT) {
      last = sim.passer.x;
      run(sim, DT);
    }
    expect(sim.owner.x - last).toBeGreaterThan(K.gone - 0.1);
  });

  it('stops for a hi, has something for you, and walks on', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const { sim, p } = coming(seed);
      expect(sim.deed?.it).toMatchObject({ kind: 'person', passer: p.n });
      run(sim, DT, { actPressed: true });
      let fastest = 0;
      const seen: SimEvent[] = [];
      for (let t = 0; t < 8; t += DT) {
        seen.push(...run(sim, DT));
        fastest = Math.max(fastest, Math.abs(p.x - p.prevX) / DT);
      }
      expect(seen.filter((e) => e.type === 'hello')).toMatchObject([{ chunk: null }]);
      expect(seen.map((e) => e.type)).not.toContain('leashSnap');
      expect(fastest).toBeLessThan(p.pace * 1.7); // (never slides or jumps)
      expect(p.met && p.stopAt === null).toBe(true);
      expect(sim.deed?.it?.passer).toBeUndefined(); // (once each)
    }
  });

  it('isn’t kept standing there if you walk off', () => {
    const { sim, p } = coming();
    run(sim, DT, { actPressed: true });
    run(sim, 1);
    expect(p.stopAt).not.toBeNull();
    run(sim, 3, { move: -1 });
    expect(p.stopAt).toBeNull();
    expect(p.v).toBeGreaterThan(0.5);
  });
});

describe('a cat who likes dogs', () => {
  const cat = (mood = 0.6) => {
    const sim = street();
    at(sim, 20);
    sim.shiba.mood = mood;
    return { sim, cat: sim.spawnCat(4.5, { friendly: true, tempting: true }) };
  };

  it('gets up and comes to say hello, and nobody bolts', () => {
    const { sim, cat: c } = cat();
    const from = c.x;
    const seen = [...run(sim, 1.2, { move: 1 }), ...run(sim, 12)].map((e) => e.type);
    expect(seen).toContain('catComes');
    expect(seen).toContain('catFriend');
    expect(seen).not.toContain('catFled');
    expect(seen).not.toContain('leashSnap');
    expect(Math.abs(c.x - from)).toBeGreaterThan(0.3);
  });

  it('stays put when Miwa’s in a mood, but a scream’s too much for anybody', () => {
    const { sim, cat: c } = cat(0.05);
    const x = c.x;
    const seen = [...run(sim, 1.2, { move: 1 }), ...run(sim, 3)].map((e) => e.type);
    expect(seen).not.toContain('catComes');
    expect(c.x).toBe(x);
    run(sim, 1, { screamPressed: true });
    expect(c.state).not.toBe('sitting');
  });

  it('is some of them, not most, and always the same ones on a street', () => {
    let friendly = 0;
    let all = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const { cats } = new WalkSim({ seed });
      expect(new WalkSim({ seed }).cats.map((c) => c.traits)).toEqual(cats.map((c) => c.traits));
      all += cats.length;
      friendly += cats.filter((c) => c.traits.friendly).length;
    }
    expect(friendly / all).toBeGreaterThan(0.3);
    expect(friendly / all).toBeLessThan(0.5);
  });
});
