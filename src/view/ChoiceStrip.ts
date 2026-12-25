import { Container, Graphics, type PointData } from 'pixi.js';
import { clamp01, damp } from '@/core/math';
import type { Choice, Notice } from './choices';
import { BOX_PAD, boxText, messageBox } from './messageBox';

const GAP = 10;
/** The lines of a card, from its top (px). */
const LINES = [8, 41, 69] as const;
/** She's changed her mind already: anything shorter than this isn't worth showing (s). */
const SETTLE_S = 0.12;
/** What you can do about her, side by side: the name, what you get (+), what it costs (−). */
export class ChoiceStrip {
  readonly root = new Container();
  private readonly chips = new Container();
  private shown = '';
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
    if (choices && want) this.fill(choices);
    this.root.visible = this.on > 0.01;
    if (!this.root.visible) return;
    this.root.alpha = clamp01(this.on * 1.15);
    this.root.scale.set(Math.min(scale, room / Math.max(1, this.width)) * (0.94 + 0.06 * this.on));
  }

  private fill(choices: readonly (Choice | Notice)[]): void {
    const key = JSON.stringify(choices);
    if (key === this.shown) return;
    this.shown = key;
    for (const c of this.chips.removeChildren()) c.destroy({ children: true });
    let x = 0;
    for (const c of choices) {
      const chip = new Container();
      const off = 'act' in c && c.off;
      const lines = [boxText('heading', c.title)];
      if ('line' in c) lines.push(boxText('detail', c.line));
      else {
        lines.push(boxText('detail', off ? c.gain : `+ ${c.gain}`));
        lines.push(boxText('cost', off ? c.cost : `− ${c.cost}`));
      }
      for (const l of lines) l.anchor.set(0.5, 0);
      const w = Math.max(150, ...lines.map((l) => l.width)) + BOX_PAD.x * 2;
      const bg = new Graphics();
      messageBox(bg, 0, 0, w, lines.length > 2 ? 104 : 76);
      chip.addChild(bg, ...lines);
      lines.forEach((l, i) => l.position.set(w / 2, LINES[i]!));
      chip.x = x;
      if (off) chip.alpha = 0.5;
      this.chips.addChild(chip);
      x += w + GAP;
    }
    this.width = x - GAP;
    this.chips.x = -this.width / 2;
  }
}
