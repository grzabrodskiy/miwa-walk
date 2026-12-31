const KEY = 'shiba-walk.taught';

/**
 * What the player's been told, kept on this device: how something works is said once, the first time
 * it comes up, and never again. After that the pictures and the buttons say it.
 */
export class Lessons {
  private readonly taught = new Set<string>();

  constructor(private readonly storage: Pick<Storage, 'getItem' | 'setItem'> | null) {
    try {
      const raw: unknown = JSON.parse(storage?.getItem(KEY) ?? '[]');
      if (Array.isArray(raw)) for (const id of raw) if (typeof id === 'string') this.taught.add(id);
    } catch {
      // (blocked, or not something we wrote: start afresh)
    }
  }

  knows(id: string): boolean {
    return this.taught.has(id);
  }

  learn(id: string): void {
    if (this.taught.has(id)) return;
    this.taught.add(id);
    try {
      this.storage?.setItem(KEY, JSON.stringify([...this.taught]));
    } catch {
      // (full or blocked: remembered for this visit only)
    }
  }
}
