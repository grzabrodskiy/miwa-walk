import { Container, Graphics, Rectangle, Text } from 'pixi.js';
import { drawMiwaFace } from './Hud';
import { PALETTE, UI_FONT, UI_FONT_SCALE } from './palette';

const U = PALETTE.ui;

/** The story: who Miwa is and what the game is about. */
const STORY = [
  'Miwa is a lovely Shiba Inu with a mind of her own. She is sweet, curious and ' +
    'completely sure of what she wants: the lamp post that smells of yesterday, the cat ' +
    'on the wall, the café that once gave her a biscuit.',
  'Some days she trots beside you like a dream. Other days she plants all four paws and ' +
    'won’t budge, flops over in the middle of the sidewalk, or lets out the famous ' +
    'shiba scream.',
  'Miwa Walk is a cozy game about taking her into town. You have a shopping list, a ' +
    'deadline and a dog with her own plans. You can’t steer her: you read her, wait for ' +
    'her, call her back, tempt her with a treat, or hold firm when a cat appears. Get it ' +
    'right and she trusts you a little more.',
];

/** How to walk her, in the words of the device in hand. */
const howTo = (touch: boolean): string[] =>
  touch
    ? [
        'Hold anywhere to walk; the left edge walks back. Let go to stop and wait: often the right call.',
        'Call when she winds up to something (ears up, a "!"), and when she’s good, to praise her.',
        'Tug for a short yank. Hold it to brace: braced before she bolts, the chase is over.',
        'Treats lure her, reward her, or talk her into a shop.',
        'At a shop door: tap the door, or swipe up, to go in.',
      ]
    : [
        'Hold → or D to walk; ← or A walks back. Let go to stop and wait: often the right call.',
        'Call (C) when she winds up to something (ears up, a "!"), and when she’s good, to praise her.',
        'Tug (Space) for a short yank. Hold it to brace: braced before she bolts, the chase is over.',
        'Treats (T) lure her, reward her, or talk her into a shop.',
        'At a shop door: ↑, W or E, or click the door, to go in. F: full screen. M: sound. O or Esc: options.',
      ];

const CREDITS =
  'Made with TypeScript and PixiJS. Fraunces, Shantell Sans and the shop-sign fonts: SIL Open Font License.';

interface Layout {
  panelW: number;
  panelH: number;
  titleSize: number;
  bodySize: number;
  /** Story column (x from the panel's left edge), width. */
  story: { x: number; y: number; w: number };
  /** How-to column: beside the story (phones) or below it (desktop). */
  how: { x: number; y: number; w: number };
  credits: { y: number; size: number };
  btn: { w: number; h: number; size: number };
  face: number;
}

/** Desktop and tablets: one column. */
const COLUMN: Layout = {
  panelW: 1100,
  panelH: 880,
  titleSize: 52,
  bodySize: 21,
  story: { x: 60, y: 120, w: 980 },
  how: { x: 60, y: 470, w: 980 },
  credits: { y: 712, size: 17 },
  btn: { w: 260, h: 70, size: 26 },
  face: 2.2,
};

/** Phones in landscape: the story left, how to walk right, big type. */
const WIDE: Layout = {
  panelW: 2000,
  panelH: 1000,
  titleSize: 80,
  bodySize: 31,
  story: { x: 70, y: 150, w: 900 },
  how: { x: 1030, y: 150, w: 900 },
  credits: { y: 790, size: 24 },
  btn: { w: 420, h: 110, size: 42 },
  face: 3.4,
};

const text = (size: number, color: number, weight = '400', wrap = 0) =>
  new Text({
    text: '',
    style: {
      fontFamily: UI_FONT,
      fontSize: size * UI_FONT_SCALE,
      fontWeight: weight as '400',
      fill: color,
      wordWrap: wrap > 0,
      wordWrapWidth: wrap,
      // (Line height only on wrapped body text: on a one-line heading it trims the last
      // glyph's measured width.)
      ...(wrap > 0 ? { lineHeight: size * UI_FONT_SCALE * 1.42 } : {}),
    },
  });

/**
 * About Miwa: her story, how to walk her, credits. Opened from the options screen
 * (which owns the keyboard while it's open: Esc / Enter close this).
 */
export class AboutPanel {
  readonly root = new Container();
  onClose: (() => void) | null = null;

  private readonly bg = new Graphics();
  private readonly face = new Graphics();
  private readonly title = text(52, U.text, '600');
  private readonly story = text(21, U.text, '400', 980);
  private readonly howTitle = text(24, U.textDim, '600');
  private readonly how = text(21, U.text, '400', 980);
  private readonly credits = text(17, U.textDim, '400', 980);
  private readonly btn = new Container();
  private readonly btnBg = new Graphics();
  private readonly btnText = text(26, U.panel, '600');
  private L: Layout = COLUMN;
  private touch = false;
  private dirty = true;

  constructor() {
    this.root.visible = false;
    drawMiwaFace(this.face, 0, 0);
    this.title.text = 'About Miwa';
    this.title.anchor.set(0.5, 0);
    this.howTitle.text = 'How to walk her';
    this.credits.text = CREDITS;
    this.credits.anchor.set(0.5, 0);
    this.credits.style.align = 'center';
    this.btnText.text = 'Back';
    this.btnText.anchor.set(0.5);
    this.btn.addChild(this.btnBg, this.btnText);
    this.btn.eventMode = 'static';
    this.btn.cursor = 'pointer';
    this.btn.on('pointertap', () => this.onClose?.());
    this.root.addChild(
      this.bg,
      this.face,
      this.title,
      this.story,
      this.howTitle,
      this.how,
      this.credits,
      this.btn,
    );
    // (Laid out on first show: measuring text now, before the fonts are in, would size
    // it for the fallback font and clip the real one.)
  }

  /** Phones (wide, touch): two columns; the how-to speaks of buttons, not keys. */
  setMode(touch: boolean, wide: boolean): void {
    this.touch = touch;
    this.L = wide ? WIDE : COLUMN;
    if (this.root.visible) this.layout();
    else this.dirty = true;
  }

  show(on: boolean): void {
    if (on && this.dirty) {
      this.dirty = false;
      this.layout();
    }
    this.root.visible = on;
  }

  get height(): number {
    return this.L.panelH;
  }

  private layout(): void {
    const L = this.L;
    const left = -L.panelW / 2;
    this.bg
      .clear()
      .roundRect(left, 0, L.panelW, L.panelH, 32)
      .fill({ color: U.panel, alpha: 0.98 })
      .roundRect(left, 0, L.panelW, L.panelH, 32)
      .stroke({ width: 2, color: U.textDim, alpha: 0.18 });
    this.title.style.fontSize = L.titleSize * UI_FONT_SCALE;
    this.title.position.set(0, L.titleSize * 0.55);
    // Her face beside the title.
    this.face.scale.set(L.face);
    const titleW = this.title.width;
    this.face.position.set(
      -titleW / 2 - 24 * L.face,
      L.titleSize * 0.55 + this.title.height * 0.55,
    );
    for (const [t, size, w] of [
      [this.story, L.bodySize, L.story.w],
      [this.how, L.bodySize, L.how.w],
    ] as const) {
      t.style.fontSize = size * UI_FONT_SCALE;
      t.style.lineHeight = size * UI_FONT_SCALE * 1.42;
      t.style.wordWrapWidth = w;
    }
    this.story.text = STORY.join('\n\n');
    this.story.position.set(left + L.story.x, L.story.y);
    this.howTitle.style.fontSize = (L.bodySize + 3) * UI_FONT_SCALE;
    this.howTitle.position.set(left + L.how.x, L.how.y);
    this.how.text = howTo(this.touch)
      .map((l) => `•  ${l}`)
      .join('\n');
    this.how.position.set(left + L.how.x, L.how.y + this.howTitle.height + 12);
    this.credits.style.fontSize = L.credits.size * UI_FONT_SCALE;
    this.credits.style.wordWrapWidth = L.panelW - 120;
    this.credits.position.set(0, L.credits.y);
    this.btnBg
      .clear()
      .roundRect(0, 0, L.btn.w, L.btn.h, L.btn.h / 2)
      .fill(U.strength);
    this.btnText.style.fontSize = L.btn.size * UI_FONT_SCALE;
    this.btnText.position.set(L.btn.w / 2, L.btn.h / 2);
    this.btn.hitArea = new Rectangle(0, 0, L.btn.w, L.btn.h);
    this.btn.position.set(-L.btn.w / 2, L.panelH - L.btn.h - 34);
  }
}
