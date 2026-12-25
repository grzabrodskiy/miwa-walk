import { readTime } from '../reading';
import { Container, Graphics, Text } from 'pixi.js';
import { smoothstep } from '@/core/math';
import { Spring } from '@/core/Spring';
import { BUBBLE, SPEECH_FONT, UI_FONT_SCALE } from '../palette';

const BG = 0xfbf4e6;
const INK = 0x2b2f3a;

/** A passer-by's speech bubble: the owner's style, a size down, over their head. */
export class SpeechBubble {
  readonly root = new Container({ label: BUBBLE });
  private readonly bg = new Graphics();
  private readonly text = new Text({
    text: '',
    style: {
      fontFamily: SPEECH_FONT,
      fontWeight: '600',
      fontSize: 25 * UI_FONT_SCALE,
      fill: INK,
    },
  });
  private left = 0;
  private readonly pop = new Spring(0, 260, 16);

  constructor() {
    this.text.anchor.set(0.5);
    this.root.addChild(this.bg, this.text);
    this.root.scale.set(0);
  }

  get talking(): boolean {
    return this.left > 0;
  }

  say(text: string, seconds = 1.9): void {
    this.text.text = text;
    const w = this.text.width + 30;
    const h = 46;
    this.bg
      .clear()
      .roundRect(-w / 2, -h - 14, w, h, 20)
      .fill(BG)
      .stroke({ width: 3, color: INK, alpha: 0.22 })
      .poly([-9, -16, 9, -16, 0, -1])
      .fill(BG);
    this.text.position.set(0, -h / 2 - 14);
    if (this.left <= 0) this.pop.impulse(8);
    this.left = Math.max(seconds, readTime(text));
  }

  hush(): void {
    this.left = 0;
  }

  /** `scale`: undoes the speaker's own size (and grows on phones). */
  update(scale: number, dt: number): void {
    this.left = Math.max(0, this.left - dt);
    const pop = this.pop.pop(this.left > 0 ? 1 : 0, dt);
    this.root.scale.set(pop * scale);
    this.root.alpha = smoothstep((pop - 0.12) / 0.4); // (closing, never a sliver left over)
  }
}
