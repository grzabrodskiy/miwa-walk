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

/** A balloon on its string, from the hand at (x, y). */
export function drawBalloon(
  g: Graphics,
  x: number,
  y: number,
  sway: number,
  color: number,
  alpha: number,
): void {
  if (alpha <= 0.02) return;
  const bx = x + sway;
  const by = y - 250;
  g.moveTo(x, y)
    .quadraticCurveTo(x - sway * 0.6, y - 110, bx, by + 46)
    .stroke({ width: 1.8, color: 0xf4efe4, alpha: 0.9 * alpha });
  g.poly([bx - 6, by + 48, bx + 6, by + 48, bx, by + 38]).fill({
    color: shade(color, 0.2),
    alpha,
  });
  g.ellipse(bx, by, 34, 41).fill({ color, alpha });
  g.ellipse(bx - 12, by - 15, 7, 11).fill({ color: 0xffffff, alpha: 0.4 * alpha });
}

/** A walking stick under the hand at (x, y), its foot at `footX` on the ground (y = 0). */
export function drawCane(g: Graphics, x: number, y: number, footX: number): void {
  g.moveTo(footX, -2)
    .lineTo(x, y + 6)
    .stroke({ width: 5, color: 0x6b4e38, cap: 'round' });
  g.moveTo(x - 9, y + 4)
    .quadraticCurveTo(x, y - 3, x + 9, y + 5)
    .stroke({ width: 7, color: 0x57402f, cap: 'round' });
}

/** A broom stood on its bristles, held at (x, y). */
export function drawBroom(g: Graphics, x: number, y: number, side: number): void {
  const fx = x + side * 14;
  g.moveTo(fx, -34)
    .lineTo(x - side * 5, y - 62)
    .stroke({ width: 5.5, color: 0xb08a5c, cap: 'round' });
  g.poly([fx - 8, -44, fx + 8, -44, fx + 19, -1, fx - 19, -1]).fill(0xd9bd7a);
  g.rect(fx - 10, -40, 20, 6).fill(0x8a6a45);
  for (const k of [-10, -3, 4, 11])
    g.moveTo(fx + k * 0.6, -32)
      .lineTo(fx + k, -3)
      .stroke({ width: 1.4, color: 0xb0945a });
}
