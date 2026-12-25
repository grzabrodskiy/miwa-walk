/** Seconds it takes to notice `text` and read it without hurrying. */
export const readTime = (text: string): number => 1.2 + text.length / 15;

interface Note {
  text: string;
  seconds: number;
  /** News that matters: it waits its turn. */
  keep: boolean;
  waited: number;
}

/** Chatter that's waited this long (s) isn't news any more. */
const STALE_S = 3;
/** …and even news that matters is history after this (s). */
const OLD_S = 12;
/** Taken down before this much of it was up: it's had no chance to be read, so it starts again. */
const READ = 0.7;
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
  private full = 0;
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

  /** `hidden`: there's something else to read (a choice, a sign): one thing at a time, so it waits. */
  update(dt: number, hidden = false): void {
    for (const n of this.next) n.waited += dt;
    this.next = this.next.filter((n) => n.waited < (n.keep ? OLD_S : STALE_S));
    if (hidden) {
      if (!this.showing) return;
      this.hiddenFor += dt;
      if (!this.keep && this.next[0]?.keep) this.show(this.next.shift()!);
      else if (this.hiddenFor > (this.keep ? OLD_S : STALE_S) || this.left < this.full * (1 - READ))
        this.left = 0;
      return;
    }
    if (this.hiddenFor > 0) {
      this.hiddenFor = this.age = 0;
      this.left = this.full;
    }
    this.age += dt;
    this.left = Math.max(0, this.left - dt);
    if (this.left === 0 && this.next.length) this.show(this.next.shift()!);
  }

  private show(n: Note): void {
    this.text = n.text;
    this.keep = n.keep;
    this.left = this.full = n.seconds;
    this.age = 0;
    this.hiddenFor = 0;
  }
}
