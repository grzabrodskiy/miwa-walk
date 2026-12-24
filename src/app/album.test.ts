import { describe, expect, it } from 'vitest';
import { Album, type AlbumEntry } from './album';

const entry = (tag = 'a'): AlbumEntry => ({
  img: `data:image/jpeg;base64,${tag}`,
  owner: 'woman',
  day: '2026-12-23',
});
const memory = () => {
  const m = new Map<string, string>();
  return {
    m,
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
  };
};

describe("Miwa's album", () => {
  it('is there next time, with the latest photo of each kind', () => {
    const store = memory();
    const a = new Album(store);
    a.put('flop', entry('old'));
    a.put('flop', entry('new'));
    a.put('smile', entry());
    const b = new Album(store);
    expect(b.count).toBe(2);
    expect(b.get('flop')?.img).toContain('new');
    expect(b.has('cat')).toBe(false);
    expect(b.kept).toBe(true);
    // (The endings have a page of their own.)
    b.put('bandits', entry());
    expect(b.countOf(['flop', 'smile', 'cat'])).toBe(2);
    expect(b.countOf(['bandits', 'party'])).toBe(1);
  });

  it('still fills up for this visit when storage is full or blocked, and says so', () => {
    const full = {
      getItem: () => null,
      setItem: () => {
        throw new DOMException('full', 'QuotaExceededError');
      },
    };
    const blocked = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
    };
    for (const store of [full, blocked, null]) {
      const a = new Album(store);
      a.put('cat', entry());
      expect(a.has('cat')).toBe(true);
      expect(a.kept).toBe(false);
    }
  });

  it('ignores anything in storage it did not write', () => {
    const store = memory();
    store.m.set('shiba-walk.album.cat', 'not json');
    store.m.set(
      'shiba-walk.album.flop',
      JSON.stringify({ img: 'https://x/y.png', owner: 'woman' }),
    );
    store.m.set('shiba-walk.album.smile', JSON.stringify({ img: entry().img, owner: 'nobody' }));
    expect(new Album(store).count).toBe(0);
  });
});
