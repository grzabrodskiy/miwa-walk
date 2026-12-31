import { Container, Graphics, type Text } from 'pixi.js';
import { drawGlove, drawWallet } from './finds/findArt';
import type { Look } from './people/cast';
import { drawHead, Turned } from './people/face';
import { PALETTE } from './palette';
import { drawItem } from './shopItems';
import { drawTreat } from './treatArt';
import { heart } from './giftArt';
import { FRIEND_LOOKS } from './finds/FriendView';
import { AWARDS_WANTED, type Win } from './wins';

const U = PALETTE.ui;
const GOLD = 0xf2c46b;
const ROW = 46;
const TOP = 34;
/** The photo's part of the card, above the deeds. */
const PHOTO_H = 100;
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
  /** Whose wallet Miwa's carrying: the photo in it. */
  photo: Look | null;
  dt: number;
}

/**
 * The walk's awards: each one as it's won, and what came of it, with empty places for the ones a
 * paw print takes. Right under the list and folded with it, from the first step.
 */
export class WinsCard {
  readonly root = new Container();
  private readonly bg = new Graphics();
  private readonly icons = new Container();
  private readonly pulse = new Graphics();
  private readonly title: Text;
  /** Who to look out for: the photo in the wallet, kept in sight while she has it. */
  private readonly photo = new Container();
  private photoOf: Look | null = null;
  private readonly wins: { win: Win; name: Text }[] = [];
  private key = '';
  private fresh = 0;
  private pop = 0;
  private popAt = { x: 0, y: 0 };

  constructor(private readonly label: (text: string, size: number, color: number) => Text) {
    this.title = label('Awards', 16, U.textDim);
    this.title.anchor.set(0, 0.5);
    this.root.addChild(this.bg, this.title, this.icons, this.photo, this.pulse);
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

  update({ top, width, room, folded, seed, photo, dt }: WinsFrame): void {
    const n = this.wins.length;
    if (!!photo !== !!this.photoOf) this.show(photo);
    const above = photo ? PHOTO_H : 0;
    this.fresh = Math.max(0, this.fresh - dt);
    // Written out, or just the new one, or pictures: whatever there's room for.
    const fits = (rows: number) => above + TOP + rows * ROW + 8 <= room;
    const across = Math.max(1, Math.floor((width - 20) / 53));
    const how =
      !folded && n > 0 && fits(n + (n < AWARDS_WANTED ? 1 : 0))
        ? 'all'
        : this.fresh > 0 && fits(1)
          ? 'new'
          : 'icons';
    const places = Math.max(n, AWARDS_WANTED);
    const spare = places > n ? 1 : 0; // (a row of empty places)
    const rows = how === 'all' ? n + spare : how === 'new' ? 1 : Math.ceil(places / across);
    // (No room for it all? The photo's what's wanted now.)
    const deeds = fits(rows);
    this.root.visible = deeds || !!photo;
    this.root.y = top + 8;
    const key = [how, n, width, above, deeds].join();
    if (key !== this.key) {
      this.key = key;
      this.lay(how, rows, across, width, seed, above, deeds);
    }
    this.pop = Math.max(0, this.pop - dt);
    const k = this.pop / POP_S;
    this.pulse.clear();
    if (k > 0)
      this.pulse
        .circle(this.popAt.x, this.popAt.y, 22 + (1 - k) * 20)
        .stroke({ width: 3, color: GOLD, alpha: k });
  }

  /** The photo, like a print pinned up, and what to do about it. */
  private show(photo: Look | null): void {
    this.photoOf = photo;
    this.key = '';
    for (const c of this.photo.removeChildren()) c.destroy({ children: true });
    if (!photo) return;
    const face = new Graphics();
    drawHead(face, photo, new Turned(1, 0), 0, { blink: false, joy: 0.4, hatLift: 0, petHop: 0 });
    face.scale.set(0.82);
    face.position.set(49, 50);
    const mask = new Graphics().rect(17, 13, 64, 66).fill(0xffffff);
    face.mask = mask;
    const print = new Graphics()
      .roundRect(12, 8, 74, 84, 4)
      .fill(0xf6efe0)
      .rect(17, 13, 64, 66)
      .fill(0x9fc0c4);
    const words = this.label('Whose wallet?', 18, U.text);
    words.style.wordWrap = true;
    words.style.wordWrapWidth = 130;
    words.anchor.set(0, 0.5);
    words.position.set(100, 50);
    this.photo.addChild(print, face, mask, words);
  }

  private lay(
    how: 'all' | 'new' | 'icons',
    rows: number,
    across: number,
    w: number,
    seed: number,
    above: number,
    deeds: boolean,
  ): void {
    const n = this.wins.length;
    for (const c of this.icons.removeChildren()) c.destroy();
    this.title.visible = this.icons.visible = this.pulse.visible = deeds;
    this.title.y = above + TOP / 2 + 3;
    // (Wide enough for its words, whatever the list's doing; it grows to the left.)
    const wide = how === 'icons' || !deeds ? w : Math.max(w, this.need);
    const x0 = w - wide;
    this.title.x = x0 + 16;
    this.photo.x = x0;
    this.bg
      .clear()
      .roundRect(x0, 0, wide, above + (deeds ? TOP + rows * ROW + 8 : 0), 18)
      .fill({ color: U.panel, alpha: 0.86 });
    const done = n >= AWARDS_WANTED;
    this.title.text = done ? `Awards ${n} ✓` : `Awards ${n}/${AWARDS_WANTED}`;
    this.title.style.fill = done ? GOLD : U.textDim;
    const cell = (w - 20) / across;
    for (let i = n; how !== 'new' && i < AWARDS_WANTED; i++) {
      const [col, row] = how === 'all' ? [i - n, n] : [i % across, Math.floor(i / across)];
      this.icons.addChild(
        emptyPlace(
          (how === 'all' ? x0 + 34 : 10 + cell / 2) + cell * col,
          above + TOP + (row + 0.5) * ROW,
        ),
      );
    }
    this.wins.forEach(({ win, name }, i) => {
      const row = how === 'all' ? i : how === 'new' ? 0 : Math.floor(i / across);
      const shown = how !== 'new' || i === n - 1;
      const cx = how === 'icons' ? 10 + cell * ((i % across) + 0.5) : x0 + 34;
      const cy = above + TOP + (row + 0.5) * ROW;
      name.visible = deeds && shown && how !== 'icons';
      name.position.set(x0 + 64, cy);
      if (!shown) return;
      this.popAt = { x: cx, y: cy }; // (the last one's the new one)
      const tile = awardTile(win);
      tile.position.set(cx, cy);
      this.icons.addChild(tile);
      if (how !== 'icons') this.reward(win, w - 18, cy, seed);
    });
  }

  /** What came of it, at the end of its row. */
  private reward({ got }: Win, right: number, cy: number, seed: number): void {
    const g = new Graphics();
    if (got === 'trust') heart(g, right - 12, cy, 10, 0xf0a08c);
    else if (got === 'friend') smile(g, right - 12, cy);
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

/** A friend for life. */
function smile(g: Graphics, x: number, y: number): void {
  g.circle(x, y, 11).fill(GOLD);
  g.circle(x - 4, y - 3, 1.6)
    .circle(x + 4, y - 3, 1.6)
    .fill(0x4a3a20);
  g.arc(x, y + 0.5, 6, 0.35, Math.PI - 0.35).stroke({ width: 2, color: 0x4a3a20, cap: 'round' });
}

/** Each award's little picture, centred on (0, 0), to fit a 36 px tile. */
function drawDeed({ id, pal }: Win): Graphics {
  const g = new Graphics();
  switch (id) {
    case 'pal': {
      const { fur, furShade, cream } = FRIEND_LOOKS[pal ?? 'kuro'].coat;
      dogFace(g, fur, furShade, cream, true);
      break;
    }
    case 'hush':
      dogFace(g, 0xe9dcc6, 0xb08a5e, 0xfff8ec, true);
      break;
    case 'cat':
      catFace(g, 0, 0, 1, 0x8f9aa3);
      break;
    case 'kittens':
      catFace(g, -7, 4, 0.68, 0xd9b48a);
      catFace(g, 7, 4, 0.68, 0x8f9aa3);
      break;
    case 'neighbors':
      smile(g, -6, 2);
      smile(g, 7, -2);
      break;
    case 'glove':
      drawGlove(g).scale.set(0.66);
      g.rotation = -0.5;
      break;
    case 'wallet':
      drawWallet(g).scale.set(0.68);
      g.pivot.y = -2;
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
    case 'friend':
      smile(g, 0, 0);
      break;
    case 'wish':
      g.star(0, 1, 5, 13, 5.8).fill(GOLD);
      break;
  }
  return g;
}

/** An award, in its gold frame, centred on (0, 0). */
export function awardTile(win: Win): Container {
  const c = new Container();
  const tile = new Graphics()
    .roundRect(-18, -18, 36, 36, 8)
    .fill({ color: 0x4a4230, alpha: 0.95 })
    .stroke({ width: 1.6, color: GOLD, alpha: 0.9 });
  c.addChild(tile, drawDeed(win));
  return c;
}

/** …and a place for one. */
export function emptyPlace(x: number, y: number): Graphics {
  const g = new Graphics()
    .roundRect(-18, -18, 36, 36, 8)
    .fill({ color: 0x2a3236, alpha: 0.9 })
    .stroke({ width: 1.6, color: GOLD, alpha: 0.35 })
    .star(0, 1, 5, 9, 4)
    .stroke({ width: 1.6, color: GOLD, alpha: 0.4, join: 'round' });
  g.position.set(x, y);
  return g;
}

function catFace(g: Graphics, x: number, y: number, s: number, fur: number): void {
  const at = (...ps: number[]) => ps.map((p, i) => (i % 2 ? y : x) + p * s);
  g.poly(at(-11, 0, -10, -14, -1, -8))
    .poly(at(11, 0, 10, -14, 1, -8))
    .ellipse(x, y + s, 11.5 * s, 10 * s)
    .fill(fur);
  g.ellipse(x - 4.4 * s, y - s, 1.9 * s, 2.3 * s)
    .ellipse(x + 4.4 * s, y - s, 1.9 * s, 2.3 * s)
    .fill(0x2b2422);
  g.poly(at(-1.8, 3, 1.8, 3, 0, 5)).fill(0xf0c4b4);
  for (const d of [-1, 1])
    for (const k of [0, 2.6])
      g.moveTo(x + d * 5 * s, y + (4 + k) * s).lineTo(x + d * 13 * s, y + (3 + k * 1.4) * s);
  g.stroke({ width: 1, color: 0xf6efe0, alpha: 0.85 });
}

/** A small dog, face on: pricked ears, or long floppy ones. */
function dogFace(g: Graphics, fur: number, ear: number, muzzle: number, pricked: boolean): void {
  if (pricked) g.poly([-11, -3, -9, -14, -2, -8]).poly([11, -3, 9, -14, 2, -8]).fill(ear);
  g.circle(0, 0, 11).fill(fur);
  if (!pricked) g.ellipse(-10.5, 2, 4, 9).ellipse(10.5, 2, 4, 9).fill(ear);
  g.ellipse(0, 5, 6.5, 5).fill(muzzle).ellipse(0, 3, 2.3, 1.8).fill(0x3a2c28);
  g.circle(-4.4, -2, 1.5).circle(4.4, -2, 1.5).fill(0x3a2c28);
}
