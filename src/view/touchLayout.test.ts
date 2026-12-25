import { describe, expect, it } from 'vitest';
import { type Insets, NO_INSETS, padDirection, streetDirection, touchLayout } from './touchLayout';

const NOTCH: Insets = { left: 59, right: 59, top: 0, bottom: 21 };
/** Real phones and tablets held sideways, with and without the browser's own bars (px). */
const SCREENS: [string, number, number, Insets][] = [
  ['iPhone SE (1st)', 568, 320, NO_INSETS],
  ['iPhone SE', 667, 331, NO_INSETS],
  ['small Android', 640, 360, NO_INSETS],
  ['Android', 740, 360, NO_INSETS],
  ['Android with a notch', 915, 412, { left: 40, right: 0, top: 0, bottom: 0 }],
  ['iPhone, in Safari', 844, 340, NOTCH],
  ['iPhone, full screen', 844, 390, NOTCH],
  ['iPhone Pro Max', 932, 430, NOTCH],
  ['iPad', 1024, 768, NO_INSETS],
];

/** As Game.layout scales the design to the screen. */
const setup = (w: number, h: number, insets: Insets) => {
  const px = Math.min(h / 1080, w / 1440);
  return { px, width: w / px, height: h / px, l: touchLayout(w / px, h / px, px, insets) };
};

describe('touch controls', () => {
  it.each(SCREENS)('are big enough for a thumb, and apart: %s', (_, w, h, insets) => {
    const { px, l } = setup(w, h, insets);
    const all = Object.entries(l.buttons);
    for (const [, b] of all) {
      expect(b.r * 2 * px).toBeGreaterThanOrEqual(58);
      expect(b.r).toBe(l.buttons.treat.r); // (all one size)
    }
    expect(l.pad.h).toBeCloseTo(l.buttons.treat.r * 2);
    expect(l.pad.split).toBeCloseTo(l.pad.x);
    expect(l.pad.h * px).toBeGreaterThanOrEqual(58);
    expect((l.pad.split - (l.pad.x - l.pad.w / 2)) * px).toBeGreaterThanOrEqual(58);
    for (const [a, p] of all)
      for (const [b, q] of all)
        if (a < b) expect((Math.hypot(p.x - q.x, p.y - q.y) - p.r - q.r) * px).toBeGreaterThan(8);
  });

  it.each(SCREENS)('keep clear of the notch, the corners and the middle: %s', (_, w, h, insets) => {
    const { px, width, height, l } = setup(w, h, insets);
    for (const b of Object.values(l.buttons)) {
      expect((width - b.x - b.r) * px).toBeGreaterThanOrEqual(insets.right);
      expect((height - b.y - b.r) * px).toBeGreaterThanOrEqual(insets.bottom);
      expect(b.x / width).toBeGreaterThan(0.6);
    }
    expect((l.pad.x - l.pad.w / 2) * px).toBeGreaterThanOrEqual(insets.left);
    expect((height - l.pad.y - l.pad.h / 2) * px).toBeGreaterThanOrEqual(insets.bottom);
    expect(l.padZone.x + l.padZone.w).toBeLessThan(l.buttonZone.x);
    expect((l.padZone.x + l.padZone.w) / width).toBeLessThan(0.36);
    expect(l.top / height).toBeGreaterThan(0.5);
  });

  it('put Treat and Praise nearest the resting thumb, and Scream further off', () => {
    const { l, width, height } = setup(844, 390, NOTCH);
    const { treat, praise, scream, enter } = l.buttons;
    expect(treat.x + treat.y).toBe(
      Math.max(...[treat, praise, scream, enter].map((b) => b.x + b.y)),
    );
    expect(praise.y).toBe(treat.y);
    expect(scream.y).toBeLessThan(praise.y);
    expect(width).toBeGreaterThan(height);
  });

  it('walk toward a finger on the street: back on the left of the owner, on to the right', () => {
    expect(streetDirection(100, 700, 1, 40)).toBe(-1);
    expect(streetDirection(1500, 700, 1, 40)).toBe(1);
    expect(streetDirection(1500, 700, -1, 40)).toBe(1);
    expect(streetDirection(710, 700, 1, 40)).toBe(1); // (on the owner: as they were going)
    expect(streetDirection(710, 700, -1, 40)).toBe(-1);
  });

  it('change direction as the thumb slides across, without flickering at the seam', () => {
    const { l } = setup(844, 390, NO_INSETS);
    const { split, w } = l.pad;
    expect(padDirection(l, split - w * 0.3)).toBe(-1);
    expect(padDirection(l, split + w * 0.3)).toBe(1);
    expect(padDirection(l, split - 1, 1)).toBe(1);
    expect(padDirection(l, split + 1, -1)).toBe(-1);
  });
});
