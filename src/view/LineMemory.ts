/** Remember this many lines at most (far more than anyone has to say). */
const MOST = 3000;
const KEY = 'shiba-walk.heard';

/**
 * What's been said lately, by the owner and by people on the street, kept from walk to
 * walk: nobody repeats a line until everything else they could say has been heard, and
 * then it's one of those heard longest ago.
 */
export class LineMemory {
  /** Lines heard, oldest first (a Set keeps its order). */
  private readonly heard = new Set<string>();

  constructor(
    private readonly storage: Pick<Storage, 'getItem' | 'setItem'> | null,
    private readonly random: () => number = Math.random,
  ) {
    try {
      const raw: unknown = JSON.parse(storage?.getItem(KEY) ?? '[]');
      if (Array.isArray(raw)) for (const l of raw) if (typeof l === 'string') this.heard.add(l);
    } catch {
      // (blocked, or not something we wrote: start afresh)
    }
  }

  /**
   * One of `lines`, new if there's one left; else new from `others`; else any from the half
   * heard longest ago (so they don't come round in a fixed order). Not heard until `said`.
   */
  pick(lines: readonly string[], others: readonly string[] = []): string {
    for (const group of [lines, others]) {
      const fresh = group.filter((l) => !this.heard.has(l));
      if (fresh.length) return fresh[Math.floor(this.random() * fresh.length)]!;
    }
    const all = new Set([...lines, ...others]);
    const oldest = [...this.heard].filter((l) => all.has(l));
    return oldest[Math.floor((this.random() * oldest.length) / 2)]!;
  }

  said(line: string): void {
    this.heard.delete(line);
    this.heard.add(line);
    for (const l of this.heard) {
      if (this.heard.size <= MOST) break;
      this.heard.delete(l);
    }
    try {
      this.storage?.setItem(KEY, JSON.stringify([...this.heard]));
    } catch {
      // (full or blocked: remembered for this visit only)
    }
  }
}
