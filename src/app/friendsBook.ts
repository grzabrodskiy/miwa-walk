import { FRIEND_KEYS, type FriendKey } from '@/view/friends/everybody';

const KEY = 'shiba-walk.friends';

/** Somebody you've met: on how many walks, and when the first was (YYYY-MM-DD). */
export interface Met {
  walks: number;
  first: string;
}

/**
 * Everybody Miwa's ever met, kept on this device only. With storage blocked or full it still
 * fills up, until the page closes.
 */
export class FriendsBook {
  private readonly all = new Map<FriendKey, Met>();

  constructor(private readonly storage: Pick<Storage, 'getItem' | 'setItem'> | null) {
    this.read();
  }

  get(key: FriendKey): Met | null {
    return this.all.get(key) ?? null;
  }

  countOf(keys: readonly FriendKey[]): number {
    return keys.filter((k) => this.all.has(k)).length;
  }

  /** Met them on this walk (say so once a walk). True the very first time. */
  meet(key: FriendKey, day: string): boolean {
    const before = this.all.get(key);
    this.all.set(key, { walks: (before?.walks ?? 0) + 1, first: before?.first ?? day });
    try {
      this.storage?.setItem(KEY, JSON.stringify(Object.fromEntries(this.all)));
    } catch {
      // (full or blocked: remembered for this visit only)
    }
    return !before;
  }

  private read(): void {
    try {
      const raw = JSON.parse(this.storage?.getItem(KEY) ?? '{}') as Record<string, Partial<Met>>;
      for (const key of FRIEND_KEYS) {
        const m = raw?.[key];
        if (!m || !Number.isInteger(m.walks) || m.walks! < 1) continue;
        this.all.set(key, { walks: m.walks!, first: typeof m.first === 'string' ? m.first : '' });
      }
    } catch {
      // (blocked, or not something we wrote)
    }
  }
}
