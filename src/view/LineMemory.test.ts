import { describe, expect, it } from 'vitest';
import { LineMemory } from './LineMemory';

const store = () => {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => m.set(k, v),
  };
};
const say = (m: LineMemory, a: string[], b: string[] = []) => {
  const l = m.pick(a, b);
  m.said(l);
  return l;
};

describe('what has been said', () => {
  it('never repeats while there is something new to say, then goes back to old ones', () => {
    const m = new LineMemory(null);
    const own = ['a', 'b', 'c'];
    const any = ['x', 'y'];
    const first = Array.from({ length: 5 }, () => say(m, own, any));
    expect(new Set(first).size).toBe(5);
    expect(first.slice(0, 3).sort()).toEqual(own); // (their own words first)
    for (let i = 0; i < 20; i++) {
      const before = first.at(-1);
      first.push(say(m, own, any));
      expect(first.at(-1)).not.toBe(before);
    }
  });

  it('remembers from one walk to the next', () => {
    const s = store();
    const said = say(new LineMemory(s), ['a', 'b']);
    expect(new LineMemory(s).pick(['a', 'b'])).not.toBe(said);
  });

  it('copes with storage that is blocked or full of something else', () => {
    const broken = {
      getItem: () => '{nonsense',
      setItem: () => {
        throw new Error('full');
      },
    };
    const m = new LineMemory(broken);
    expect(say(m, ['a', 'b'])).not.toBe(say(m, ['a', 'b']));
  });
});
