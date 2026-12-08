import { clamp } from './math';

export interface TwoBoneSolution {
  /** Absolute angle of the upper bone (radians, 0 = +x, y down). */
  upper: number;
  /** Absolute angle of the lower bone. */
  lower: number;
  jointX: number;
  jointY: number;
  /** End of the lower bone (equals the target when reachable). */
  endX: number;
  endY: number;
  reached: boolean;
}

export const createTwoBoneSolution = (): TwoBoneSolution => ({
  upper: 0,
  lower: 0,
  jointX: 0,
  jointY: 0,
  endX: 0,
  endY: 0,
  reached: true,
});

/**
 * Analytic two-bone IK (law of cosines): hip -> knee -> ankle, shoulder -> elbow -> wrist.
 * `bend` picks which side the middle joint goes: +1 bends toward decreasing
 * angle, which is "knee forward" for a right-facing leg pointing down.
 * Out-of-reach targets give a fully extended limb pointing at the target.
 */
export function solveTwoBone(
  rootX: number,
  rootY: number,
  targetX: number,
  targetY: number,
  upperLen: number,
  lowerLen: number,
  bend: 1 | -1,
  out: TwoBoneSolution,
): TwoBoneSolution {
  const dx = targetX - rootX;
  const dy = targetY - rootY;
  const dist = Math.hypot(dx, dy);
  const maxD = upperLen + lowerLen - 1e-4;
  const minD = Math.abs(upperLen - lowerLen) + 1e-4;
  const d = clamp(dist, minD, maxD);
  const base = Math.atan2(dy, dx);
  const cosA = clamp(
    (upperLen * upperLen + d * d - lowerLen * lowerLen) / (2 * upperLen * d),
    -1,
    1,
  );
  const alpha = Math.acos(cosA);

  out.upper = base - bend * alpha;
  out.jointX = rootX + upperLen * Math.cos(out.upper);
  out.jointY = rootY + upperLen * Math.sin(out.upper);
  const ex = rootX + Math.cos(base) * d;
  const ey = rootY + Math.sin(base) * d;
  out.lower = Math.atan2(ey - out.jointY, ex - out.jointX);
  out.endX = out.jointX + lowerLen * Math.cos(out.lower);
  out.endY = out.jointY + lowerLen * Math.sin(out.lower);
  out.reached = dist <= maxD && dist >= minD;
  return out;
}
