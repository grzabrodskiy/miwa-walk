import { describe, expect, it } from 'vitest';
import { FRIEND_IDS } from '@/sim/Friend';
import type { SimEvent } from '@/sim/types';
import { WalkSim } from '@/sim/WalkSim';
import { ALBUM_KINDS } from '../photos/pages';
import { WalkDiary } from '../walkDiary';
import { ENDING_IDS, ENDINGS, endingsOf, pickEnding } from './endings';
import { endingCaption } from './endingScenes';

/** What a walk with these events in it earns. */
function after(events: SimEvent[], won = true, mood: 'happy' | 'okay' | 'grumpy' = 'okay') {
  const sim = new WalkSim({ seed: 3 });
  const d = new WalkDiary(sim);
  for (const e of events) d.record(e, sim);
  return endingsOf(d, { won, mood });
}
const took: SimEvent[] = [
  { type: 'shopExit', chunk: 1, kind: 'cheese', gift: 'browse', fed: false, gag: 'cheese' },
  { type: 'theft', kind: 'cheese', chunk: 4, needed: true },
];
const settled = (how: 'paid' | 'away'): SimEvent => ({
  type: 'theftEnd',
  kind: 'cheese',
  chunk: 4,
  how,
});
const glove = (how: 'returned' | 'kept'): SimEvent => ({ type: 'findEnd', kind: 'glove', how });
const puppy = (how: 'returned' | 'kept'): SimEvent => ({ type: 'findEnd', kind: 'puppy', how });
const shared = (last: boolean): SimEvent => ({ type: 'treatShared', id: 1, last });
const smile: SimEvent = { type: 'moodShift', state: 'happy', from: 'okay' };

describe('how a walk ends', () => {
  it('depends on what you chose', () => {
    expect(after([])).toEqual([]);
    expect(after([...took, settled('away')])).toEqual(['bandits']);
    expect(after([...took, settled('paid')])).toEqual(['honest']);
    expect(after([glove('returned')])).toEqual(['thanks']);
    expect(after([glove('kept')])).toEqual(['treasure']);
    expect(after([puppy('returned')])).toEqual(['escort']);
    expect(after([puppy('kept')])).toEqual(['sleepover']);
    expect(after([puppy('kept'), puppy('returned')])).toEqual(['escort']); // (home after all)
    expect(after([shared(true)])).toEqual(['lasttreat']);
    expect(after([shared(false)])).toEqual([]);
    expect(after([{ type: 'friendsMeet', guest: 'kuro', host: 'goma' }])).toEqual(['party']);
  });

  it('out of time is an ending too, if she had fun', () => {
    expect(after([smile], false)).toEqual(['dawdle']);
    expect(after([smile], true)).toEqual([]);
    expect(after([], false)).toEqual([]);
    expect(after([smile], false, 'grumpy')).toEqual([]);
  });

  it('shows one that is new to the album first; then any the walk earned', () => {
    const earned = after([...took, settled('away'), glove('kept')]);
    expect(pickEnding(earned, () => false, 1)).toBe('bandits');
    expect(pickEnding(earned, (id) => id === 'bandits', 1)).toBe('treasure');
    const seen = new Set([0, 1, 2, 3].map((seed) => pickEnding(earned, () => true, seed)));
    expect(seen).toEqual(new Set(['bandits', 'treasure']));
    expect(pickEnding([], () => true, 5)).toBeNull();
  });

  it('each has its slot in the album, and words that fit', () => {
    expect(new Set(ALBUM_KINDS).size).toBe(ALBUM_KINDS.length);
    for (const id of ENDING_IDS) {
      expect(ALBUM_KINDS).toContain(id);
      expect(ENDINGS[id].title.length).toBeLessThanOrEqual(17);
      expect(ENDINGS[id].hint.length).toBeLessThanOrEqual(36);
      for (const pal of FRIEND_IDS)
        expect(
          endingCaption(id, { visitor: null, pals: [pal, 'kinako'], goods: 'cheese' }).length,
        ).toBeLessThanOrEqual(100);
    }
  });
});
