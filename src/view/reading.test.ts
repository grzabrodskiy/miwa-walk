import { describe, expect, it } from 'vitest';
import { Notes, ReadingTime, readTime } from './reading';

const LONG = 'Shiba smile! Miwa makes less trouble and refuses fewer doors';
/** Seconds until `done`, stepping `n`. */
const until = (n: Notes, done: () => boolean, hidden = false) => {
  let t = 0;
  while (!done() && t < 60) {
    n.update(1 / 60, hidden);
    t += 1 / 60;
  }
  return t;
};

describe('messages', () => {
  it('stay up long enough to read, and the next one waits its turn', () => {
    const n = new Notes();
    n.add(LONG, 1, false);
    n.add('Not paid for!', 2, true);
    expect(n.text).toBe(LONG);
    expect(until(n, () => n.text !== LONG)).toBeGreaterThan(readTime(LONG) - 0.05);
    expect(readTime(LONG)).toBeGreaterThan(4.5);
    expect(n.text).toBe('Not paid for!');
  });

  it('small talk gives way to news, and is dropped once it is stale', () => {
    const n = new Notes();
    n.add(LONG, 1, false);
    n.add('Held her!', 1, false);
    n.add('Kinako’s home!', 1, true);
    n.add('A pigeon!', 1, false);
    until(n, () => n.text !== LONG);
    expect(n.text).toBe('Kinako’s home!');
    until(n, () => !n.showing);
    expect(n.text).toBe('Kinako’s home!'); // (the pigeon's long gone)
  });

  it('time stands still for one there is no room for, unless that is a while', () => {
    const n = new Notes();
    n.add(LONG, 1, false);
    for (let i = 0; i < 120; i++) n.update(1 / 60, true);
    expect(until(n, () => !n.showing)).toBeGreaterThan(readTime(LONG) - 0.05);
    n.add(LONG, 1, false);
    until(n, () => !n.showing, true);
    expect(n.showing).toBe(false);
    n.add(LONG, 1, false);
    n.add('Kinako’s home!', 1, true);
    n.update(1 / 60, true);
    expect(n.text).toBe('Kinako’s home!');
  });
});

describe('time to read a choice', () => {
  const card = { key: 'stay:Wait,treat', text: 'Stand still and wait + she gets up − ½ min' };
  const read = (r: ReadingTime, shown: typeof card | null, seconds: number) => {
    let slow = 1;
    for (let t = 0; t < seconds; t += 1 / 60) slow = Math.min(slow, r.update(shown, 1 / 60));
    return slow;
  };

  it('slows the walk the first two times only, and only while it is being read', () => {
    const r = new ReadingTime(null);
    for (const slow of [true, true, false]) {
      expect(read(r, card, 2) < 0.3).toBe(slow);
      read(r, card, 6);
      expect(r.update(card, 1 / 60)).toBe(1);
      read(r, null, 1);
    }
  });

  it('is back to normal as soon as it is settled', () => {
    const r = new ReadingTime(null);
    read(r, card, 1);
    read(r, null, 0.8);
    expect(r.update(null, 1 / 60)).toBe(1);
  });

  it('remembers what you know', () => {
    const kept = new Map<string, string>();
    const store = {
      getItem: (k: string) => kept.get(k) ?? null,
      setItem: (k: string, v: string) => void kept.set(k, v),
    };
    const r = new ReadingTime(store);
    for (let i = 0; i < 2; i++) {
      read(r, card, 1);
      read(r, null, 1);
    }
    expect(read(new ReadingTime(store), card, 1)).toBe(1);
  });
});
