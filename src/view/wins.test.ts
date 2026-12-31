import { describe, expect, it } from 'vitest';
import { countOf, grouped, NEIGHBORS, pawsFor, Tally, winOf } from './wins';

describe('the good deeds under the shopping list', () => {
  it('shows what was won, and what it brought', () => {
    expect(winOf({ type: 'findEnd', kind: 'glove', how: 'returned', treats: 2 })).toEqual({
      kind: 'award',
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
    const heard = { type: 'ask', kind: 'gossip', how: 'done', chunk: 1, what: null } as const;
    expect(winOf(heard)?.kind).toBe('friend'); // (you've met, that's all)
  });
  it('counts friends, finds and awards apart, and never stops counting', () => {
    const tally = new Tally();
    const hello = { type: 'hello', chunk: 1, gift: 'rest' } as unknown as Parameters<
      Tally['onEvent']
    >[0];
    for (let i = 0; i < NEIGHBORS * 4; i++) tally.onEvent(hello);
    for (let i = 0; i < 5; i++) tally.onEvent({ type: 'find', kind: 'ball', x: i });
    expect(countOf(tally.all, 'friend')).toBe(NEIGHBORS * 4);
    expect(countOf(tally.all, 'find')).toBe(5);
    expect(countOf(tally.all, 'award')).toBe(4); // (a good neighbor, four times over)
    expect(grouped(tally.all).map((g) => [g.win.id, g.n])).toEqual([
      ['neighbor', NEIGHBORS * 4],
      ['neighbors', 4],
      ['ball', 5],
    ]);
  });

  it('gives a paw print for making friends, win or lose', () => {
    const got = (friends: number) =>
      pawsFor({ won: false, friends, mood: 'okay', wish: false }).map((p) => p.got);
    expect(got(2)).toEqual([false, false, false, false]);
    expect(got(3)).toEqual([false, false, true, false]);
    expect(got(9)).toEqual([false, false, true, false]);
  });
  it('gives a paw print for her secret wish, win or lose', () => {
    for (const won of [true, false])
      for (const wish of [true, false])
        expect(pawsFor({ won, friends: 0, mood: 'okay', wish }).at(-1)).toEqual({
          name: 'Secret wish',
          got: wish,
        });
  });
  it('keeps count of the missing kitten: clues are finds, Mame’s a friend, home’s an award', () => {
    const got = (what: 'poster' | 'prints' | 'told' | 'treat' | 'found' | 'home' | 'scared') => {
      const win = winOf({ type: 'kitten', what, x: 3 });
      return win && [win.kind, win.id];
    };
    expect(got('poster')).toEqual(['find', 'poster']);
    expect(got('prints')).toEqual(['find', 'prints']);
    expect(got('told')).toEqual(['friend', 'neighbor']);
    expect(got('found')).toEqual(['friend', 'mame']);
    expect(got('home')).toEqual(['award', 'mameHome']);
    expect(got('treat')).toBeNull();
    expect(got('scared')).toBeNull();
  });
  it('calls a friend by name, and says so when they’re new', () => {
    const tally = new Tally();
    const hello = { type: 'hello', chunk: 1, gift: 'cheer', treats: 0 } as const;
    expect(tally.onEvent(hello, { name: 'Baker', fresh: true })[0]).toMatchObject({
      name: 'Baker',
      fresh: true,
    });
    tally.onEvent({ ...hello, chunk: 2 }, { name: 'Granny', fresh: false });
    expect(grouped(tally.all)).toMatchObject([{ win: { name: 'New neighbor' }, n: 2 }]);
  });
});
