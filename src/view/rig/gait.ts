import { lerp, smootherstep, smoothstep } from '@/core/math';

/** Fraction of the cycle a foot spends planted (human walking ≈ 60%). */
export const STANCE = 0.6;

/** Stance fraction over which the foot goes from heel-strike (toe up) to flat. */
const FOOT_FLAT = 0.15;
/** Stance fraction where the heel starts peeling up (toe rocker / push-off). */
const HEEL_OFF = 0.62;
/** Swing fraction where the foot hangs lowest (toes down, knee most flexed). */
const SWING_FOLD = 0.3;

const PITCH_HEEL_STRIKE = -0.24;
const PITCH_TOE_OFF = 0.6;
const PITCH_SWING_HANG = 0.75;
/**
 * Minimum sole clearance through mid-swing (px). Real toes clear the ground by
 * ~1.5 cm at mid-swing; a pointed, hanging foot would otherwise scrape the pavement.
 */
const SWING_CLEARANCE = 4;

/** Foot shape relative to the ankle (px): heel behind, toe ahead, sole below. */
export interface FootGeometry {
  heel: number;
  toe: number;
  ankleHeight: number;
}

export interface FootPose {
  /** Ankle x relative to the hip, in px. */
  x: number;
  /** Ankle height above its flat-foot resting height, in px. */
  lift: number;
  /** Shoe rotation: + toe down (push-off, hanging foot), - toe up (heel strike). */
  pitch: number;
  planted: boolean;
}

export const createFootPose = (): FootPose => ({ x: 0, lift: 0, pitch: 0, planted: true });

const DEFAULT_FOOT: FootGeometry = { heel: 14, toe: 32, ankleHeight: 12 };

/**
 * Ankle offset (dx, rise) when the foot pitches about a ground contact instead
 * of about the ankle: the heel for toe-up, the toe for toe-down. This is the
 * heel and toe "rocker" of real gait; it keeps the sole on the pavement.
 */
function rocker(pitch: number, foot: FootGeometry, out: { dx: number; rise: number }) {
  const c = Math.cos(pitch);
  const s = Math.sin(pitch);
  // Ankle relative to the pivot when flat (y down): heel -> (heel, -h), toe -> (-toe, -h).
  const vx = pitch < 0 ? foot.heel : -foot.toe;
  const vy = -foot.ankleHeight;
  const rx = vx * c - vy * s;
  const ry = vx * s + vy * c;
  out.dx = rx - vx;
  out.rise = -(ry - vy);
}

const tmp = { dx: 0, rise: 0 };

/** How far the lowest point of the sole (toe or heel) hangs below the ankle at this pitch. */
export function soleDrop(pitch: number, foot: FootGeometry): number {
  const c = Math.cos(pitch);
  const s = Math.sin(pitch);
  return Math.max(foot.ankleHeight * c + foot.toe * s, foot.ankleHeight * c - foot.heel * s);
}

/**
 * Minimum sole clearance (px) at swing progress `q` (0..1): full through mid-swing,
 * fading to 0 at lift-off and touch-down so contact hands over without a pop.
 */
export function swingClearance(q: number): number {
  return (
    SWING_CLEARANCE *
    smoothstep(Math.min(1, Math.max(0, q) / 0.2)) *
    smoothstep(Math.min(1, Math.max(0, 1 - q) / 0.2))
  );
}

/**
 * Procedural walk-cycle ankle trajectory, shaped after human gait data
 * (Winter, "Biomechanics and Motor Control of Human Movement") and driven by
 * *distance*, not time.
 *
 * - Stance: the foot's ground contact is planted. Relative to the hip it moves
 *   back by exactly the distance the body travels, so it never slides. It
 *   lands heel-first (rocking about the heel), rolls flat, then the heel peels
 *   up while the foot rocks over the toes (push-off).
 * - Swing: the heel rises behind as the knee folds and the foot hangs
 *   toes-down, then the foot glides forward low and reaches out heel-first.
 *
 * @param phase cycle position (any real; wrapped to [0, 1))
 * @param stride px the body travels per full cycle (two steps)
 * @param swingLift peak extra ankle height in early swing, px
 * @param reachAhead fraction of the stance span in front of the hip at heel
 *   strike. Humans land closer under the body than they push off (≈ 0.4).
 */
export function footAt(
  phase: number,
  stride: number,
  swingLift: number,
  out: FootPose,
  reachAhead = 0.5,
  foot: FootGeometry = DEFAULT_FOOT,
): FootPose {
  const p = phase - Math.floor(phase);
  const span = stride * STANCE;
  const front = span * reachAhead;
  if (p < STANCE) {
    const t = p / STANCE;
    const roll = t > HEEL_OFF ? smoothstep((t - HEEL_OFF) / (1 - HEEL_OFF)) : 0;
    out.pitch = PITCH_HEEL_STRIKE * (1 - smoothstep(t / FOOT_FLAT)) + PITCH_TOE_OFF * roll;
    rocker(out.pitch, foot, tmp);
    out.x = front - span * t + tmp.dx;
    out.lift = tmp.rise;
    out.planted = true;
  } else {
    const q = (p - STANCE) / (1 - STANCE);
    out.pitch =
      q < SWING_FOLD
        ? lerp(PITCH_TOE_OFF, PITCH_SWING_HANG, smoothstep(q / SWING_FOLD))
        : lerp(
            PITCH_SWING_HANG,
            PITCH_HEEL_STRIKE,
            smoothstep((q - SWING_FOLD) / (1 - SWING_FOLD)),
          );
    // Leaving the ground the foot still pivots about the toe; that hand-off fades
    // out early in swing. Arriving, it already pivots about the heel it lands on.
    const toeHold = q < 0.5 ? 1 - smoothstep(q * 2.5) : 0;
    rocker(out.pitch, foot, tmp);
    const pivot = out.pitch < 0 ? 1 : toeHold;
    // Slow to leave (the knee folds first), fast through the middle, gentle reach at the end.
    out.x = front - span + span * smootherstep(q) + tmp.dx * pivot;
    out.lift = swingLift * earlyBump(q) + tmp.rise * pivot;
    // Toe (or heel) clearance: the lowest point of the sole stays off the pavement.
    const sole = foot.ankleHeight + out.lift - soleDrop(out.pitch, foot);
    const want = swingClearance(q);
    if (sole < want) out.lift += want - sole;
    out.planted = false;
  }
  return out;
}

/** Smooth 0 -> 1 -> 0 bump peaking at SWING_FOLD, with finite slope everywhere (no pops). */
function earlyBump(q: number): number {
  const w =
    q < SWING_FOLD ? (0.5 * q) / SWING_FOLD : 0.5 + (0.5 * (q - SWING_FOLD)) / (1 - SWING_FOLD);
  return Math.sin(Math.PI * w);
}
