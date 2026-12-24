/** Notices a foot coming down flat, once for each step (for leaving footprints). */
export class StepWatch {
  private down = true;

  /** True on the frame the sole meets the ground. `lift` in px, `pitch` in rad. */
  landed(lift: number, pitch: number): boolean {
    const flat = lift < 0.6 && Math.abs(pitch) < 0.09;
    const now = flat && !this.down;
    if (flat) this.down = true;
    else if (lift > 3) this.down = false; // (rolling up onto the toe isn't a new step)
    return now;
  }
}
