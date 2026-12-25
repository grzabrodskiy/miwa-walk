import { approach, clamp01, lerp } from '@/core/math';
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

  /** Standing still this long (s). */
  standTime = 0;

  get strengthRatio(): number {
    return this.strength / O.maxStrength;
  }

  /** Leash resistance weight used by the tug-of-war constraint. */
  anchor(): number {
    let a = this.walking ? O.anchorWalking : O.anchorStanding;
    a *= 0.35 + 0.65 * this.strengthRatio;
    if (this.exhausted) a *= O.exhaustedAnchorMul;
    return a;
  }

  /** How well the ground takes her stride (1: dry pavement; less in snow). */
  footing = 1;
  /** Making a run for it (TUNING.theft). */
  hurry = 1;

  /** `shibaX`: where Miwa is (out of breath, the owner follows her instead of you). */
  updateIntent(dt: number, input: InputFrame, shibaX: number | null = null): void {
    if (this.exhausted && shibaX !== null) {
      // Out of breath: Miwa leads, and she follows at a slack lead wherever Miwa goes.
      const gap = shibaX - this.x;
      const dir: 1 | -1 = gap === 0 ? this.heading : gap > 0 ? 1 : -1;
      const over = Math.abs(gap) - O.followGap;
      const want = over > 0 ? dir * Math.min(O.walkSpeed * O.followSpeedMul, over * 2.5) : 0;
      this.velocity = approach(this.velocity, want, O.accel * dt);
      this.walking = Math.abs(want) > 0.05;
      if (this.walking) this.heading = dir;
    } else {
      this.walking = input.move !== 0;
      if (input.move !== 0) this.heading = input.move;
      // (Tired, she walks slower: keeping your strength up is keeping your pace.)
      const tired = lerp(O.tiredWalkMul, 1, clamp01(this.strengthRatio / O.tiredBelow));
      const spent = this.exhausted ? O.exhaustedWalkMul : 1;
      const speed = input.move * O.walkSpeed * this.footing * this.hurry * tired * spent;
      this.velocity = approach(this.velocity, speed, O.accel * dt);
    }

    this.standTime = this.walking ? 0 : this.standTime + dt;
  }

  /** Feet planted: standing still, with the strength to stop her if she bolts. */
  get firm(): boolean {
    return !this.exhausted && this.strength > 0 && this.standTime >= O.holdAfter;
  }

  /**
   * Applies effort for this tick. Returns a state change for the event stream, if any.
   * @param strain 0..1, how hard the leash is fighting the owner this tick
   */
  applyEffort(dt: number, strain: number): 'exhausted' | 'recovered' | null {
    // (Out of breath, she isn't resisting, just going along with Miwa: no drain.)
    const drain = this.exhausted ? 0 : strain * O.strainDrain * dt;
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
