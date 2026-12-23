import type { Graphics } from 'pixi.js';

/**
 * Everyone's hands, drawn alike: a palm that carries on from the wrist, fingers of
 * different lengths and a thumb. A fine outline lets them read against cloth of nearly
 * the same colour; the fingers are only parted toward their tips, so at game size a hand
 * is a clean shape, not a fork.
 */
export type HandPose = 'relaxed' | 'grip' | 'open';

export interface HandOptions {
  /** The wrist. */
  x: number;
  y: number;
  /** Which way the hand points (needn't be unit length). */
  ux: number;
  uy: number;
  /** The thumb's side: +1 = clockwise from the way it points (on screen), -1 = the other. */
  thumb: 1 | -1;
  skin: number;
  /** Outline and the gaps between the fingers. */
  line: number;
  /** 1 = a grown-up's hand on the 1:1 rig. */
  scale?: number;
  /** Coming out of a cuff (else it runs on from a bare arm, with no line at the wrist). */
  cuffed?: boolean;
}

type P = readonly [number, number];
/** A finger: knuckle, bend and tip in hand space (u along the hand, v toward the thumb), and width. */
type Finger = readonly [P, P, P, number];

const FINGERS: Record<HandPose, readonly Finger[]> = {
  // Hanging or laid on something: together, a little curled.
  relaxed: [
    [[9, 4.6], [16, 5.4], [21.5, 3.6], 4.9],
    [[10, 1.4], [18, 2], [24.5, 0.2], 5],
    [[10, -2], [17.5, -1.8], [23, -3], 4.8],
    [[9, -5], [15, -5.2], [19, -5.8], 4.3],
  ],
  // A wave: spread like a fan.
  open: [
    [[10, 4.6], [18, 7], [25, 9.4], 4.8],
    [[11, 1.5], [20, 2.4], [28.5, 3.3], 4.9],
    [[11, -1.8], [19.5, -2.6], [27, -3.6], 4.7],
    [[10, -4.8], [16.5, -7.4], [22, -9.8], 4.3],
  ],
  // Closed round something: short, side by side, their middle joints toward us.
  grip: [
    [[7, 5], [12, 5.6], [15.6, 5], 5],
    [[7, 1.3], [13, 1.6], [17, 1.2], 5],
    [[7, -2.4], [12.5, -2.4], [16.4, -2.5], 4.9],
    [[7, -5.9], [11, -6], [14.2, -5.9], 4.5],
  ],
};

const THUMB: Record<HandPose, Finger> = {
  relaxed: [[3, 4.4], [9, 9.4], [15.5, 8.4], 4.9],
  open: [[4, 4.4], [9.5, 10.4], [14, 15], 5],
  // Laid along the top of the fingers.
  grip: [[2.5, 4.6], [7, 8.8], [13, 8], 5.2],
};

/** Where the lines between the fingers start, along each (0 = knuckle, 1 = tip). */
const PART: Record<HandPose, number> = { relaxed: 0.52, open: 2, grip: 0.3 };
const EDGE = 2;

export function drawHand(g: Graphics, pose: HandPose, o: HandOptions): void {
  const { x, y, skin, line, scale: s = 1 } = o;
  const l = Math.hypot(o.ux, o.uy) || 1;
  const ux = (o.ux / l) * s;
  const uy = (o.uy / l) * s;
  const nx = -uy * o.thumb;
  const ny = ux * o.thumb;
  const X = (u: number, v: number) => x + ux * u + nx * v;
  const Y = (u: number, v: number) => y + uy * u + ny * v;
  const at = ([u, v]: P): [number, number] => [X(u, v), Y(u, v)];
  const finger = ([a, b, c, w]: Finger, grow: number, color: number) =>
    g
      .moveTo(...at(a))
      .quadraticCurveTo(...at(b), ...at(c))
      .stroke({ width: (w + grow) * s, color, cap: 'round', join: 'round' });
  const palm = (grow: number, color: number) => {
    const e = grow / 2;
    const end = pose === 'grip' ? 11 : 13;
    g.moveTo(X(0, -5.2 - e), Y(0, -5.2 - e))
      .bezierCurveTo(
        X(4, -7 - e),
        Y(4, -7 - e),
        X(8, -7.6 - e),
        Y(8, -7.6 - e),
        X(end, -6.8 - e),
        Y(end, -6.8 - e),
      )
      .lineTo(X(end, 6.6 + e), Y(end, 6.6 + e))
      .bezierCurveTo(
        X(8, 7.4 + e),
        Y(8, 7.4 + e),
        X(4, 6.8 + e),
        Y(4, 6.8 + e),
        X(0, 5.2 + e),
        Y(0, 5.2 + e),
      )
      .closePath()
      .fill(color);
  };
  const thumb = THUMB[pose];
  // The outline, all of it, then the skin over it: one shape, not a bundle of sausages.
  palm(EDGE, line);
  for (const f of FINGERS[pose]) finger(f, EDGE, line);
  finger(thumb, EDGE, line);
  palm(0, skin);
  for (const f of FINGERS[pose]) finger(f, 0, skin);
  // Parted toward the tips.
  const from = PART[pose];
  if (from < 1) {
    const f = FINGERS[pose];
    for (let i = 0; i < 3; i++) {
      const [a, , c] = f[i]!;
      const [d, , e] = f[i + 1]!;
      const mid = (p: P, q: P): P => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
      const k = mid(a, d);
      const t = mid(c, e);
      g.moveTo(...at([k[0] + (t[0] - k[0]) * from, k[1] + (t[1] - k[1]) * from])).lineTo(...at(t));
    }
    g.stroke({ width: 1.05 * s, color: line, alpha: 0.85, cap: 'round' });
  }
  if (pose === 'grip') finger(thumb, EDGE, line);
  finger(thumb, 0, skin);
  if (!o.cuffed)
    // Run on into the arm: no line across the wrist.
    g.poly([
      X(-5, -5.6),
      Y(-5, -5.6),
      X(3, -5.4),
      Y(3, -5.4),
      X(3, 5),
      Y(3, 5),
      X(-5, 5.6),
      Y(-5, 5.6),
    ]).fill(skin);
}
