import { describe, expect, it } from 'vitest';
import { FRIEND_IDS } from '@/sim/Friend';
import { GAG_IDS } from '@/sim/gags';
import { SHOP_KINDS } from '@/sim/street';
import { OWNER_IDS, VOICES } from './voices';

describe('owner voices', () => {
  it('every owner has something to say for every moment and every shop', () => {
    const shape = (v: (typeof VOICES)['woman']) =>
      Object.entries(v).map(([k, x]) => [
        k,
        Array.isArray(x) ? 'lines' : typeof x === 'object' ? Object.keys(x).sort() : 0,
      ]);
    for (const id of OWNER_IDS) {
      const v = VOICES[id];
      expect(shape(v)).toEqual(shape(VOICES.woman));
      for (const kind of SHOP_KINDS) {
        expect(v.bought[kind].length).toBeGreaterThan(0);
        expect(v.exit[kind].length).toBeGreaterThan(1); // (a bag of one would repeat)
      }
      for (const who of FRIEND_IDS) {
        const said = Object.values(v.friends[who]);
        for (const lines of said) expect(lines.length).toBeGreaterThan(1);
        // (By name, or you'd never learn who's who.)
        const name = new RegExp(who, 'i');
        expect(v.friends[who].hello.filter((l) => name.test(l)).length).toBeGreaterThan(1);
      }
      expect(v.play.length).toBeGreaterThan(2);
      for (const gag of GAG_IDS) expect(v.gags[gag].length).toBeGreaterThan(2);
      for (const [key, value] of Object.entries(v)) {
        if (Array.isArray(value)) expect(value.length, `${id}.${key}`).toBeGreaterThan(0);
      }
    }
  });

  it('lines fit a speech bubble (two lines at most)', () => {
    const all = (x: unknown): string[] =>
      typeof x === 'string' ? [x] : Object.values(x as object).flatMap(all);
    for (const id of OWNER_IDS) {
      for (const line of all(VOICES[id])) {
        const filled = line
          .replace('{item}', '“Little Women”')
          .replace('{shop}', 'tea house')
          .replace('{keeper}', 'greengrocer')
          .replace('{min}', '30')
          .replaceAll(/{[ab]}/g, 'Kinako')
          .replace('{reason}', "Grandma's visit");
        expect(filled.length, line).toBeLessThanOrEqual(72);
      }
    }
  });
});
