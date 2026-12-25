import type { Graphics } from 'pixi.js';
import { PALETTE } from './palette';

const EDGE = 0xf2c46b;
const TIP_HALF = 11;

/**
 * The one box for everything the game tells you: messages, choices, signs over things and
 * doors. `tip`: a pointer at the bottom, this long (px) and this far from the middle.
 */
export function messageBox(
  g: Graphics,
  x: number,
  y: number,
  w: number,
  h: number,
  tip = 0,
  tipX = 0,
): void {
  const panel = { color: PALETTE.ui.panel, alpha: 0.92 };
  const edge = { width: 2, color: EDGE, alpha: 0.75 };
  g.roundRect(x, y, w, h, 14).fill(panel).roundRect(x, y, w, h, 14).stroke(edge);
  if (!tip) return;
  const m = x + w / 2 + tipX;
  const b = y + h;
  g.poly([m - TIP_HALF, b - 1, m + TIP_HALF, b - 1, m, b + tip]).fill({ ...panel, alpha: 1 });
  g.moveTo(m - TIP_HALF, b)
    .lineTo(m, b + tip)
    .lineTo(m + TIP_HALF, b)
    .stroke(edge);
}
