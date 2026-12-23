/**
 * Damped spring for secondary motion (ears, tail, hair, leans).
 * Semi-implicit Euler with sub-stepping so it stays stable at any frame rate.
 */
export class Spring {
  velocity = 0;

  constructor(
    public value = 0,
    public stiffness = 180,
    public damping = 16,
  ) {}

  update(target: number, dt: number): number {
    const steps = Math.max(1, Math.ceil(dt / (1 / 120)));
    const h = dt / steps;
    for (let i = 0; i < steps; i++) {
      const force = (target - this.value) * this.stiffness - this.velocity * this.damping;
      this.velocity += force * h;
      this.value += this.velocity * h;
    }
    return this.value;
  }

  /**
   * For things that pop in and out (speech bubbles, labels): like update, but once it
   * closes (falls to 0 heading for 0) it stays shut. A bouncy spring would swing past 0
   * and come back up a little, flashing a sliver of the bubble after it had gone.
   */
  pop(target: number, dt: number): number {
    const v = this.update(target, dt);
    if (target > 0 || v > 0) return v;
    this.snap(0);
    return 0;
  }

  /** Adds an instantaneous kick (e.g. a leash snap). */
  impulse(v: number): void {
    this.velocity += v;
  }

  snap(value: number): void {
    this.value = value;
    this.velocity = 0;
  }
}
