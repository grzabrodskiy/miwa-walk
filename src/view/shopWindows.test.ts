import { describe, expect, it } from 'vitest';
import { doorAt, FACADE_CHUNK_M } from '@/sim/street';
import { PX_PER_M } from './projection';
import { DOOR_W_PX, shopOpenings } from './shopWindows';

describe('shop openings', () => {
  it("the door you see is the sim's door, and the room reaches past every opening", () => {
    for (const seed of [1, 7, 42]) {
      for (let i = -20; i < 20; i++) {
        const o = shopOpenings(seed, i);
        expect(i * FACADE_CHUNK_M + o.doorX / PX_PER_M).toBeCloseTo(doorAt(seed, i).x0, 6);
        expect(o.x0).toBeLessThan(Math.min(0, o.winX0));
        expect(o.x1).toBeGreaterThan(Math.max(DOOR_W_PX, o.winX1));
        // (Window and door never overlap.)
        expect(o.winX0 >= DOOR_W_PX || o.winX1 <= 0).toBe(true);
      }
    }
  });
});
