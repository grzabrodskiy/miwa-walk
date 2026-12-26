import { Container, Graphics, type PointData, type Text } from 'pixi.js';
import { clamp01, damp } from '@/core/math';
import type { Choice, Notice } from './choices';
import { BOX_PAD, boxText, messageBox } from './messageBox';

const GAP = 10;

/** Onto as many lines as it takes, about as long as each other. */
function wrap(t: Text, most: number): void {
  const natural = t.width;
  if (natural <= most) return;
  t.style.align = 'center';
  t.style.wordWrap = true;
  t.style.wordWrapWidth = Math.min(most, natural / Math.ceil(natural / most) + 60);
}

/** She's changed her mind already: anything shorter than this isn't worth showing (s). */
const SETTLE_S = 0.12;
/** What you can do about her, side by side: the name, what you get (+), what it costs (−). */
export class ChoiceStrip {
  readonly root = new Container();
  private readonly chips = new Container();
  private shown = '';
  private cards: readonly (Choice | Notice)[] = [];
  private wantedFor = 0;
  private on = 0;
  /** Width at scale 1. */
  private width = 0;

  constructor() {
    this.root.eventMode = 'none';
    this.root.visible = false;
    this.root.addChild(this.chips);
  }

  /** Up (or on its way), so other messages wait. */
  get up(): boolean {
    return this.wantedFor > 0 || this.on > 0.1;
  }

  /** Whether a screen point's on it. */
  hit(global: PointData): boolean {
    return this.root.visible && this.root.getBounds().containsPoint(global.x, global.y);
  }

  /** The card a screen point's on, if it's a choice. */
  at(global: PointData): Choice | null {
    if (!this.root.visible || this.on < 0.5) return null;
    const i = this.chips.children.findIndex((c) => c.getBounds().containsPoint(global.x, global.y));
    const card = this.cards[i];
    return card && 'act' in card ? card : null;
  }

  /** `scale`: the HUD's; `room`: the width there is for it. */
  update(
    choices: readonly (Choice | Notice)[] | null,
    scale: number,
    room: number,
    dt: number,
  ): void {
    this.wantedFor = choices ? this.wantedFor + dt : 0;
    const want = this.wantedFor > SETTLE_S;
    this.on = damp(this.on, want ? 1 : 0, want ? 16 : 12, dt);
    if (choices && want) this.fill(choices, room / scale);
    this.root.visible = this.on > 0.01;
    if (!this.root.visible) return;
    this.root.alpha = clamp01(this.on * 1.15);
    this.root.scale.set(Math.min(scale, room / Math.max(1, this.width)) * (0.94 + 0.06 * this.on));
  }

  /** (Too wide for the `room`? Onto another line: the print's never any smaller.) */
  private fill(choices: readonly (Choice | Notice)[], room: number): void {
    const key = JSON.stringify(choices) + Math.round(room);
    if (key === this.shown) return;
    this.shown = key;
    this.cards = choices;
    for (const c of this.chips.removeChildren()) c.destroy({ children: true });
    let left = room - GAP * (choices.length - 1);
    let x = 0;
    const all = choices.map((c) => {
      const lines = [boxText(c.title)];
      if ('act' in c) {
        lines.push(boxText(c.off ? c.gain : `+ ${c.gain}`, true));
        lines.push(boxText(c.off ? c.cost : `− ${c.cost}`, true));
      }
      return { lines, w: Math.max(...lines.map((l) => l.width)) + BOX_PAD.x * 2 };
    });
    // The narrowest first: what it doesn't need, the others can have.
    [...all]
      .sort((a, b) => a.w - b.w)
      .forEach(({ lines, w }, i) => {
        const most = left / (all.length - i);
        for (const l of lines) wrap(l, most - BOX_PAD.x * 2);
        left -= Math.min(w, most);
      });
    for (const [n, c] of choices.entries()) {
      const chip = new Container();
      const off = 'act' in c && c.off;
      const { lines } = all[n]!;
      const w = Math.max(...lines.map((l) => l.width)) + BOX_PAD.x * 2;
      let y = BOX_PAD.y;
      for (const l of lines) {
        l.anchor.set(0.5, 0);
        l.position.set(w / 2, y);
        y += l.height;
      }
      const bg = new Graphics();
      messageBox(bg, 0, 0, w, y + BOX_PAD.y);
      chip.addChild(bg, ...lines);
      chip.x = x;
      if (off) chip.alpha = 0.5;
      this.chips.addChild(chip);
      x += w + GAP;
    }
    this.width = x - GAP;
    this.chips.x = -this.width / 2;
  }
}
