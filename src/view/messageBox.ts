import { type Graphics, Text } from 'pixi.js';
import { KEY_COLORS, PALETTE, UI_FONT, UI_FONT_SCALE } from './palette';

const GOLD = 0xf2c46b;
/** Room round the words, at the sides and above and below (px). */
export const BOX_PAD = { x: 18, y: 8 } as const;

/** The one box for everything the game tells you, always in the same place: choices and messages. */
export function messageBox(g: Graphics, x: number, y: number, w: number, h: number, r = 14): void {
  g.roundRect(x, y, w, h, r)
    .fill({ color: PALETTE.ui.panel, alpha: 0.92 })
    .roundRect(x, y, w, h, r)
    .stroke({ width: 2, color: GOLD, alpha: 0.75 });
}

/** The same box with a tail: an animal's saying it. (People talk in cream bubbles.) The tail's from `x0` to `x1` on the bottom edge, down to its tip. */
export function speechBox(
  g: Graphics,
  box: { x: number; y: number; w: number; h: number },
  tail: { x0: number; x1: number; x: number; y: number } | null,
): void {
  messageBox(g, box.x, box.y, box.w, box.h);
  if (!tail) return;
  const b = box.y + box.h;
  g.poly([tail.x0, b - 3, tail.x1, b - 3, tail.x, tail.y])
    .fill({ color: PALETTE.ui.panel, alpha: 0.98 })
    .moveTo(tail.x0, b)
    .lineTo(tail.x, tail.y)
    .lineTo(tail.x1, b)
    .stroke({ width: 2, color: GOLD, alpha: 0.75, join: 'round' });
}

/** (Dimmer than the title, but no harder to read.) */
const SMALL = 0xddd6c8;

/** Words for a box, the same size and weight everywhere; `small` print is dimmer: what a choice gets you, and costs. */
export function boxText(words = '', small = false): Text {
  const U = PALETTE.ui;
  return new Text({
    text: words,
    style: {
      fontFamily: UI_FONT,
      fontWeight: '600',
      fontSize: 25 * UI_FONT_SCALE,
      fill: small ? SMALL : U.text,
    },
  });
}

/** No going in: a stop sign in place of the arrow, its foot at 0, 0. (Not red: that's hers and Miwa's.) */
export function drawNoGo(g: Graphics): Graphics {
  const r = 30;
  const y = -r - 3;
  const eight = (size: number) =>
    Array.from({ length: 8 }, (_, i) => {
      const a = ((i + 0.5) * Math.PI) / 4;
      return [Math.cos(a) * size, y + Math.sin(a) * size];
    }).flat();
  const bar = () => g.moveTo(-15, y - 15).lineTo(15, y + 15);
  g.poly(eight(r + 5)).fill({ color: PALETTE.ui.panel, alpha: 0.95 });
  // (Her paw: it's Miwa who says so.)
  g.ellipse(0, y + 6, 9, 7.2);
  for (const [px, py] of [
    [-11.4, -2.4],
    [-4.4, -9.6],
    [4.4, -9.6],
    [11.4, -2.4],
  ] as const)
    g.ellipse(px, y + py, 3.5, 4.4);
  g.fill(GOLD);
  bar().stroke({ width: 11, color: PALETTE.ui.panel });
  bar().stroke({ width: 5.5, color: PALETTE.ui.text, cap: 'round' });
  return g.poly(eight(r)).stroke({ width: 5.5, color: PALETTE.ui.text, join: 'round' });
}

/** Half the height of a mark's key, and how far above the tip its middle is. */
export const MARK_H = 23;
export const MARK_UP = 40;
/** The key that does it, over the thing itself, in the control's own colour: its tip's at 0, 0. */
export function drawMark(g: Graphics, control: 'enter' | 'act', wide = MARK_H * 2): Graphics {
  const color = KEY_COLORS[control];
  const [w, h] = [wide / 2, MARK_H];
  g.poly([-11, -MARK_UP + h - 2, 11, -MARK_UP + h - 2, 0, 0])
    .fill(color)
    .stroke({ width: 5, color: PALETTE.ui.panel, join: 'round', alignment: 0 })
    .roundRect(-w, -MARK_UP - h, w * 2, h * 2, 12)
    .fill(color)
    .stroke({ width: 5, color: PALETTE.ui.panel, alignment: 0 })
    .poly([-9, -MARK_UP + h - 3, 9, -MARK_UP + h - 3, 0, -5])
    .fill(color);
  if (control === 'enter')
    g.roundShape(
      [
        { x: 0, y: -MARK_UP - 12 },
        { x: 13, y: -MARK_UP + 10 },
        { x: -13, y: -MARK_UP + 10 },
      ],
      3,
    ).fill(PALETTE.ui.panel);
  return g;
}

/** An arrow pointing down at what the words are about, its tip at 0, 0. */
export function drawArrow(g: Graphics): Graphics {
  return g
    .poly([-19, -32, 19, -32, 0, 0])
    .fill(GOLD)
    .poly([-19, -32, 19, -32, 0, 0])
    .stroke({ width: 5, color: PALETTE.ui.panel, join: 'round', alignment: 0 });
}
