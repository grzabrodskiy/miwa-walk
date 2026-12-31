import { describe, expect, it } from 'vitest';
import { NO_PAST } from '@/sim/past';
import { StreetMemory } from './StreetMemory';

function storage(first?: string) {
  const kept = new Map<string, string>(first ? [['shiba-walk.street', first]] : []);
  return {
    getItem: (k: string) => kept.get(k) ?? null,
    setItem: (k: string, v: string) => void kept.set(k, v),
  };
}

describe('what the street remembers', () => {
  it('is still there next time', () => {
    const s = storage();
    const m = new StreetMemory(s);
    expect(m.past).toEqual(NO_PAST);
    m.onEvent({ type: 'theftEnd', kind: 'cheese', chunk: 3, how: 'away' }, 7, 9);
    m.onEvent({ type: 'findEnd', kind: 'glove', how: 'returned' }, 7, 9);
    m.onEvent({ type: 'findEnd', kind: 'wallet', how: 'kept' }, 7, 9);
    m.onEvent({ type: 'kitten', what: 'poster', x: 9 }, 7, 9);
    expect(new StreetMemory(s).past).toEqual({
      owed: 'cheese',
      fond: null,
      glove: { who: 7, how: 'returned' },
      wallet: { who: 9, how: 'kept' },
      kitten: { step: 'prints', walks: 0 },
    });
  });

  it('starts afresh from nonsense, and does without storage', () => {
    for (const bad of [
      '{',
      '5',
      '"x"',
      '{"owed":"bank","glove":{"who":"me","how":"kept"},"kitten":{"step":"x"}}',
    ])
      expect(new StreetMemory(storage(bad)).past).toEqual(NO_PAST);
    const m = new StreetMemory(null);
    m.onEvent({ type: 'theftEnd', kind: 'bakery', chunk: 1, how: 'paid' }, 1, 9);
    expect(m.past.fond).toBe('bakery');
  });
});
