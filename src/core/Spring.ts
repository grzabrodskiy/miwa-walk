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

  /** Adds an instantaneous kick (e.g. a tug jolt). */
  impulse(v: number): void {
    this.velocity += v;
  }

  snap(value: number): void {
    this.value = value;
    this.velocity = 0;
  }
}
