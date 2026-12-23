import { describe, expect, it } from 'vitest';
import type { SimEvent } from '@/sim/types';
import { WalkSim } from '@/sim/WalkSim';
import { bestOf, MOMENTS, PHOTO_KINDS, type PhotoKind, PhotoSpotter } from './moments';

const DT = 1 / 60;
const quiet = (seed = 3) => new WalkSim({ seed, scents: false });

/** Frames until a photo (or null after `s` seconds). */
function wait(spotter: PhotoSpotter, sim: WalkSim, s = 2) {
  for (let i = 0; i < s * 60; i++) {
    const kind = spotter.update(sim, DT);
    if (kind) return { kind, after: i * DT };
  }
  return null;
}

describe('the walk’s photos', () => {
  it('wait for the pose, then snap it once per walk', () => {
    const sim = quiet();
    const spotter = new PhotoSpotter('day');
    sim.shiba.force('flop');
    const cue: SimEvent = { type: 'behaviorStart', behavior: 'flop' };
    spotter.onEvent(cue);
    expect(spotter.aiming).toBe(true);
    const shot = wait(spotter, sim)!;
    expect(shot.kind).toBe('flop');
    expect(shot.after).toBeCloseTo(MOMENTS.flop.delay, 1);
    spotter.onEvent(cue);
    expect(wait(spotter, sim)).toBeNull();
  });

  it('are off if she has stopped by the time the shutter goes', () => {
    const sim = quiet();
    const spotter = new PhotoSpotter('day');
    spotter.onEvent({ type: 'behaviorStart', behavior: 'plant' }); // (called off at once)
    expect(wait(spotter, sim)).toBeNull();
    expect(spotter.taken.size).toBe(0);
  });

  it('only snap the stare-down with the cat in the picture', () => {
    for (const [away, kind] of [
      [2, 'cat'],
      [9, undefined],
    ] as const) {
      const sim = quiet();
      sim.cats.length = 0;
      sim.spawnCat(away);
      const spotter = new PhotoSpotter('day');
      sim.shiba.force('chase');
      spotter.onEvent({ type: 'catSpotted', id: 1, ignored: false });
      expect(wait(spotter, sim)?.kind).toBe(kind);
    }
  });

  it('go for the better of two moments at once', () => {
    const sim = quiet();
    const spotter = new PhotoSpotter('day');
    sim.shiba.force('chase');
    spotter.onEvent({ type: 'catSpotted', id: 1, ignored: false });
    spotter.onEvent({ type: 'heldFirm' });
    expect(wait(spotter, sim)?.kind).toBe('held');
  });

  it('on the end card: new to the album first, then the special ones, in walk order', () => {
    const p = (kind: PhotoKind, fresh = false) => ({ kind, fresh });
    const got = bestOf([p('together', true), p('cat'), p('flop'), p('scent'), p('held')], 3);
    expect(got.map((x) => x.kind)).toEqual(['together', 'flop', 'held']);
    expect(bestOf([p('cat')], 3)).toHaveLength(1);
  });

  it('have titles and hints that fit their slots', () => {
    for (const k of PHOTO_KINDS) {
      expect(MOMENTS[k].title.length).toBeLessThanOrEqual(14);
      expect(MOMENTS[k].hint.length).toBeLessThanOrEqual(32);
    }
  });
});
