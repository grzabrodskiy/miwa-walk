import { TUNING } from '@/sim/tuning';
import type { ShopVisit } from '@/sim/WalkSim';
import { IN_BEATS, MAX_HOLD_S, OUT_BEATS } from '../doorChoreo';

// A passer-by's line runs between the walking line and the shop doors, so anybody going
// in or out crosses it. They see it coming, as people do: past before her if there's
// time (a little quicker), or they stop short and let her and Miwa by.

/** Room to leave either side of the door (m), and ahead of Miwa coming out. */
const CLEAR_M = 0.62;
const MIWA_AHEAD_M = 0.95;
/** They'll hurry by this much; slower than this share of their pace, they'd rather stand. */
const HURRY = 1.65;
const DAWDLE = 0.6;
/** How briskly they pull up for a door, and change pace at all (m/s²). */
const BRAKE = 2.6;
export const PACE_ACCEL = 5;

/** The pavement in front of a door, in use from `from` to `until` (s from now). */
export interface DoorTraffic {
  lo: number;
  hi: number;
  from: number;
  until: number;
}

/** When the owner and Miwa cross the passers-by's line (null: they won't, or have). */
export function doorTraffic(v: ShopVisit | null, ownerX: number, hold = 0): DoorTraffic | null {
  if (!v || v.phase === 'balk') return null;
  const S = TUNING.shops;
  const lo = v.doorX - CLEAR_M;
  const hi = v.doorX + CLEAR_M;
  const goIn = { from: IN_BEATS.stepUp[0] + 0.2, until: 2.15 };
  if (v.phase === 'approach') {
    if (v.balk) return null; // (she only half steps up to that one)
    const eta = Math.abs(v.doorX - ownerX) / S.approachSpeed;
    return { lo, hi, from: eta + goIn.from, until: eta + goIn.until + 0.4 };
  }
  if (v.phase === 'in') {
    const until = goIn.until + hold / 2 - v.t;
    return until > 0 ? { lo, hi, from: goIn.from + hold - v.t, until } : null;
  }
  const left = v.phase === 'inside' ? S.insideTime[v.pace ?? 'looking'] - v.t : -v.t;
  const until = left + OUT_BEATS.stepDown[1];
  if (until <= 0) return null;
  return {
    lo: v.onward < 0 ? v.doorX - MIWA_AHEAD_M : lo,
    hi: v.onward > 0 ? v.doorX + MIWA_AHEAD_M : hi,
    from: left + OUT_BEATS.walkOut[1],
    until,
  };
}

/** How fast to go (m/s), usually `pace`: 0 = stand and let them by. */
export function paceBy(x: number, dir: -1 | 1, pace: number, t: DoorTraffic | null): number {
  if (!t) return pace;
  const near = (dir > 0 ? t.lo : t.hi) * dir - x * dir;
  const far = near + t.hi - t.lo;
  if (far <= 0) return pace;
  // By before them, hurrying if need be (or already there: on you go).
  const need = far / Math.max(t.from - 0.08, 0.01);
  if (need <= pace) return pace;
  if (need <= pace * HURRY || near <= 0) return Math.min(need * 1.08, pace * HURRY);
  // After them: at a stroll if that does it, or stop at the edge.
  const stroll = near / t.until;
  if (stroll >= pace) return pace;
  if (stroll > pace * DAWDLE) return stroll;
  return near < 0.03 ? 0 : Math.min(pace, Math.sqrt(2 * BRAKE * near));
}

/** As she turns to the door: how long to let somebody by before she steps up (s). */
export function holdFor(v: ShopVisit, x: number, dir: -1 | 1, pace: number): number {
  const near = (dir > 0 ? v.doorX - CLEAR_M : v.doorX + CLEAR_M) * dir - x * dir;
  const far = near + 2 * CLEAR_M;
  // (Gone by, or far enough off to stop.)
  if (far <= 0 || near > (pace * pace) / (2 * BRAKE) + 0.05) return 0;
  const start = IN_BEATS.stepUp[0] + 0.2;
  return Math.min(MAX_HOLD_S, Math.max(0, far / (pace * HURRY) + 0.12 - start));
}
