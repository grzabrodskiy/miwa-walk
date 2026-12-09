import { Container, Graphics, Rectangle, Text } from 'pixi.js';
import { drawMiwaFace } from './Hud';
import { PALETTE, UI_FONT, UI_FONT_SCALE } from './palette';

const U = PALETTE.ui;
/** One turn of the phone icon (s): hold upright, rotate, hold sideways, back. */
const CYCLE_S = 2.4;

/**
 * A phone held upright: the street is a wide strip, so on a touch screen in portrait
 * the walk waits behind this card asking to turn the phone sideways (it covers and
 * swallows taps; the game is paused while it's up).
 */
export class RotateHint {
  readonly root = new Container();
  private readonly scrim = new Graphics();
  private readonly phone = new Container();
  /** A tiny Miwa on its screen (stays upright as the phone turns, like a real screen). */
  private readonly face = new Graphics();
  private readonly title: Text;
  private readonly sub: Text;
  private time = 0;
  private w = 0;
  private h = 0;
  /** Text is measured again once the web fonts are in (measured early, it's the wrong size). */
  private fontsFitted = false;

  constructor() {
    this.root.visible = false;
    this.root.eventMode = 'static'; // (swallows taps meant for the game underneath)
    const body = new Graphics()
      .roundRect(-34, -60, 68, 120, 12)
      .fill(U.button)
      .roundRect(-34, -60, 68, 120, 12)
      .stroke({ width: 4, color: U.text })
      .roundRect(-26, -46, 52, 88, 4)
      .fill(0x8fb3c9)
      .circle(0, 51, 4)
      .fill(U.textDim);
    // A tiny Miwa on its screen.
    drawMiwaFace(this.face, 0, 0);
    this.face.y = 8;
    this.phone.addChild(body, this.face);
    const text = (s: string, size: number, color: number, weight: '600' | '700') =>
      new Text({
        text: s,
        style: {
          fontFamily: UI_FONT,
          fontSize: size * UI_FONT_SCALE,
          fontWeight: weight,
          fill: color,
          align: 'center',
        },
      });
    this.title = text('Turn your phone sideways', 30, U.text, '700');
    this.sub = text('Miwa’s street is a wide one', 22, U.textDim, '600');
    this.title.anchor.set(0.5);
    this.sub.anchor.set(0.5);
    this.root.addChild(this.scrim, this.phone, this.title, this.sub);
  }

  /** Lays it out for a screen of `w` × `h` (screen px). */
  resize(w: number, h: number): void {
    this.w = w;
    this.h = h;
    this.scrim.clear().rect(0, 0, w, h).fill(U.panel);
    this.root.hitArea = new Rectangle(0, 0, w, h);
    const k = Math.min(w / 420, h / 700, 1.6);
    this.phone.scale.set(k);
    this.phone.position.set(w / 2, h / 2 - 70 * k);
    for (const t of [this.title, this.sub]) {
      t.scale.set(1);
      const fit = (w * 0.86) / Math.max(1, t.width);
      t.scale.set(Math.min(k, fit));
    }
    this.title.position.set(w / 2, h / 2 + 50 * k);
    this.sub.position.set(w / 2, h / 2 + 50 * k + 44 * this.title.scale.y);
  }

  update(dt: number, shown: boolean): void {
    this.root.visible = shown;
    if (!shown) {
      this.time = 0;
      return;
    }
    if (!this.fontsFitted && document.fonts.status === 'loaded') {
      this.fontsFitted = true;
      this.resize(this.w, this.h);
    }
    this.time = (this.time + dt) % CYCLE_S;
    // Upright for a beat, an eased quarter turn, sideways for a beat, and back.
    const u = this.time / CYCLE_S;
    const ease = (x: number) => x * x * (3 - 2 * x);
    const turn =
      u < 0.25 ? 0 : u < 0.45 ? ease((u - 0.25) / 0.2) : u < 0.8 ? 1 : 1 - ease((u - 0.8) / 0.2);
    this.phone.rotation = (-Math.PI / 2) * turn;
    this.face.rotation = -this.phone.rotation;
  }
}
