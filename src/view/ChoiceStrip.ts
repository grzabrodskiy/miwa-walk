import { Container, Graphics, Text } from 'pixi.js';
import { clamp01, damp } from '@/core/math';
import type { Choice } from './choices';
import { PALETTE, UI_FONT, UI_FONT_SCALE } from './palette';

const U = PALETTE.ui;
const PAD_X = 18;
const GAP = 10;
/** The strip's height (HUD units). */
export const STRIP_H = 104;
/** She's changed her mind already: anything shorter than this isn't worth showing (s). */
const SETTLE_S = 0.12;
const COLORS: Record<Choice['act'], number> = {
  stay: 0xb9d3e6,
  treat: U.treat,
  enter: 0xf2c46b,
  scream: 0xa77bc8,
  pet: 0xe7a9b8,
};

const text = (s: string, size: number, color: number, weight: '600' | '700') => {
  const t = new Text({
    text: s,
    style: {
      fontFamily: UI_FONT,
      fontSize: size * UI_FONT_SCALE,
      fontWeight: weight,
      fill: color,
    },
  });
  t.anchor.set(0.5, 0);
  return t;
};

/** What you can do about her, side by side: the name, what you get (+), what it costs (−). */
export class ChoiceStrip {
  readonly root = new Container();
  private readonly chips = new Container();
  private shown = '';
  private wantedFor = 0;
  private on = 0;
  /** What's up, for whoever has to read it: `key` is the same however the numbers go. */
  reading: { key: string; text: string } | null = null;
  /** Width at scale 1. */
  private width = 0;

  constructor() {
    this.root.eventMode = 'none';
    this.root.visible = false;
    this.root.addChild(this.chips);
  }

  /** Up (or on its way), so other messages keep below it. */
  get up(): boolean {
    return this.on > 0.5;
  }

  /** `scale`: the HUD's; `room`: the width there is for it. */
  update(choices: readonly Choice[] | null, scale: number, room: number, dt: number): void {
    this.wantedFor = choices ? this.wantedFor + dt : 0;
    const want = this.wantedFor > SETTLE_S;
    this.on = damp(this.on, want ? 1 : 0, want ? 16 : 12, dt);
    if (choices && want) this.fill(choices);
    this.reading =
      choices && want && choices.length > 1 // (just the one: nothing to decide in a hurry)
        ? {
            key: choices.map((c) => c.title).join('|'),
            text: choices.map((c) => `${c.title} ${c.gain} ${c.cost}`).join(' '),
          }
        : null;
    this.root.visible = this.on > 0.01;
    if (!this.root.visible) return;
    this.root.alpha = clamp01(this.on * 1.15);
    this.root.scale.set(Math.min(scale, room / Math.max(1, this.width)) * (0.94 + 0.06 * this.on));
  }

  private fill(choices: readonly Choice[]): void {
    const key = JSON.stringify(choices);
    if (key === this.shown) return;
    this.shown = key;
    for (const c of this.chips.removeChildren()) c.destroy({ children: true });
    let x = 0;
    for (const c of choices) {
      const chip = new Container();
      const color = COLORS[c.act];
      const lines = [
        text(c.title, 25, color, '700'),
        text(c.off ? c.gain : `+ ${c.gain}`, 22, U.text, '600'),
        text(c.off ? c.cost : `− ${c.cost}`, 22, U.textDim, '600'),
      ];
      const w = Math.max(150, ...lines.map((l) => l.width)) + PAD_X * 2;
      const bg = new Graphics()
        .roundRect(0, 0, w, STRIP_H, 14)
        .fill({ color: U.panel, alpha: 0.88 })
        .roundRect(0, 0, w, STRIP_H, 14)
        .stroke({ width: 2, color, alpha: 0.7 });
      chip.addChild(bg, ...lines);
      lines.forEach((l, i) => l.position.set(w / 2, [8, 41, 69][i]!));
      chip.x = x;
      if (c.off) chip.alpha = 0.5;
      this.chips.addChild(chip);
      x += w + GAP;
    }
    this.width = x - GAP;
    this.chips.x = -this.width / 2;
  }
}
