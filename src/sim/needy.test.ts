import { describe, expect, it } from 'vitest';
import { LOST_PUPPY } from './Friend';
import { clearOfDoors, GROUND_CHUNK_M, streetProp } from './street';
import { TUNING } from './tuning';
import { EMPTY_INPUT, type InputFrame, type SimEvent } from './types';
import { WalkSim } from './WalkSim';

const DT = 1 / TUNING.sim.hz;
const P = TUNING.puppy;
const S = TUNING.shy;

/** A quiet, dry street with nothing on it but what we put there. */
function street(): WalkSim {
  const sim = new WalkSim({
    seed: 4,
    scents: false,
    finds: false,
    shopWhims: false,
    snow: false,
    list: ['bakery'],
    deadline: 1e6,
  });
  sim.weather.step = () => {};
  sim.cats.length = sim.dogs.length = sim.birds.length = 0;
  sim.owner.x = sim.owner.prevX = 30;
  sim.shiba.x = sim.shiba.prevX = 30 + TUNING.shiba.trotOffset;
  sim.shiba.phaseDuration = 1e6;
  return sim;
}

type Input = (s: WalkSim) => Partial<InputFrame>;
/** On, stopping while Miwa's busy with somebody, till `until` or `max` s. */
function walk(
  sim: WalkSim,
  until: (es: SimEvent[]) => boolean,
  input: Input = () => ({}),
  max = 40,
) {
  const seen: SimEvent[] = [];
  for (let t = 0; t < max && !until(seen); t += DT) {
    const gap = Math.abs(sim.shiba.x - sim.owner.x);
    const move = !sim.shiba.misbehaving || gap > 1.4 ? 1 : 0;
    sim.step(DT, { ...EMPTY_INPUT, move, ...input(sim) });
    seen.push(...sim.drainEvents());
  }
  return seen;
}
const has = (type: SimEvent['type']) => (es: SimEvent[]) => es.some((e) => e.type === type);
const never = () => false;

describe('a lost puppy', () => {
  const found = () => {
    const sim = street();
    sim.spawnFind('puppy');
    walk(sim, has('find'));
    expect(sim.company).toMatchObject({ kind: 'puppy' });
    return sim;
  };

  it('is waiting on some walks, room about her, and whoever is calling her further back', () => {
    let lost = 0;
    let gloves = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const sim = new WalkSim({ seed });
      const pup = sim.dogs.find((d) => d.lost);
      expect(pup === undefined).toBe(sim.pupOwner === null);
      if (sim.gloveOwner) gloves++;
      if (!pup) continue;
      lost++;
      expect(pup.friend).toBe(LOST_PUPPY);
      expect(sim.gloveOwner).toBeNull(); // (one thing lost a day)
      expect(sim.friends.filter((f) => f.id === LOST_PUPPY)).toHaveLength(1);
      const back = pup.x - sim.pupOwner!.x;
      expect(back).toBeGreaterThanOrEqual(P.ownerBack[0]);
      expect(back).toBeLessThanOrEqual(P.ownerBack[1] + 2); // (a step aside from a door)
      expect(clearOfDoors(seed, sim.pupOwner!.x, 0.3, 0)).not.toBeNull();
      for (const o of [...sim.cats, ...sim.birds, ...sim.dogs])
        if (o !== pup && !('friend' in o && o.friend))
          expect(Math.abs(o.x - pup.x)).toBeGreaterThanOrEqual(P.room);
      for (const g of [0, 1].map((k) => Math.floor(pup.x / GROUND_CHUNK_M) + k)) {
        const post = streetProp(seed, g);
        if (post) expect(Math.abs(post.x - pup.x)).toBeGreaterThanOrEqual(P.roomAtPost);
      }
    }
    expect(lost).toBeGreaterThan(50);
    expect(gloves).toBeGreaterThan(30);
  });

  it('walked home: she sits down beside her person, and Miwa trusts you far more', () => {
    const sim = found();
    const { bond } = sim.shiba;
    const { treats } = sim;
    const seen = walk(sim, has('findEnd'), () => ({ move: -1 }));
    expect(seen).toContainEqual({
      type: 'findEnd',
      kind: 'puppy',
      how: 'returned',
      treats: sim.treats - treats,
      friend: LOST_PUPPY,
    });
    expect(sim.pupOwner!.happy).toBe(true);
    expect(sim.shiba.bond).toBeGreaterThan(bond + P.homeBond - 1);
    expect(sim.treats).toBe(treats + P.thanks);
    walk(sim, never, () => ({ move: 1 }), 8);
    const pup = sim.friends[0]!;
    expect(pup.state).toBe('sitting');
    expect(Math.abs(pup.x - sim.pupOwner!.x)).toBeCloseTo(P.besideThem);
  });

  it('walk on, and she trots along behind the two of you, whatever the weather', () => {
    const sim = found();
    const { bond } = sim.shiba;
    const seen = walk(sim, has('findEnd'));
    expect(seen).toContainEqual(expect.objectContaining({ kind: 'puppy', how: 'kept' }));
    expect(sim.shiba.bond).toBeLessThan(bond + 1); // (no thanks for it: company, and games)
    const pup = sim.tagalong!;
    let speed = 0;
    walk(sim, never, undefined, 5); // (she lets them go by first)
    walk(
      sim,
      never,
      (s) => {
        speed = Math.max(speed, Math.abs(pup.velocity));
        // (Never under anybody's feet as they stroll.)
        if (s.shiba.behavior === 'trot' && s.time % 1 < DT && !s.shiba.recovering)
          expect(pup.x).toBeLessThan(s.shiba.x);
        return {};
      },
      20,
    );
    expect(speed).toBeLessThanOrEqual(P.playSpeed);
    expect(sim.tagalong).toBe(pup);
    // …and if you think better of it, she goes home just the same.
    const back = walk(sim, has('findEnd'), () => ({ move: -1 }), 90);
    expect(back).toContainEqual(expect.objectContaining({ kind: 'puppy', how: 'returned' }));
    expect(sim.tagalong).toBeNull();
  });

  it('coming along, she gets Miwa playing: a bow first; let them, or tempt her off it', () => {
    for (const lure of [false, true]) {
      const sim = found();
      walk(sim, has('findEnd'));
      const seen = walk(sim, has('playBow'));
      expect(seen.at(-2) ?? seen.at(-1)).toBeDefined();
      expect(sim.shiba.behavior).toBe('zoomies');
      expect(sim.shiba.phase).toBe('tell');
      const mood = sim.shiba.mood;
      const pup = sim.tagalong!;
      let raced = 0;
      const after = walk(sim, has('behaviorEnd'), (s) => {
        raced = Math.max(raced, Math.abs(pup.velocity));
        return { move: 0, treatPressed: lure && s.tick % 80 === 0 };
      });
      const end = after.find((e) => e.type === 'behaviorEnd')!;
      if (lure) {
        expect(end.reason).toBe('treat');
        continue;
      }
      expect(end.reason).toBe('finished');
      expect(sim.shiba.mood).toBeGreaterThan(mood);
      expect(raced).toBeGreaterThan(1.5);
    }
  });

  it('left behind, she is still there when you come back', () => {
    const sim = street();
    sim.spawnFind('puppy');
    const pup = sim.dogs[0]!;
    walk(sim, () => pup.noticed);
    sim.shiba.force('trot');
    sim.shiba.phaseDuration = 1e6;
    walk(
      sim,
      () => sim.shiba.x > pup.x + P.again + 0.5,
      () => ({ move: 1 }),
    );
    expect(pup.noticed).toBe(false);
    const seen = walk(sim, has('find'), () => ({ move: sim.shiba.misbehaving ? 0 : -1 }));
    expect(has('find')(seen)).toBe(true);
  });
});

describe('a dog too shy to come out', () => {
  const waiting = (treats: number) => {
    const sim = street();
    sim.treats = treats;
    const dog = sim.spawnShyDog(2.9);
    const seen = walk(sim, has('shyWaiting'));
    expect(seen).toContainEqual({ type: 'shyWaiting', id: dog.id, left: treats });
    return { sim, dog };
  };

  it.each([1, 3])('comes out for a treat, and it means most when it is your last (%i)', (n) => {
    const { sim, dog } = waiting(n);
    const { bond } = sim.shiba;
    let t = 0;
    const seen = walk(sim, has('behaviorEnd'), () => ({ move: 0, treatPressed: t++ === 0 }));
    expect(seen).toContainEqual({ type: 'treatShared', id: dog.id, last: n === 1 });
    expect(has('treat')(seen)).toBe(false); // (not for Miwa)
    expect(has('shyOut')(seen)).toBe(true);
    expect(has('greetSniff')(seen)).toBe(true); // (and then they say hello properly)
    expect(sim.treats).toBe(n - 1);
    expect(sim.shiba.bond - bond).toBeGreaterThanOrEqual((n === 1 ? S.lastBond : S.bond) - 0.1);
    expect(dog.shy).toBe(false);
  });

  it('or keep your treats: she waits a while, less if you walk on, and lets it be', () => {
    const waits = [0, 1].map((move) => {
      const { sim, dog } = waiting(2);
      const from = sim.time;
      walk(sim, has('behaviorEnd'), () => ({ move: move as 0 | 1 }));
      expect(dog.shy).toBe(true);
      expect(sim.treats).toBe(2);
      return sim.time - from;
    });
    expect(waits[0]).toBeCloseTo(S.waits, 0);
    expect(waits[1]).toBeLessThan(3);
  });

  it('nothing in your pocket: come back with something, and it is still there', () => {
    const { sim, dog } = waiting(0);
    const seen = walk(sim, has('behaviorEnd'), () => ({
      move: 0,
      treatPressed: sim.tick % 60 === 0,
    }));
    expect(has('treatEmpty')(seen)).toBe(true);
    walk(
      sim,
      () => sim.shiba.x > dog.x + S.again + 0.5,
      () => ({ move: 1 }),
    );
    sim.treats = 1;
    const back = walk(sim, has('shyWaiting'), () => ({ move: sim.shiba.misbehaving ? 0 : -1 }));
    expect(back).toContainEqual({ type: 'shyWaiting', id: dog.id, left: 1 });
  });

  it('a treat before she gets there is for the shy one too, never for Miwa', () => {
    const sim = street();
    const dog = sim.spawnShyDog(2.9);
    const seen = walk(sim, () => sim.shyNear !== null);
    seen.push(...walk(sim, has('shyOut'), () => ({ treatPressed: sim.shyNear !== null })));
    expect(seen).toContainEqual(expect.objectContaining({ type: 'treatShared', id: dog.id }));
    expect(has('treat')(seen)).toBe(false);
    expect(dog.shy).toBe(false);
  });

  it('the button shares one as well; with none to share, it’s grey, and Miwa says hello', () => {
    for (const treats of [2, 0]) {
      const sim = street();
      sim.treats = treats;
      const dog = sim.spawnShyDog(2.9);
      walk(sim, () => sim.deed?.id === 'share');
      expect(sim.deed).toMatchObject({ id: 'share', off: treats === 0 });
      expect(sim.allows('enter')).toBe(treats > 0);
      sim.step(DT, { ...EMPTY_INPUT, enterPressed: true });
      for (let t = 0; t < 3; t += DT) sim.step(DT, EMPTY_INPUT); // (up to it you walk)
      expect(dog.treatAt !== null).toBe(treats > 0);
    }
  });

  it('is met on about half the walks', () => {
    let n = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const shy = new WalkSim({ seed }).dogs.filter((d) => d.shy);
      expect(shy.length).toBeLessThanOrEqual(1);
      n += shy.length;
    }
    expect(n).toBeGreaterThan(80);
    expect(n).toBeLessThan(150);
  });
});
