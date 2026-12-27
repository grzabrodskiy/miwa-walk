import { Container, Graphics, type Text } from 'pixi.js';
import { drawGlove } from './finds/findArt';
import { PALETTE } from './palette';
import { drawItem } from './shopItems';
import { drawTreat } from './treatArt';
import type { Win, WinId } from './wins';

const U = PALETTE.ui;
const GOLD = 0xf2c46b;
const ROW = 46;
const TOP = 34;
/** A new one's written out for this long (s), even with the list folded. */
const FRESH_S = 6;
const POP_S = 0.7;

export interface WinsFrame {
  /** Where the shopping list ends, how wide it is, and how far down there's room (its units). */
  top: number;
  width: number;
  room: number;
  folded: boolean;
  seed: number;
  dt: number;
}

/**
 * What the walk's brought besides the shopping: each good deed once it's done, and what came of
 * it. Right under the list and folded with it; not there at all till there's something to show.
 */
export class WinsCard {
  readonly root = new Container();
  private readonly bg = new Graphics();
  private readonly icons = new Container();
  private readonly pulse = new Graphics();
  private readonly title: Text;
  private readonly wins: { win: Win; name: Text }[] = [];
  private key = '';
  private fresh = 0;
  private pop = 0;
  private popAt = { x: 0, y: 0 };

  constructor(private readonly label: (text: string, size: number, color: number) => Text) {
    this.title = label('Good deeds', 16, U.textDim);
    this.title.anchor.set(0, 0.5);
    this.root.addChild(this.bg, this.title, this.icons, this.pulse);
    this.root.visible = false;
  }

  add(win: Win): void {
    if (this.wins.some((w) => w.win.id === win.id)) return;
    const name = this.label(win.name, 18, U.text);
    name.anchor.set(0, 0.5);
    this.root.addChild(name);
    this.wins.push({ win, name });
    this.fresh = FRESH_S;
    this.pop = POP_S;
    this.key = '';
  }

  /** How wide it is written out, for the list above to match. */
  get need(): number {
    return Math.max(0, ...this.wins.map(({ name }) => 64 + name.width + 86));
  }

  /** Lay it out again (the screen's changed). */
  reset(): void {
    this.key = '';
  }

  update({ top, width, room, folded, seed, dt }: WinsFrame): void {
    const n = this.wins.length;
    if (!n) return;
    this.fresh = Math.max(0, this.fresh - dt);
    // Written out, or just the new one, or pictures: whatever there's room for.
    const fits = (rows: number) => TOP + rows * ROW + 8 <= room;
    const across = Math.max(1, Math.floor((width - 20) / 53));
    const how = !folded && fits(n) ? 'all' : this.fresh > 0 && fits(1) ? 'new' : 'icons';
    const rows = how === 'all' ? n : how === 'new' ? 1 : Math.ceil(n / across);
    this.root.visible = fits(rows);
    this.root.y = top + 8;
    const key = [how, n, width].join();
    if (key !== this.key) {
      this.key = key;
      this.lay(how, rows, across, width, seed);
    }
    this.pop = Math.max(0, this.pop - dt);
    const k = this.pop / POP_S;
    this.pulse.clear();
    if (k > 0)
      this.pulse
        .circle(this.popAt.x, this.popAt.y, 22 + (1 - k) * 20)
        .stroke({ width: 3, color: GOLD, alpha: k });
  }

  private lay(how: 'all' | 'new' | 'icons', rows: number, across: number, w: number, seed: number) {
    const n = this.wins.length;
    for (const c of this.icons.removeChildren()) c.destroy();
    this.title.position.set(16, TOP / 2 + 3);
    // (Wide enough for its words, whatever the list's doing; it grows to the left.)
    const wide = how === 'icons' ? w : Math.max(w, this.need);
    const x0 = w - wide;
    this.title.x = x0 + 16;
    this.bg
      .clear()
      .roundRect(x0, 0, wide, TOP + rows * ROW + 8, 18)
      .fill({ color: U.panel, alpha: 0.86 });
    this.wins.forEach(({ win, name }, i) => {
      const row = how === 'all' ? i : how === 'new' ? 0 : Math.floor(i / across);
      const shown = how !== 'new' || i === n - 1;
      const cell = (w - 20) / across;
      const cx = how === 'icons' ? 10 + cell * ((i % across) + 0.5) : x0 + 34;
      const cy = TOP + (row + 0.5) * ROW;
      name.visible = shown && how !== 'icons';
      name.position.set(x0 + 64, cy);
      if (!shown) return;
      this.popAt = { x: cx, y: cy }; // (the last one's the new one)
      const tile = new Graphics()
        .roundRect(cx - 18, cy - 18, 36, 36, 8)
        .fill({ color: 0x4a4230, alpha: 0.95 })
        .stroke({ width: 1.6, color: GOLD, alpha: 0.9 });
      const icon = drawDeed(win.id);
      icon.position.set(cx, cy);
      this.icons.addChild(tile, icon);
      if (how !== 'icons') this.reward(win, w - 18, cy, seed);
    });
  }

  /** What came of it, at the end of its row. */
  private reward({ got }: Win, right: number, cy: number, seed: number): void {
    const g = new Graphics();
    if (got === 'trust') heart(g, right - 12, cy, 10, 0xf0a08c);
    else if ('item' in got) drawItem(g, got.item, right - 14, cy + 14, 0.58, 0, seed);
    else {
      const count = this.label(`+${got.treats}`, 18, GOLD);
      count.anchor.set(1, 0.5);
      count.position.set(right - 26, cy);
      const treat = drawTreat(new Graphics());
      treat.position.set(right - 11, cy);
      this.icons.addChild(count, treat);
    }
    this.icons.addChild(g);
  }
}

function heart(g: Graphics, x: number, y: number, r: number, color: number): void {
  g.moveTo(x, y + r)
    .bezierCurveTo(x - r * 1.9, y - r * 0.2, x - r, y - r * 1.4, x, y - r * 0.4)
    .bezierCurveTo(x + r, y - r * 1.4, x + r * 1.9, y - r * 0.2, x, y + r)
    .fill(color);
}

/** Each deed's little picture, centred on (0, 0), to fit a 36 px tile. */
export function drawDeed(id: WinId): Graphics {
  const g = new Graphics();
  switch (id) {
    case 'glove':
      drawGlove(g).scale.set(0.66);
      g.rotation = -0.5;
      break;
    case 'puppy':
      dogFace(g, 0xeac995, 0xd9ac6c, 0xfff3de, true);
      break;
    case 'shy':
      dogFace(g, 0xd9c4a4, 0x8a5f3e, 0xf4e8d4, false);
      break;
    case 'swap': // (his flat cap)
      g.moveTo(-13, 4)
        .bezierCurveTo(-14, -8, 2, -12, 11, -2)
        .lineTo(12, 4)
        .fill(0x7d8a72)
        .moveTo(6, 3)
        .quadraticCurveTo(15, 2, 16, 7)
        .lineTo(-12, 7)
        .lineTo(-13, 3)
        .fill(0x5f6b57)
        .circle(0, -8, 1.8)
        .fill(0x5f6b57);
      break;
    case 'photo':
      g.roundRect(-13, -7, 26, 18, 4)
        .fill(0x8c9aa0)
        .rect(-6, -11, 12, 5)
        .fill(0x8c9aa0)
        .circle(0, 2, 6.5)
        .fill(0x2a3236)
        .circle(0, 2, 4)
        .fill(0x7fb3c8)
        .circle(-1.5, 0.5, 1.3)
        .fill(0xffffff)
        .circle(9, -3, 1.5)
        .fill(GOLD);
      break;
    case 'wish':
      g.star(0, 1, 5, 13, 5.8).fill(GOLD);
      break;
  }
  return g;
}

/** A small dog, face on: pricked ears, or long floppy ones. */
function dogFace(g: Graphics, fur: number, ear: number, muzzle: number, pricked: boolean): void {
  if (pricked) g.poly([-11, -3, -9, -14, -2, -8]).poly([11, -3, 9, -14, 2, -8]).fill(ear);
  g.circle(0, 0, 11).fill(fur);
  if (!pricked) g.ellipse(-10.5, 2, 4, 9).ellipse(10.5, 2, 4, 9).fill(ear);
  g.ellipse(0, 5, 6.5, 5).fill(muzzle).ellipse(0, 3, 2.3, 1.8).fill(0x3a2c28);
  g.circle(-4.4, -2, 1.5).circle(4.4, -2, 1.5).fill(0x3a2c28);
}
