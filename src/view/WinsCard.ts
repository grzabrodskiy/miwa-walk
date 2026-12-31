import { Container, Graphics, type Text } from 'pixi.js';
import {
  drawBag,
  drawBall,
  drawButterfly,
  drawGlove,
  drawStick,
  drawPaws,
  drawWallet,
} from './finds/findArt';
import type { Look } from './people/cast';
import { drawHead, Turned } from './people/face';
import { PALETTE } from './palette';
import { drawItem } from './shopItems';
import { drawTreat } from './treatArt';
import { heart, kittenFace } from './giftArt';
import { FRIEND_LOOKS } from './finds/FriendView';
import { countOf, type Win, type WinKind } from './wins';

const U = PALETTE.ui;
const GOLD = 0xf2c46b;
const ROW = 46;
/** How many of each there are: a row of three. */
const TOP = 62;
const TALLY: readonly [WinKind, string][] = [
  ['friend', 'Friends'],
  ['find', 'Finds'],
  ['award', 'Awards'],
];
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
 * What the walk's brought besides the shopping: friends, finds and awards, counted right under the
 * list from the first step. A new one's named for a moment, with what came of it.
 */
export class WinsCard {
  readonly root = new Container();
  private readonly bg = new Graphics();
  private readonly tally = new Container();
  private readonly counts: { icon: Container; n: Text; word: Text; pop: number }[];
  private readonly row = new Container();
  private readonly name: Text;
  /** Who to look out for: the photo in the wallet, kept in sight while she has it. */
  private readonly photo = new Container();
  private photoOf: Look | null = null;
  private readonly wins: Win[] = [];
  /** Waiting to be named, and the one that is. */
  private readonly queue: Win[] = [];
  private shown: Win | null = null;
  private key = '';
  private fresh = 0;

  constructor(private readonly label: (text: string, size: number, color: number) => Text) {
    this.name = label('', 18, U.text);
    this.name.anchor.set(0, 0.5);
    this.counts = TALLY.map(([kind, name]) => {
      const icon = new Container();
      icon.addChild(tallyIcon(kind));
      const n = label('0', 20, U.text);
      n.anchor.set(0, 0.5);
      const word = label(name, 14, U.textDim);
      word.anchor.set(0.5);
      this.tally.addChild(icon, n, word);
      return { icon, n, word, pop: 0 };
    });
    this.root.addChild(this.bg, this.tally, this.row, this.photo);
    this.root.visible = false;
  }

  add(win: Win): void {
    this.wins.push(win);
    this.queue.push(win);
    this.key = '';
  }

  /** How wide it wants to be, for the list above to match. */
  get need(): number {
    return 0;
  }

  /** Lay it out again (the screen's changed). */
  reset(): void {
    this.key = '';
  }

  update({ top, width, room, seed, photo, dt }: WinsFrame): void {
    if (!!photo !== !!this.photoOf) this.show(photo);
    const above = photo ? PHOTO_H : 0;
    this.fresh = Math.max(0, this.fresh - dt);
    if ((this.fresh === 0 || (this.queue.length && this.fresh < FRESH_S - 2)) && this.key !== '')
      this.next();
    else if (!this.shown && this.queue.length) this.next();
    const fits = (rows: number) => above + TOP + rows * ROW <= room;
    const naming = this.shown !== null && fits(1);
    const deeds = fits(0);
    this.root.visible = deeds || !!photo;
    this.root.y = top + 8;
    const key = [
      naming ? this.wins.length : 0,
      naming && this.name.text,
      width,
      above,
      deeds,
    ].join();
    if (key !== this.key) {
      this.key = key;
      this.lay(naming, width, seed, above, deeds);
    }
    for (const c of this.counts) {
      c.pop = Math.max(0, c.pop - dt / POP_S);
      c.icon.scale.set(1 + 0.45 * Math.sin(Math.PI * Math.min(1, c.pop)));
    }
  }

  /** The next one to be named, if there is one. */
  private next(): void {
    const win = this.queue.shift() ?? null;
    if (win === this.shown) return;
    this.shown = win;
    if (!win) return;
    this.fresh = FRESH_S;
    this.name.text = win.name;
    this.counts[TALLY.findIndex(([kind]) => kind === win.kind)]!.pop = 1;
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

  private lay(naming: boolean, w: number, seed: number, above: number, deeds: boolean): void {
    this.row.removeChild(this.name);
    for (const c of this.row.removeChildren()) c.destroy({ children: true });
    const { shown } = this;
    this.tally.visible = deeds;
    // (Wide enough for its words, whatever the list's doing; it grows to the left.)
    const got = shown?.got;
    const fresh = shown?.fresh === true;
    const wide = naming ? Math.max(w, 64 + this.name.width + (got || fresh ? 80 : 20)) : w;
    const x0 = w - wide;
    this.photo.x = x0;
    this.bg
      .clear()
      .roundRect(x0, 0, wide, above + (deeds ? TOP + (naming ? ROW + 4 : 0) : 0), 18)
      .fill({ color: U.panel, alpha: 0.86 });
    const cell = (wide - 16) / TALLY.length;
    this.counts.forEach(({ icon, n, word }, i) => {
      const cx = x0 + 8 + cell * (i + 0.5);
      const many = countOf(this.wins, TALLY[i]![0]);
      n.text = String(many);
      n.alpha = many ? 1 : 0.55;
      icon.alpha = many ? 1 : 0.55;
      const half = (26 + 6 + n.width) / 2;
      icon.position.set(cx - half + 13, above + 21);
      n.position.set(cx - half + 32, above + 21);
      word.position.set(cx, above + 45);
    });
    if (!naming || !shown) return;
    const cy = above + TOP + ROW / 2 - 2;
    const tile = awardTile(shown);
    tile.position.set(x0 + 34, cy);
    this.name.position.set(x0 + 62, cy);
    this.row.addChild(tile, this.name);
    if (got) this.reward(got, w - 18, cy, seed);
    else if (fresh) {
      const t = this.label('New!', 14, U.panel);
      t.anchor.set(0.5);
      const half = t.width / 2 + 8;
      const badge = new Container({ x: w - 14 - half, y: cy });
      badge.addChild(new Graphics().roundRect(-half, -12, half * 2, 24, 12).fill(GOLD), t);
      this.row.addChild(badge);
    }
  }

  /** What came of it, at the end of its row. */
  private reward(got: NonNullable<Win['got']>, right: number, cy: number, seed: number): void {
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
      this.row.addChild(count, treat);
    }
    this.row.addChild(g);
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
    case 'mame':
    case 'poster':
      return kittenFace(g);
    case 'mameHome':
      kittenFace(g);
      heart(g, 10, 10, 5.5, 0xf0a08c);
      break;
    case 'prints':
      drawPaws(g, 3, 13, true).position.set(-12, 0);
      break;
    case 'neighbor':
      smile(g, 0, 0);
      break;
    case 'dog':
      dogFace(g, 0xb99a78, 0x6f5844, 0xf4e8d4, false);
      break;
    case 'ball':
      return fitted(drawBall(g));
    case 'biscuits':
      return fitted(drawBag(g));
    case 'stick':
      return fitted(drawStick(g));
    case 'butterfly':
      return fitted(drawButterfly(g, 0.9));
    case 'pigeon':
      g.ellipse(0, 3, 11, 7.5)
        .fill(0xf1eee8)
        .circle(8, -5, 5)
        .fill(0xf1eee8)
        .poly([12, -5, 17, -4, 12, -2.5])
        .fill(0xd8b064)
        .poly([-9, 1, -17, 4, -9, 7])
        .fill(0xd5d0c7)
        .circle(9.5, -6, 1.2)
        .fill(0x2b2422);
      break;
    case 'gloveFound':
      return fitted(drawGlove(g));
    case 'walletFound':
      return fitted(drawWallet(g));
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

/** Something drawn for the street, made to fit a tile. */
function fitted(g: Graphics): Graphics {
  const b = g.getLocalBounds();
  g.pivot.set(b.x + b.width / 2, b.y + b.height / 2);
  g.scale.set(27 / Math.max(b.width, b.height));
  return g;
}

/** The three things there are to count, 26 px across. */
function tallyIcon(kind: WinKind): Graphics {
  const g = new Graphics();
  if (kind === 'friend') smile(g, 0, 0);
  else if (kind === 'award') g.star(0, 1, 5, 13, 5.8).fill(GOLD);
  else
    g.circle(0, 0, 11.5)
      .fill(0xb9d44c)
      .arc(-13, 0, 10, -0.95, 0.95)
      .stroke({ width: 2, color: 0xf6f3e4 })
      .moveTo(13 + 10 * Math.cos(Math.PI - 0.95), 10 * Math.sin(Math.PI - 0.95))
      .arc(13, 0, 10, Math.PI - 0.95, Math.PI + 0.95)
      .stroke({ width: 2, color: 0xf6f3e4 });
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
