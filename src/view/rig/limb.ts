import { Container, Graphics } from 'pixi.js';
import type { TwoBoneSolution } from '@/core/ik';

export interface LimbShape {
  /** Widths at root, joint and tip (px). */
  widths: readonly [number, number, number];
  /** Extra width on the +y side (calf, hamstring, forearm belly) of each segment. */
  bulge: readonly [number, number];
  color: number;
  /** Rim drawn 2 px outside the limb so it reads against a same-coloured body. */
  rim?: number;
  /** A different lower segment (a bare forearm below a sleeve), and its rim. */
  lowerColor?: number;
  lowerRim?: number;
}

/**
 * One tapered segment along +x: round ends, straight top edge, the +y edge
 * swelling by `bulge` a third of the way down (the back of a bent limb in
 * facing-right space: hamstring, calf).
 */
function segment(
  g: Graphics,
  len: number,
  w0: number,
  w1: number,
  bulge: number,
  grow = 0,
  rootCap = true,
): Graphics {
  const a = w0 / 2 + grow;
  const b = w1 / 2 + grow;
  g.moveTo(0, -a)
    .lineTo(len, -b)
    .lineTo(len, b)
    .quadraticCurveTo(len * 0.35, Math.max(a, b) + bulge * 1.6, 0, a)
    .closePath();
  if (rootCap) g.circle(0, 0, a);
  return g.circle(len, 0, b);
}

/** Two bones (drawn along +x) plus an end piece, posed by angles. */
export class Limb {
  readonly root = new Container();
  readonly upper = new Container();
  readonly lower = new Container();
  readonly end = new Container();

  constructor(upperLen: number, lowerLen: number, shape: LimbShape) {
    const [w0, w1, w2] = shape.widths;
    const [b0, b1] = shape.bulge;
    const up = new Graphics();
    const low = new Graphics();
    if (shape.rim !== undefined) {
      // No rim around the shoulder ball: it melts into the coat (a rim there reads as a hump).
      segment(up, upperLen, w0, w1, b0, 2, false).fill(shape.rim);
      if (shape.lowerColor === undefined) segment(low, lowerLen, w1, w2, b1, 2).fill(shape.rim);
    }
    if (shape.lowerRim !== undefined) segment(low, lowerLen, w1, w2, b1, 2).fill(shape.lowerRim);
    segment(up, upperLen, w0, w1, b0).fill(shape.color);
    segment(low, lowerLen, w1, w2, b1).fill(shape.lowerColor ?? shape.color);
    this.upper.addChild(up);
    this.lower.addChild(low);
    this.end.position.set(lowerLen, 0);
    this.lower.addChild(this.end);
    this.root.addChild(this.upper, this.lower);
  }

  set(ox: number, oy: number, s: TwoBoneSolution): void {
    this.upper.position.set(ox, oy);
    this.upper.rotation = s.upper;
    this.lower.position.set(s.jointX, s.jointY);
    this.lower.rotation = s.lower;
  }
}
