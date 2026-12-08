import { describe, expect, it } from 'vitest';
import { SHOP_KINDS } from '@/sim/street';
import { itemName } from './shopItems';

describe('shopping items', () => {
  it('every name (each book title too) is short enough for the list card', () => {
    for (const kind of SHOP_KINDS) {
      for (let seed = 0; seed < 64; seed++) {
        expect(itemName(kind, seed).length, itemName(kind, seed)).toBeLessThanOrEqual(15);
      }
    }
  });
});
