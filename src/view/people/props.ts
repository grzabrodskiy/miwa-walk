import type { Graphics } from 'pixi.js';
import { lerp } from '@/core/math';
import { shade } from '../palette';

/** An umbrella held at (x, y), its canopy centred at `top` (0 = furled, 1 = open). */
export function drawUmbrella(
  g: Graphics,
  x: number,
  y: number,
  top: { x: number; y: number },
  color: number,
  open: number,
): void {
  if (open <= 0.02) return;
  const R = lerp(9, 96, open);
  const H = lerp(66, 48, open);
  const rim = top.y + H;
  g.moveTo(x, y + 14)
    .lineTo(top.x, top.y)
    .stroke({ width: 4, color: 0x3a3c42, cap: 'round' });
  g.moveTo(x, y + 16)
    .lineTo(x + (x - top.x) * 0.06, y - 8)
    .stroke({ width: 8, color: 0x7a5a40, cap: 'round' });
  const ribs = [-1, -0.5, 0, 0.5, 1].map((k) => top.x + k * R);
  g.moveTo(ribs[0]!, rim)
    .bezierCurveTo(ribs[0]!, top.y + H * 0.15, top.x - R * 0.45, top.y, top.x, top.y)
    .bezierCurveTo(top.x + R * 0.45, top.y, ribs[4]!, top.y + H * 0.15, ribs[4]!, rim);
  for (let i = 4; i > 0; i--)
    g.quadraticCurveTo((ribs[i]! + ribs[i - 1]!) / 2, rim - 9 * open, ribs[i - 1]!, rim);
  g.fill(color);
  for (const r of ribs)
    g.moveTo(top.x, top.y + 2)
      .quadraticCurveTo(lerp(top.x, r, 0.7), top.y + H * 0.12, r, rim)
      .stroke({ width: 1.6, color: shade(color, 0.28), alpha: open });
  g.roundRect(top.x - 2.5, top.y - 8, 5, 10, 2).fill(0x3a3c42);
}
