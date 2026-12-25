import { describe, expect, it } from 'vitest';
import { Notes, readTime } from './reading';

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
