import type { Graphics } from 'pixi.js';

const BISCUIT = 0xd2a464;
const BISCUIT_EDGE = 0x8f6535;
const BISCUIT_LIGHT = 0xe9c48a;

/**
 * A little bone-shaped dog biscuit, centred on (0, 0), about 16 × 8 px: what the owner
 * keeps in her pocket and tosses Miwa.
 */
export function drawTreat(g: Graphics): Graphics {
  const knob = (x: number, y: number, r: number, c: number) => g.circle(x, y, r).fill(c);
  // Edge first (the same shape a touch bigger), then the biscuit, then a lit top.
  for (const [r, c, grow] of [
    [3.6, BISCUIT_EDGE, 1],
    [3.6, BISCUIT, 0],
  ] as const) {
    g.roundRect(-5.5 - grow, -2.2 - grow, 11 + grow * 2, 4.4 + grow * 2, 2).fill(c);
    knob(-6, -2.2, r + grow, c);
    knob(-6, 2.2, r + grow, c);
    knob(6, -2.2, r + grow, c);
    knob(6, 2.2, r + grow, c);
  }
  g.roundRect(-5, -2.4, 10, 1.6, 0.8).fill({ color: BISCUIT_LIGHT, alpha: 0.8 });
  return g;
}
