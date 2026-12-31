import { describe, expect, it } from 'vitest';
import { EMPTY_INPUT } from '@/sim/types';
import { WalkSim } from '@/sim/WalkSim';
import { aboutFriend, FRIEND_KEYS, type FriendKey, whoMet } from './everybody';

const DT = 1 / 60;

describe('everybody there is to meet', () => {
  it('has a name, something to say and a place to look, one of each', () => {
    expect(new Set(FRIEND_KEYS).size).toBe(FRIEND_KEYS.length);
    const all = FRIEND_KEYS.map(aboutFriend);
    expect(new Set(all.map((a) => a.name)).size).toBe(all.length);
    expect(new Set(all.map((a) => a.line)).size).toBe(all.length);
    for (const a of all) {
      expect(a.name.length, a.name).toBeLessThanOrEqual(18);
      expect(a.hint.length).toBeGreaterThan(10);
    }
  });

  it('says who that was, for everybody you say hi to on a walk', () => {
    const met = new Set<FriendKey>();
    for (let seed = 1; seed <= 12; seed++) {
      const sim = new WalkSim({ seed });
      let wait = 0;
      for (let t = 0; t < 80; t += DT) {
        const { deed } = sim;
        const actPressed = !!deed && !deed.off && wait <= 0;
        if (actPressed) wait = 3;
        wait -= DT;
        sim.step(DT, { ...EMPTY_INPUT, move: wait > 0 ? 0 : 1, actPressed });
        for (const e of sim.drainEvents()) {
          const who = whoMet(e, sim);
          if (e.type === 'hello' || e.type === 'catFriend' || e.type === 'dogFriend')
            expect(who, e.type).not.toBeNull();
          if (who) met.add(who);
        }
      }
    }
    for (const key of met) expect(FRIEND_KEYS).toContain(key);
    expect(new Set([...met].map((k) => k.split(':')[0])).size).toBeGreaterThanOrEqual(5);
    expect(met.size).toBeGreaterThan(15);
  });
});
