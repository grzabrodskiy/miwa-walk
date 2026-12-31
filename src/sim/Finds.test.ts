import { describe, expect, it, vi } from 'vitest';
import { FIND_KINDS, type FindKind } from './Finds';
import { type Friend, FRIEND_IDS, type FriendId } from './Friend';
import { clearOfDoors, GROUND_CHUNK_M, streetProp } from './street';
import { KITTEN_STEPS } from './Kitten';
import { NO_PAST } from './past';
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
    const there = sim.spawnFind(kind, who);
    if (!there && kind === 'wallet') continue; // (nobody further on whose it could be)
    expect(there).toBe(true);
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
/** To within reach of what the sign's about, either way along the street. */
const upTo = (sim: WalkSim) =>
  walk(
    sim,
    () => sim.special !== null && sim.inReach(sim.special),
    () => ({ move: sim.special && sim.special.x < sim.owner.x ? -1 : 1 }),
    20,
  );
const has = (type: SimEvent['type']) => (es: SimEvent[]) => es.some((e) => e.type === type);
/** Stood there, pressing the button when it's for something. */
const press = (sim: WalkSim) => ({ move: 0 as const, actPressed: sim.deed !== null });
const ended = (es: SimEvent[]) => es.find((e) => e.type === 'findEnd');

/** What you pressed for, by what came of it. */
const KITTEN_DONE: Partial<Record<Extract<SimEvent, { type: 'kitten' }>['what'], string>> = {
  poster: 'poster',
  prints: 'prints',
  told: 'witness',
  found: 'hiding',
  home: 'witness', // (the girl: whoever it's to be handed to)
};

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

  it.each(FIND_KINDS)('luring her off means missing it: %s', (kind) => {
    const sim = street(kind);
    const seen = walk(sim, has('behaviorEnd'), (s) => ({
      treatPressed: s.shiba.misbehaving && s.shiba.phase === 'tell',
    }));
    const lured = seen.some((e) => e.type === 'behaviorEnd' && e.reason === 'treat');
    expect(lured).toBe(true);
    if (lured) {
      const later = walk(sim, has('find'), undefined, 4);
      expect(has('find')(later)).toBe(false);
    }
  });

  it('nothing tempts her while she has company, and it goes after a while', () => {
    for (const kind of ['ball', 'butterfly', 'pigeon', 'friend'] as const) {
      const sim = street(kind, 'mochi'); // (of her friends, she's the calming one)
      sim.weather.step = () => {}; // (dry)
      walk(sim, has('find'));
      sim.spawnCat(6, { tempting: true });
      sim.shiba.phaseDuration = 0; // (her own whims would be due, too)
      const seen = walk(sim, has('findEnd'), undefined, F.stay.friend + 5);
      expect(seen.filter((e) => e.type === 'behaviorStart' && e.behavior !== 'snub')).toEqual([]);
      expect(seen).toContainEqual(expect.objectContaining({ type: 'catSpotted', ignored: true }));
      expect(ended(seen)).toMatchObject({ kind, how: 'done' });
      expect(sim.company).toBeNull();
    }
  });

  describe('two friends', () => {
    /** Kuro met, and Mochi `off` m on from Miwa. */
    const pair = (off: number, along: boolean) => {
      const sim = street('friend', 'kuro');
      sim.weather.step = () => {};
      sim.shiba.heelLeft = 1e6; // (no whims of her own)
      if (along) walk(sim, has('find'));
      else sim.dogs[0]!.noticed = true; // (she walks straight past him)
      sim.spawnFind('friend', 'mochi');
      const [kuro, mochi] = sim.friends as [Friend, Friend];
      Object.assign(mochi.dog, { x: sim.shiba.x + off });
      mochi.x = mochi.prevX = mochi.home = mochi.dog.x;
      return { sim, kuro, mochi };
    };

    it.each([
      ['along with her', true, 1],
      ['along with her, and she stops to watch', true, 0],
      ['following on behind', false, 1],
      ['sitting just down the street', false, 1],
    ])('%s: noses, a bow each, and a chase there and back', (how, along, move) => {
      const { sim, kuro, mochi } = pair(along ? 5 : how.startsWith('s') ? 14 : 22, along);
      const seen: SimEvent[] = [];
      const moves = new Set<string>();
      let speeds = 0;
      let apart = Infinity;
      let nearest = Infinity;
      const bowed = (es: SimEvent[]) => es.filter((e) => e.type === 'playBow').length;
      for (let t = 0; t < 45 && !(mochi.played && !sim.play); t += DT) {
        const run = move || !sim.play;
        sim.step(DT, { ...EMPTY_INPUT, move: run ? 1 : 0 });
        seen.push(...sim.drainEvents());
        for (const f of [kuro, mochi]) {
          expect(f.x - f.prevX).toBeCloseTo(f.velocity * DT, 6); // (nothing jumps)
          speeds = Math.max(speeds, Math.abs(f.velocity));
          if (f.move) moves.add(f.move);
        }
        if (sim.play && !move && bowed(seen) === 2)
          nearest = Math.min(nearest, Math.abs(kuro.x - sim.shiba.x)); // (come to show her)
        if (sim.play) apart = Math.min(apart, Math.abs(kuro.x - mochi.x));
      }
      expect(seen).toContainEqual({ type: 'friendsMeet', guest: 'kuro', host: 'mochi' });
      const bows = seen.flatMap((e) => (e.type === 'playBow' ? [e.id] : []));
      expect(bows.sort()).toEqual([kuro.dog.id, mochi.dog.id].sort()); // (one each)
      expect([...moves].sort()).toEqual(['bow', 'run', 'sniff', 'watch']);
      expect(speeds).toBeLessThanOrEqual(F.play.runner);
      expect(apart).toBeGreaterThan(0.8); // (never through each other)
      if (!move) expect(nearest).toBeLessThan(2.5);
      // Then each back to what they were doing.
      expect(mochi.state).toBe('home');
      expect(kuro.state).toBe(along ? 'along' : 'home');
      expect([kuro.mate, mochi.mate, kuro.move, mochi.move]).toEqual([null, null, null, null]);
      for (let t = 0; t < 60; t += DT) sim.step(DT, EMPTY_INPUT);
      for (const f of [kuro, mochi]) expect([f.state, f.x]).toEqual(['sitting', f.dog.x]);
    });

    it('rain breaks it up, and they run for home', () => {
      const { sim, kuro, mochi } = pair(5, true);
      walk(sim, has('friendsMeet'));
      vi.spyOn(sim.weather, 'raining', 'get').mockReturnValue(true);
      sim.step(DT, EMPTY_INPUT);
      expect(sim.play).toBeNull();
      expect([kuro.state, mochi.state]).toEqual(['home', 'home']);
    });

    it('one following turns for home if she comes back their way', () => {
      const { sim, kuro } = pair(40, false);
      for (let t = 0; t < 12; t += DT) sim.step(DT, { ...EMPTY_INPUT, move: 1 });
      expect(kuro.state).toBe('following');
      expect(sim.shiba.x - kuro.x).toBeGreaterThan(5); // (out of sight)
      for (let t = 0; t < 6; t += DT) sim.step(DT, { ...EMPTY_INPUT, move: -1 });
      expect(['home', 'sitting']).toContain(kuro.state);
    });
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

  it('the kittens stay put, and hide from a scream; a while later she can go and see', () => {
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
    walk(sim, () => sim.special?.hiding === false, undefined, F.kittensHide + 8);
    expect(has('find')(walk(sim, has('find'), press, 12))).toBe(true);
  });

  it.each(FRIEND_IDS)('%s trots just ahead of her, never through her, then goes home', (who) => {
    const sim = street('friend', who);
    sim.weather.step = () => {};
    const friend = sim.friends[0]!;
    expect(friend.id).toBe(who);
    const home = sim.dogs[0]!.x;
    const seen = walk(sim, has('find'));
    expect(seen.find((e) => e.type === 'find')).toMatchObject({ kind: 'friend', friend: who });
    // (Nothing else about to stop for.)
    sim.shiba.phaseDuration = 1e6;
    sim.scentSpots.length = sim.cats.length = 0;
    let far = 0;
    for (let t = 0; t < 12; t += DT) {
      sim.step(DT, { ...EMPTY_INPUT, move: 1 });
      const step = Math.abs(friend.x - friend.prevX);
      expect(step).toBeLessThanOrEqual(F.friend.maxSpeed * DT + 1e-9); // (no jumps)
      if (t > 4) expect(friend.x - sim.shiba.x).toBeGreaterThan(0.8);
      far = Math.max(far, friend.x - home);
    }
    expect(far).toBeGreaterThan(8);
    for (let t = 0; t < F.stay.friend + 25; t += DT) sim.step(DT, EMPTY_INPUT);
    expect(friend.state).toBe('sitting');
    expect(friend.x).toBe(home);
  });

  it('a friend on every walk, now and then all four; each as often as the others, never twice', () => {
    const N = 600;
    const met = new Map<FriendId, number>();
    const atLeast = [0, 0, 0, 0];
    for (let seed = 1; seed <= N; seed++) {
      const all = new WalkSim({ seed }).friends;
      expect(new Set(all.map((f) => f.id)).size).toBe(all.length);
      const friends = all.filter((f) => !f.dog.lost); // (that's another story: needy.test.ts)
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

  /** Miwa with a glove she's just found, on five streets where somebody's lost one. */
  function* withGlove(): Generator<WalkSim> {
    for (let seed = 1, tried = 0; tried < 5; seed++) {
      const sim = new WalkSim({ seed, shopWhims: false, deadline: 1e6, snow: false });
      const post = sim.scentSpots.find((s) => s.find === 'glove');
      expect(sim.gloveOwner === null).toBe(!post);
      if (!post) continue;
      tried++;
      // Back the way they came: passed already, off screen by now, close enough to go back to.
      const back = post.x - sim.gloveOwner!.x;
      expect(back).toBeGreaterThanOrEqual(F.gloveOwnerBack[0]);
      expect(back).toBeLessThan(F.gloveOwnerBack[1] + 3);
      expect(sim.gloveOwner!.x).toBeGreaterThan(0);
      sim.weather.step = () => {};
      sim.cats.length = sim.dogs.length = sim.birds.length = 0;
      sim.friends.length = 0;
      sim.shiba.x = sim.shiba.prevX = post.x - 2.6;
      sim.owner.x = sim.owner.prevX = sim.shiba.x - 1.3;
      walk(sim, has('find'));
      expect(sim.company?.kind).toBe('glove');
      yield sim;
    }
  }

  it('the glove can go back to whoever lost it: treats, and a lot of trust', () => {
    for (const sim of withGlove()) {
      const { treats } = sim;
      const { bond } = sim.shiba;
      const seen = walk(
        sim,
        has('findEnd'),
        () => ({ move: -1, actPressed: sim.deed?.id === 'give' }),
        40,
      );
      expect(ended(seen)).toMatchObject({ kind: 'glove', how: 'returned' });
      expect(sim.gloveOwner!.happy).toBe(true);
      expect(sim.treats).toBe(Math.min(TUNING.shops.treatsMax, treats + F.gloveThanks));
      expect(sim.shiba.bond).toBeGreaterThan(bond + 10);
    }
  });

  it('…or walk on, and it’s hers: no going back, no thanks, and she trusts you less', () => {
    for (const sim of withGlove()) {
      const { treats } = sim;
      const { bond } = sim.shiba;
      const seen = walk(sim, has('findEnd'), () => ({ move: 1 }), 40);
      expect(ended(seen)).toMatchObject({ kind: 'glove', how: 'kept' });
      expect(sim.gloveOwner!.happy).toBe(false);
      expect(sim.treats).toBe(treats);
      expect(sim.shiba.bond).toBeLessThan(bond - 5);
    }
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
      // (But for the pigeons right where a lost puppy's sitting: they've flown.)
      const pup = sim.dogs.find((d) => d.lost)?.x ?? Infinity;
      const birds = (s: WalkSim) => s.birds.filter((b) => Math.abs(b.x - pup) >= TUNING.puppy.room);
      const layout = (s: WalkSim) =>
        [
          // (But for the cat with the kittens, who's moved her box out of the doorway.)
          s.cats.filter((_, i) => !sim.cats[i]!.kittens),
          s.dogs.filter((d) => !d.friend),
          birds(s),
        ].map((l) => l.map((o) => o.x));
      expect(layout(sim)).toEqual(layout(plain));
      expect(sim.list).toEqual(plain.list);
    }
    expect(total / 200).toBeGreaterThan(3);
  });

  it('never puts the kittens’ box in the way of a door, a post or anybody else', () => {
    let boxes = 0;
    for (let seed = 1; seed <= 300; seed++) {
      const sim = new WalkSim({ seed });
      const cat = sim.cats.find((c) => c.kittens);
      if (!cat) continue;
      boxes++;
      expect(clearOfDoors(seed, cat.x, TUNING.finds.boxHalf, 0)).toBe(cat.x);
      expect(cat.prevX).toBe(cat.x);
      for (const p of [...sim.scentSpots, ...sim.people])
        expect(Math.abs(p.x - cat.x)).toBeGreaterThan(TUNING.finds.boxHalf);
    }
    expect(boxes / 300).toBeGreaterThan(TUNING.finds.kittensChance - 0.08);
  });

  it.each(['glove', 'biscuits', 'ball', 'butterfly', 'kittens', 'puppy'] as const)(
    'press the button by it and she goes, even past it with other things on her mind: %s',
    (kind) => {
      const sim = street(kind);
      sim.weather.step = () => {}; // (dry)
      // (She'd let it go: the post read, the dog or the cat looked at already.)
      for (const p of sim.scentSpots) if (p.find) p.read = true;
      for (const o of [...sim.cats, ...sim.dogs]) o.noticed = true;
      expect(walk(sim, () => sim.special !== null, undefined, 8)).toBeDefined();
      expect(sim.special).toMatchObject({ kind });
      const { x } = sim.special!;
      const by = walk(
        sim,
        () => sim.shiba.x > x + 0.6,
        () => ({ move: 1 }),
        10,
      );
      expect(has('find')(by)).toBe(false); // (walking on is a no)
      // (Standing about isn't asking for anything.)
      const stood = walk(
        sim,
        () => false,
        () => ({ move: 0 }),
        3,
      );
      expect(has('find')(stood)).toBe(false);
      expect(sim.special).toMatchObject({ kind });
      const word = { butterfly: 'meet', kittens: 'meet', puppy: 'help' } as Record<string, string>;
      expect(sim.deed).toMatchObject({ id: word[kind] ?? 'fetch' });
      expect(sim.allows('act')).toBe(true);
      const seen = walk(sim, has('find'), press, 12);
      expect(seen).toContainEqual(expect.objectContaining({ type: 'find', kind }));
      expect(sim.special).toBeNull();
    },
  );

  it('a friend along or not, she’ll look at the kittens; for a glove, the friend goes home', () => {
    for (const kind of ['kittens', 'glove'] as const) {
      const sim = street('friend', 'mochi');
      sim.weather.step = () => {};
      walk(sim, has('find'));
      expect(sim.company?.kind).toBe('friend');
      sim.spawnFind(kind);
      for (const o of sim.cats) o.noticed = true;
      upTo(sim);
      expect(sim.special).toMatchObject({ kind });
      const seen = walk(
        sim,
        (es) => es.some((e) => e.type === 'find' && e.kind === kind),
        press,
        12,
      );
      expect(seen).toContainEqual(expect.objectContaining({ type: 'find', kind }));
      expect(sim.company?.kind).toBe(kind === 'glove' ? 'glove' : 'friend');
    }
  });

  it('pressed, she goes at once; from further off, you walk up to it first', () => {
    const sim = street('kittens');
    sim.cats[0]!.noticed = true;
    for (let i = 0; i < 6; i++) sim.barred.add(i); // (no doors in the way)
    walk(sim, () => sim.special !== null, undefined, 8);
    expect(sim.inReach(sim.special!)).toBe(false);
    const tap = { move: 0, actPressed: true } as const;
    const far = Math.abs(sim.special!.x - sim.owner.x);
    sim.step(DT, { ...EMPTY_INPUT, ...tap });
    expect(has('kittensSpotted')(sim.drainEvents())).toBe(false);
    expect(sim.seeing).toMatchObject({ kind: 'kittens' });
    const seen = walk(sim, has('find'), () => ({ move: 0 }), 12);
    expect(has('kittensSpotted')(seen) && has('find')(seen)).toBe(true);
    expect(Math.abs(sim.cats[0]!.x - sim.owner.x)).toBeLessThan(far);

    const close = street('kittens');
    close.cats[0]!.noticed = true;
    upTo(close);
    close.step(DT, { ...EMPTY_INPUT, ...tap });
    expect(has('kittensSpotted')(close.drainEvents())).toBe(true);
  });

  /** Everything there's an arrow over, on real streets, passed without ever letting go of the walk. */
  it.each([1, 21, 41])(
    'an arrow means the button’s lit, and pressing it works even if you never stop walking (streets from %d)',
    (first) => {
      const pressed: Record<string, number> = {};
      const failed: string[] = [];
      for (let seed = first; seed < first + 20; seed++) {
        // (A different bit of the kitten's story on each.)
        const kitten = { step: KITTEN_STEPS[seed % KITTEN_STEPS.length]!, walks: 1 };
        const past = { ...NO_PAST, kitten };
        const sim = new WalkSim({ seed, deadline: 1e6, past, knows: () => seed % 4 === 0 });
        const tried = new Set<number>();
        let on: { kind: string; x: number; t: number } | null = null;
        for (let t = 0; t < 90; t += DT) {
          const { special: it, deed } = sim;
          // (A door you're at has the button to itself, and so has whatever you owe somebody.)
          if (it && !it.hiding && !sim.asking && !sim.seeing && !sim.doorNearby && !sim.takeBack)
            expect(deed, `${seed}: ${it.kind}`).not.toBeNull();
          const go = !on && !!deed?.it && !deed.off && !tried.has(deed.it.x);
          if (go) {
            on = { kind: deed.it!.kind, x: deed.it!.x, t };
            tried.add(on.x);
            pressed[on.kind] = (pressed[on.kind] ?? 0) + 1;
          }
          sim.step(DT, { ...EMPTY_INPUT, move: 1, actPressed: go });
          const done = sim
            .drainEvents()
            .some(
              (e) =>
                (e.type === 'find' && e.kind === on?.kind) ||
                (e.type === 'treatShared' && on?.kind === 'shy') ||
                (e.type === 'hello' && on?.kind === 'person') ||
                (e.type === 'dogFriend' && on?.kind === 'dog') ||
                (e.type === 'catFriend' && on?.kind === 'cat') ||
                (e.type === 'ask' && e.how === 'agreed' && on?.kind === 'swap') ||
                (e.type === 'kitten' && on?.kind === KITTEN_DONE[e.what]) ||
                (on && ['photo', 'gossip'].includes(on.kind) && sim.asking),
            );
          if (go && on?.kind === 'swap') expect(sim.visit, `${seed}: Help is no door`).toBeNull();
          if (on && (done || sim.asking || sim.visit)) on = null;
          else if (on && t - on.t > 14) {
            failed.push(`${seed}: ${on.kind}`);
            on = null;
          }
        }
      }
      expect(Object.keys(pressed).length).toBeGreaterThan(8);
      const n = Object.values(pressed).reduce((a, b) => a + b, 0);
      expect(failed.length / n, failed.join(', ')).toBeLessThan(0.03);
    },
  );

  it('having said yes, you can still walk off: let go, and walk on', () => {
    const sim = street('ball');
    sim.weather.step = () => {};
    walk(
      sim,
      () => sim.deed?.it !== undefined,
      () => ({ move: 1 }),
      8,
    );
    sim.step(DT, { ...EMPTY_INPUT, move: 1, actPressed: true });
    walk(
      sim,
      () => Math.abs(sim.special!.x - sim.owner.x) < F.standWithin - 0.3,
      () => ({ move: 1 }),
      5,
    );
    expect(sim.seeing).not.toBeNull();
    expect(sim.shiba.behavior).toBe('scent');
    sim.step(DT, EMPTY_INPUT);
    sim.step(DT, { ...EMPTY_INPUT, move: 1 });
    expect(sim.seeing).toBeNull();
  });

  it('lured off it, she isn’t sent straight back; ask again, and she goes', () => {
    const sim = street('ball');
    sim.weather.step = () => {};
    walk(sim, has('scentSpotted'), () => ({ move: 1 }), 8);
    walk(
      sim,
      () => false,
      () => ({ move: 0, treatPressed: sim.shiba.behavior === 'scent' }),
      0.8,
    );
    const seen = walk(
      sim,
      () => false,
      () => ({ move: 0 }),
      1,
    );
    expect(seen.filter((e) => e.type === 'scentSpotted').length).toBeLessThanOrEqual(1);
    upTo(sim);
    expect(has('find')(walk(sim, has('find'), press, 30))).toBe(true);
  });
});
