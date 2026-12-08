import type { Rng } from '@/core/Rng';
import { clamp01, smoothstep } from '@/core/math';
import { TUNING } from './tuning';

const R = TUNING.rain;

/**
 * Today's weather: at most one shower per walk, scheduled up front from its own
 * random stream, fading in and out over `ramp` seconds.
 */
export class Weather {
  /** Shower start/end (s of walk time); start = Infinity when the day stays dry. */
  start = Infinity;
  end = Infinity;
  /** 0 = dry … 1 = full shower. */
  intensity = 0;

  constructor(rng: Rng) {
    if (rng.chance(R.chance)) {
      this.start = rng.range(...R.startAt);
      this.end = this.start + rng.range(...R.duration);
    }
  }

  /** Debug / scripted: a shower starting now. */
  forceShower(now: number, seconds: number = R.duration[1]): void {
    this.start = now;
    this.end = now + seconds;
  }

  /** Debug / scripted: the shower winds down from now (fades out over `ramp`). */
  stop(now: number): void {
    if (this.start > now) {
      this.start = this.end = Infinity; // cancel a shower that hasn't begun
    } else {
      this.end = Math.min(this.end, now);
    }
  }

  step(time: number): void {
    const up = smoothstep(clamp01((time - this.start) / R.ramp));
    const down = 1 - smoothstep(clamp01((time - this.end) / R.ramp));
    this.intensity = Math.min(up, down);
  }

  get raining(): boolean {
    return this.intensity >= R.coverAt;
  }
}
