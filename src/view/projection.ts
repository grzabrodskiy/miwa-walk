import { clamp, lerp } from '@/core/math';

/**
 * Side-view projection. The street is laid out in a 1080-tall logical space:
 * x = meters along the street, lane = depth (0 = building side, 2 = curb).
 */
export const PX_PER_M = 200;

/** Where the building facades meet the sidewalk. */
export const GROUND_Y = 820;
export const LANE_Y = [864, 916, 966] as const;
/** Slight depth scaling so nearer lanes read as closer to camera. */
export const LANE_SCALE = [0.93, 0.965, 1.0] as const;
export const CURB_Y = 992;
export const ROAD_Y = 1008;

/** Owner's resting screen position as a fraction of view width. */
export const OWNER_ANCHOR = 0.36;

function sampleLanes(values: readonly number[], lane: number): number {
  const l = clamp(lane, 0, values.length - 1);
  const i = Math.min(Math.floor(l), values.length - 2);
  return lerp(values[i]!, values[i + 1]!, l - i);
}

export const laneY = (lane: number): number => sampleLanes(LANE_Y, lane);
export const laneScale = (lane: number): number => sampleLanes(LANE_SCALE, lane);

/** The camera's at the owner's eye level: anybody's eyes that high are drawn there, however far off. */
const EYE_Y = 555;
/**
 * How big the people on the street are drawn in `lane`. Next to the owner a head too high shows
 * at once, so theirs is true perspective (LANE_SCALE is gentler, for things on the ground).
 */
export const personScale = (lane: number): number =>
  (laneScale(1) * (laneY(lane) - EYE_Y)) / (laneY(1) - EYE_Y);
