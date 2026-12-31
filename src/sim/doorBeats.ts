/** When what happens at a shop door (s), going in and coming out: played by view/doorChoreo. */
export const IN_BEATS = {
  turn: 0,
  // Two or three real steps up to the doorstep (a quick 0.5 s read as a hop).
  stepUp: [0.13, 0.93],
  reach: [0.66, 0.93],
  push: [0.84, 1.24],
  release: [1.15, 1.42],
  walkIn: [1.2, 2.0],
  miwaTurn: 1.15,
  miwaIn: [1.42, 2.26],
} as const;
export const OUT_BEATS = {
  grab: [0, 0.25],
  aside: [0.42, 1.0],
  back: [1.5, 2.0],
  open: [0.2, 0.62],
  walkOut: [0.42, 1.08],
  letGo: [1.45, 1.7],
  miwaOut: [0.87, 1.66],
  stepDown: [1.41, 2.08],
  turnSide: 2.0,
  miwaSide: 1.79,
  close: [1.7, 2.24],
} as const;

/** Longest she'll wait on the pavement for somebody to pass before stepping up (s). */
export const MAX_HOLD_S = 0.55;
