import {
  Container,
  Graphics,
  Rectangle,
  Text,
  type TextStyleFontWeight,
  type Texture,
} from 'pixi.js';
import type { OwnerId } from '@/scenes/voices';
import type { MoodState } from '@/sim/types';
import { TUNING } from '@/sim/tuning';
import type { WalkSim } from '@/sim/WalkSim';
import { PALETTE, shade, UI_FONT } from './palette';
import { drawItem, itemName } from './shopItems';
import { type Activity, buildHomePicture, PICTURE_ASPECT } from './homePicture';
import type { Daylight } from './light';
import { type EndingId, ENDINGS } from './endings/endings';
import type { EndingCast } from './endings/endingScenes';
import { MOMENTS, type PhotoKind } from './photos/moments';
import type { AlbumKind } from './photos/pages';
import { polaroid, polaroidHeight } from './photos/polaroid';
import { type WalkDiary, writeStory } from './walkDiary';
import { countOf, grouped, type Paw, pawsFor, type Win } from './wins';
import { awardTile } from './WinsCard';

const U = PALETTE.ui;
const DONE = 0x8fc6a8;
const HURRY = 0xf2b544;
/** Miwa's mood line on the ribbon (warm, not red: red is hers and the owner's hair). */
const MOOD_LINE = 0xf0b26a;
const RAIN = 0x7fa6c9;
const PAW = 0xf2c46b;
/** From one paw print to the next. */
const PAW_STEP = 96;

/** The card's design size (the HUD scales it to the screen). */
export const END_W = 1500;
export const END_H = 920;

const text = (
  s: string,
  size: number,
  color: number = U.text,
  weight: TextStyleFontWeight = '600',
  wrap = 0,
) =>
  new Text({
    text: s,
    style: {
      fontFamily: UI_FONT,
      fontSize: size,
      fontWeight: weight,
      fill: color,
      ...(wrap > 0 ? { wordWrap: true, wordWrapWidth: wrap, lineHeight: size * 1.45 } : {}),
    },
  });

export function moodWord(state: MoodState): string {
  return state === 'grumpy' ? 'Stubborn' : state === 'happy' ? 'Smiley' : 'Aloof';
}

const GOLD_BADGE = 0xf2c14e;

export interface EndCardOptions {
  sim: WalkSim;
  diary: WalkDiary;
  /** "Miwa's playdate". */
  reason: string;
  /** What they hurried home for (the picture). */
  activity: Activity;
  /** What the walk came to, if anything special: its picture and stamp instead. */
  ending: { id: EndingId; cast: EndingCast; fresh: boolean } | null;
  /** The hour they got home. */
  light: Daylight;
  owner: OwnerId;
  isTouch: boolean;
  onNewWalk: () => void;
  /** What the walk won. */
  awards: readonly Win[];
  /** The walk's best photos, in the order they happened. */
  photos: readonly CardPhoto[];
  /** Miwa's album: how full it is, and opening it (at a photo, or all of it). */
  /** The friends' pages in it. */
  openFriends: (() => void) | null;
  /** Miwa has a bandana of her own. */
  bandana: boolean;
  album: { count: number; of: number; open: (kind: AlbumKind | null) => void } | null;
}

export interface CardPhoto {
  kind: PhotoKind;
  texture: Texture;
  /** It's filled an empty slot in the album. */
  fresh: boolean;
}

export interface EndCard {
  root: Container;
  /** The picture of how it ended, for the album (its own size, in its own units). */
  picture: { root: Container; w: number; h: number };
  /** Keeps the picture alive (a wagging tail, sleepy z's, steam). */
  tick(dt: number): void;
}

/**
 * The end of the walk: most of the screen, in two columns. On the left, a picture of
 * the owner and Miwa at home doing what they hurried back for (or how the walk ended, if
 * something you chose on it had consequences), then Miwa (her mood over
 * the whole walk, showers marked) and the walk in numbers. On the right, a title and a
 * stamp, how it went against the clock, a few sentences of what happened, the basket
 * (what got bought, what didn't and why), the walk's best photos, and a new walk.
 */
export function buildEndCard(o: EndCardOptions): EndCard {
  const { sim, diary } = o;
  const won = sim.won;
  const accent = won ? DONE : HURRY;
  const card = new Container();
  const W = END_W;
  const H = END_H;
  const top = -H / 2;
  const LX = -W / 2 + 60; // left column
  const LW = 540;
  const RX = LX + LW + 56; // right column
  const R = W / 2 - 60;
  const RW = R - RX;

  card.addChild(
    new Graphics()
      .roundRect(-W / 2, -H / 2, W, H, 34)
      .fill({ color: U.panel, alpha: 0.97 })
      .roundRect(-W / 2, -H / 2, W, H, 34)
      .stroke({ width: 3, color: accent, alpha: 0.75 }),
  );

  // ---- Left: the picture and its caption.
  const picH = Math.round(LW / PICTURE_ASPECT);
  const picture = buildHomePicture({
    owner: o.owner,
    activity: o.activity,
    ending: o.ending,
    items: sim.list.filter((e) => e.got).map((e) => e.kind),
    seed: sim.seed,
    won,
    evening: o.light === 'evening',
    snowy: sim.snowy,
    bandana: o.bandana,
    w: LW,
    h: picH,
  });
  picture.root.position.set(LX, top + 48);
  const frame = new Graphics()
    .roundRect(LX, top + 48, LW, picH, 18)
    .stroke({ width: 3, color: shade(U.textDim, 0.45), alpha: 0.8 });
  const caption = text(picture.caption, 22, U.textDim, '500', LW);
  caption.position.set(LX + 2, top + 48 + picH + 12);
  card.addChild(picture.root, frame, caption);
  const { ending } = o;
  if (ending) {
    if (o.album) tappable(picture.root, () => o.album!.open(ending.id));
    if (ending.fresh) card.addChild(newSticker(LX + 6, top + 56));
  }

  // ---- Left, below: Miwa and the walk in numbers.
  const miwaTop = caption.y + caption.height + 26;
  card.addChild(section('Miwa', LX, miwaTop));
  card.addChild(moodRibbon(diary, sim.shiba.mood, LX, miwaTop + 42, LW, 104));
  const got = sim.list.filter((e) => e.got).length;
  // The street is walked in game metres, but the clock runs in story time (a story
  // minute every few seconds): the distance goes through the same scale, so its
  // length fits the story (about a kilometre, not 96 m).
  const storyScale = (sim.deadlineMinutes * 60) / sim.deadline;
  const met = o.awards.filter((w) => w.fresh).length;
  const stats: [string, string][] = [
    ['Walked', storyDistance(diary.distance * storyScale)],
    [met ? `Friends, ${met} new` : 'Friends', `${countOf(o.awards, 'friend')}`],
    ['Finds', `${countOf(o.awards, 'find')}`],
    ['Awards', `${countOf(o.awards, 'award')}`],
  ];
  const statsTop = miwaTop + 160;
  const colW = LW / 4;
  stats.forEach(([k, v], i) => {
    const x = LX + (i % 4) * colW;
    const y = statsTop + Math.floor(i / 4) * 70;
    const value = text(v, 30, U.text, '600');
    value.position.set(x, y);
    const key = text(k, 18, U.textDim, '500');
    key.position.set(x, y + 38);
    if (key.width > colW - 10) key.scale.set((colW - 10) / key.width);
    card.addChild(value, key);
    if (!k.startsWith('Friends') || !o.openFriends) return;
    // (…and who they are is in the album.)
    if (met) key.style.fill = GOLD_BADGE;
    const spot = new Container({ x: x - 8, y: y - 6 });
    spot.hitArea = new Rectangle(0, 0, colW - 4, 72);
    tappable(spot, o.openFriends);
    card.addChild(spot);
  });
  card.addChild(awardsRow(o.awards, LX, statsTop + 82, LW));

  // ---- Right: title, stamp, against the clock, the story.
  const spare = won
    ? Math.floor(((sim.deadline - sim.wonAt - sim.lost) / sim.deadline) * sim.deadlineMinutes)
    : 0;
  const story = writeStory(diary, {
    won,
    got,
    of: sim.list.length,
    spare,
    reason: o.reason,
    moodState: sim.shiba.moodState,
    owner: o.owner,
  });
  const title = text(
    won ? (o.owner === 'samurai' ? 'Training complete' : 'Shopping done') : 'Time to go home',
    62,
  );
  title.position.set(RX, top + 40);
  const paws = pawsFor({
    won,
    friends: countOf(o.awards, 'friend'),
    mood: sim.shiba.moodState,
    wish: sim.wish?.granted ?? false,
  });
  // (Room for the paw prints beside it.)
  title.scale.set(Math.min(1, (RW - paws.length * PAW_STEP - 8) / title.width));
  title.y += (62 * (1 - title.scale.x)) / 2;
  // The verdict: a stamp on the photo's corner, like a sticker on a snapshot.
  const verdict = stamp(
    ending ? ENDINGS[ending.id].title : story.verdict,
    accent,
    LX + LW + 14,
    top + 52,
  );
  const subtitle = text(story.subtitle, 28, accent, '500', RW);
  subtitle.position.set(RX, top + 124);
  const tale = text(story.story, 27, U.text, '400', RW);
  tale.position.set(RX, subtitle.y + subtitle.height + 16);
  card.addChild(title, subtitle, tale, verdict);
  card.addChild(pawPrints(paws, R, top + 74));

  // ---- Right, below: the basket.
  const basketTop = tale.y + tale.height + 34;
  card.addChild(section('The basket', RX, basketTop));
  const cols = 3;
  const tileW = (RW - 12 * (cols - 1)) / cols;
  const tileH = 62;
  sim.list.forEach((e, i) => {
    const x = RX + (i % cols) * (tileW + 12);
    const y = basketTop + 42 + Math.floor(i / cols) * (tileH + 9);
    const soldOut = diary.soldOut.includes(e.kind);
    const tile = new Graphics()
      .roundRect(x, y, tileW, tileH, 14)
      .fill({ color: e.got ? 0x2c3d36 : 0x262c2f, alpha: 1 })
      .roundRect(x + 7, y + 7, tileH - 14, tileH - 14, 10)
      .fill({ color: e.got ? 0x3d5a4a : 0x2f3639 });
    drawItem(tile, e.kind, x + tileH / 2, y + tileH - 12, 0.8, 0, sim.seed);
    if (!e.got)
      tile
        .roundRect(x + 7, y + 7, tileH - 14, tileH - 14, 10)
        .fill({ color: U.panel, alpha: 0.55 });
    // Got it: a green outline; didn't: a red one (read at a glance down the list).
    tile
      .roundRect(x + 1.5, y + 1.5, tileW - 3, tileH - 3, 13)
      .stroke({ width: 3, color: e.got ? U.got : U.missed });
    const name = text(itemName(e.kind, sim.seed, o.owner), 23, e.got ? U.text : U.textDim);
    name.anchor.set(0, 0.5);
    name.position.set(x + tileH + 3, y + 21);
    const room = tileW - tileH - 14;
    if (name.width > room) name.scale.set(room / name.width);
    const status = text(
      e.got
        ? soldOut
          ? 'At the second try'
          : 'In the basket'
        : soldOut
          ? 'Sold out'
          : 'Another day',
      17,
      e.got ? DONE : U.textDim,
      '500',
    );
    status.anchor.set(0, 0.5);
    status.position.set(x + tileH + 3, y + 44);
    card.addChild(tile, name, status);
  });

  // ---- The walk's best photos, in what's left above the buttons.
  const buttonY = H / 2 - 64;
  const rows = Math.ceil(sim.list.length / cols);
  const bandTop = basketTop + 42 + rows * (tileH + 9) + 14;
  const bandH = buttonY - 32 - 16 - bandTop;
  const { photos, album } = o;
  if (photos.length) {
    const gap = 26;
    const slot = (RW - gap * 2) / 3;
    const pw = Math.min(slot, (bandH / polaroidHeight(slot)) * slot);
    photos.forEach((p, i) => {
      const print = polaroid({ w: pw, texture: p.texture, caption: MOMENTS[p.kind].title });
      const across = RX + slot / 2 + i * (slot + gap);
      // (One or two: centred.)
      const x = across + ((3 - photos.length) * (slot + gap)) / 2;
      print.position.set(x, bandTop + bandH / 2);
      print.rotation = [-0.03, 0.02, -0.015][i % 3]!;
      if (p.fresh) print.addChild(newSticker(pw / 2 - 16, -polaroidHeight(pw) / 2 + 8));
      if (album) tappable(print, () => album.open(p.kind));
      card.addChild(print);
    });
  }

  // ---- Miwa's album and a new walk (bottom of the right column).
  const bw = 330;
  const newWalk = pill(o.isTouch ? 'New walk' : 'New walk  (Enter)', bw, true, o.onNewWalk);
  if (album) {
    const book = pill(`Miwa’s album  ${album.count}/${album.of}`, bw, false, () =>
      album.open(null),
    );
    book.position.set(RX + RW / 2 - bw / 2 - 12, buttonY);
    newWalk.position.set(RX + RW / 2 + bw / 2 + 12, buttonY);
    card.addChild(book);
  } else newWalk.position.set(RX + RW / 2, buttonY);
  card.addChild(newWalk);
  return { root: card, picture: { root: picture.root, w: LW, h: picH }, tick: picture.tick };
}

function tappable(c: Container, run: () => void): void {
  c.eventMode = 'static';
  c.cursor = 'pointer';
  c.on('pointerdown', (e) => e.stopPropagation());
  c.on('pointertap', run);
}

function pill(name: string, w: number, main: boolean, run: () => void): Container {
  const c = new Container();
  const t = text(name, 27, main ? U.panel : U.text, '600');
  t.anchor.set(0.5);
  c.addChild(new Graphics().roundRect(-w / 2, -32, w, 64, 32).fill(main ? DONE : U.buttonHi), t);
  tappable(c, run);
  return c;
}

/** A round sticker on a photo that's new to the album. */
function newSticker(x: number, y: number): Container {
  const c = new Container();
  const t = text('New!', 19, U.panel, '700');
  t.anchor.set(0.5);
  c.addChild(new Graphics().circle(0, 0, 29).fill(HURRY), t);
  c.position.set(x, y);
  c.rotation = 0.2;
  return c;
}

/** Three things to have done well, whatever became of the others. */
function pawPrints(paws: readonly Paw[], right: number, y: number): Container {
  const c = new Container();
  paws.forEach(({ name, got }, i) => {
    const x = right - 46 - (paws.length - 1 - i) * PAW_STEP;
    const g = new Graphics();
    g.ellipse(0, 9, 17, 14);
    for (const [px, py] of [
      [-21, -5],
      [-8.5, -18],
      [8.5, -18],
      [21, -5],
    ] as const)
      g.ellipse(px, py, 6.8, 8.6);
    if (got) g.fill(PAW);
    else g.stroke({ width: 2.4, color: U.textDim, alpha: 0.5 });
    g.position.set(x, y - 6);
    const t = text(name, 15, got ? PAW : U.textDim, '600');
    t.anchor.set(0.5, 0);
    t.position.set(x, y + 26);
    c.addChild(g, t);
  });
  return c;
}

/** What the walk won, each with its name under it, and room for what it takes to earn the paw print. */
function awardsRow(all: readonly Win[], x: number, y: number, w: number): Container {
  const c = new Container();
  const tiles = grouped(all);
  if (!tiles.length) return c;
  c.addChild(section('Collected', x, y));
  const step = Math.min(112, w / tiles.length);
  const s = Math.min(1.35, (step - 8) / 38);
  tiles.forEach(({ win, n }, i) => {
    const cx = x + step * (i + 0.5);
    const tile = awardTile(win);
    tile.scale.set(s);
    tile.position.set(cx, y + 68);
    c.addChild(tile);
    if (n > 1) {
      const badge = new Container({ x: cx + 17 * s, y: y + 68 - 17 * s });
      const many = text(`×${n}`, 15, U.panel, '700');
      many.anchor.set(0.5);
      const half = many.width / 2 + 6;
      badge.addChild(new Graphics().roundRect(-half, -11, half * 2, 22, 11).fill(GOLD_BADGE), many);
      c.addChild(badge);
    }
    if (step < 84) return;
    const t = text(win.name, 15, U.textDim, '500', step - 6);
    t.style.align = 'center';
    t.style.lineHeight = 17;
    t.anchor.set(0.5, 0);
    t.position.set(cx, y + 98);
    c.addChild(t);
  });
  return c;
}

/** A small caps-style section heading with a short rule under it. */
function section(title: string, x: number, y: number): Container {
  const c = new Container();
  const t = text(title.toUpperCase(), 20, U.textDim, '700');
  t.style.letterSpacing = 3;
  t.position.set(x, y);
  c.addChild(t, new Graphics().rect(x, y + 30, 36, 2).fill({ color: U.textDim, alpha: 0.5 }));
  return c;
}

/** The verdict as a rubber stamp, tilted (its right edge at x). */
function stamp(verdict: string, color: number, x: number, y: number): Container {
  const c = new Container();
  const t = text(verdict.toUpperCase(), 24, color, '700');
  t.style.letterSpacing = 3;
  t.anchor.set(0.5);
  const w = t.width + 44;
  const h = 60;
  c.addChild(
    new Graphics()
      .roundRect(-w / 2, -h / 2, w, h, 10)
      .fill({ color: U.panel, alpha: 0.94 })
      .roundRect(-w / 2, -h / 2, w, h, 10)
      .stroke({ width: 3, color, alpha: 0.85 })
      .roundRect(-w / 2 + 6, -h / 2 + 6, w - 12, h - 12, 6)
      .stroke({ width: 1.5, color, alpha: 0.5 }),
    t,
  );
  c.rotation = -0.07;
  c.position.set(x - w / 2, y);
  return c;
}

/**
 * Miwa's mood across the walk: three bands (Stubborn, Aloof, Smiley) with her line
 * through them, the showers shaded in blue.
 */
function moodRibbon(
  d: WalkDiary,
  endMood: number,
  x: number,
  y: number,
  w: number,
  h: number,
): Container {
  const c = new Container();
  const g = new Graphics();
  const M = TUNING.mood;
  const yOf = (m: number) => y + h - m * h;
  const bands: [number, number, number, string][] = [
    [M.happyAt, 1, 0x2f4a3e, 'Smiley'],
    [M.grumpyAt, M.happyAt, 0x2b3336, 'Aloof'],
    [0, M.grumpyAt, 0x3a3030, 'Stubborn'],
  ];
  for (const [lo, hi, col] of bands) g.rect(x, yOf(hi), w, yOf(lo) - yOf(hi)).fill(col);
  // Her mood through the walk, ending where she finished (so even a very short walk
  // has a line).
  const mood = [...d.mood, endMood];
  if (mood.length === 1) mood.unshift(endMood);
  const rain = [...d.rain, d.rain.at(-1) ?? false];
  const n = mood.length;
  // The band names sit in a gutter on the left; her line runs to the right of it.
  const gutter = 104;
  g.rect(x + gutter, y, 1.5, h).fill({ color: U.textDim, alpha: 0.25 });
  const px = x + gutter + 10;
  const pw = w - gutter - 20;
  const xOf = (i: number) => px + (n <= 1 ? 0 : (i / (n - 1)) * pw);
  // Showers.
  for (let i = 0; i < n; i++) {
    if (!rain[i]) continue;
    const x0 = xOf(Math.max(0, i - 0.5));
    const x1 = xOf(Math.min(n - 1, i + 0.5));
    g.rect(x0, y, Math.max(1, x1 - x0), h).fill({ color: RAIN, alpha: 0.22 });
  }
  // Her line, smoothed a touch (the samples are 2 s apart).
  const sm = mood.map((m, i) => (mood[i - 1] ?? m) * 0.25 + m * 0.5 + (mood[i + 1] ?? m) * 0.25);
  g.moveTo(xOf(0), yOf(sm[0]!));
  for (let i = 1; i < n; i++) g.lineTo(xOf(i), yOf(sm[i]!));
  g.stroke({ width: 4, color: MOOD_LINE, join: 'round', cap: 'round' });
  g.circle(xOf(n - 1), yOf(sm[n - 1]!), 7).fill(MOOD_LINE);
  g.roundRect(x, y, w, h, 4).stroke({ width: 1.5, color: shade(U.textDim, 0.4), alpha: 0.6 });
  c.addChild(g);
  for (const [lo, hi, , name] of bands) {
    const t = text(name, 18, U.textDim, '600');
    t.alpha = 0.85;
    t.anchor.set(0, 0.5);
    t.position.set(x + 12, (yOf(hi) + yOf(lo)) / 2);
    c.addChild(t);
  }
  if (d.rain.some(Boolean)) {
    // The key, up beside the section heading (clear of the line under the ribbon).
    const key = new Graphics().rect(x + 120, y - 37, 15, 15).fill({ color: RAIN, alpha: 0.5 });
    const t = text('rain', 18, RAIN, '600');
    t.position.set(x + 142, y - 42);
    c.addChild(key, t);
  }
  return c;
}

/** A story distance: to the nearest 10 m, or in km (one decimal) from 1 km. */
export function storyDistance(m: number): string {
  if (m >= 995) return `${(m / 1000).toFixed(1)} km`;
  return `${Math.round(m / 10) * 10} m`;
}
