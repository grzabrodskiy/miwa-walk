import type { Graphics } from 'pixi.js';

const SHADE = 0xd9e3ec; // the underside, in the sky's own blue-grey
const BODY = 0xfbfaf6;
const LIGHT = 0xffffff;

/**
 * A fair-weather cumulus: a flat, shaded base, and lobes that build into a dome (the
 * biggest in the middle, each a little different), lit from above. `rnd` gives 0–1
 * (the caller's own seeded stream), so a cloud is the same every time it's drawn.
 * (x, base) is the middle of the flat base; w × h is the cloud's size. Draw it into a
 * Graphics of its own and set that one's alpha: the shapes overlap.
 */
export function drawCumulus(
  g: Graphics,
  x: number,
  base: number,
  w: number,
  h: number,
  rnd: () => number,
): void {
  const n = 5 + Math.floor(rnd() * 2);
  const lobes: { cx: number; cy: number; r: number }[] = [];
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const dome = Math.sin(Math.PI * (0.1 + 0.8 * t));
    const r = h * (0.24 + 0.34 * dome) * (0.85 + 0.3 * rnd());
    lobes.push({
      cx: x - w / 2 + w * (0.14 + 0.72 * t) + (rnd() - 0.5) * w * 0.05,
      cy: base - h * 0.22 - r * 0.75 - h * 0.18 * dome,
      r,
    });
  }
  // The underside: a flat base and the lobes' lower halves, in shadow.
  g.ellipse(x, base - h * 0.17, w * 0.47, h * 0.17).fill(SHADE);
  for (const l of lobes) g.circle(l.cx, l.cy + l.r * 0.16, l.r).fill(SHADE);
  // The lit body, a little up from its shadow (so a band of shade stays along the base).
  for (const l of lobes) g.circle(l.cx, l.cy, l.r * 0.97).fill(BODY);
  g.ellipse(x, base - h * 0.3, w * 0.4, h * 0.15).fill(BODY);
  // Sun on the tops of the lobes.
  for (const l of lobes)
    g.circle(l.cx - l.r * 0.22, l.cy - l.r * 0.32, l.r * 0.52).fill({ color: LIGHT, alpha: 0.7 });
}

/** A seeded 0–1 stream for clouds drawn outside a sim Rng (a mulberry32). */
export function cloudRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
