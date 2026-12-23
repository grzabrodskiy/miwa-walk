import { describe, expect, it } from 'vitest';
import { FIND_KINDS, type FindKind } from './Finds';
import { FRIEND_IDS, type FriendId } from './Friend';
import { streetProp, GROUND_CHUNK_M } from './street';
import { TUNING } from './tuning';
import { EMPTY_INPUT, type InputFrame, type SimEvent } from './types';
import { WalkSim } from './WalkSim';

const DT = 1 / TUNING.sim.hz;
const F = TUNING.finds;

/** A quiet street (nothing about but what we put there), Miwa just short of a post. */
function street(kind: FindKind, who?: FriendId): WalkSim {
  for (let seed = 1; ; seed++) {
    const sim = new WalkSim({
      seed,
      scents: false,
      finds: false,
      shopWhims: false,
      list: ['bakery'],
      deadline: 1e6,
    });
    if (sim.weather.raining || !streetProp(seed, 1)) continue;
    sim.cats.length = sim.dogs.length = sim.birds.length = 0;
    const post = sim.scentSpots.find((s) => s.x > GROUND_CHUNK_M)!;
    const at = post.x - 3;
    sim.owner.x = sim.owner.prevX = at - TUNING.shiba.trotOffset;
    sim.shiba.x = sim.shiba.prevX = at;
    sim.shiba.phaseDuration = 1e6; // (no whims of her own while we're looking)
    expect(sim.spawnFind(kind, who)).toBe(true);
    return sim;
  }
}

/** Walks on, stopping while she's busy (that's saying yes), till `until` or `max` s. */
function walk(
  sim: WalkSim,
  until: (e: SimEvent[]) => boolean,
  input: (s: WalkSim) => Partial<InputFrame> = () => ({}),
  max = 30,
): SimEvent[] {
  const seen: SimEvent[] = [];
  for (let t = 0; t < max && !until(seen); t += DT) {
    const gap = Math.abs(sim.shiba.x - sim.owner.x);
    const go = !sim.shiba.misbehaving || gap > 1.4;
    sim.step(DT, { ...EMPTY_INPUT, move: go ? 1 : 0, ...input(sim) });
    seen.push(...sim.drainEvents());
  }
  return seen;
}
const has = (type: SimEvent['type']) => (es: SimEvent[]) => es.some((e) => e.type === type);
const ended = (es: SimEvent[]) => es.find((e) => e.type === 'findEnd');

describe('surprises', () => {
  it.each(FIND_KINDS)('letting her have her way turns up: %s', (kind) => {
    const sim = street(kind);
    const mood = sim.shiba.mood;
    const seen = walk(sim, has('find'));
    expect(seen.find((e) => e.type === 'find')).toMatchObject({ kind });
    // There was a tell first, and she's happier for it.
    expect(seen.findIndex((e) => e.type === 'behaviorTell')).toBeLessThan(
      seen.findIndex((e) => e.type === 'find'),
    );
    expect(sim.shiba.mood).toBeGreaterThan(mood);
  });

  it.each(FIND_KINDS)('calling her off means missing it: %s', (kind) => {
    const sim = street(kind);
    // (Call until she comes; she always has a chance to refuse.)
    const seen = walk(
      sim,
      (es) => es.some((e) => e.type === 'behaviorEnd') || has('find')(es),
      (s) => ({ callPressed: s.shiba.misbehaving && s.shiba.phase === 'tell' && s.tick % 5 === 0 }),
    );
    const called = seen.some((e) => e.type === 'behaviorEnd' && e.reason === 'called');
    if (called) {
      const later = walk(sim, has('find'), undefined, 4);
      expect(has('find')(later)).toBe(false);
    }
  });

  it('nothing tempts her while she has company, and it goes after a while', () => {
    for (const kind of ['ball', 'butterfly', 'pigeon', 'friend'] as const) {
      const sim = street(kind);
      sim.weather.step = () => {}; // (dry)
      walk(sim, has('find'));
      sim.spawnCat(6, { tempting: true });
      sim.shiba.phaseDuration = 0; // (her own whims would be due, too)
      const seen = walk(sim, has('findEnd'));
      expect(seen.filter((e) => e.type === 'behaviorStart' && e.behavior !== 'snub')).toEqual([]);
      expect(seen).toContainEqual(expect.objectContaining({ type: 'catSpotted', ignored: true }));
      expect(ended(seen)).toMatchObject({ kind, how: 'done' });
      expect(sim.company).toBeNull();
    }
  });

  it('with one friend along, she is glad to see the next one, and walks on', () => {
    const sim = street('friend', 'kuro');
    sim.weather.step = () => {};
    walk(sim, has('find'));
    sim.spawnFind('friend', 'mochi');
    const mochi = sim.friends[1]!;
    const seen = walk(sim, () => sim.shiba.x > mochi.x + 1, undefined, 10);
    expect(sim.shiba.x).toBeGreaterThan(mochi.x);
    expect(seen).toContainEqual({ type: 'dogSpotted', id: mochi.dog.id, temperament: 'friendly' });
    expect(seen.filter((e) => e.type === 'reaction').map((e) => e.feeling)).toEqual(['love']);
    expect(seen.some((e) => e.type === 'behaviorStart')).toBe(false);
    expect(sim.company?.friend?.id).toBe('kuro');
  });

  it('biscuits: one more treat, never past what a pocket holds', () => {
    const sim = street('biscuits');
    const had = sim.treats;
    walk(sim, has('find'));
    expect(sim.treats).toBe(had + 1);
    const full = street('biscuits');
    full.treats = TUNING.shops.treatsMax;
    walk(full, has('find'));
    expect(full.treats).toBe(TUNING.shops.treatsMax);
  });

  it('a scream or a treat, and she lets go of what is in her mouth', () => {
    for (const press of [{ screamPressed: true }, { treatPressed: true }]) {
      const sim = street('ball');
      walk(sim, has('find'));
      const seen = walk(sim, has('findEnd'), () => press, 2);
      expect(ended(seen)).toMatchObject({ kind: 'ball', how: 'dropped' });
    }
  });

  it('the kittens stay put, and hide for good from a scream', () => {
    const sim = street('kittens');
    const cat = sim.cats[0]!;
    const x = cat.x;
    walk(
      sim,
      () => false,
      () => ({ screamPressed: true }),
      6,
    );
    expect(cat.x).toBe(x);
    expect(cat.kittensHid).toBe(true);
    expect(cat.kittensOut).toBe(false);
  });

  it.each(FRIEND_IDS)('%s trots just ahead of her, never through her, then goes home', (who) => {
    const sim = street('friend', who);
    sim.weather.step = () => {};
    const friend = sim.friends[0]!;
    expect(friend.id).toBe(who);
    const home = sim.dogs[0]!.x;
    const seen = walk(sim, has('find'));
    expect(seen.find((e) => e.type === 'find')).toMatchObject({ kind: 'friend', friend: who });
    let far = 0;
    for (let t = 0; t < 12; t += DT) {
      sim.step(DT, { ...EMPTY_INPUT, move: 1 });
      const step = Math.abs(friend.x - friend.prevX);
      expect(step).toBeLessThanOrEqual(F.friend.maxSpeed * DT + 1e-9); // (no jumps)
      if (t > 4) expect(friend.x - sim.shiba.x).toBeGreaterThan(0.8);
      far = Math.max(far, friend.x - home);
    }
    expect(far).toBeGreaterThan(8);
    for (let t = 0; t < 40; t += DT) sim.step(DT, EMPTY_INPUT);
    expect(friend.state).toBe('sitting');
    expect(friend.x).toBe(home);
  });

  it('a friend on every walk, now and then all four; each as often as the others, never twice', () => {
    const N = 600;
    const met = new Map<FriendId, number>();
    const atLeast = [0, 0, 0, 0];
    for (let seed = 1; seed <= N; seed++) {
      const { friends } = new WalkSim({ seed });
      const ids = friends.map((f) => f.id);
      expect(new Set(ids).size).toBe(ids.length);
      ids.forEach((_, i) => atLeast[i]!++);
      for (const id of ids) met.set(id, (met.get(id) ?? 0) + 1);
      // Early enough to be met, with room for each to say hello.
      expect(Math.min(...friends.map((f) => f.x))).toBeLessThan(F.firstFriendWithin[1] + 3);
      const xs = friends.map((f) => f.x).sort((a, b) => a - b);
      xs.slice(1).forEach((x, i) => expect(x - xs[i]!).toBeGreaterThan(6));
    }
    F.friendsAbout.forEach((p, i) => expect(Math.abs(atLeast[i]! / N - p)).toBeLessThan(0.06));
    const each = [...met.values()].reduce((a, b) => a + b, 0) / FRIEND_IDS.length;
    for (const id of FRIEND_IDS) expect(met.get(id)! / each).toBeCloseTo(1, 0);
  });

  it('the glove goes back to whoever lost it, for a thank-you', () => {
    let tried = 0;
    for (let seed = 1; seed < 400 && tried < 5; seed++) {
      const sim = new WalkSim({ seed, shopWhims: false, deadline: 1e6 });
      const post = sim.scentSpots.find((s) => s.find === 'glove');
      if (!post) {
        expect(sim.gloveOwner).toBeNull();
        continue;
      }
      tried++;
      // Far enough on that they're not on screen yet, close enough to carry it to.
      const ahead = sim.gloveOwner!.x - post.x;
      expect(ahead).toBeGreaterThanOrEqual(F.gloveOwnerAhead[0]);
      expect(ahead).toBeLessThan(F.gloveOwnerAhead[1] + 3);
      sim.weather.step = () => {};
      sim.cats.length = sim.dogs.length = sim.birds.length = 0;
      sim.friends.length = 0;
      sim.shiba.x = sim.shiba.prevX = post.x - 2.6;
      sim.owner.x = sim.owner.prevX = sim.shiba.x - 1.3;
      walk(sim, has('find'));
      const had = sim.treats;
      const seen = walk(sim, has('findEnd'), undefined, 40);
      expect(ended(seen)).toMatchObject({ kind: 'glove', how: 'returned' });
      expect(sim.gloveOwner!.happy).toBe(true);
      expect(sim.treats).toBe(had + 1);
    }
    expect(tried).toBe(5);
  });

  it('hides a few on every street, never two alike, and moves nothing else', () => {
    let total = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const sim = new WalkSim({ seed });
      const plain = new WalkSim({ seed, finds: false });
      const kinds = [
        ...sim.scentSpots.flatMap((s) => (s.find ? [s.find] : [])),
        ...sim.cats.filter((c) => c.kittens).map(() => 'kittens'),
        ...sim.birds.filter((b) => b.rider).map(() => 'pigeon'),
        ...sim.dogs.flatMap((d) => (d.friend ? [d.friend] : [])),
      ];
      expect(new Set(kinds).size).toBe(kinds.length);
      total += kinds.length;
      const layout = (s: WalkSim) =>
        [s.cats, s.dogs.filter((d) => !d.friend), s.birds].map((l) => l.map((o) => o.x));
      expect(layout(sim)).toEqual(layout(plain));
      expect(sim.list).toEqual(plain.list);
    }
    expect(total / 200).toBeGreaterThan(3);
  });
});
