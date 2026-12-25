/** Seconds it takes to notice `text` and read it without hurrying. */
export const readTime = (text: string): number => 1.2 + text.length / 15;

interface Note {
  text: string;
  seconds: number;
  /** News that matters: it waits its turn, however long that is. */
  keep: boolean;
  waited: number;
}

/** Chatter that's waited this long (s) isn't news any more. */
const STALE_S = 3;
const FADE_IN_S = 0.15;
const FADE_OUT_S = 0.5;

/**
 * The messages at the top of the screen, one at a time. Each stays up long enough to read:
 * the next one waits for it, never takes its place.
 */
export class Notes {
  text = '';
  keep = false;
  private left = 0;
  private age = 0;
  private hiddenFor = 0;
  private next: Note[] = [];

  get showing(): boolean {
    return this.left > 0;
  }

  get alpha(): number {
    return Math.min(1, this.age / FADE_IN_S, this.left / FADE_OUT_S);
  }

  add(text: string, seconds: number, keep: boolean): void {
    const note = { text, seconds: Math.max(seconds, readTime(text)), keep, waited: 0 };
    if (!this.showing) this.show(note);
    else if (text === this.text) this.left = Math.max(this.left, note.seconds);
    else if (keep) this.next = [...this.next.filter((n) => n.keep && n.text !== text), note];
    // (Of the small talk, only the latest waits, and behind anything that matters.)
    else this.next = [...this.next.filter((n) => n.keep), note];
  }

  /** `hidden`: there's no room for small talk now, so it isn't being read. */
  update(dt: number, hidden = false): void {
    for (const n of this.next) n.waited += dt;
    this.next = this.next.filter((n) => n.keep || n.waited < STALE_S);
    if (hidden && !this.keep && this.showing) {
      this.hiddenFor += dt;
      if (this.next[0]?.keep) this.show(this.next.shift()!);
      else if (this.hiddenFor > STALE_S) this.left = 0;
      return;
    }
    this.age += dt;
    this.left = Math.max(0, this.left - dt);
    if (this.left === 0 && this.next.length) this.show(this.next.shift()!);
  }

  private show(n: Note): void {
    this.text = n.text;
    this.keep = n.keep;
    this.left = n.seconds;
    this.age = 0;
    this.hiddenFor = 0;
  }
}

const KEY = 'shiba-walk.read';
/** How often you've to see a choice before you're taken to know it. */
const TIMES = 2;
/** The walk runs at this speed meanwhile. */
const SLOW = 0.2;
const MOST_S = 6;

/**
 * Time to read: the first couple of times a choice comes up, the walk slows right down till
 * you've had time to read it (or it's settled). Remembered between visits.
 */
export class ReadingTime {
  private seen: Record<string, number> = {};
  private now: string | null = null;
  private left = 0;
  private pace = 1;

  constructor(private readonly storage: Pick<Storage, 'getItem' | 'setItem'> | null) {
    try {
      const raw: unknown = JSON.parse(storage?.getItem(KEY) ?? '{}');
      if (raw && typeof raw === 'object')
        for (const [k, v] of Object.entries(raw)) if (typeof v === 'number') this.seen[k] = v;
    } catch {
      // (blocked, or not something we wrote: start afresh)
    }
  }

  /** How fast the walk should run (1: as usual). `shown`: the choice up, and all it says. */
  update(shown: { key: string; text: string } | null, dt: number): number {
    if ((shown?.key ?? null) !== this.now) {
      this.now = shown?.key ?? null;
      this.left = 0;
      const seen = shown ? (this.seen[shown.key] ?? 0) : TIMES;
      if (shown && seen < TIMES) {
        this.left = Math.min(MOST_S, readTime(shown.text));
        this.seen[shown.key] = seen + 1;
        this.save();
      }
    }
    this.left = Math.max(0, this.left - dt);
    const to = this.left > 0 ? SLOW : 1;
    this.pace += (to - this.pace) * (1 - Math.exp(-9 * dt));
    if (Math.abs(to - this.pace) < 0.01) this.pace = to;
    return this.pace;
  }

  private save(): void {
    try {
      this.storage?.setItem(KEY, JSON.stringify(this.seen));
    } catch {
      // (full or blocked: remembered for this visit only)
    }
  }
}
