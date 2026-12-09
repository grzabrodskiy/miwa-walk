import { approach } from '@/core/math';
import { TUNING } from './tuning';
import type { InputFrame } from './types';

const O = TUNING.owner;

/**
 * The owner's body + stamina model. Two layers, like a stamina wheel with a shrinking cap:
 *  - strength: spent by straining against the shiba, regenerates when the leash is slack
 *  - endurance: the cap on strength; it only ever goes down during a walk
 */
export class Owner {
  x = 0;
  prevX = 0;
  velocity = 0;
  actualVelocity = 0;
  walking = false;
  /** Direction she's facing and walking: 1 = toward the destination. */
  heading: 1 | -1 = 1;

  strength: number = O.maxStrength;
  endurance: number = O.maxStrength;
  exhausted = false;
  private exhaustTimer = 0;
  private regenDelay = 0;

  bracing = false;
  private tugHeldTime = 0;
  tugCooldown = 0;

  get strengthRatio(): number {
    return this.strength / O.maxStrength;
  }

  /** Leash resistance weight used by the tug-of-war constraint. */
  anchor(): number {
    let a = this.walking ? O.anchorWalking : O.anchorStanding;
    a *= 0.35 + 0.65 * this.strengthRatio;
    if (this.bracing) a *= O.braceAnchorMul;
    if (this.exhausted) a *= O.exhaustedAnchorMul;
    return a;
  }

  updateIntent(dt: number, input: InputFrame): void {
    this.walking = input.move !== 0;
    if (input.move !== 0) this.heading = input.move;
    const speed = input.move * O.walkSpeed * (this.exhausted ? O.exhaustedWalkMul : 1);
    this.velocity = approach(this.velocity, speed, O.accel * dt);

    this.tugCooldown = Math.max(0, this.tugCooldown - dt);
    this.tugHeldTime = input.tugHeld ? this.tugHeldTime + dt : 0;
    this.bracing = !this.exhausted && this.tugHeldTime >= O.braceAfter && this.strength > 0;
  }

  canTug(): boolean {
    return !this.exhausted && this.tugCooldown <= 0 && this.strength > 0;
  }

  spendTug(): void {
    this.tugCooldown = O.tugCooldown;
    this.drain(O.tugCost);
  }

  /**
   * Applies effort for this tick. Returns a state change for the event stream, if any.
   * @param strain 0..1, how hard the leash is fighting the owner this tick
   */
  applyEffort(dt: number, strain: number): 'exhausted' | 'recovered' | null {
    const drain = strain * O.strainDrain * (this.bracing ? O.braceDrainMul : 1) * dt;
    if (drain > 0.0001) {
      this.drain(drain);
    } else {
      this.regenDelay = Math.max(0, this.regenDelay - dt);
      if (this.regenDelay <= 0) {
        const rate =
          O.regen *
          (this.walking ? O.regenWalkingMul : 1) *
          (this.exhausted ? O.exhaustedRegenMul : 1);
        this.strength = Math.min(this.endurance, this.strength + rate * dt);
      }
    }

    if (this.walking)
      this.endurance = Math.max(O.minEndurance, this.endurance - O.passiveFatigue * dt);
    this.strength = Math.min(this.strength, this.endurance);

    if (!this.exhausted && this.strength <= 0) {
      this.exhausted = true;
      this.exhaustTimer = O.exhaustDuration;
      this.bracing = false;
      return 'exhausted';
    }
    if (this.exhausted) {
      this.exhaustTimer -= dt;
      if (this.exhaustTimer <= 0 && this.strength >= Math.min(O.exhaustRecoverAt, this.endurance)) {
        this.exhausted = false;
        return 'recovered';
      }
    }
    return null;
  }

  private drain(amount: number): void {
    const spent = Math.min(this.strength, amount);
    this.strength -= spent;
    this.endurance = Math.max(O.minEndurance, this.endurance - spent * O.fatiguePerDrain);
    this.regenDelay = O.regenDelay;
  }
}
