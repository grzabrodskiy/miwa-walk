import { Container, Graphics, Sprite, Text, type Texture } from 'pixi.js';
import { PALETTE, SPEECH_FONT, UI_FONT, UI_FONT_SCALE } from '../palette';

const PAPER = 0xf8f3e8;
const INK = 0x3a3b44;
const U = PALETTE.ui;

export interface PolaroidOptions {
  /** Overall width; the photo in it is 4:3. */
  w: number;
  texture: Texture | null;
  caption: string;
  /** Smaller, after the caption (a date). */
  note?: string;
  captionSize?: number;
}

/** Height of a polaroid `w` wide. */
export const polaroidHeight = (w: number) => {
  const m = w * 0.045;
  return m + (w - 2 * m) * 0.75 + w * 0.175;
};

/** A printed photo: white border, the picture, a handwritten line. Origin: its centre. */
export function polaroid(o: PolaroidOptions): Container {
  const c = new Container();
  const { w } = o;
  const m = w * 0.045;
  const h = polaroidHeight(w);
  const pw = w - 2 * m;
  const ph = pw * 0.75;
  const x0 = -w / 2;
  const y0 = -h / 2;
  c.addChild(
    new Graphics()
      .roundRect(x0 + w * 0.012, y0 + w * 0.02, w, h, w * 0.016)
      .fill({ color: 0x000000, alpha: 0.28 })
      .roundRect(x0, y0, w, h, w * 0.016)
      .fill(PAPER)
      .rect(x0 + m, y0 + m, pw, ph)
      .fill(0xd9d2c4),
  );
  if (o.texture) {
    const s = new Sprite(o.texture);
    s.position.set(x0 + m, y0 + m);
    s.setSize(pw, ph);
    c.addChild(s);
  }
  const size = o.captionSize ?? w * 0.088;
  const line = y0 + m + ph + (h - m - ph) / 2;
  const t = new Text({
    text: o.caption,
    style: { fontFamily: SPEECH_FONT, fontSize: size, fill: INK },
  });
  t.anchor.set(o.note ? 0 : 0.5, 0.5);
  t.position.set(o.note ? x0 + m + w * 0.01 : 0, line);
  c.addChild(t);
  let room = pw;
  if (o.note) {
    const n = new Text({
      text: o.note,
      style: { fontFamily: SPEECH_FONT, fontSize: size * 0.62, fill: 0x8a8478 },
    });
    n.anchor.set(1, 0.5);
    n.position.set(-x0 - m - w * 0.01, line);
    c.addChild(n);
    room -= n.width + w * 0.04;
  }
  if (t.width > room) t.scale.set(room / t.width);
  return c;
}

/** An album slot still to fill: a dashed frame, a camera, and how to get this one. */
export function emptySlot(w: number, hint: string, hintSize: number): Container {
  const c = new Container();
  const h = polaroidHeight(w);
  const g = new Graphics();
  g.roundRect(-w / 2, -h / 2, w, h, w * 0.03).fill({ color: 0x262d31, alpha: 1 });
  const dash = w * 0.05;
  for (const [ax, ay, bx, by] of [
    [-w / 2, -h / 2, w / 2, -h / 2],
    [w / 2, -h / 2, w / 2, h / 2],
    [w / 2, h / 2, -w / 2, h / 2],
    [-w / 2, h / 2, -w / 2, -h / 2],
  ] as const) {
    const len = Math.hypot(bx - ax, by - ay);
    const n = Math.round(len / dash / 2);
    for (let i = 0; i < n; i++) {
      const a = (i + 0.25) / n;
      const b = (i + 0.75) / n;
      g.moveTo(ax + (bx - ax) * a, ay + (by - ay) * a).lineTo(
        ax + (bx - ax) * b,
        ay + (by - ay) * b,
      );
    }
  }
  g.stroke({ width: Math.max(1.5, w * 0.008), color: U.textDim, alpha: 0.4, cap: 'round' });
  // A little camera.
  const k = w / 240;
  const cy = -h * 0.17;
  g.roundRect(-26 * k, cy - 17 * k, 52 * k, 37 * k, 7 * k)
    .roundRect(-10 * k, cy - 24 * k, 20 * k, 10 * k, 3 * k)
    .fill({ color: U.textDim, alpha: 0.4 })
    .circle(0, cy + 2 * k, 11.5 * k)
    .fill(0x262d31)
    .circle(0, cy + 2 * k, 7 * k)
    .fill({ color: U.textDim, alpha: 0.4 });
  c.addChild(g);
  const t = new Text({
    text: hint,
    style: {
      fontFamily: UI_FONT,
      fontSize: hintSize * UI_FONT_SCALE,
      fontWeight: '500',
      fill: U.textDim,
      align: 'center',
      wordWrap: true,
      wordWrapWidth: w * 0.86,
      lineHeight: hintSize * 1.3,
    },
  });
  t.anchor.set(0.5, 0);
  t.position.set(0, h * 0.06);
  c.addChild(t);
  return c;
}
