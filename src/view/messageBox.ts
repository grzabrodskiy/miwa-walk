import { type Graphics, Text } from 'pixi.js';
import { PALETTE, UI_FONT, UI_FONT_SCALE } from './palette';

const GOLD = 0xf2c46b;
/** Room round the words, at the sides and above and below (px). */
export const BOX_PAD = { x: 18, y: 8 } as const;

/** The one box for everything the game tells you, always in the same place: choices and messages. */
export function messageBox(g: Graphics, x: number, y: number, w: number, h: number): void {
  g.roundRect(x, y, w, h, 14)
    .fill({ color: PALETTE.ui.panel, alpha: 0.92 })
    .roundRect(x, y, w, h, 14)
    .stroke({ width: 2, color: GOLD, alpha: 0.75 });
}

/** Words for a box: a heading, plain text, or the small print under it. The same everywhere. */
export function boxText(kind: 'heading' | 'text' | 'detail' | 'cost', words = ''): Text {
  const U = PALETTE.ui;
  const fill = kind === 'heading' ? GOLD : kind === 'cost' ? U.textDim : U.text;
  const size = kind === 'heading' || kind === 'text' ? 26 : 22;
  return new Text({
    text: words,
    style: { fontFamily: UI_FONT, fontWeight: '600', fontSize: size * UI_FONT_SCALE, fill },
  });
}

/** An arrow pointing down at what the words are about, its tip at 0, 0. */
export function drawArrow(g: Graphics): Graphics {
  return g
    .poly([-19, -32, 19, -32, 0, 0])
    .fill(GOLD)
    .poly([-19, -32, 19, -32, 0, 0])
    .stroke({ width: 5, color: PALETTE.ui.panel, join: 'round', alignment: 0 });
}
