import { describe, expect, it } from 'vitest';
import { winOf } from './wins';

describe('the good deeds under the shopping list', () => {
  it('shows what was won, and what it brought', () => {
    expect(winOf({ type: 'findEnd', kind: 'glove', how: 'returned', treats: 2 })).toEqual({
      id: 'glove',
      name: 'Glove returned',
      got: { treats: 2 },
    });
    expect(winOf({ type: 'findEnd', kind: 'puppy', how: 'returned', treats: 1 })?.id).toBe('puppy');
    const swap = { type: 'ask', kind: 'swap', how: 'done', chunk: 3, what: 'tea' } as const;
    expect(winOf(swap)?.got).toEqual({ item: 'tea' });
  });

  it('counts the wallet as a new friend, and what a friend brings on a later walk', () => {
    expect(winOf({ type: 'findEnd', kind: 'wallet', how: 'returned' })?.got).toBe('friend');
    const met = { type: 'metAgain', from: 'wallet', what: 'tea' } as const;
    expect(winOf({ ...met, how: 'returned' })?.got).toEqual({ item: 'tea' });
    expect(winOf({ ...met, how: 'kept', what: null })).toBeNull();
  });

  it('never claims treats there was no room for', () => {
    expect(winOf({ type: 'findEnd', kind: 'glove', how: 'returned', treats: 0 })?.got).toBe(
      'trust',
    );
  });

  it('isn’t for things kept, dropped, walked out on, or only begun', () => {
    for (const how of ['kept', 'dropped', 'done', 'left'] as const)
      expect(winOf({ type: 'findEnd', kind: 'glove', how })).toBeNull();
    for (const how of ['start', 'bought', 'shooed', 'left'] as const)
      expect(winOf({ type: 'ask', kind: 'photo', how, chunk: 1, what: null })).toBeNull();
    expect(winOf({ type: 'ask', kind: 'gossip', how: 'done', chunk: 1, what: null })).toBeNull();
  });
});
