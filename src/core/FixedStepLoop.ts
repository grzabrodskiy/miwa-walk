/**
 * Fixed-timestep accumulator (Glenn Fiedler, "Fix Your Timestep!").
 * Simulation always advances in identical increments, which keeps gameplay
 * deterministic and frame-rate independent; rendering interpolates with `alpha`.
 */
export class FixedStepLoop {
  private accumulator = 0;

  constructor(
    readonly step: number,
    private readonly maxStepsPerFrame = 5,
    private readonly maxFrameTime = 0.25,
  ) {}

  /** Advances by real elapsed seconds; returns interpolation alpha in [0, 1). */
  advance(frameSeconds: number, tick: (dt: number) => void): number {
    this.accumulator += Math.min(Math.max(frameSeconds, 0), this.maxFrameTime);
    let steps = 0;
    while (this.accumulator >= this.step && steps < this.maxStepsPerFrame) {
      tick(this.step);
      this.accumulator -= this.step;
      steps++;
    }
    // Avoid the "spiral of death" on slow devices: drop the backlog.
    if (steps === this.maxStepsPerFrame) this.accumulator = Math.min(this.accumulator, this.step);
    return this.accumulator / this.step;
  }

  reset(): void {
    this.accumulator = 0;
  }
}
