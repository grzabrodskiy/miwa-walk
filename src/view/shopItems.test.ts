import { describe, expect, it } from 'vitest';
import { SHOP_KINDS } from '@/sim/street';
import { OWNER_IDS } from '@/scenes/voices';
import { itemName } from './shopItems';

describe('shopping items', () => {
  it('every name (each book title too) is short enough for the list card', () => {
    for (const owner of OWNER_IDS) {
      for (const kind of SHOP_KINDS) {
        for (let seed = 0; seed < 64; seed++) {
          const name = itemName(kind, seed, owner);
          expect(name.length, name).toBeLessThanOrEqual(16);
        }
      }
    }
  });
});
