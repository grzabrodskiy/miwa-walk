import { describe, expect, it } from 'vitest';
import { FriendsBook } from './friendsBook';

const memory = () => {
  const m = new Map<string, string>();
  return {
    m,
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
  };
};

describe('the friends’ pages', () => {
  it('remember who you’ve met, on how many walks, and since when', () => {
    const store = memory();
    const a = new FriendsBook(store);
    expect(a.meet('local:sumo', '2026-12-31')).toBe(true);
    expect(a.meet('local:sumo', '2027-01-02')).toBe(false);
    expect(a.meet('cat:1', '2027-01-02')).toBe(true);
    const b = new FriendsBook(store);
    expect(b.get('local:sumo')).toEqual({ walks: 2, first: '2026-12-31' });
    expect(b.countOf(['local:sumo', 'cat:1', 'cat:2'])).toBe(2);
    expect(b.get('cat:2')).toBeNull();
  });

  it('work without storage, and ignore what they didn’t write', () => {
    const none = new FriendsBook(null);
    expect(none.meet('kittens', '2026-12-31')).toBe(true);
    expect(none.get('kittens')?.walks).toBe(1);
    for (const junk of [
      'not json',
      'null',
      '[]',
      '{"cat:1":{"walks":"lots"},"nobody":{"walks":1}}',
    ]) {
      const store = memory();
      store.m.set('shiba-walk.friends', junk);
      expect(new FriendsBook(store).countOf(['cat:1'])).toBe(0);
    }
  });
});
