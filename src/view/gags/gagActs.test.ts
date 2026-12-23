import { describe, expect, it } from 'vitest';
import { GAG_IDS } from '@/sim/gags';
import { TUNING } from '@/sim/tuning';
import { ACT, GAG_STYLE, gagPose, HOWLS, PRESSES } from './gagActs';

describe('gag acts', () => {
  it('each plays out at the shelves, then lets her get up to go', () => {
    expect(ACT.until).toBeLessThan(TUNING.shops.insideTime.gag);
    for (const id of GAG_IDS) {
      expect(GAG_STYLE[id]).toBeDefined();
      expect(gagPose(id, ACT.from - 0.01)).toBeNull();
      expect(gagPose(id, ACT.on)).not.toBeNull();
      expect(gagPose(id, ACT.caught)).not.toBeNull();
      expect(gagPose(id, ACT.until)).toBeNull();
    }
    for (const t of [HOWLS.flat(), PRESSES.map((p) => p.at)].flat()) {
      expect(t).toBeGreaterThan(ACT.from);
      expect(t).toBeLessThan(ACT.until);
    }
  });

  it('nose down when it appears on her; mouth open only to howl; asleep only for the nap', () => {
    for (const id of GAG_IDS) {
      if (GAG_STYLE[id] !== 'act')
        expect(gagPose(id, ACT.on)!.script.head, id).toBeGreaterThan(0.5);
      for (let t = ACT.from; t < ACT.until; t += 0.05) {
        const { script } = gagPose(id, t)!;
        if (script.jaw) expect(id).toBe('howl');
        if (script.sleep) expect(id).toBe('nap');
      }
    }
  });
});
