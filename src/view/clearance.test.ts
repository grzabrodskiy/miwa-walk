import { describe, expect, it } from 'vitest';
import { type Box, liftClear } from './clearance';

const box = (x0: number, y0: number, w: number, h: number): Box => ({
  x0,
  x1: x0 + w,
  y0,
  y1: y0 + h,
});
const up = (b: Box, by: number): Box => ({ ...b, y0: b.y0 - by, y1: b.y1 - by });
const over = (a: Box, b: Box) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;

describe('a mark over somebody who’s talking', () => {
  const mark = box(100, 400, 90, 70);

  it('stays where it is with nothing in the way', () => {
    expect(liftClear(mark, [])).toBe(0);
    expect(liftClear(mark, [box(300, 400, 200, 46)], 10)).toBe(0);
  });

  it('goes up over the bubble, and over the next one up', () => {
    const said = [box(60, 420, 200, 46), box(120, 330, 200, 46)];
    const by = liftClear(mark, said, 10);
    for (const b of said) expect(over(up(mark, by), b)).toBe(false);
    expect(mark.y1 - by).toBe(320);
  });
});
