import { describe, expect, it } from 'vitest';
import { clearOfDoors } from './street';
import { TUNING } from './tuning';
import { EMPTY_INPUT, type InputFrame, type SimEvent } from './types';
import { WalkSim } from './WalkSim';
import { rollWish, WISH_IDS, type WishId } from './Wish';

const DT = 1 / 60;
const W = TUNING.wish;
const on = (over: Partial<InputFrame> = {}): InputFrame => ({ ...EMPTY_INPUT, ...over });

/** An empty street, and Miwa wishing for this. */
function wishing(wish: WishId, seed = 3): WalkSim {
  const sim = new WalkSim({
    seed,
    wish,
    people: false,
    scents: false,
    finds: false,
    shopWhims: false,
    snow: false,
  });
  sim.cats.length = sim.dogs.length = sim.birds.length = 0;
  sim.weather.start = Infinity;
  return sim;
}
/** Plays on till this (or `most` s), with no whims of hers in the way; what happened. */
function until(sim: WalkSim, done: () => boolean, move: -1 | 0 | 1, most = 40): SimEvent[] {
  for (let t = 0; t < most && !done(); t += DT) {
    if (sim.shiba.misbehaving) sim.shiba.force('trot');
    sim.step(DT, on({ move }));
  }
  expect(done()).toBe(true);
  return sim.drainEvents();
}
const granted = (es: readonly SimEvent[]) => es.some((e) => e.type === 'wishGranted');

describe('her secret wish', () => {
  it('is one thing a walk, any of them as often as another, and never last time’s', () => {
    const n = new Map<WishId, number>();
    for (let seed = 1; seed <= 400; seed++) {
      const { id } = rollWish(seed);
      n.set(id, (n.get(id) ?? 0) + 1);
      expect(rollWish(seed, id).id).not.toBe(id);
    }
    for (const id of WISH_IDS) expect(n.get(id)).toBeGreaterThan(70);
  });

  it('she shows it, plainer each time, and walking on never costs you', () => {
    for (const id of ['stroke', 'howl', 'sit'] as const) {
      const sim = wishing(id);
      const { strength } = sim.owner;
      const events = until(sim, () => sim.wish!.level === 3, 1, 90);
      const levels = events.flatMap((e) => (e.type === 'wishHint' ? [e.level] : []));
      expect(levels).toEqual([1, 2, 3]);
      expect(events.some((e) => e.type === 'behaviorTell' && e.behavior === 'wish')).toBe(true);
      expect(granted(events)).toBe(false);
      expect(sim.owner.strength).toBeGreaterThan(strength - 8);
    }
  });

  it('a stroke: she never ducks it, and she’s over the moon', () => {
    const sim = wishing('stroke');
    until(sim, () => sim.wish!.level === 1, 1);
    sim.shiba.mood = 0.1;
    sim.shiba.syncMoodState();
    until(sim, () => sim.shiba.behavior === 'trot', 0);
    const { bond } = sim.shiba;
    sim.step(DT, on({ petPressed: true }));
    expect(sim.pet?.ducks).toBe(false);
    expect(granted(until(sim, () => sim.wish!.granted, 0, 6))).toBe(true);
    expect(sim.shiba.mood).toBeGreaterThan(0.35);
    expect(sim.shiba.bond).toBeGreaterThanOrEqual(bond + W.bond);
  });

  it('a scream: once she’s had it out', () => {
    const sim = wishing('howl');
    sim.step(DT, on({ screamPressed: true })); // (before she's shown you anything: just a scream)
    until(sim, () => sim.wish!.level === 1, 1);
    sim.shiba.screamCooldown = 0; // (she's got her breath back)
    sim.drainEvents();
    sim.step(DT, on({ screamPressed: true }));
    expect(granted(sim.drainEvents())).toBe(false);
    expect(granted(until(sim, () => sim.wish!.granted, 0, 3))).toBe(true);
    expect(sim.shiba.screaming).toBe(false);
  });

  it('to watch the street: stop, and she sits; walk off too soon, and it’s still to come', () => {
    const sim = wishing('sit');
    until(sim, () => sim.wish!.level === 1, 1);
    until(sim, () => sim.wish!.sat > 1, 0, 6);
    until(sim, () => sim.shiba.behavior === 'trot', 1, 2);
    expect(sim.wish!.granted).toBe(false);
    // (No need to wait for her to ask again.)
    expect(granted(until(sim, () => sim.wish!.granted, 0, W.sitFor + 3))).toBe(true);
    until(sim, () => sim.shiba.behavior === 'trot', 0, 4);
  });

  it('a stick: say she can have it when she sees it, or go back for it', () => {
    const wait = wishing('stick');
    until(wait, () => wait.wish!.showing?.at === 'stick', 1, 60);
    wait.step(DT, on());
    expect(wait.deed?.id).toBe('fetch');
    wait.step(DT, on({ enterPressed: true }));
    expect(granted(until(wait, () => wait.wish!.granted, 0, 5))).toBe(true);
    expect(wait.company?.kind).toBe('stick');

    const back = wishing('stick');
    until(back, () => back.wish!.showing?.at === 'stick', 1, 60);
    const { stick } = back.wish!;
    until(back, () => back.wish!.showing?.at === 'back', 1, 30);
    expect(back.wish!.level).toBe(2);
    expect(back.owner.x).toBeGreaterThan(stick!.x);
    until(back, () => back.deed?.id === 'fetch', -1, 30);
    back.step(DT, on({ enterPressed: true }));
    until(back, () => back.wish!.granted, 0, 6);
    expect(stick!.taken).toBe(true);
    // (Not hers for ever: she puts it down.)
    until(back, () => back.company === null, 1, TUNING.finds.stay.stick + 2);
  });

  it.each([-1, 1] as const)(
    'a stick: press the button beside it, whichever way you’re going (%i)',
    (way) => {
      for (const off of [-2, -1, 0, 1, 2]) {
        const sim = wishing('stick');
        const { x } = sim.sticks[1]!;
        sim.owner.x = sim.owner.prevX = x + off;
        sim.owner.heading = way;
        sim.shiba.x = sim.shiba.prevX = x + off + way * TUNING.shiba.trotOffset;
        sim.step(DT, on());
        const door = sim.doorNearby;
        if (door && Math.abs(door.x - sim.owner.x) <= TUNING.shops.inFront) {
          expect(sim.deed?.chunk).toBe(door.chunk); // (right in front of a door, it's the door)
          continue;
        }
        expect(sim.special?.kind).toBe('stick');
        expect(sim.deed?.id).toBe('fetch');
        sim.step(DT, on({ enterPressed: true }));
        expect(granted(until(sim, () => sim.wish!.granted, 0, 6))).toBe(true);
        expect(sim.sticks[1]!.taken).toBe(true);
      }
    },
  );

  it('a stick is still a stick once she’s had one: hers, if you say so', () => {
    const sim = wishing('stick');
    sim.wish!.granted = true;
    const { x } = sim.sticks[2]!;
    sim.owner.x = sim.owner.prevX = x - 1;
    sim.shiba.x = sim.shiba.prevX = x + 0.3;
    sim.step(DT, on({ enterPressed: true }));
    until(sim, () => sim.sticks[2]!.taken, 0, 6);
    expect(sim.company?.kind).toBe('stick');
  });

  it('has sticks to spare, clear of the doors', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const { sticks } = new WalkSim({ seed, wish: 'stick' });
      expect(sticks.length).toBeGreaterThan(4);
      expect(sticks[0]!.x).toBeLessThan(W.stickFirst[1] + W.stickShift);
      for (const { x } of sticks) expect(clearOfDoors(seed, x, W.stickHalf, 0)).not.toBeNull();
    }
  });

  it('a wrong guess: she lets you know, once for each, and shows you again soon', () => {
    const sim = wishing('sit');
    until(sim, () => sim.wish!.level === 1, 1);
    sim.drainEvents();
    sim.step(DT, on({ move: 1, treatPressed: true }));
    expect(sim.drainEvents()).toContainEqual({ type: 'wishNo', wish: 'sit', tried: 'treat' });
    expect(sim.wish!.nextAt).toBeLessThanOrEqual(sim.time + W.afterNo);
    until(sim, () => sim.time > sim.wish!.hintedAt + 2, 1);
    sim.step(DT, on({ move: 1, treatPressed: true }));
    expect(sim.drainEvents().some((e) => e.type === 'wishNo')).toBe(false);
    expect(sim.wish!.granted).toBe(false);
  });

  it('keeps it to herself in the rain, and in the shops; and you can go in while she’s asking', () => {
    const wet = wishing('howl');
    wet.weather.start = 0;
    for (let t = 0; t < 22; t += DT) wet.step(DT, on({ move: 1 }));
    expect(wet.wish!.level).toBe(0);

    const sim = wishing('stroke');
    until(sim, () => sim.doorNearby !== null && sim.time > 5, 1);
    sim.shiba.force('trot');
    sim.wish!.nextAt = 0;
    until(sim, () => sim.shiba.behavior === 'wish', 0);
    expect(sim.allows('enter')).toBe(true);
    sim.step(DT, on({ enterPressed: true }));
    expect(sim.visit).not.toBeNull();
    expect(sim.wish!.showing).toBeNull();
  });
});
