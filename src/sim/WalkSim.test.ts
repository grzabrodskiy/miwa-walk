import { describe, expect, it } from 'vitest';
import { BEHAVIORS } from './behaviors';
import { GROUND_CHUNK_M, streetProp } from './street';
import { DURATIONS, TUNING } from './tuning';
import { createSnapshot, EMPTY_INPUT, type InputFrame, type SimEvent } from './types';
import type { CatTraits } from './Cat';
import type { Breed } from './NpcDog';
import {
  doorAt,
  DOOR_W,
  FACADE_CHUNK_M,
  nearestDoor,
  nearestShelter,
  shopAt,
  underAwning,
} from './street';
import { fitDeadline, rollList, WalkSim, type WalkSimOptions } from './WalkSim';

const DT = 1 / TUNING.sim.hz;
const input = (over: Partial<InputFrame> = {}): InputFrame => ({ ...EMPTY_INPUT, ...over });

function run(sim: WalkSim, seconds: number, frame: (t: number) => InputFrame): void {
  const ticks = Math.round(seconds / DT);
  for (let i = 0; i < ticks; i++) sim.step(DT, frame(i * DT));
}

/** A walk without scent stops (they'd get in the way of what each test is about). */
const walk = (opts: WalkSimOptions) =>
  new WalkSim({ scents: false, people: false, wish: null, ...opts });

describe('WalkSim', () => {
  it('is deterministic for the same seed and inputs', () => {
    const script = (t: number) =>
      input({
        move: t % 7 < 5 ? 1 : 0,
        petPressed: Math.abs((t % 4) - 2) < DT / 2,
        treatPressed: Math.abs(t - 10) < DT / 2,
      });
    const a = walk({ seed: 1234 });
    const b = walk({ seed: 1234 });
    run(a, 60, script);
    run(b, 60, script);
    expect(a.snapshotInto(createSnapshot())).toEqual(b.snapshotInto(createSnapshot()));
    expect(a.owner.strength).toBe(b.owner.strength);
    expect(a.shiba.bond).toBe(b.shiba.bond);
    expect(a.rng.getState()).toBe(b.rng.getState());
  });

  it('never lets the leash stretch past its length', () => {
    const sim = walk({ seed: 9 });
    let maxDistance = 0;
    run(sim, 120, (t) => {
      maxDistance = Math.max(maxDistance, sim.leash.distance);
      return input({ move: t % 10 < 6 ? 1 : 0 });
    });
    expect(maxDistance).toBeLessThanOrEqual(TUNING.leash.length + 1e-6);
  });

  it('dragging a planted shiba drains strength and slows the owner', () => {
    const free = walk({ seed: 2 });
    free.shiba.force('lured', 'active');
    run(free, 6, () => input({ move: 1 }));

    const dragged = walk({ seed: 2 });
    dragged.shiba.force('plant', 'active');
    dragged.shiba.phaseDuration = 999;
    // ~2.4 s to reach the end of the leash, then ~3.6 s of dragging.
    run(dragged, 6, () => input({ move: 1 }));

    expect(dragged.owner.strength).toBeLessThan(TUNING.owner.maxStrength - 10);
    expect(dragged.owner.x).toBeLessThan(free.owner.x);
  });

  describe('walk durations', () => {
    it('short and long only change how long the list is: same street, same Miwa, same pace', () => {
      for (let seed = 1; seed <= 20; seed++) {
        const walks = DURATIONS.map((duration) => new WalkSim({ seed, duration, soldOuts: false }));
        const [short, normal, long] = walks as [WalkSim, WalkSim, WalkSim];
        expect(short.list.length).toBeLessThan(normal.list.length);
        expect(normal.list.length).toBeLessThan(long.list.length);
        for (const sim of walks) {
          expect(sim.list).toHaveLength(TUNING.durations[sim.duration].count);
          // The same animals along the street, and the same Miwa.
          expect(sim.cats.map((c) => c.x)).toEqual(normal.cats.map((c) => c.x));
          expect(sim.dogs.map((d) => d.x)).toEqual(normal.dogs.map((d) => d.x));
          expect(sim.shiba.mood).toBe(normal.shiba.mood);
          // The deadline fitted with the same slack: a longer list just gets more time.
          const kinds = sim.list.map((e) => e.kind);
          expect(sim.deadline).toBeCloseTo(fitDeadline(seed, kinds).seconds);
        }
      }
    });

    it('defaults to normal', () => {
      expect(new WalkSim({ seed: 3 }).duration).toBe('normal');
    });
  });

  describe('out of breath', () => {
    it('Miwa leads, back the way you came: the owner follows her, whatever you press', () => {
      const sim = walk({ seed: 41, shopWhims: false });
      sim.cats.length = 0;
      sim.dogs.length = 0;
      sim.birds.length = 0;
      sim.shiba.force('pullAhead', 'active');
      sim.shiba.phaseDuration = 999;
      sim.owner.strength = 3;
      // Hold back against her pull until the strength gives out.
      for (let t = 0; t < 10 && !sim.owner.exhausted; t += DT) sim.step(DT, input());
      expect(sim.owner.exhausted).toBe(true);
      const x0 = sim.owner.x;
      run(sim, 5, () => input({ move: 1 })); // (walking on: ignored; she turns, passes you, leads)
      expect(sim.owner.x).toBeLessThan(x0 - 0.8); // (following her back: lost ground)
      expect(sim.owner.heading).toBe(-1);
      expect(sim.owner.walking).toBe(true);
      // Caught her breath: you're back in charge.
      for (let t = 0; t < 20 && sim.owner.exhausted; t += DT) sim.step(DT, input());
      expect(sim.owner.exhausted).toBe(false);
      const x1 = sim.owner.x;
      run(sim, 1.5, () => input({ move: 1 }));
      expect(sim.owner.x).toBeGreaterThan(x1 + 0.5);
    });
  });

  describe('input buffer', () => {
    it('Enter pressed just before the door is in range still goes in; long before, it does not', () => {
      const atShop = (seed: number) => {
        const sim = walk({ seed, shopWhims: false });
        sim.cats.length = 0;
        sim.dogs.length = 0;
        sim.birds.length = 0;
        return { sim, door: doorAt(seed, 2).x };
      };
      const early = (lead: number) => {
        const { sim, door } = atShop(5);
        const range = TUNING.shops.enterRange;
        sim.owner.x = sim.owner.prevX = door - range - 0.02;
        sim.shiba.x = sim.shiba.prevX = sim.owner.x + TUNING.shiba.trotOffset;
        sim.step(DT, input({ enterPressed: true, move: 1 }));
        for (let t = 0; t < lead; t += DT) sim.step(DT, input({ move: 1 }));
        return sim;
      };
      expect(early(0.15).visit).not.toBeNull();
      const { sim, door } = atShop(5);
      // Somewhere well clear of every door's range (pressed there, nothing happens).
      let x = door - TUNING.shops.enterRange - 0.5;
      while (nearestDoor(5, x, TUNING.shops.enterRange + 0.5)) x -= 0.1;
      sim.owner.x = sim.owner.prevX = x;
      sim.shiba.x = sim.shiba.prevX = x + TUNING.shiba.trotOffset; // (Miwa with her)
      sim.step(DT, input({ enterPressed: true }));
      run(sim, 0.4, () => input());
      expect(sim.visit).toBeNull();
    });

    it('coming out of a door she doubled back to, she turns the way she was going', () => {
      // `hold`: the direction held while she's in the shop (0 = nothing).
      const exitHeading = (hold: -1 | 0 | 1) => {
        const sim = walk({ seed: 5, shopWhims: false });
        sim.cats.length = 0;
        sim.dogs.length = 0;
        sim.birds.length = 0;
        const door = doorAt(5, 2).x;
        // Walking on (heading +1), just past the door: she turns back to go in.
        sim.owner.x = sim.owner.prevX = door + 0.6;
        sim.shiba.x = sim.shiba.prevX = sim.owner.x + TUNING.shiba.trotOffset;
        sim.owner.heading = 1;
        sim.step(DT, input({ enterPressed: true }));
        expect(sim.visit).not.toBeNull();
        sim.visit!.balk = false;
        let backToDoor = 0;
        for (let t = 0; t < 30 && sim.visit; t += DT) {
          if (sim.visit.phase === 'approach' && (sim.owner.heading as number) === -1) backToDoor++;
          sim.step(DT, input({ move: sim.visit?.phase === 'out' ? hold : 0 }));
          if (sim.visit?.phase === 'out' && sim.visit.t > 0.5)
            return { h: sim.owner.heading, backToDoor };
        }
        throw new Error('never came out');
      };
      const r = exitHeading(0);
      expect(r.backToDoor).toBeGreaterThan(0); // (she did turn back to reach it)
      expect(r.h).toBe(1); // ... and comes out facing on, not back where she came from
      expect(exitHeading(-1).h).toBe(-1); // holding the other way: that way
    });

    it('walks to the door at a walking pace and stops on it (no slow-motion creep)', () => {
      for (const from of [0.25, 0.6, 1.5]) {
        for (const dir of [-1, 1]) {
          const sim = walk({ seed: 5, shopWhims: false });
          sim.cats.length = 0;
          sim.dogs.length = 0;
          sim.birds.length = 0;
          const door = doorAt(5, 2).x;
          sim.owner.x = sim.owner.prevX = door + dir * from;
          sim.shiba.x = sim.shiba.prevX = sim.owner.x - dir * TUNING.shiba.trotOffset;
          sim.step(DT, input({ enterPressed: true }));
          expect(sim.visit?.phase).toBe('approach');
          let t = 0;
          let lastV = sim.owner.velocity;
          while (Math.abs(sim.owner.x - door) > 1e-6 && t < 3) {
            sim.step(DT, input());
            t += DT;
            // She eases up to speed like any walk (no standing jump to full pace)...
            expect(Math.abs(sim.owner.velocity - lastV)).toBeLessThanOrEqual(
              TUNING.owner.accel * DT + 1e-9 + (Math.abs(sim.owner.x - door) < 1e-6 ? 1 : 0),
            );
            // ... and once up to it, each step short of the door is at a real walking
            // speed (only the last, which lands her on it, is shorter).
            if (
              t > TUNING.shops.approachMinSpeed / TUNING.owner.accel + DT &&
              Math.abs(sim.owner.x - door) > 1e-6
            )
              expect(Math.abs(sim.owner.velocity)).toBeGreaterThanOrEqual(
                TUNING.shops.approachMinSpeed - 1e-9,
              );
            lastV = sim.owner.velocity;
          }
          expect(Math.abs(sim.owner.x - door)).toBeLessThan(1e-6);
          // Brisk: no longer than walking it at the slowest pace allowed.
          expect(t).toBeLessThan(from / TUNING.shops.approachMinSpeed + 0.3);
        }
      }
    });
  });

  describe('holding firm', () => {
    /** A cat ahead, a tempting one; `still`: standing from the start, else walking on. */
    const chaseWalk = (still: boolean) => {
      const sim = walk({ seed: 21, shopWhims: false });
      sim.cats.length = 0;
      sim.dogs.length = 0;
      sim.birds.length = 0;
      sim.shiba.phaseDuration = 999;
      sim.spawnCat(2.8, { tempting: true, runsBack: false });
      const moodBefore = sim.shiba.mood;
      const bondBefore = sim.shiba.bond;
      const events: string[] = [];
      for (let t = 0; t < 3; t += DT) {
        sim.step(DT, input({ move: still ? 0 : 1 }));
        for (const e of sim.drainEvents())
          if (e.type === 'heldFirm' || e.type === 'behaviorEnd' || e.type === 'leashSnap')
            events.push(e.type === 'behaviorEnd' ? `end:${e.reason}` : e.type);
      }
      return { sim, events, moodBefore, bondBefore };
    };

    it('standing still as she bolts: stopped dead at the end of the leash, no hard feelings', () => {
      const { sim, events, moodBefore, bondBefore } = chaseWalk(true);
      expect(events).toContain('heldFirm');
      expect(events).toContain('end:held');
      expect(sim.shiba.behavior).not.toBe('chase');
      // (Only her slow drift toward her baseline moves it.)
      expect(sim.shiba.mood).toBeGreaterThanOrEqual(moodBefore - 0.02 - 3 * TUNING.shiba.moodDrift);
      expect(sim.shiba.bond).toBeGreaterThan(bondBefore);
      expect(sim.shiba.recoverKind ?? 'over').not.toBe('huff');
    });

    it('still walking: the same lunge carries on into a chase', () => {
      const { events } = chaseWalk(false);
      expect(events).not.toContain('heldFirm');
      expect(events).toContain('leashSnap');
    });
  });

  describe('recover', () => {
    const kindAfter = (setup: (sim: WalkSim) => void, frame: () => InputFrame, seconds = 8) => {
      const sim = walk({ seed: 11, shopWhims: false });
      sim.cats.length = 0;
      sim.dogs.length = 0;
      sim.birds.length = 0;
      setup(sim);
      for (let t = 0; t < seconds; t += DT) {
        sim.step(DT, frame());
        for (const e of sim.drainEvents()) if (e.type === 'recover') return { sim, kind: e.kind };
      }
      return { sim, kind: null };
    };

    it('pulled out of it: a huff; a flop she gets up from: a shake; petted for being good: proud', () => {
      const sim = walk({ seed: 3, shopWhims: false });
      sim.weather.start = Infinity;
      sim.shiba.force('trot', 'active');
      sim.shiba.earnPraise();
      sim.step(DT, input({ petPressed: true }));
      for (let t = 0; t < 8 && sim.pet; t += DT) sim.step(DT, input());
      expect(sim.shiba.recoverKind).toBe('proud');
      const flop = kindAfter(
        (sim) => {
          sim.shiba.force('flop', 'active');
          sim.shiba.phaseDuration = 0.5;
        },
        () => input(),
      );
      expect(flop.kind).toBe('shake');
      const pulled = kindAfter(
        (sim) => {
          sim.shiba.force('sniff', 'active');
          sim.shiba.phaseDuration = 999;
        },
        () => input({ move: 1 }),
        15,
      );
      expect(pulled.kind).toBe('huff');
    });

    it('a treat needs no beat; nor does the end of a good trot', () => {
      const sim = walk({ seed: 12, treats: 2 });
      sim.shiba.force('plant', 'active');
      sim.step(DT, input({ treatPressed: true }));
      expect(sim.drainEvents().some((e) => e.type === 'recover')).toBe(false);
      expect(sim.shiba.recovering).toBe(false);
    });

    it('nothing new sets her off mid-beat: a cat right ahead waits till she is over it', () => {
      const sim = walk({ seed: 13, shopWhims: false });
      sim.cats.length = 0;
      sim.dogs.length = 0;
      sim.birds.length = 0;
      sim.shiba.force('flop', 'active');
      sim.shiba.phaseDuration = 0.1;
      run(sim, 0.2, () => input());
      expect(sim.shiba.recovering).toBe(true);
      sim.spawnCat(2.6, { tempting: true }); // (in sight, outside its flee radius)
      sim.step(DT, input());
      expect(sim.shiba.behavior).toBe('trot'); // (beat: lets it pass)
      run(sim, TUNING.recover.shake + 0.1, () => input());
      expect(sim.shiba.recovering).toBe(false);
      expect(sim.shiba.behavior).toBe('chase'); // (over it: there's a cat!)
    });
  });

  describe('scent spots', () => {
    /** A walk with no other distractions, Miwa trotting, and one fresh spot `ahead` m on. */
    const scentWalk = (seed: number, ahead = 3) => {
      const sim = new WalkSim({ seed, shopWhims: false });
      sim.cats.length = 0;
      sim.dogs.length = 0;
      sim.birds.length = 0;
      sim.weather.start = Infinity;
      const at = sim.shiba.x + ahead;
      for (const s of sim.scentSpots) s.fresh = false;
      sim.scentSpots.push({
        x: at,
        kind: 'hydrant',
        fresh: true,
        read: false,
        find: null,
        found: false,
      });
      sim.shiba.phaseDuration = 999; // (no other whims in the way)
      return { sim, at };
    };

    it('are the lamp posts and hydrants the street draws', () => {
      const sim = new WalkSim({ seed: 9 });
      expect(sim.scentSpots.length).toBeGreaterThan(30);
      for (const s of sim.scentSpots.slice(0, 10)) {
        const p = streetProp(9, Math.floor(s.x / GROUND_CHUNK_M));
        expect(p?.x).toBe(s.x);
      }
      expect(sim.scentSpots.some((s) => s.fresh)).toBe(true);
      expect(sim.scentSpots.some((s) => !s.fresh)).toBe(true);
    });

    it('she goes to a fresh one ahead and reads it, standing at the post', () => {
      const { sim, at } = scentWalk(3);
      let reading = false;
      for (let t = 0; t < 8 && !reading; t += DT) {
        sim.step(DT, input({ move: 1 }));
        reading =
          sim.shiba.behavior === 'scent' &&
          sim.shiba.phase === 'active' &&
          Math.abs(sim.shiba.x - (at - TUNING.scent.noseGap)) < TUNING.scent.readAt;
      }
      expect(reading).toBe(true);
    });

    it('letting her finish makes her happier; she reads each spot once', () => {
      const { sim } = scentWalk(4, 1.8); // (in reach: the owner stands still)
      sim.shiba.mood = 0.5;
      sim.shiba.bond = 43; // (her baseline mood: 0.5, so only the scent moves it)
      let ended: string | null = null;
      for (let t = 0; t < 12 && !ended; t += DT) {
        sim.step(DT, input());
        for (const e of sim.drainEvents())
          if (e.type === 'behaviorEnd' && e.behavior === 'scent') ended = e.reason;
      }
      expect(ended).toBe('finished');
      expect(sim.shiba.mood).toBeGreaterThan(0.5 + TUNING.scent.mood * 0.8);
      expect(sim.scentSpots.at(-1)!.read).toBe(true);
    });

    it('a call moves her on', () => {
      const { sim } = scentWalk(5, 1.8);
      run(sim, 1.5, () => input()); // (spotted, on her way)
      expect(sim.shiba.behavior).toBe('scent');
      sim.step(DT, input({ treatPressed: true }));
      expect(sim.shiba.behavior).toBe('lured');
    });

    it('no reward for straining at a post she never reached', () => {
      const { sim } = scentWalk(7, 2.35);
      sim.shiba.mood = 0.5;
      sim.owner.x -= 1.5; // (well back: the leash can't reach the post)
      let ended = false;
      for (let t = 0; t < 12 && !ended; t += DT) {
        sim.step(DT, input());
        for (const e of sim.drainEvents()) if (e.type === 'behaviorEnd') ended = true;
      }
      expect(ended).toBe(true);
      expect(sim.shiba.mood).toBeLessThan(0.5 + TUNING.scent.mood * 0.5);
    });

    it('stale posts and a recent sniff leave her be', () => {
      const { sim } = scentWalk(6);
      sim.scentSpots.at(-1)!.fresh = false;
      run(sim, 4, () => input({ move: 1 }));
      expect(sim.shiba.behavior).not.toBe('scent');
    });
  });

  describe('the flop', () => {
    it('is heavier to drag than a plant', () => {
      const ownerAfterDrag = (id: 'plant' | 'flop') => {
        const sim = walk({ seed: 2 });
        sim.shiba.force(id, 'active');
        sim.shiba.phaseDuration = 999;
        run(sim, 6, () => input({ move: 1 }));
        return sim.owner.x;
      };
      expect(ownerAfterDrag('flop')).toBeLessThan(ownerAfterDrag('plant'));
    });

    it('walking on wears her down, a flop far slower than a plant; waiting never does', () => {
      const secondsToGiveIn = (id: 'plant' | 'flop', move: 0 | 1) => {
        const sim = walk({ seed: 5 });
        sim.shiba.force(id, 'active');
        sim.shiba.phaseDuration = 999;
        let t = 0;
        for (; t < 40 && sim.shiba.behavior === id; t += DT) {
          sim.step(DT, input({ move }));
          sim.owner.strength = sim.owner.endurance; // (a fresh arm throughout)
        }
        return t;
      };
      expect(secondsToGiveIn('plant', 1)).toBeLessThan(15);
      expect(secondsToGiveIn('flop', 1)).toBeGreaterThan(secondsToGiveIn('plant', 1) * 1.3);
      expect(secondsToGiveIn('plant', 0)).toBeGreaterThanOrEqual(40);
    });

    it('a treat gets her up (she follows it)', () => {
      const sim = walk({ seed: 4, treats: 1 });
      sim.shiba.force('flop', 'active');
      sim.step(DT, input({ treatPressed: true }));
      expect(sim.shiba.behavior).toBe('lured');
    });

    it('and so does waiting: she gets up on her own', () => {
      const sim = walk({ seed: 6 });
      sim.shiba.force('flop', 'active');
      run(sim, BEHAVIORS.flop.duration[1] * TUNING.mood.grumpy.length + 0.5, () => input());
      expect(sim.shiba.behavior).not.toBe('flop');
    });

    it('is a tired, fed-up Miwa’s move: never when fresh, likeliest late and grumpy', () => {
      const u = BEHAVIORS.flop.utility;
      expect(u({ energy: 1, mood: 0.2, bond01: 0.3 })).toBe(0);
      expect(u({ energy: 0.2, mood: 0.2, bond01: 0.3 })).toBeGreaterThan(
        u({ energy: 0.2, mood: 0.9, bond01: 0.3 }),
      );
      expect(u({ energy: 0.2, mood: 0.2, bond01: 0.3 })).toBeGreaterThan(
        u({ energy: 0.7, mood: 0.2, bond01: 0.3 }),
      );
    });
  });

  it('waiting with a slack leash regenerates strength up to endurance', () => {
    const sim = walk({ seed: 3 });
    sim.shiba.force('plant', 'active');
    sim.shiba.phaseDuration = 999;
    run(sim, 6, () => input({ move: 1 }));
    const drained = sim.owner.strength;
    run(sim, 4, () => input());
    expect(sim.owner.strength).toBeGreaterThan(drained);
    expect(sim.owner.strength).toBeLessThanOrEqual(sim.owner.endurance);
    expect(sim.owner.endurance).toBeLessThan(TUNING.owner.maxStrength);
  });

  it('a treat lures a misbehaving shiba and is consumed', () => {
    const sim = walk({ seed: 4, treats: 1 });
    sim.shiba.force('pullBack', 'active');
    sim.step(DT, input({ treatPressed: true }));
    expect(sim.treats).toBe(0);
    expect(sim.shiba.behavior).toBe('lured');
    const events = sim.drainEvents();
    expect(events).toContainEqual({
      type: 'treat',
      kind: 'lure',
      left: 0,
      lasts: TUNING.treats.focusTime,
    });

    sim.step(DT, input({ treatPressed: true }));
    expect(sim.drainEvents()).toContainEqual({ type: 'treatEmpty' });
  });

  it("a double tap doesn't waste a treat; a moment later another can be given", () => {
    const sim = walk({ seed: 4, treats: 3 });
    for (let i = 0; i < 10; i++) sim.step(DT, input({ treatPressed: i % 3 === 0 }));
    expect(sim.treats).toBe(2);
    run(sim, TUNING.treats.cooldown, () => input());
    sim.step(DT, input({ treatPressed: true }));
    expect(sim.treats).toBe(1);
  });

  it('never teleports: per-tick motion stays within physical limits, even pulled about', () => {
    const sim = walk({ seed: 6 });
    sim.shiba.force('pullAhead', 'active');
    sim.shiba.phaseDuration = 999;
    const limit = TUNING.shiba.maxSpeed * DT * 1.5;
    let worst = 0;
    run(sim, 8, (t) => {
      worst = Math.max(worst, Math.abs(sim.shiba.x - sim.shiba.prevX));
      return input({ move: t % 2 < 1 ? 1 : -1 });
    });
    expect(worst).toBeLessThanOrEqual(limit);
  });

  it('emits a snap when a running shiba hits the end of a slack leash', () => {
    const sim = walk({ seed: 7 });
    sim.shiba.force('pullAhead', 'active');
    sim.shiba.phaseDuration = 999;
    let snap: { intensity: number } | undefined;
    run(sim, 3, () => {
      snap ??= sim.drainEvents().find((e) => e.type === 'leashSnap') as typeof snap;
      return input();
    });
    expect(snap).toBeDefined();
    expect(snap!.intensity).toBeGreaterThan(0);
  });

  it('walking back turns the owner around and the shiba leads the other way', () => {
    const sim = walk({ seed: 8, shopWhims: false });
    sim.birds.length = 0;
    sim.shiba.force('trot', 'active');
    sim.shiba.phaseDuration = 999;
    run(sim, 6, () => input({ move: -1 }));
    expect(sim.owner.heading).toBe(-1);
    expect(sim.owner.x).toBeLessThan(-3);
    expect(sim.shiba.x).toBeLessThan(sim.owner.x);
    expect(sim.shiba.facing).toBe(-1);
  });

  it('pulling backward with a standing owner drags the pair toward home', () => {
    const sim = walk({ seed: 5 });
    sim.shiba.force('pullBack', 'active');
    sim.shiba.phaseDuration = 999;
    run(sim, 6, () => input());
    expect(sim.owner.x).toBeLessThan(0);
    expect(sim.owner.strength).toBeLessThan(TUNING.owner.maxStrength);
  });

  it('a scream never costs her mood, and it is a while till she has breath for another', () => {
    const sim = new WalkSim({ seed: 1, wish: null });
    const { mood } = sim.shiba;
    sim.step(DT, input({ screamPressed: true }));
    expect(sim.shiba.mood).toBeCloseTo(mood, 2);
    run(sim, TUNING.scream.cooldown - 1, () => input());
    expect(sim.allows('scream')).toBe(false);
    run(sim, 1.1, () => input());
    expect(sim.allows('scream')).toBe(true);
  });

  it('treats in quick succession hold her for less and less; spaced out, for as long as ever', () => {
    const lasts = (gap: number) => {
      const sim = new WalkSim({ seed: 1, wish: null });
      return [0, 1, 2].map(() => {
        run(sim, gap, () => input());
        sim.drainEvents();
        sim.step(DT, input({ treatPressed: true }));
        const e = sim.drainEvents().find((x) => x.type === 'treat');
        return e?.type === 'treat' ? e.lasts : 0;
      });
    };
    const [a, b, c] = lasts(TUNING.treats.cooldown + 0.1);
    expect(a).toBe(TUNING.treats.focusTime);
    expect(b!).toBeLessThan(a! * 0.75);
    expect(c!).toBeLessThan(b! * 0.75);
    const spaced = lasts(TUNING.treats.fill / TUNING.treats.hungrier + 1);
    expect(spaced[2]).toBe(TUNING.treats.focusTime);
  });

  it('scream: she stops dead and yells, keeps her behavior, and has a cooldown', () => {
    const sim = walk({ seed: 5 });
    sim.shiba.force('pullAhead', 'active');
    sim.shiba.phaseDuration = 999;
    run(sim, 2, () => input({ move: 1 }));
    expect(Math.abs(sim.shiba.actualVelocity)).toBeGreaterThan(0.5);

    sim.drainEvents();
    sim.step(DT, input({ move: 1, screamPressed: true }));
    expect(sim.drainEvents().some((e) => e.type === 'scream')).toBe(true);
    expect(sim.shiba.screaming).toBe(true);

    // Braking, then stood her ground (the owner can still drag her slowly).
    run(sim, 0.6, () => input());
    expect(Math.abs(sim.shiba.velocity)).toBeLessThan(0.05);
    expect(sim.shiba.behavior).toBe('pullAhead'); // a scream never cancels a behavior

    // Pressing again is ignored until the cooldown runs out.
    sim.step(DT, input({ screamPressed: true }));
    expect(sim.drainEvents().filter((e) => e.type === 'scream')).toHaveLength(0);

    run(sim, TUNING.scream.cooldown, () => input());
    expect(sim.shiba.screaming).toBe(false);
    sim.step(DT, input({ screamPressed: true }));
    expect(sim.drainEvents().some((e) => e.type === 'scream')).toBe(true);
  });

  it("says when each verb would do nothing, and then it doesn't", () => {
    const quiet = () => {
      const sim = walk({ seed: 31, shopWhims: false });
      sim.cats.length = sim.dogs.length = sim.birds.length = 0;
      sim.shiba.force('trot', 'active');
      sim.shiba.phaseDuration = 999;
      sim.shiba.earnPraise(); // (or there'd be nothing to say)
      return sim;
    };
    const uses = [
      ['pet', 'petPressed', ['petStart']],
      ['treat', 'treatPressed', ['treat']],
      ['scream', 'screamPressed', ['scream']],
    ] as const;
    for (const [verb, press, heard] of uses) {
      const sim = quiet();
      const does = () => {
        sim.drainEvents();
        sim.step(DT, input({ [press]: true }));
        return sim.drainEvents().some((e) => (heard as readonly string[]).includes(e.type));
      };
      // It works; mashed straight after it does nothing, and said so; then it's ready again.
      for (let round = 0; round < 2; round++) {
        expect(sim.allows(verb)).toBe(true);
        expect(does()).toBe(true);
        for (let t = 0; t < 0.5; t += DT) {
          expect(sim.allows(verb)).toBe(false);
          expect(does()).toBe(false);
        }
        run(sim, TUNING.scream.cooldown + 0.5, () => input());
      }
    }
    // No petting her when she's being naughty.
    const sim = quiet();
    expect(sim.allows('pet')).toBe(true);
    sim.shiba.force('plant', 'active');
    expect(sim.allows('pet')).toBe(false);
    // No treats left; out of breath (Miwa leads); no door about.
    sim.treats = 0;
    expect(sim.allows('treat')).toBe(false);
    sim.owner.exhausted = true;
    expect(sim.allows('walk')).toBe(false);
    sim.owner.x = doorAt(31, 3).x + TUNING.shops.enterRange + 0.1;
    if (!sim.doorNearby) expect(sim.allows('enter')).toBe(false);
  });

  describe('cats', () => {
    /** A sim with no route cats, Miwa trotting, and one cat placed ahead. */
    function withCat(
      seed: number,
      ahead: number,
      opts: { bond?: number } = {},
      traits: Partial<CatTraits> = {},
    ) {
      const sim = walk({ seed, ...opts });
      sim.cats.length = 0;
      sim.shiba.force('trot', 'active');
      sim.shiba.phaseDuration = 999;
      run(sim, 1.5, () => input());
      const cat = sim.spawnCat(ahead, { tempting: true, runsBack: false, ...traits });
      sim.drainEvents();
      return { sim, cat };
    }

    /** Walking on till she's off after it (standing still would stop her dead). */
    const letHerRun = (sim: WalkSim) =>
      input({ move: sim.shiba.behavior === 'chase' && sim.shiba.phaseTime > 0.9 ? 0 : 1 });

    it('places route cats deterministically', () => {
      const a = walk({ seed: 77 }).cats.map((c) => c.x);
      const b = walk({ seed: 77 }).cats.map((c) => c.x);
      expect(a.length).toBeGreaterThan(2);
      expect(a).toEqual(b);
    });

    it('tell, sprint, cat bolts; she chases until it runs off screen', () => {
      const { sim, cat } = withCat(3, 2.8);
      const events: string[] = [];
      let maxSpeed = 0;
      let chasedWhileFleeing = 0;
      let goneGap = 0;
      run(sim, 12, () => {
        if (cat.state === 'gone' && !goneGap) goneGap = Math.abs(cat.x - sim.owner.x);
        if (cat.state === 'fleeing' && sim.shiba.behavior === 'chase') chasedWhileFleeing += DT;
        for (const e of sim.drainEvents())
          events.push(e.type === 'behaviorStart' ? `start:${e.behavior}` : e.type);
        maxSpeed = Math.max(maxSpeed, sim.shiba.actualVelocity);
        return letHerRun(sim);
      });
      expect(events.indexOf('catSpotted')).toBeGreaterThanOrEqual(0);
      expect(events.indexOf('behaviorTell')).toBeLessThan(events.indexOf('start:chase'));
      expect(events).toContain('catFled');
      expect(cat.state).toBe('gone');
      expect(goneGap).toBeGreaterThan(TUNING.cats.offscreen); // ran off screen, didn't vanish
      expect(chasedWhileFleeing).toBeGreaterThan(0.8); // she stays after it while it's in view
      expect(sim.shiba.behavior).not.toBe('chase');
      expect(maxSpeed).toBeGreaterThan(1.5); // faster than a trot...
      expect(events).toContain('leashSnap'); // ...so she hits the end of the leash hard
      // The leash still held: she never got further than its length.
      expect(sim.leash.distance).toBeLessThanOrEqual(TUNING.leash.length + 1e-6);
    });

    it('once the cat is gone she keeps straining after it for a while', () => {
      const { sim, cat } = withCat(3, 2.8);
      let goneAt = -1;
      let chaseEnd = -1;
      run(sim, 14, (t) => {
        if (cat.state === 'gone' && goneAt < 0) goneAt = t;
        if (goneAt >= 0 && chaseEnd < 0 && sim.shiba.behavior !== 'chase') chaseEnd = t;
        return goneAt < 0 ? letHerRun(sim) : input();
      });
      expect(goneAt).toBeGreaterThan(0);
      expect(chaseEnd - goneAt).toBeGreaterThan(TUNING.cats.lingerAfter * 0.8);
    });

    it('route cats vary: most tempt her, some dart back past her', () => {
      const cats = Array.from({ length: 12 }, (_, i) => walk({ seed: i + 1 }).cats).flat();
      const tempting = cats.filter((c) => c.traits.tempting).length;
      const back = cats.filter((c) => c.traits.runsBack).length;
      expect(tempting / cats.length).toBeGreaterThan(0.55);
      expect(tempting).toBeLessThan(cats.length);
      expect(back).toBeGreaterThan(0);
      expect(back).toBeLessThan(cats.length);
    });

    it('a cat that darts back past her: she wheels round and follows it', () => {
      const { sim, cat } = withCat(3, 2.8, {}, { runsBack: true });
      let turned = false;
      let ranBack = false;
      run(sim, 14, (t) => {
        if (sim.shiba.behavior === 'chase' && sim.shiba.phase === 'active') {
          turned ||= sim.shiba.facing === -1;
          ranBack ||= sim.shiba.actualVelocity < -0.5;
        }
        return input({ move: t < 1 ? 1 : 0 });
      });
      expect(cat.dir).toBe(-1);
      expect(cat.state).toBe('gone');
      expect(turned).toBe(true);
      expect(ranBack).toBe(true);
    });

    it('sometimes she just ignores a cat (snub, no chase)', () => {
      const { sim } = withCat(3, 2.8, {}, { tempting: false });
      const seen: string[] = [];
      run(sim, 3, (t) => {
        for (const e of sim.drainEvents()) if (e.type === 'behaviorStart') seen.push(e.behavior);
        return input({ move: t < 1 ? 1 : 0 });
      });
      expect(seen).toContain('snub');
      expect(seen).not.toContain('chase');
    });

    it('her scream scares cats off from afar, before she can spot them', () => {
      const { sim, cat } = withCat(3, 7);
      sim.step(DT, input({ screamPressed: true }));
      run(sim, 0.1, () => input());
      expect(cat.state).not.toBe('sitting'); // bolted (it may already be off screen)
      expect(cat.dir).toBe(1); // away from the noise
      run(sim, 8, () => input({ move: 1 }));
      expect(cat.state).toBe('gone');
      expect(sim.shiba.behavior).not.toBe('chase');
    });

    it('a cat behind her (relative to the walk) is ignored', () => {
      const { sim } = withCat(3, -3);
      run(sim, 1, () => input());
      expect(sim.shiba.behavior).toBe('trot');
    });

    it('counterplay: a treat during the chase lures her off it', () => {
      const { sim } = withCat(4, 2.8);
      run(sim, 1.0, () => input({ move: 1 }));
      expect(sim.shiba.behavior).toBe('chase');
      sim.step(DT, input({ treatPressed: true }));
      expect(sim.shiba.behavior).toBe('lured');
    });
  });

  describe('dogs', () => {
    it('a tied-up dog never sits across a shop doorway', () => {
      let dogs = 0;
      for (let seed = 1; seed <= 40; seed++) {
        const sim = walk({ seed });
        for (const dog of sim.dogs) {
          dogs++;
          const half = TUNING.dogs.tiedHalfBase + TUNING.dogs.tiedHalfPerSize * dog.size;
          const f = Math.floor(dog.x / FACADE_CHUNK_M);
          for (const j of [f - 1, f, f + 1]) {
            const d = doorAt(seed, j).x0;
            const overlaps = dog.x + half > d && dog.x - half < d + DOOR_W;
            expect(overlaps, `seed ${seed}: dog at ${dog.x.toFixed(2)}, door ${d.toFixed(2)}`).toBe(
              false,
            );
          }
        }
      }
      expect(dogs).toBeGreaterThan(40); // (still plenty of dogs about)
    });

    function withDog(
      seed: number,
      temperament: 'friendly' | 'yappy',
      mood?: number,
      breed: Breed = temperament === 'yappy' ? 'terrier' : 'collie',
    ) {
      const sim = walk({ seed });
      sim.cats.length = 0;
      sim.dogs.length = 0;
      sim.shiba.force('trot', 'active');
      sim.shiba.phaseDuration = 999;
      if (mood !== undefined) sim.shiba.mood = mood;
      run(sim, 1.5, () => input());
      const dog = sim.spawnDog(2.8, temperament, breed);
      sim.drainEvents();
      return { sim, dog };
    }

    it('places dogs deterministically, never on top of a cat', () => {
      const a = walk({ seed: 9 });
      const b = walk({ seed: 9 });
      expect(a.dogs.map((d) => [d.x, d.temperament])).toEqual(
        b.dogs.map((d) => [d.x, d.temperament]),
      );
      const total = [1, 2, 3, 4, 5].reduce((n, seed) => n + walk({ seed }).dogs.length, 0);
      expect(total).toBeGreaterThan(5);
      // (Her friends sit where there's room: see Finds.test.ts.)
      for (const d of a.dogs.filter((o) => !o.friend))
        for (const c of a.cats)
          expect(Math.abs(d.x - c.x)).toBeGreaterThanOrEqual(TUNING.dogs.minGapToCat);
    });

    it('every dog in earshot answers her scream once, the nearest first, in its own way', () => {
      const D = TUNING.dogs;
      const sim = walk({ seed: 7 });
      sim.cats.length = sim.dogs.length = sim.birds.length = sim.friends.length = 0;
      sim.shiba.force('trot', 'active');
      sim.shiba.phaseDuration = 999;
      const far = sim.spawnDog(D.earshot + 1, 'friendly', 'husky');
      const husky = sim.spawnDog(7, 'friendly', 'husky');
      const lab = sim.spawnDog(5.5, 'friendly', 'lab');
      const terrier = sim.spawnDog(4.5, 'yappy', 'terrier');
      sim.spawnFind('friend', 'goma'); // (2.9 m)
      for (const d of sim.dogs) d.noticed = true; // (she's not here to make friends)
      const { mood } = sim.shiba;
      const said = () => {
        const heard: [number, string][] = [];
        sim.step(DT, input({ screamPressed: true }));
        run(sim, 2.5, () => {
          for (const e of sim.drainEvents()) if (e.type === 'dogHeard') heard.push([e.id, e.how]);
          return input();
        });
        return heard;
      };
      const all = [
        [sim.friends[0]!.dog.id, 'join'],
        [terrier.id, 'yap'],
        [lab.id, 'startle'],
        [husky.id, 'howl'],
      ];
      expect(said()).toEqual(all);
      expect(far.answersAt).toBeNull();
      expect(sim.shiba.mood).toBeCloseTo(mood, 1); // (all in fun)
      run(sim, TUNING.scream.cooldown, () => input());
      expect(said()).toEqual(all); // …and again next time
    });

    it('a friendly dog gets a greet or a snub; letting her greet pays off', () => {
      let greets = 0;
      let snubs = 0;
      for (let seed = 1; seed <= 20; seed++) {
        const { sim } = withDog(seed, 'friendly', 0.8);
        const bond0 = sim.shiba.bond;
        const seen: string[] = [];
        let prevMood = sim.shiba.mood;
        let greetMoodGain = 0;
        run(sim, 7, () => {
          for (const e of sim.drainEvents()) {
            if (e.type === 'behaviorStart') seen.push(e.behavior);
            if (e.type === 'greetSniff') seen.push('sniffed');
            if (e.type === 'behaviorEnd' && e.behavior === 'greet')
              greetMoodGain = sim.shiba.mood - prevMood;
          }
          prevMood = sim.shiba.mood;
          return input();
        });
        if (seen.includes('greet')) {
          greets++;
          expect(seen).toContain('sniffed');
          expect(sim.shiba.bond).toBeGreaterThan(bond0);
          expect(greetMoodGain).toBeGreaterThan(0);
        } else if (seen.includes('snub')) {
          snubs++;
          expect(sim.shiba.bond).toBe(bond0); // a snub is harmless
        }
        expect(sim.leash.distance).toBeLessThanOrEqual(TUNING.leash.length + 1e-6);
      }
      expect(greets).toBeGreaterThan(5);
      expect(snubs).toBeGreaterThan(0);
      expect(greets + snubs).toBe(20);
    });

    it('she likes small dogs and is wary of big ones', () => {
      const greetRate = (breed: Breed) => {
        let greets = 0;
        let wary = 0;
        for (let seed = 1; seed <= 40; seed++) {
          const { sim } = withDog(seed, 'friendly', 0.5, breed);
          run(sim, 0.5, () => {
            for (const e of sim.drainEvents()) {
              if (e.type === 'behaviorTell' && e.behavior === 'greet') greets++;
              if (e.type === 'reaction' && e.feeling === 'wary') wary++;
            }
            return input();
          });
        }
        return { greets: greets / 40, wary: wary / 40 };
      };
      const small = greetRate('chihuahua');
      const big = greetRate('dane');
      expect(small.greets).toBeGreaterThan(0.75);
      expect(big.greets).toBeLessThan(0.4);
      expect(small.wary).toBe(0);
      expect(big.wary).toBeGreaterThan(0.5);
    });

    it('a greet ends nose to nose: she stops at the nose spot, facing the dog', () => {
      for (const breed of ['chihuahua', 'collie', 'lab'] as const) {
        for (let seed = 1; seed <= 20; seed++) {
          const { sim, dog } = withDog(seed, 'friendly', 1, breed);
          run(sim, 0.2, () => input());
          if (sim.shiba.behavior !== 'greet') continue;
          run(sim, 3, (t) => input({ move: t < 2 ? 1 : 0 }));
          expect(sim.shiba.sniffedTarget).toBe(true);
          expect(Math.abs(sim.shiba.x - dog.noseSpot(sim.shiba.x))).toBeLessThan(
            TUNING.dogs.noseTolerance,
          );
          expect(sim.shiba.facing).toBe(1);
          break;
        }
      }
    });

    it('walking on through a greet, the owner waits behind Miwa, not between the dogs', () => {
      let checked = 0;
      for (const breed of ['chihuahua', 'lab'] as const) {
        for (let seed = 1; seed <= 20; seed++) {
          const { sim, dog } = withDog(seed, 'friendly', 1, breed);
          run(sim, 0.2, () => input({ move: 1 }));
          if (sim.shiba.behavior !== 'greet') continue;
          let sniffed = false;
          run(sim, 6 + TUNING.drill.lasts, () => {
            if (sim.shiba.behavior === 'greet') {
              // Never past Miwa toward the dog (a little slack for the leash's give).
              expect(sim.owner.x).toBeLessThan(sim.shiba.x - TUNING.dogs.greetWaitGap + 0.1);
              expect(sim.owner.x).toBeLessThan(dog.x);
            }
            for (const e of sim.drainEvents()) if (e.type === 'greetSniff') sniffed = true;
            return input({ move: 1 }); // holding walk the whole time
          });
          expect(sniffed).toBe(true);
          expect(sim.shiba.behavior).not.toBe('greet'); // and then on they go
          expect(sim.owner.x).toBeGreaterThan(dog.x);
          checked++;
          break;
        }
      }
      expect(checked).toBe(2);
    });

    it('counterplay: a treat gets her off a greet, with no greet bonus', () => {
      for (let seed = 1; seed <= 20; seed++) {
        const { sim } = withDog(seed, 'friendly', 1);
        run(sim, 0.1, () => input());
        if (sim.shiba.behavior !== 'greet') continue;
        sim.shiba.bond = 95;
        sim.step(DT, input({ treatPressed: true }));
        expect(sim.shiba.behavior).toBe('lured');
        run(sim, 5, () => input());
        expect(sim.shiba.bond).toBeLessThanOrEqual(95 + 1e-9);
        return;
      }
      throw new Error('no seed produced a greet');
    });

    it('a yappy dog barks; sometimes she screams back', () => {
      let barks = 0;
      let screams = 0;
      for (let seed = 1; seed <= 20; seed++) {
        const { sim } = withDog(seed, 'yappy');
        run(sim, 4, (t) => {
          for (const e of sim.drainEvents()) {
            if (e.type === 'dogBark') barks++;
            if (e.type === 'scream') screams++;
          }
          return input({ move: t < 2 ? 1 : 0 }); // walking past it
        });
      }
      expect(barks).toBeGreaterThanOrEqual(20);
      expect(screams).toBeGreaterThan(3);
      expect(screams).toBeLessThan(20);
    });
  });

  describe('reactions', () => {
    /** Feelings she shows in the first `seconds` after meeting a distraction. */
    function feelings(sim: WalkSim, seconds: number, move: 0 | 1 = 0): string[] {
      const out: string[] = [];
      run(sim, seconds, (t) => {
        for (const e of sim.drainEvents()) if (e.type === 'reaction') out.push(e.feeling);
        return input({ move: t < 2 ? move : 0 });
      });
      return out;
    }
    function fresh(seed: number, mood = 0.6) {
      const sim = walk({ seed });
      sim.cats.length = 0;
      sim.dogs.length = 0;
      sim.shiba.force('trot', 'active');
      sim.shiba.phaseDuration = 999;
      sim.shiba.mood = mood;
      run(sim, 1, () => input());
      sim.drainEvents();
      return sim;
    }

    it('cats: excited if it tempts her, ignore if not', () => {
      const a = fresh(1);
      a.spawnCat(2.8, { tempting: true });
      expect(feelings(a, 0.5)).toEqual(['excited']);
      const b = fresh(1);
      b.spawnCat(2.8, { tempting: false });
      expect(feelings(b, 0.5)).toEqual(['ignore']);
    });

    it('friendly dogs: love for small ones, curious for bigger ones, wary or ignore when she snubs', () => {
      const seen = new Map<string, Set<string>>();
      for (const breed of ['chihuahua', 'collie', 'dane'] as const) {
        const set = new Set<string>();
        for (let seed = 1; seed <= 30; seed++) {
          const sim = fresh(seed, 0.5);
          sim.spawnDog(2.8, 'friendly', breed);
          const f = feelings(sim, 0.5);
          expect(f).toHaveLength(1); // exactly one reaction per dog
          set.add(f[0]!);
        }
        seen.set(breed, set);
      }
      expect(seen.get('chihuahua')!.has('love')).toBe(true);
      expect(seen.get('chihuahua')!.has('curious')).toBe(false);
      expect(seen.get('collie')!.has('curious')).toBe(true);
      expect(seen.get('collie')!.has('ignore')).toBe(true);
      expect(seen.get('dane')!.has('wary')).toBe(true);
      expect(seen.get('dane')!.has('ignore')).toBe(false);
    });

    it("a yappy dog's first bark: she screams back or is startled, never both", () => {
      let startled = 0;
      let screams = 0;
      for (let seed = 1; seed <= 20; seed++) {
        const sim = fresh(seed);
        sim.spawnDog(2.8, 'yappy');
        const f = feelings(sim, 3, 1);
        for (const e of f) if (e === 'startled') startled++;
        const s = sim.shiba.screamCooldown > 0 ? 1 : 0;
        screams += s;
        expect(f.filter((x) => x === 'startled').length + s).toBe(1);
      }
      expect(startled).toBeGreaterThan(2);
      expect(screams).toBeGreaterThan(2);
    });

    it('every yap at her costs her mood', () => {
      const sim = fresh(5);
      sim.shiba.mood = 0.6;
      sim.shiba.bond = 71; // (baseline 0.6: only the yapping moves it)
      sim.spawnDog(1, 'yappy');
      let barks = 0;
      run(sim, 4, () => {
        for (const e of sim.drainEvents()) if (e.type === 'dogBark') barks++;
        return input();
      });
      expect(barks).toBeGreaterThan(1);
      // (less what drifted back toward her baseline over the 4 s)
      const drift = 4 * TUNING.shiba.moodDrift;
      expect(sim.shiba.mood).toBeLessThan(0.6 - barks * TUNING.dogs.barkMood * 0.8 + drift);
    });
  });

  describe('rain', () => {
    /** A dry sim with Miwa out in the open, `gap` m short of an awning (or nowhere near one). */
    function inTheOpen(seed: number, nearShelter: boolean) {
      const sim = walk({ seed });
      sim.cats.length = 0;
      sim.dogs.length = 0;
      sim.birds.length = 0;
      sim.weather.start = Infinity;
      for (let x = 10; x < 400; x += 0.25) {
        if (underAwning(seed, x)) continue;
        const spot = nearestShelter(seed, x, TUNING.rain.seekRange);
        const ok = nearShelter
          ? spot !== null && spot - x > 1 && spot - x < 3 // ahead: she won't pass the umbrella
          : spot === null;
        if (!ok) continue;
        sim.shiba.x = sim.shiba.prevX = x;
        sim.owner.x = sim.owner.prevX = x - TUNING.shiba.trotOffset;
        break;
      }
      sim.shiba.force('trot', 'active');
      sim.shiba.phaseDuration = 999;
      sim.shiba.mood = 0.6;
      run(sim, 0.5, () => input());
      sim.drainEvents();
      return sim;
    }

    it('weather is seeded: same seed same shower, and some walks stay dry', () => {
      const a = walk({ seed: 21 });
      const b = walk({ seed: 21 });
      expect([a.weather.start, a.weather.end]).toEqual([b.weather.start, b.weather.end]);
      let dry = 0;
      for (let seed = 1; seed <= 40; seed++) if (walk({ seed }).weather.start === Infinity) dry++;
      expect(dry).toBeGreaterThan(2);
      expect(dry).toBeLessThan(25);
    });

    it('she runs for the nearest awning, says "brr", and sits tight under it', () => {
      const sim = inTheOpen(3, true);
      sim.weather.forceShower(sim.time, 30);
      const seen: string[] = [];
      run(sim, 8, () => {
        for (const e of sim.drainEvents()) if (e.type === 'reaction') seen.push(e.feeling);
        return input();
      });
      expect(seen).toContain('wet');
      expect(sim.shiba.behavior).toBe('takeCover');
      expect(sim.sheltered).toBe(true);
      run(sim, 10, () => input());
      expect(sim.sheltered).toBe(true); // she stays put while it pours
    });

    it('when it stops she comes out and shakes off', () => {
      const sim = inTheOpen(3, true);
      sim.weather.forceShower(sim.time, 12);
      const types: string[] = [];
      run(sim, 12 + TUNING.rain.ramp + 2, () => {
        for (const e of sim.drainEvents()) types.push(e.type);
        return input();
      });
      expect(types).toContain('rainStart');
      expect(types).toContain('rainStop');
      expect(types).toContain('shakeOff');
      expect(sim.shiba.behavior).not.toBe('takeCover');
    });

    it('the drill: she stands for it, once, and trots on', () => {
      const sim = inTheOpen(3, true);
      sim.weather.forceShower(sim.time, 12);
      let drills = 0;
      let still = true;
      let after = false;
      run(sim, 12 + TUNING.rain.ramp + 8, () => {
        for (const e of sim.drainEvents()) if (e.type === 'shakeOff' && e.wet) drills++;
        if (sim.shiba.behavior === 'drill' && sim.shiba.phaseTime > 0.3)
          still &&= Math.abs(sim.shiba.actualVelocity) < 0.1;
        after ||= drills > 0 && sim.shiba.behavior === 'trot';
        return input();
      });
      expect(drills).toBe(1);
      expect(still).toBe(true);
      expect(after).toBe(true);
    });

    it('and after a dog or a cat, mostly; not after every one', () => {
      let drills = 0;
      for (let seed = 1; seed <= 30; seed++) {
        const sim = walk({ seed, shopWhims: false, finds: false, people: false, wish: null });
        sim.weather.step = () => {};
        sim.cats.length = sim.dogs.length = sim.birds.length = 0;
        sim.shiba.force('trot', 'active');
        sim.spawnDog(3, 'friendly');
        sim.shiba.mood = 1;
        const kinds: string[] = [];
        run(sim, 16, () => {
          for (const e of sim.drainEvents()) if (e.type === 'shakeOff') kinds.push(`${e.wet}`);
          return input({ move: sim.shiba.behavior === 'trot' ? 1 : 0 });
        });
        expect(kinds.length).toBeLessThan(2);
        if (kinds[0] === 'false') drills++;
      }
      expect(drills).toBeGreaterThan(8);
    });

    it('with no awning in reach she stays out in it, and her mood sinks', () => {
      const sim = inTheOpen(3, false);
      const dry = inTheOpen(3, false);
      sim.weather.forceShower(sim.time, 30);
      run(sim, 10, () => input());
      run(dry, 10, () => input());
      expect(sim.shiba.behavior).not.toBe('takeCover');
      expect(sim.shiba.mood).toBeLessThan(dry.shiba.mood - 0.05);
    });

    it('counterplay: a treat lures her out, and she tries again after a beat', () => {
      const sim = inTheOpen(3, true);
      sim.weather.forceShower(sim.time, 40);
      run(sim, 6, () => input());
      expect(sim.shiba.behavior).toBe('takeCover');
      sim.step(DT, input({ treatPressed: true }));
      expect(sim.shiba.behavior).toBe('lured');
      // Walk her out into the rain; once the lure's over she heads back for cover.
      let backToCover = false;
      run(sim, 12, (t) => {
        if (sim.shiba.behavior === 'takeCover') backToCover = true;
        return input({ move: t < 3 ? 1 : 0 });
      });
      expect(backToCover).toBe(true);
    });

    it('walk up to her with the umbrella: she loves it and sticks close under it', () => {
      const sim = inTheOpen(3, true);
      sim.weather.forceShower(sim.time, 40);
      run(sim, 6, () => input());
      expect(sim.shiba.behavior).toBe('takeCover');
      const bond0 = sim.shiba.bond;
      sim.drainEvents();
      // Owner steps up beside her.
      sim.owner.x = sim.owner.prevX = sim.shiba.x - TUNING.rain.umbrellaAhead;
      const seen: string[] = [];
      run(sim, 0.5, () => {
        for (const e of sim.drainEvents()) if (e.type === 'reaction') seen.push(e.feeling);
        return input();
      });
      expect(seen).toEqual(['love']);
      expect(sim.sharingUmbrella).toBe(true);
      expect(sim.shiba.behavior).not.toBe('takeCover');
      expect(sim.shiba.bond).toBeGreaterThan(bond0);
      // Walking on together, she stays under it (mostly dry) instead of running for awnings.
      let dry = 0;
      let n = 0;
      run(sim, 12, () => {
        n++;
        if (sim.sheltered) dry++;
        return input({ move: sim.shiba.misbehaving ? 0 : 1 }); // (waiting out any strike)
      });
      expect(sim.shiba.behavior).not.toBe('takeCover');
      expect(dry / n).toBeGreaterThan(0.65); // she still gets distracted now and then
    });
  });

  describe('shops', () => {
    /** Owner standing at the door of the first `kind` shop, Miwa trotting ahead. */
    function atShop(seed: number, kind?: string, shopWhims = false) {
      const sim = walk({ seed, shopWhims });
      sim.cats.length = 0;
      sim.dogs.length = 0;
      sim.birds.length = 0;
      sim.weather.start = Infinity;
      let i = 2;
      while (kind && shopAt(seed, i).kind !== kind) i++;
      const door = doorAt(seed, i).x;
      sim.owner.x = sim.owner.prevX = door - 0.4;
      sim.shiba.x = sim.shiba.prevX = door - 0.4 + TUNING.shiba.trotOffset;
      sim.shiba.force('trot', 'active');
      sim.shiba.phaseDuration = 999;
      run(sim, 0.5, () => input());
      sim.drainEvents();
      return { sim, door };
    }
    const S = TUNING.shops;
    const visitTime = 6 + S.inTime + S.insideTime.gag + S.outTime;

    it('goes in, spends a moment inside, and comes back out, with no jumps', () => {
      const { sim, door } = atShop(4);
      const events: string[] = [];
      let maxStep = 0;
      let wasInside = false;
      sim.step(DT, input({ enterPressed: true }));
      run(sim, visitTime, () => {
        maxStep = Math.max(
          maxStep,
          Math.abs(sim.owner.x - sim.owner.prevX),
          Math.abs(sim.shiba.x - sim.shiba.prevX),
        );
        if (sim.visit?.phase === 'inside') {
          wasInside = true;
          // Both lined up on the door: the view walks them through it in depth.
          expect(Math.abs(sim.owner.x - door)).toBeLessThan(0.05);
          expect(Math.abs(sim.shiba.x - door)).toBeLessThan(0.1);
        }
        for (const e of sim.drainEvents()) events.push(e.type);
        // Walking input is ignored during the errand.
        return input({ move: sim.visit ? 1 : 0 });
      });
      expect(wasInside).toBe(true);
      expect(events).toContain('shopEnter');
      expect(events).toContain('shopExit');
      expect(sim.visit).toBeNull();
      expect(Math.abs(sim.owner.x - door)).toBeLessThan(0.5);
      expect(maxStep).toBeLessThan(0.05); // ≤ 3 m/s: walking, never a teleport
    });

    it('the pet shop restocks treats; a café gives her her strength back', () => {
      const pet = atShop(4, 'pet').sim;
      pet.treats = 0;
      pet.step(DT, input({ enterPressed: true }));
      run(pet, visitTime, () => input());
      expect(pet.treats).toBe(S.treatsMax);

      const cafe = atShop(4, 'cafe').sim;
      cafe.owner.strength = 10;
      cafe.step(DT, input({ enterPressed: true }));
      let gift = '';
      run(cafe, visitTime, () => {
        for (const e of cafe.drainEvents()) if (e.type === 'shopExit') gift = e.gift;
        return input();
      });
      expect(gift).toBe('coffee');
      expect(cafe.owner.strength).toBeGreaterThan(10);
    });

    it('sometimes somebody feeds Miwa in a café, restaurant or pet shop (mood up), never elsewhere', () => {
      const visit = (seed: number, kind: string) => {
        const { sim } = atShop(seed, kind);
        sim.shiba.mood = 0.3;
        sim.step(DT, input({ enterPressed: true }));
        let fed: boolean | null = null;
        let moodInside = 0;
        run(sim, visitTime, () => {
          if (sim.visit?.phase === 'inside') moodInside = sim.shiba.mood;
          for (const e of sim.drainEvents()) if (e.type === 'shopExit') fed = e.fed;
          return input();
        });
        return { fed, moodInside };
      };
      for (const kind of ['cafe', 'ramen', 'pet']) {
        const runs = Array.from({ length: 16 }, (_, k) => visit(100 + k, kind));
        const fed = runs.filter((r) => r.fed);
        const unfed = runs.filter((r) => r.fed === false);
        expect(fed.length).toBeGreaterThan(0); // it happens…
        expect(unfed.length).toBeGreaterThan(0); // …but not every time
        const avg = (rs: typeof runs) => rs.reduce((a, r) => a + r.moodInside, 0) / rs.length;
        expect(avg(fed) - avg(unfed)).toBeCloseTo(S.fedMood, 5);
      }
      for (let k = 0; k < 8; k++) expect(visit(200 + k, 'books').fed).toBe(false);
    });

    it("won't go in while Miwa is fighting you (planted): sort her out first", () => {
      const { sim } = atShop(4);
      sim.shiba.force('plant', 'active');
      sim.drainEvents();
      sim.step(DT, input({ enterPressed: true }));
      expect(sim.visit).toBeNull();
      expect(sim.drainEvents().map((e) => e.type)).toContain('enterBlocked');
    });

    it('nothing happens away from a door', () => {
      const { sim, door } = atShop(4);
      let x = door;
      while (sim.doorNearby) sim.owner.x = sim.owner.prevX = x += 0.1;
      sim.step(DT, input({ enterPressed: true }));
      expect(sim.visit).toBeNull();
    });

    it('inside a shop is out of the rain', () => {
      const { sim } = atShop(4);
      sim.step(DT, input({ enterPressed: true }));
      run(sim, 0.1, () => input());
      sim.weather.forceShower(sim.time - TUNING.rain.ramp, 60);
      let insideDry = true;
      run(sim, visitTime - 2, () => {
        if (sim.visit?.phase === 'inside' && !sim.sheltered) insideDry = false;
        return input();
      });
      expect(insideDry).toBe(true);
    });

    it('wants into a pet shop: pulls for the door; going in makes her happy (counterplay: Enter)', () => {
      let pulled = 0;
      for (let seed = 1; seed <= 12; seed++) {
        const sim = walk({ seed });
        sim.cats.length = 0;
        sim.dogs.length = 0;
        sim.birds.length = 0;
        sim.weather.start = Infinity;
        let i = 2;
        while (shopAt(seed, i).kind !== 'pet') i++;
        const door = doorAt(seed, i).x;
        sim.owner.x = sim.owner.prevX = door - 5;
        sim.shiba.x = sim.shiba.prevX = door - 5 + TUNING.shiba.trotOffset;
        sim.shiba.force('trot', 'active');
        sim.shiba.phaseDuration = 999;
        let pulling = false;
        let pullChunk = -1;
        run(sim, 6, () => {
          for (const e of sim.drainEvents()) if (e.type === 'shopPull') pullChunk = e.chunk;
          if (sim.shiba.behavior === 'shopPull') pulling = true;
          // Stop walking once she pulls: let her lead you to the door.
          return input({ move: pulling ? 0 : 1 });
        });
        if (pullChunk !== i) continue; // (she may fancy a food shop on the way instead)
        pulled++;
        // She's at the door, sitting pretty; you can go in from where she dragged you.
        expect(sim.shiba.behavior).toBe('shopPull');
        expect(Math.abs(sim.shiba.x - door)).toBeLessThan(0.1);
        expect(sim.doorNearby?.chunk).toBe(i);
        const bond = sim.shiba.bond;
        sim.step(DT, input({ enterPressed: true }));
        expect(sim.visit?.eager).toBe(true);
        expect(sim.visit?.balk).toBe(false);
        for (let t = 0; t < 9 && sim.visit?.phase !== 'inside'; t += DT) sim.step(DT, input());
        expect(sim.visit?.phase).toBe('inside');
        expect(sim.shiba.bond).toBeGreaterThanOrEqual(bond + S.eagerBond * 0.9);
      }
      expect(pulled).toBeGreaterThanOrEqual(4); // ~70% of the time at a pet shop
    });

    it('pulling for a door can be walked out of, and she lets that door go', () => {
      for (let seed = 1; seed <= 30; seed++) {
        const sim = walk({ seed });
        sim.cats.length = 0;
        sim.dogs.length = 0;
        sim.birds.length = 0;
        sim.weather.start = Infinity;
        let i = 2;
        while (shopAt(seed, i).kind !== 'pet') i++;
        const door = doorAt(seed, i).x;
        sim.owner.x = sim.owner.prevX = door - 5;
        sim.shiba.x = sim.shiba.prevX = door - 5 + TUNING.shiba.trotOffset;
        sim.shiba.force('trot', 'active');
        sim.shiba.phaseDuration = 999;
        run(sim, 6, () => input({ move: sim.shiba.behavior === 'shopPull' ? 0 : 1 }));
        if (sim.shiba.behavior !== 'shopPull') continue;
        // Walk on past the door (the leash comes taut).
        for (let t = 0; t < 10 && sim.shiba.behavior === 'shopPull'; t += DT)
          sim.step(DT, input({ move: 1 }));
        expect(sim.shiba.behavior).not.toBe('shopPull');
        // Walking on past the door, she doesn't lock onto it again.
        let again = false;
        run(sim, 4, () => {
          if (sim.shiba.behavior === 'shopPull') again = true;
          return input({ move: 1 });
        });
        expect(again).toBe(false);
        return;
      }
      throw new Error('no seed pulled for the pet shop');
    });

    it('goes in at the door that was pressed, when two are in reach', () => {
      let pairs = 0;
      for (let seed = 1; seed <= 20 && pairs < 6; seed++)
        for (let i = 2; i < 20; i++) {
          const [a, b] = [doorAt(seed, i).x, doorAt(seed, i + 1).x];
          if (b - a > 2 * S.enterRange - 0.4) continue;
          pairs++;
          for (const [press, goes] of [
            [i, i],
            [i + 1, i + 1],
            [undefined, i], // (Enter by itself: the nearest)
            [i + 5, i], // (not in reach: the nearest)
          ] as const) {
            const sim = walk({ seed, shopWhims: false });
            sim.owner.x = sim.owner.prevX = (a + b) / 2 - 0.1;
            sim.shiba.x = sim.shiba.prevX = sim.owner.x + 0.8;
            sim.shiba.force('trot', 'active');
            sim.shiba.phaseDuration = 999;
            sim.step(DT, input({ enterPressed: true, enterDoor: press }));
            expect(sim.visit?.chunk).toBe(goes);
          }
        }
      expect(pairs).toBeGreaterThan(3);
    });

    it('says what can be done at each stage of a visit, and nothing else does anything', () => {
      const seen = new Set<string>();
      for (let seed = 1; seed <= 40 && seen.size < 5; seed++) {
        const { sim } = atShop(seed, 'books', true);
        for (const verb of ['walk', 'treat', 'scream', 'enter'] as const)
          expect(sim.allows(verb)).toBe(true);
        sim.step(DT, input({ enterPressed: true }));
        for (let t = 0; t < 30 && sim.visit; t += DT) {
          const { phase } = sim.visit;
          seen.add(phase);
          expect(sim.allows('treat')).toBe(phase === 'balk' && sim.treatCooldown <= 0);
          expect(sim.allows('enter')).toBe(false);
          expect(sim.allows('walk')).toBe(phase === 'balk' || phase === 'out');
          expect(sim.allows('pet') || sim.allows('scream')).toBe(false);
          // Mash everything that isn't allowed: no treat goes, nobody pets or screams.
          const treats = sim.treats;
          sim.drainEvents();
          const coax = phase === 'balk' && sim.visit.t > 1;
          sim.step(
            DT,
            input({
              petPressed: true,
              screamPressed: true,
              treatPressed: phase !== 'balk' || coax,
            }),
          );
          if (phase !== 'balk') expect(sim.treats).toBe(treats);
          for (const e of sim.drainEvents())
            expect(['petStart', 'praise', 'scream']).not.toContain(e.type);
        }
        expect(sim.visit).toBeNull();
      }
      expect([...seen].sort()).toEqual(['approach', 'balk', 'in', 'inside', 'out']);
    });

    it('balks at a door: a treat coaxes her in; walking on gives up the errand', () => {
      let balked = 0;
      for (let seed = 1; seed <= 40 && balked < 3; seed++) {
        for (const ending of ['treat', 'walk', 'wait'] as const) {
          const { sim } = atShop(seed, 'books', true);
          const events: string[] = [];
          sim.step(DT, input({ enterPressed: true }));
          run(sim, 3.5, () => {
            for (const e of sim.drainEvents()) events.push(e.type);
            return input();
          });
          if (sim.visit?.phase !== 'balk') break; // this seed didn't balk: try the next
          if (ending === 'treat') balked++;
          expect(events).toContain('shopBalk');
          expect(events).not.toContain('shopEnter');
          // Planted, turned away from the door.
          expect(sim.shiba.behavior).toBe('plant');
          expect(sim.shiba.facing).toBe(sim.visit!.side); // away from the door, on her side
          const treats = sim.treats;
          if (ending === 'treat') {
            sim.step(DT, input({ treatPressed: true }));
            expect(sim.treats).toBe(treats - 1);
            expect(sim.visit?.phase).toBe('in');
          } else if (ending === 'walk') {
            sim.step(DT, input({ move: 1 }));
            expect(sim.visit).toBeNull();
            expect(sim.drainEvents().map((e) => e.type)).toContain('shopGiveUp');
          } else {
            run(sim, S.balkTime + 0.1, () => input());
            expect(sim.visit).toBeNull();
          }
        }
      }
      expect(balked).toBeGreaterThanOrEqual(3); // ~35% at a bookshop
    });
    it("once she's refused a door it's no until you've been to another shop; then she goes", () => {
      let checked = 0;
      for (let seed = 1; seed <= 60 && checked < 3; seed++) {
        const { sim, door } = atShop(seed, 'books', true);
        sim.shiba.mood = 0; // (grumpy: likelier to refuse)
        sim.step(DT, input({ enterPressed: true }));
        run(sim, 3.5, () => input());
        if (sim.visit?.phase !== 'balk') continue;
        sim.step(DT, input({ move: 1 })); // walk on: errand's off
        expect(sim.visit).toBeNull();
        checked++;
        // Straight back to the same door: it's still no, there and then, however her mood
        // swings (and Enter's grey).
        sim.shiba.mood = 1;
        for (let k = 0; k < 3; k++) {
          sim.owner.x = sim.owner.prevX = door - 0.4;
          sim.shiba.x = sim.shiba.prevX = door - 0.4 + TUNING.shiba.trotOffset;
          sim.shiba.force('trot', 'active');
          sim.drainEvents();
          expect(sim.allows('enter')).toBe(false);
          sim.step(DT, input({ enterPressed: true }));
          expect(sim.visit).toBeNull();
          expect(sim.drainEvents().map((e) => e.type)).toContain('doorRefused');
        }
        // Past another shop's door and back: this time she goes in, however grumpy.
        sim.shiba.mood = 0;
        let i = 2;
        while (doorAt(seed, i).x <= door + 1) i++;
        const other = doorAt(seed, i).x;
        sim.owner.x = sim.owner.prevX = other;
        sim.step(DT, input());
        sim.owner.x = sim.owner.prevX = door - 0.4;
        sim.shiba.x = sim.shiba.prevX = door - 0.4 + TUNING.shiba.trotOffset;
        sim.shiba.force('trot', 'active');
        sim.step(DT, input({ enterPressed: true }));
        expect(sim.visit?.balk).toBe(false);
        run(sim, 3.5, () => input());
        expect(sim.visit?.phase).not.toBe('balk');
      }
      expect(checked).toBeGreaterThanOrEqual(3);
    });
    it('a treat at a refused door: sometimes she reconsiders and goes in, sometimes not', () => {
      let yes = 0;
      let no = 0;
      for (let seed = 1; seed <= 80 && (yes < 2 || no < 2); seed++) {
        const { sim, door } = atShop(seed, 'books', true);
        sim.shiba.mood = 0;
        sim.step(DT, input({ enterPressed: true }));
        run(sim, 3.5, () => input());
        if (sim.visit?.phase !== 'balk') continue;
        sim.step(DT, input({ move: 1 })); // walk on: refused
        sim.owner.x = sim.owner.prevX = door - 0.4;
        sim.shiba.x = sim.shiba.prevX = door - 0.4 + TUNING.shiba.trotOffset;
        sim.shiba.force('trot', 'active');
        sim.shiba.mood = 0.5;
        sim.treats = 2;
        sim.drainEvents();
        sim.step(DT, input({ treatPressed: true }));
        const evs = sim.drainEvents();
        expect(sim.treats).toBe(1); // (eaten either way)
        if (evs.some((e) => e.type === 'reconsidered')) {
          yes++;
          expect(sim.visit?.balk).toBe(false); // (changed her mind: straight in)
        } else {
          no++;
          expect(evs.some((e) => e.type === 'doorRefused' && e.treat)).toBe(true);
          expect(sim.visit).toBeNull();
        }
      }
      expect(yes).toBeGreaterThanOrEqual(2);
      expect(no).toBeGreaterThanOrEqual(2);
    });
    it('never walks backward: she turns round to drop back behind you at a door', () => {
      for (const seed of [4, 9, 17]) {
        const { sim, door } = atShop(seed);
        // Start her well ahead of a door behind the owner, so she has to come back.
        sim.owner.x = sim.owner.prevX = door + 0.3;
        sim.shiba.x = sim.shiba.prevX = door + 0.3 + TUNING.shiba.trotOffset;
        sim.step(DT, input({ enterPressed: true }));
        expect(sim.visit?.phase).toBe('approach');
        let checked = 0;
        run(sim, 4, () => {
          const v = sim.shiba.velocity;
          if (sim.visit?.phase === 'approach' && Math.abs(v) > TUNING.shiba.faceMoveSpeed) {
            expect(sim.shiba.facing).toBe(Math.sign(v));
            checked++;
          }
          return input();
        });
        expect(checked).toBeGreaterThan(5);
      }
    });

    it('never walks backward on the street either (unless dug in or dragged)', () => {
      for (const seed of [1, 2, 3, 5, 8]) {
        const sim = walk({ seed });
        let checked = 0;
        run(sim, 60, (t) => {
          const v = sim.shiba.velocity;
          const dug =
            sim.shiba.screaming ||
            ['plant', 'pullBack', 'sniff'].includes(sim.shiba.behavior) ||
            sim.leash.strain > TUNING.shiba.draggedStrain ||
            sim.visit !== null;
          if (!dug && Math.abs(v) > TUNING.shiba.faceMoveSpeed + 0.05) {
            expect(sim.shiba.facing).toBe(Math.sign(v));
            checked++;
          }
          // Walk, stop, turn back now and then: plenty of reasons for her to change course.
          const phase = Math.floor(t / 7) % 4;
          return input({ move: phase === 3 ? -1 : phase === 2 ? 0 : 1, treatPressed: t % 11 < DT });
        });
        expect(checked).toBeGreaterThan(100);
      }
    });
  });

  describe('shopping list', () => {
    it('rolls distinct kinds of shop, each found on the street within reach', () => {
      for (const seed of [1, 2, 3, 42, 99]) {
        const list = rollList(seed);
        expect(list).toHaveLength(TUNING.durations.normal.count);
        expect(new Set(list).size).toBe(list.length);
        for (const kind of list) {
          let i = 1;
          while (shopAt(seed, i).kind !== kind) i++;
          expect(doorAt(seed, i).x).toBeLessThan(TUNING.errands.within);
        }
      }
      expect(rollList(7)).toEqual(rollList(7)); // deterministic
    });

    it('buying at each shop on the list ticks it off; the last one wins the walk', () => {
      const list = ['bakery', 'books'] as const;
      const sim = walk({ seed: 3, list, shopWhims: false, soldOuts: false });
      sim.cats.length = 0;
      sim.dogs.length = 0;
      sim.birds.length = 0;
      sim.weather.start = Infinity;
      const events: string[] = [];
      for (const kind of ['cafe', ...list]) {
        let i = 2;
        while (shopAt(3, i).kind !== kind) i++;
        const door = doorAt(3, i).x;
        sim.owner.x = sim.owner.prevX = door - 0.3;
        sim.shiba.x = sim.shiba.prevX = door - 0.3 - TUNING.shiba.trotOffset;
        sim.shiba.force('trot', 'active');
        run(sim, 0.3, () => input());
        sim.step(DT, input({ enterPressed: true }));
        expect(sim.visit?.kind).toBe(kind);
        // Bought inside, but only ticked off once they're back out on the street.
        run(sim, 7, () => input());
        expect(sim.visit?.phase).toBe('inside');
        expect(sim.list.some((e) => e.got && e.kind === kind)).toBe(false);
        run(sim, 13, () => input());
        expect(sim.visit).toBeNull();
        for (const e of sim.drainEvents()) {
          if (e.type === 'bought') events.push(`${e.kind}:${e.left}`);
          if (e.type === 'listDone') events.push('done');
        }
      }
      // The café wasn't on the list: nothing bought there.
      expect(events).toEqual(['bakery:1', 'books:0', 'done']);
      expect(sim.won).toBe(true);
      expect(sim.list.every((e) => e.got)).toBe(true);
    });

    it('a shop can be out of what you need: that shop stays out, the next one has it', () => {
      /** Visit door `i` (a flower shop: nothing there for Miwa to run off with) and report what came of it. */
      const visit = (sim: WalkSim, i: number) => {
        const door = doorAt(sim.seed, i).x;
        sim.owner.x = sim.owner.prevX = door - 0.3;
        sim.shiba.x = sim.shiba.prevX = door - 0.3 - TUNING.shiba.trotOffset;
        sim.shiba.force('trot', 'active');
        run(sim, 0.3, () => input());
        sim.drainEvents();
        sim.step(DT, input({ enterPressed: true }));
        run(sim, 20, () => input());
        const types = sim.drainEvents().map((e) => e.type);
        return types.includes('soldOut') ? 'out' : types.includes('bought') ? 'bought' : 'none';
      };
      let soldOutSeen = 0;
      for (let seed = 1; seed <= 30; seed++) {
        const sim = walk({ seed, list: ['flowers', 'books'], shopWhims: false });
        sim.cats.length = 0;
        sim.dogs.length = 0;
        sim.birds.length = 0;
        sim.weather.start = Infinity;
        const florists: number[] = [];
        for (let i = 2; florists.length < 2; i++)
          if (shopAt(seed, i).kind === 'flowers') florists.push(i);
        const first = visit(sim, florists[0]!);
        if (first === 'bought') continue;
        soldOutSeen++;
        expect(first).toBe('out');
        expect(sim.needs('flowers')).toBe(true); // not ticked off
        expect(visit(sim, florists[0]!)).toBe('out'); // still out
        expect(visit(sim, florists[1]!)).toBe('bought'); // never out twice for one thing
        expect(sim.needs('flowers')).toBe(false);
      }
      expect(soldOutSeen).toBeGreaterThan(1); // ~20% of 30 walks
      expect(soldOutSeen).toBeLessThan(15);
    });

    it('a happy Miwa goes along with shops; a grumpy one balks far more', () => {
      const balks = (mood: number) => {
        let n = 0;
        for (let seed = 1; seed <= 40; seed++) {
          const sim = walk({ seed, mood });
          let i = 2;
          while (shopAt(seed, i).kind !== 'books') i++;
          const door = doorAt(seed, i).x;
          sim.cats.length = 0;
          sim.dogs.length = 0;
          sim.owner.x = sim.owner.prevX = door;
          sim.shiba.x = sim.shiba.prevX = door - 1;
          sim.shiba.force('trot', 'active');
          sim.shiba.mood = mood;
          sim.step(DT, input({ enterPressed: true }));
          if (sim.visit?.balk) n++;
        }
        return n;
      };
      expect(balks(0.1)).toBeGreaterThan(balks(0.9) * 3);
    });
  });

  describe('the clock', () => {
    it('warns as time runs low, and time up ends the walk (no win after it)', () => {
      const sim = walk({ seed: 5 });
      sim.cats.length = 0;
      sim.dogs.length = 0;
      expect(sim.deadlineMinutes % TUNING.deadline.roundTo).toBe(0);
      const events: string[] = [];
      run(sim, sim.deadline + 1, () => {
        for (const e of sim.drainEvents()) {
          if (e.type === 'timeWarn') events.push(`warn${e.minutesLeft}`);
          if (e.type === 'timeUp') events.push('up');
        }
        return input();
      });
      expect(events).toEqual(['warn10', 'warn5', 'up']);
      expect(sim.timeUp).toBe(true);
      expect(sim.minutesLeft).toBe(0);
      expect(sim.won).toBe(false);
    });

    it('debug: finishing the walk ends it the real way (won, or out of time), once', () => {
      const win = walk({ seed: 5 });
      win.drainEvents();
      win.debugFinish(true);
      const types = win.drainEvents().map((e) => e.type);
      expect(types.filter((t) => t === 'bought')).toHaveLength(win.list.length);
      expect(types.at(-1)).toBe('listDone');
      expect(win.won).toBe(true);
      win.debugFinish(false); // (already over: nothing)
      expect(win.timeUp).toBe(false);
      const lose = walk({ seed: 5 });
      lose.drainEvents();
      lose.debugFinish(false);
      expect(lose.drainEvents().map((e) => e.type)).toEqual(['timeUp']);
      expect(lose.timeUp && !lose.won).toBe(true);
    });

    it("each walk's limit fits its list: further shops and sold-outs get more time", () => {
      const near = fitDeadline(1, ['bakery']);
      const far = fitDeadline(1, ['bakery', 'pet', 'books', 'tea']);
      expect(far.seconds).toBeGreaterThan(near.seconds);
      // Out of it at the first shop: time to walk on to the next one of that kind.
      const out = fitDeadline(1, ['bakery'], new Set(['bakery'] as const));
      expect(out.seconds).toBeGreaterThan(near.seconds + TUNING.deadline.perShop);
    });
  });

  describe('pigeons', () => {
    const quiet = () => {
      const sim = walk({ seed: 9, shopWhims: false });
      sim.cats.length = 0;
      sim.dogs.length = 0;
      sim.birds.length = 0;
      sim.weather.start = Infinity;
      sim.shiba.force('trot', 'active');
      sim.shiba.phaseDuration = 999; // (no whims of her own meanwhile)
      run(sim, 0.5, () => input());
      sim.drainEvents();
      return sim;
    };

    it('she lunges for them (tell first), they take off, and the chase is over quickly', () => {
      const sim = quiet();
      const birds = sim.spawnBirds(2.5);
      const seen: string[] = [];
      let chaseTime = 0;
      run(sim, 6, () => {
        if (sim.shiba.behavior === 'chase') chaseTime += DT;
        for (const e of sim.drainEvents()) {
          if (e.type === 'birdsSpotted') seen.push(e.ignored ? 'ignored' : 'spotted');
          if (e.type === 'birdsFlew') seen.push('flew');
          if (e.type === 'behaviorTell' && e.behavior === 'chase') seen.push('tell');
        }
        return input({ move: 1 });
      });
      expect(seen.slice(0, 3)).toEqual(['tell', 'spotted', 'flew']);
      expect(birds.state).toBe('gone');
      expect(sim.shiba.behavior).toBe('trot');
      expect(chaseTime).toBeGreaterThan(0.3);
      expect(chaseTime).toBeLessThan(3); // a lunge, not a long detour
    });

    it("when she can't be bothered, there's no chase; walking past still sends them up", () => {
      const sim = quiet();
      const birds = sim.spawnBirds(2.5, false);
      let chased = false;
      run(sim, 5, () => {
        chased ||= sim.shiba.behavior === 'chase';
        return input({ move: 1 });
      });
      expect(chased).toBe(false);
      expect(birds.state).not.toBe('pecking');
    });

    it('a scream sends them up from afar', () => {
      const sim = quiet();
      const birds = sim.spawnBirds(7);
      sim.step(DT, input({ screamPressed: true }));
      run(sim, 0.5, () => input());
      expect(birds.state).not.toBe('pecking');
    });

    it('they turn up along the street, clear of cats and dogs', () => {
      let flocks = 0;
      for (let seed = 1; seed <= 10; seed++) {
        const sim = walk({ seed });
        flocks += sim.birds.length;
        for (const b of sim.birds) {
          for (const o of [...sim.cats, ...sim.dogs])
            expect(Math.abs(o.x - b.x)).toBeGreaterThanOrEqual(TUNING.birds.minGap);
        }
      }
      expect(flocks / 10).toBeGreaterThan(3); // a few flocks a walk
    });
  });
  describe("Miwa's mood", () => {
    const quiet = (seed: number, mood: number) => {
      const sim = walk({ seed, shopWhims: false, mood });
      sim.cats.length = 0;
      sim.dogs.length = 0;
      sim.birds.length = 0;
      return sim;
    };
    const shifts = (sim: WalkSim) =>
      sim.drainEvents().flatMap((e) => (e.type === 'moodShift' ? [e.state] : []));

    it('reads as a state: happy and grumpy, with a margin so she does not flicker', () => {
      const M = TUNING.mood;
      const sim = quiet(1, 0.5);
      expect(sim.shiba.moodState).toBe('okay');
      sim.shiba.mood = M.happyAt + 0.01;
      sim.step(DT, input());
      expect(shifts(sim)).toEqual(['happy']);
      sim.shiba.mood = M.happyAt - M.hysteresis / 2; // (dipped, but not far enough)
      sim.step(DT, input());
      expect(sim.shiba.moodState).toBe('happy');
      sim.shiba.mood = M.grumpyAt - 0.01;
      sim.step(DT, input());
      expect(shifts(sim)).toEqual(['grumpy']);
      sim.shiba.mood = M.grumpyAt + M.hysteresis + 0.01;
      sim.step(DT, input());
      expect(shifts(sim)).toEqual(['okay']);
    });

    it('a grumpy Miwa digs in longer and harder than a happy one', () => {
      const strike = (mood: number) => {
        let length = 0;
        let resolve = 0;
        for (let seed = 1; seed <= 20; seed++) {
          const sim = quiet(seed, mood);
          sim.shiba.force('plant', 'active');
          length += sim.shiba.phaseDuration;
          resolve += sim.shiba.resolve;
        }
        return { length, resolve };
      };
      const grumpy = strike(0.1);
      const happy = strike(0.9);
      expect(grumpy.length).toBeGreaterThan(happy.length * 1.6);
      expect(grumpy.resolve).toBeGreaterThan(happy.resolve * 1.8);
    });

    it('a happy Miwa spends far less of the walk misbehaving', () => {
      const misbehaving = (mood: number) => {
        let t = 0;
        // (Over enough walks for luck to even out: it's about 0.6 of the time.)
        for (let seed = 1; seed <= 24; seed++) {
          const sim = quiet(seed, mood);
          for (let k = 0; k < 60 / DT; k++) {
            sim.shiba.mood = mood; // (held there)
            sim.step(DT, input());
            if (sim.shiba.misbehaving) t += DT;
          }
        }
        return t;
      };
      expect(misbehaving(0.9)).toBeLessThan(misbehaving(0.1) * 0.7);
    });

    it('dragging her through a strike sours her; waiting it out does not', () => {
      const after = (move: 0 | 1) => {
        const sim = quiet(5, 0.5);
        sim.shiba.bond = 43; // (baseline 0.5)
        sim.shiba.force('plant', 'active');
        sim.shiba.phaseDuration = 999;
        run(sim, 5, () => input({ move }));
        return sim.shiba.mood;
      };
      expect(after(1)).toBeLessThan(after(0) - 0.1);
    });
  });

  describe('handling', () => {
    const quiet = (seed: number) => {
      const sim = walk({ seed, shopWhims: false });
      sim.cats.length = 0;
      sim.dogs.length = 0;
      sim.birds.length = 0;
      return sim;
    };

    /** Pets her, start to finish; what was said. */
    const fuss = (sim: WalkSim, move: 0 | 1 = 0) => {
      sim.drainEvents();
      sim.step(DT, input({ move, petPressed: true }));
      for (let t = 0; t < 8 && sim.pet; t += DT) sim.step(DT, input({ move }));
      return sim.drainEvents();
    };
    const dry = (seed: number) => {
      const sim = quiet(seed);
      sim.weather.start = Infinity;
      return sim;
    };

    it('petting her is also a “good girl”, if she’s earned it: by coming along by herself, not by being dragged', () => {
      const sim = dry(3);
      sim.shiba.force('sniff', 'active');
      for (let t = 0; t < 20 && sim.shiba.behavior === 'sniff'; t += DT) sim.step(DT, input());
      expect(sim.shiba.praiseDue).toBe(true);
      const { bond, mood } = sim.shiba;
      const said = fuss(sim);
      expect(said).toContainEqual(expect.objectContaining({ type: 'praise', spoiled: false }));
      expect(said).toContainEqual({ type: 'petted', fresh: true, praised: true });
      expect(sim.shiba.bond).toBeGreaterThan(bond + TUNING.praise.bond + TUNING.pet.bond - 0.01);
      expect(sim.shiba.mood).toBeGreaterThan(mood + TUNING.praise.mood);
      expect(sim.shiba.praiseDue).toBe(false);
      // (Again straight away: nice, but she's done nothing for it, so no walking at heel.)
      run(sim, 1.5, () => input());
      sim.shiba.heelLeft = 0;
      expect(fuss(sim).some((e) => e.type === 'praise')).toBe(false);
      expect(sim.shiba.heelLeft).toBe(0);
      const dragged = dry(3);
      dragged.shiba.force('sniff', 'active');
      dragged.shiba.phaseDuration = 999;
      for (let t = 0; t < 30 && dragged.shiba.behavior === 'sniff'; t += DT)
        dragged.step(DT, input({ move: 1 }));
      expect(dragged.shiba.behavior).toBe('trot');
      expect(dragged.shiba.praiseDue).toBe(false);
    });

    it('one press is enough, with the walk still held down: you stop, and then on you go', () => {
      const sim = dry(8);
      sim.shiba.force('trot', 'active');
      run(sim, 1, () => input({ move: 1 }));
      sim.shiba.force('trot', 'active');
      sim.shiba.earnPraise();
      const said = fuss(sim, 1);
      expect(said.some((e) => e.type === 'petted')).toBe(true);
      expect(sim.shiba.heelLeft).toBeGreaterThan(TUNING.praise.heel - 0.1);
      const { x } = sim.owner;
      run(sim, 1.5, () => input({ move: 1 }));
      expect(sim.owner.x).toBeGreaterThan(x + 0.8);
    });

    it('when she’s earned it she never ducks, whatever her mood', () => {
      for (let seed = 1; seed <= 12; seed++) {
        const sim = dry(seed);
        sim.shiba.mood = 0.1;
        sim.shiba.syncMoodState();
        sim.shiba.force('trot', 'active');
        sim.shiba.earnPraise();
        expect(fuss(sim).some((e) => e.type === 'petted')).toBe(true);
      }
    });

    it('petted too often, it goes to her head: no heel, and soon up to something', () => {
      const sim = dry(8);
      const P = TUNING.praise;
      sim.shiba.mood = 0.95;
      const said = (earned: boolean) => {
        sim.shiba.force('trot', 'active');
        if (earned) sim.shiba.earnPraise();
        return fuss(sim).find((e) => e.type === 'praise');
      };
      // (Earned or not, each one's a piece of the ring.)
      expect(said(true)).toMatchObject({ spoiled: false });
      expect(said(false)).toBeUndefined();
      expect(said(true)).toMatchObject({ spoiled: false });
      expect(sim.shiba.praisedOut).toBe(true);
      expect(said(true)).toMatchObject({ spoiled: true, bondGain: 0 });
      expect(sim.shiba.heelLeft).toBe(0);
      expect(sim.shiba.recoverKind).toBe('smug');
      run(sim, 8, () => input({ move: 1 }));
      expect(sim.drainEvents().some((e) => e.type === 'behaviorTell')).toBe(true);
      // Given time, she comes back down to earth.
      run(sim, P.roomEvery * 2, () => input());
      expect(sim.shiba.praisedOut).toBe(false);
      expect(sim.shiba.spoiledLeft).toBe(0);
    });

    it('at heel she walks straight past the posts and doors she likes', () => {
      const stops = (heel: number) => {
        let n = 0;
        for (let seed = 1; seed <= 25; seed++) {
          const sim = walk({ seed, finds: false, people: false, wish: null });
          sim.cats.length = sim.dogs.length = sim.birds.length = 0;
          sim.weather.step = () => {};
          sim.shiba.heelLeft = heel;
          run(sim, 7, () => input({ move: 1 }));
          for (const e of sim.drainEvents())
            if (e.type === 'behaviorTell' && (e.behavior === 'scent' || e.behavior === 'shopPull'))
              n++;
        }
        return n;
      };
      expect(stops(8)).toBe(0);
      expect(stops(0)).toBeGreaterThan(3);
    });

    it('petted for being good, she trots at heel: no new whims for a bit', () => {
      const sim = dry(8);
      sim.shiba.force('trot', 'active');
      sim.shiba.earnPraise();
      fuss(sim);
      sim.shiba.phaseDuration = 0; // (her trot's up: she'd pick a whim now)
      sim.drainEvents();
      run(sim, TUNING.praise.heel - 0.2, () => input({ move: 1 }));
      expect(sim.drainEvents().some((e) => e.type === 'behaviorTell')).toBe(false);
    });

    it('after a treat she only has eyes for your pocket: a tempting cat goes ignored', () => {
      const sim = walk({ seed: 9, shopWhims: false, treats: 2 });
      sim.cats.length = 0;
      sim.dogs.length = 0;
      sim.birds.length = 0;
      sim.step(DT, input({ treatPressed: true }));
      expect(sim.shiba.focused).toBe(true);
      const cat = sim.spawnCat(TUNING.cats.perceive - 0.5, { tempting: true });
      run(sim, 1, () => input());
      expect(cat.noticed).toBe(true);
      expect(sim.shiba.behavior).not.toBe('chase');
      // Once it wears off, cats are cats again.
      run(sim, TUNING.treats.focusTime, () => input());
      sim.shiba.phaseDuration = 999; // (no whim in the way)
      const next = sim.spawnCat(TUNING.cats.perceive - 0.5, { tempting: true });
      run(sim, 1, () => input({ move: 1 }));
      expect(next.noticed).toBe(true);
      expect(sim.shiba.behavior).toBe('chase');
    });

    it('a tired owner walks slower', () => {
      const pace = (strength: number) => {
        const sim = quiet(10);
        sim.shiba.phaseDuration = 999;
        const x0 = sim.owner.x;
        run(sim, 2, () => {
          sim.owner.strength = strength;
          return input({ move: 1 });
        });
        return sim.owner.x - x0;
      };
      expect(pace(5)).toBeLessThan(pace(100) * 0.85);
    });
  });
});

describe('a snowy day', () => {
  /** A quiet snowy walk: nothing else to catch her eye. */
  const snowWalk = (seed: number, snow: boolean | number = true) => {
    const sim = new WalkSim({
      seed,
      snow,
      scents: false,
      finds: false,
      people: false,
      shopWhims: false,
    });
    sim.cats.length = sim.dogs.length = sim.birds.length = 0;
    return sim;
  };
  const go = (sim: WalkSim, seconds: number, input: Partial<InputFrame> = {}) => {
    const events: SimEvent[] = [];
    for (let i = 0; i < seconds * 60; i++) {
      sim.step(1 / 60, { ...EMPTY_INPUT, ...input });
      events.push(...sim.drainEvents());
    }
    return events;
  };

  it('comes about as often as it should, the same for a seed, and never with rain', () => {
    let n = 0;
    for (let seed = 1; seed <= 1000; seed++) if (new WalkSim({ seed }).snowy) n++;
    expect(n / 1000).toBeGreaterThan(TUNING.snow.chance - 0.04);
    expect(n / 1000).toBeLessThan(TUNING.snow.chance + 0.04);
    expect(new WalkSim({ seed: 9, snow: 0.5 }).snowy).toBe(
      new WalkSim({ seed: 9, snow: 0.5 }).snowy,
    );
    for (let seed = 1; seed <= 12; seed++)
      expect(go(snowWalk(seed), 60).some((e) => e.type === 'rainStart')).toBe(false);
  });

  it('snow changes nothing else about the street', () => {
    const at = (snow: boolean) => {
      const s = new WalkSim({ seed: 42, snow });
      return [s.list, s.cats.map((c) => c.x), s.dogs.map((d) => d.x), s.deadline];
    };
    expect(at(true)).toEqual(at(false));
  });

  it('goes to her head soon after setting out: a tell, then the zoomies, on the leash', () => {
    const sim = snowWalk(5);
    const events: SimEvent[] = [];
    let turns = 0;
    let way = 0;
    let soon = Infinity;
    for (let i = 0; i < 20 * 60; i++) {
      // Off down the street; then stop and watch.
      const off = sim.shiba.behavior === 'trot' && soon === Infinity;
      sim.step(1 / 60, input({ move: off ? 1 : 0 }));
      events.push(...sim.drainEvents());
      if (sim.shiba.behavior === 'zoomies') soon = Math.min(soon, sim.time);
      if (sim.shiba.behavior !== 'zoomies' || sim.shiba.phase !== 'active') continue;
      expect(Math.abs(sim.shiba.x - sim.owner.x)).toBeLessThan(TUNING.leash.length + 0.15);
      const v = sim.shiba.actualVelocity;
      if (Math.abs(v) > 0.8 && Math.sign(v) !== way) {
        way = Math.sign(v);
        turns++;
      }
    }
    const tell = events.findIndex((e) => e.type === 'behaviorTell' && e.behavior === 'zoomies');
    const start = events.findIndex((e) => e.type === 'behaviorStart' && e.behavior === 'zoomies');
    expect(tell).toBeGreaterThanOrEqual(0);
    expect(start).toBeGreaterThan(tell);
    expect(soon).toBeLessThan(14);
    expect(turns).toBeGreaterThanOrEqual(3); // (there and back, and again)
  });

  it('let her play it out and she is happier; a treat gets her along sooner', () => {
    for (const id of ['zoomies', 'snowDive'] as const) {
      const play = (lure: boolean) => {
        const sim = snowWalk(11);
        go(sim, 1);
        const before = sim.shiba.mood;
        sim.shiba.force(id);
        const events: SimEvent[] = [];
        for (let i = 0; i < 8 * 60; i++) {
          sim.step(1 / 60, { ...EMPTY_INPUT, treatPressed: lure && i === 20 });
          const now = sim.drainEvents();
          events.push(...now);
          const end = now.find((e) => e.type === 'behaviorEnd' && e.behavior === id);
          if (end?.type === 'behaviorEnd')
            return { reason: end.reason, t: i / 60, gain: sim.shiba.mood - before };
        }
        throw new Error('it never ended');
      };
      const let_ = play(false);
      const lured = play(true);
      expect(let_.reason).toBe('finished');
      expect(let_.gain).toBeGreaterThan(TUNING.snow.mood * 0.5);
      expect(lured.reason).toBe('treat');
      expect(lured.t).toBeLessThan(let_.t);
    }
  });

  it('there are no zoomies without it', () => {
    const events = go(snowWalk(5, false), 60, { move: 1 });
    expect(events.some((e) => e.type === 'behaviorTell' && e.behavior === 'zoomies')).toBe(false);
  });
});

describe('giving people her paw', () => {
  const K = TUNING.paw;
  const HAPPY = 0.95;
  /** A street with people and nothing else; Miwa in a good mood, a few steps short of one of them. */
  function near(seed: number, mood = HAPPY) {
    const sim = walk({
      seed,
      people: true,
      asks: false,
      shopWhims: false,
      finds: false,
      snow: false,
    });
    sim.cats.length = sim.dogs.length = sim.birds.length = 0;
    sim.weather.start = Infinity;
    const who = sim.people.find((p) => p.x > 12)!;
    sim.owner.x = sim.owner.prevX = who.x - 5;
    sim.shiba.x = sim.shiba.prevX = who.x - 5 + TUNING.shiba.trotOffset;
    sim.shiba.force('trot', 'active');
    sim.shiba.phaseDuration = 999;
    sim.shiba.mood = mood;
    return { sim, who };
  }
  /** Walk on until she's given it (or not, within `s`). */
  function walkUp(sim: WalkSim, s = 9): boolean {
    let given = false;
    run(sim, s, () => {
      if (!given) given = sim.drainEvents().some((e) => e.type === 'pawGiven');
      return input({ move: given ? 0 : 1 });
    });
    return given;
  }
  const until = (sim: WalkSim, s: number, frame: InputFrame, done: () => boolean) => {
    for (let t = 0; t < s && !done(); t += DT) sim.step(DT, frame);
    return done();
  };

  it('goes over, sits down in front of them and gives it; letting her finish pays off', () => {
    let gave = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const { sim } = near(seed);
      const on = input({ move: 1 });
      if (!until(sim, 9, on, () => sim.paw?.given === true)) continue;
      gave++;
      const who = sim.people.find((p) => p.chunk === sim.paw!.chunk)!;
      expect(Math.abs(sim.shiba.x - (who.x + who.side * K.gap))).toBeLessThan(0.1);
      expect(sim.shiba.facing).toBe(-who.side);
      const { mood, bond } = sim.shiba;
      // (You keep walking: she's not dragged off, you wait for her.)
      const x = sim.shiba.x;
      expect(until(sim, K.shakeFor + 0.2, on, () => sim.paw === null)).toBe(true);
      expect(Math.abs(sim.shiba.x - x)).toBeLessThan(0.1);
      expect(sim.shiba.mood).toBeGreaterThan(mood);
      expect(sim.shiba.bond).toBeGreaterThan(bond);
    }
    expect(gave).toBeGreaterThan(6);
  });

  it('does it far more in a good mood than in a bad one', () => {
    const count = (mood: number) =>
      Array.from({ length: 30 }, (_, k) => walkUp(near(k + 1, mood).sim, 6)).filter(Boolean).length;
    expect(count(HAPPY)).toBeGreaterThan(count(0.1) * 2);
  });

  it('leaves off for a treat, and it’s no reason not to go into a shop', () => {
    let came = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const { sim } = near(seed);
      if (!until(sim, 9, input({ move: 1 }), () => sim.shiba.behavior === 'paw')) continue;
      expect(sim.willComeIn).toBe(true);
      const { bond } = sim.shiba;
      if (sim.paw?.given) continue;
      sim.step(DT, input({ move: 1, treatPressed: true }));
      came++;
      expect(sim.shiba.behavior).toBe('lured');
      expect(sim.shiba.bond).toBeLessThan(bond + K.bond); // (they never got to shake it)
    }
    expect(came).toBeGreaterThan(0);
  });

  it('gives it to you when you’ve stood about a while, and is off as soon as you are', () => {
    const { sim } = near(3);
    sim.owner.x = sim.owner.prevX = sim.owner.x - 3; // (nobody else about)
    sim.shiba.x = sim.shiba.prevX = sim.shiba.x - 3;
    const { strength } = sim.owner;
    expect(until(sim, K.you.after - 0.5, input(), () => sim.paw !== null)).toBe(false);
    expect(until(sim, 5, input(), () => sim.paw?.given === true)).toBe(true);
    expect(sim.paw!.chunk).toBeNull();
    expect(sim.owner.strength).toBeGreaterThanOrEqual(strength - 0.01);
    sim.step(DT, input({ move: 1 }));
    sim.step(DT, input({ move: 1 }));
    expect(sim.paw).toBeNull();
    // …and not again straight away.
    expect(until(sim, K.you.after + 6, input(), () => sim.paw?.chunk === null)).toBe(false);
  });

  it('giving it, to you or anybody, she’s earned a stroke and a good word', () => {
    for (const you of [true, false]) {
      const { sim } = near(3);
      if (you) {
        sim.owner.x = sim.owner.prevX = sim.owner.x - 3;
        sim.shiba.x = sim.shiba.prevX = sim.shiba.x - 3;
      } else sim.nextPaw();
      sim.weather.start = Infinity;
      const given = () => sim.paw?.given === true;
      expect(until(sim, 15, input(), given)).toBe(true);
      expect(sim.paw!.chunk === null).toBe(you);
      expect(sim.allows('pet')).toBe(true);
      sim.drainEvents();
      sim.step(DT, input({ petPressed: true }));
      expect(sim.shiba.behavior).toBe('pet');
      for (let t = 0; t < 8 && sim.pet; t += DT) sim.step(DT, input());
      const heard = sim.drainEvents().map((e) => e.type);
      expect(heard).toContain('praise');
      expect(heard).toContain('petted');
    }
  });

  it('never yanks the leash to get to somebody while you’re standing still', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const { sim, who } = near(seed);
      sim.owner.x = sim.owner.prevX = who.x - 1.6 - TUNING.shiba.trotOffset;
      sim.shiba.x = sim.shiba.prevX = who.x - 1.6;
      // (She may pull ahead later, on a whim: that's another matter.)
      run(sim, 12, () => {
        const snapped = sim.drainEvents().some((e) => e.type === 'leashSnap');
        expect(snapped && sim.shiba.behavior === 'paw').toBe(false);
        return input();
      });
    }
  });
});

describe('stroking her', () => {
  const K = TUNING.pet;
  const GOOD = 0.95;
  const BAD = 0.1;
  const press = input({ petPressed: true });
  /** An empty street, standing still with Miwa at your side. */
  function standing(seed: number, mood = GOOD) {
    const sim = walk({ seed, people: false, shopWhims: false, finds: false, snow: false });
    sim.cats.length = sim.dogs.length = sim.birds.length = 0;
    sim.weather.start = Infinity;
    sim.shiba.force('trot', 'active');
    sim.shiba.phaseDuration = 999;
    sim.shiba.mood = mood;
    sim.shiba.syncMoodState();
    return sim;
  }
  /** Presses her and lets it play out: everything that happened, and how long it took (s). */
  function ask(sim: WalkSim, held = false, most = 15) {
    sim.drainEvents();
    sim.step(DT, press);
    let t = 0;
    for (; t < most && sim.pet; t += DT) sim.step(DT, input({ petHeld: held }));
    return { events: sim.drainEvents(), t };
  }
  const gave = (sim: WalkSim, ducks: boolean) =>
    ask(sim).events.some((e) => e.type === 'petGiven' && e.ducks === ducks);

  it('she comes over, sits in front of you and enjoys it', () => {
    const sim = standing(1);
    const { mood, bond } = sim.shiba;
    sim.step(DT, press);
    expect(sim.shiba.phase).toBe('tell');
    for (let t = 0; t < 4 && !sim.pet?.given; t += DT) sim.step(DT, input());
    expect(sim.pet?.given).toBe(true);
    expect(Math.abs(sim.shiba.x - sim.owner.x - sim.pet!.side * K.gap)).toBeLessThan(0.1);
    expect(sim.shiba.facing).toBe(-sim.pet!.side);
    run(sim, K.forS + 0.2, () => input());
    expect(sim.pet).toBeNull();
    expect(sim.shiba.behavior).toBe('trot');
    expect(sim.shiba.mood).toBeGreaterThan(mood);
    expect(sim.shiba.bond).toBeGreaterThan(bond);
  });

  it('counts once in a while, however often you do it', () => {
    const sim = standing(2);
    const fresh = () => {
      const e = ask(sim).events.find((x) => x.type === 'petted');
      return e?.type === 'petted' && e.fresh;
    };
    expect(fresh()).toBe(true);
    expect(fresh()).toBe(false);
    run(sim, K.rest, () => input({ move: 1 }));
    sim.shiba.force('trot', 'active');
    run(sim, 1, () => input());
    expect(fresh()).toBe(true);
  });

  it('goes on while you hold, but not for ever', () => {
    const tap = ask(standing(3)).t;
    const held = ask(standing(3), true).t;
    expect(held).toBeGreaterThan(tap + 3);
    expect(held).toBeLessThan(K.most + 4);
  });

  it('is up to her: in a bad mood she ducks, unless she’s had a treat', () => {
    let ducked = 0;
    for (let seed = 1; seed <= 20; seed++) {
      expect(gave(standing(seed, GOOD), true)).toBe(false);
      if (gave(standing(seed, BAD), true)) ducked++;
      const sim = standing(seed, BAD);
      sim.step(DT, input({ treatPressed: true }));
      expect(gave(sim, false)).toBe(true);
    }
    expect(ducked).toBeGreaterThan(14);
  });

  it('a treat as she’s coming over wins her round too', () => {
    let won = 0;
    for (let seed = 1; seed <= 10; seed++) {
      const sim = standing(seed, BAD);
      sim.step(DT, press);
      if (!sim.pet!.ducks) continue;
      sim.step(DT, input({ treatPressed: true }));
      for (let t = 0; t < 5 && !sim.pet?.given; t += DT) sim.step(DT, input());
      expect(sim.pet?.ducks).toBe(false);
      won++;
    }
    expect(won).toBeGreaterThan(5);
  });

  it('is off the moment you walk on, and never holds you up', () => {
    const sim = standing(4);
    sim.step(DT, press);
    for (let t = 0; t < 4 && !sim.pet?.given; t += DT) sim.step(DT, input());
    const { x } = sim.owner;
    const { strength } = sim.owner;
    run(sim, 1, () => input({ move: 1 }));
    expect(sim.pet).toBeNull();
    expect(sim.owner.x).toBeGreaterThan(x + 0.8);
    expect(sim.owner.strength).toBeGreaterThan(strength - 2);
  });

  it('is to be had any time she isn’t on strike, walking or not, rain or shine', () => {
    for (const doing of ['trot', 'sniff', 'snub', 'drill', 'zoomies'] as const) {
      const sim = standing(5);
      sim.shiba.mood = 0.9;
      sim.shiba.force(doing, 'active');
      expect(sim.allows('pet')).toBe(true);
      sim.step(DT, input({ move: 1, petPressed: true }));
      run(sim, 6, () => input({ move: 1 }));
      expect(sim.drainEvents().some((e) => e.type === 'petted')).toBe(true);
    }
    const wet = standing(5);
    wet.weather.start = 0;
    run(wet, 2, () => input());
    expect(wet.weather.raining).toBe(true);
    expect(wet.allows('pet')).toBe(true);
  });

  it('is refused in the middle of a strike, and she says so, walking or not', () => {
    const strike = standing(5);
    strike.shiba.force('plant', 'active');
    strike.drainEvents();
    strike.step(DT, input({ move: 1, petPressed: true }));
    expect(strike.pet).toBeNull();
    expect(strike.shiba.behavior).toBe('plant');
    expect(strike.drainEvents().some((e) => e.type === 'petNo')).toBe(true);
  });

  it('follows on from her giving you her paw', () => {
    const sim = walk({ seed: 6, people: true, shopWhims: false, finds: false, snow: false });
    sim.cats.length = sim.dogs.length = sim.birds.length = 0;
    (sim as { people: unknown }).people = [];
    sim.weather.start = Infinity;
    sim.shiba.mood = BAD;
    for (let t = 0; t < 20 && !sim.paw?.given; t += DT) {
      if (sim.shiba.misbehaving && sim.shiba.behavior !== 'paw') sim.shiba.force('trot');
      sim.step(DT, input());
    }
    expect(sim.paw?.chunk).toBeNull();
    sim.step(DT, press);
    expect(sim.paw).toBeNull();
    expect(sim.pet?.ducks).toBe(false);
  });
});
