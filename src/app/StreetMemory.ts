import { KITTEN_STEPS } from '@/sim/Kitten';
import { learn, NO_PAST, type Past } from '@/sim/past';
import { SHOP_KINDS } from '@/sim/street';
import type { SimEvent } from '@/sim/types';

const KEY = 'shiba-walk.street';

/**
 * What the street remembers from walk to walk (sim/past.ts), kept on this device only; with
 * storage blocked, till the page closes. Written as things happen: a walk given up on
 * halfway counts too.
 */
export class StreetMemory {
  past: Past;

  constructor(private readonly storage: Pick<Storage, 'getItem' | 'setItem'> | null) {
    this.past = this.read();
  }

  onEvent(e: SimEvent, gloveWho: number, seed: number): void {
    const next = learn(this.past, e, gloveWho, seed);
    if (next === this.past) return;
    this.past = next;
    try {
      this.storage?.setItem(KEY, JSON.stringify(next));
    } catch {
      // (full or blocked: remembered for this visit only)
    }
  }

  private read(): Past {
    try {
      const raw = JSON.parse(this.storage?.getItem(KEY) ?? 'null') as Partial<Past> | null;
      const shop = (kind: unknown) => SHOP_KINDS.find((k) => k === kind) ?? null;
      const lost = (it: { who?: unknown; how?: unknown } | null | undefined) => {
        const { who, how } = it ?? {};
        if (typeof who !== 'number' || (how !== 'returned' && how !== 'kept')) return null;
        return { who, how } as const;
      };
      const { step, walks } = raw?.kitten ?? {};
      const reached = KITTEN_STEPS.find((s) => s === step);
      const kitten = reached
        ? { step: reached, walks: Number.isFinite(walks) ? Math.max(0, walks!) : 0 }
        : NO_PAST.kitten;
      return {
        owed: shop(raw?.owed),
        fond: shop(raw?.fond),
        glove: lost(raw?.glove),
        wallet: lost(raw?.wallet),
        kitten,
      };
    } catch {
      return NO_PAST; // (blocked, or not something we wrote)
    }
  }
}
