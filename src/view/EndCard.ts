import { Container, Graphics, Text, type TextStyleFontWeight } from 'pixi.js';
import type { OwnerId } from '@/scenes/voices';
import type { MoodState } from '@/sim/types';
import { TUNING } from '@/sim/tuning';
import type { WalkSim } from '@/sim/WalkSim';
import { PALETTE, shade, UI_FONT } from './palette';
import { drawItem, itemName } from './shopItems';
import { type Activity, buildHomePicture, PICTURE_ASPECT } from './homePicture';
import type { Daylight } from './light';
import { type WalkDiary, writeStory } from './walkDiary';

const U = PALETTE.ui;
const DONE = 0x8fc6a8;
const HURRY = 0xf2b544;
/** Miwa's mood line on the ribbon (warm, not red: red is hers and the owner's hair). */
const MOOD_LINE = 0xf0b26a;
const RAIN = 0x7fa6c9;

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

export interface EndCardOptions {
  sim: WalkSim;
  diary: WalkDiary;
  /** "Miwa's playdate". */
  reason: string;
  /** What they hurried home for (the picture). */
  activity: Activity;
  /** The hour they got home. */
  light: Daylight;
  owner: OwnerId;
  isTouch: boolean;
  onNewWalk: () => void;
}

export interface EndCard {
  root: Container;
  /** Keeps the picture alive (a wagging tail, sleepy z's, steam). */
  tick(dt: number): void;
}

/**
 * The end of the walk: most of the screen, in two columns. On the left, a picture of
 * the owner and Miwa at home doing what they hurried back for, then Miwa (her mood over
 * the whole walk, showers marked) and the walk in numbers. On the right, a title and a
 * stamp, how it went against the clock, a few sentences of what happened, the basket
 * (what got bought, what didn't and why), and a new walk.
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
    items: sim.list.filter((e) => e.got).map((e) => e.kind),
    seed: sim.seed,
    won,
    evening: o.light === 'evening',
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

  // ---- Left, below: Miwa and the walk in numbers.
  const miwaTop = caption.y + caption.height + 26;
  card.addChild(section('Miwa', LX, miwaTop));
  card.addChild(moodRibbon(diary, sim.shiba.mood, LX, miwaTop + 42, LW, 104));
  const finished = text(
    `Finished the walk ${moodWord(sim.shiba.moodState).toLowerCase()}${diary.smiles ? `, and smiled ${diary.smiles === 1 ? 'once' : `${diary.smiles} times`} along the way` : ''}.`,
    20,
    U.textDim,
    '500',
    LW,
  );
  finished.position.set(LX, miwaTop + 154);
  card.addChild(finished);

  const got = sim.list.filter((e) => e.got).length;
  const end = won ? sim.wonAt : sim.deadline;
  const minutes = Math.round((end / sim.deadline) * sim.deadlineMinutes);
  // The street is walked in game metres, but the clock runs in story time (a story
  // minute every few seconds): the distance goes through the same scale, so the two
  // numbers tell of the same walk (25 minutes and about a kilometre, not 96 m).
  const storyScale = (sim.deadlineMinutes * 60) / sim.deadline;
  const stats: [string, string][] = [
    ['Walked', storyDistance(diary.distance * storyScale)],
    ['Took', `${minutes} min`],
    ['Shops', `${diary.shopVisits}`],
    ['Came back', diary.calls ? `${diary.callsAnswered} of ${diary.calls}` : '–'],
    ['Treats', `${diary.treats}`],
    ['Held firm', `${diary.held}`],
    ['Cats chased', `${diary.chases}`],
    ['Dogs met', `${diary.dogsMet.length + diary.yappy.length}`],
  ];
  const statsTop = finished.y + finished.height + 18;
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
  });

  // ---- Right: title, stamp, against the clock, the story.
  const spare = won
    ? Math.floor(((sim.deadline - sim.wonAt) / sim.deadline) * sim.deadlineMinutes)
    : 0;
  const story = writeStory(diary, {
    won,
    got,
    of: sim.list.length,
    spare,
    minutes,
    reason: o.reason,
    moodState: sim.shiba.moodState,
    owner: o.owner,
  });
  const title = text(
    won ? (o.owner === 'samurai' ? 'Training complete' : 'Shopping done') : 'Time to go home',
    62,
  );
  title.position.set(RX, top + 40);
  // The verdict: a stamp on the photo's corner, like a sticker on a snapshot.
  const verdict = stamp(story.verdict, accent, LX + LW + 14, top + 52);
  const subtitle = text(story.subtitle, 28, accent, '500', RW);
  subtitle.position.set(RX, top + 124);
  const tale = text(story.story, 27, U.text, '400', RW);
  tale.position.set(RX, subtitle.y + subtitle.height + 16);
  card.addChild(title, subtitle, tale, verdict);

  // ---- Right, below: the basket.
  const basketTop = tale.y + tale.height + 34;
  card.addChild(section('The basket', RX, basketTop));
  const tileW = (RW - 16) / 2;
  const tileH = 80;
  sim.list.forEach((e, i) => {
    const x = RX + (i % 2) * (tileW + 16);
    const y = basketTop + 44 + Math.floor(i / 2) * (tileH + 10);
    const soldOut = diary.soldOut.includes(e.kind);
    const tile = new Graphics()
      .roundRect(x, y, tileW, tileH, 16)
      .fill({ color: e.got ? 0x2c3d36 : 0x262c2f, alpha: 1 })
      .roundRect(x + 9, y + 9, tileH - 18, tileH - 18, 12)
      .fill({ color: e.got ? 0x3d5a4a : 0x2f3639 });
    drawItem(tile, e.kind, x + tileH / 2, y + tileH - 15, 1.0, 0, sim.seed);
    if (!e.got)
      tile
        .roundRect(x + 9, y + 9, tileH - 18, tileH - 18, 12)
        .fill({ color: U.panel, alpha: 0.55 });
    // Got it: a green outline; didn't: a red one (read at a glance down the list).
    tile
      .roundRect(x + 1.5, y + 1.5, tileW - 3, tileH - 3, 15)
      .stroke({ width: 3, color: e.got ? U.got : U.missed });
    const name = text(itemName(e.kind, sim.seed, o.owner), 23, e.got ? U.text : U.textDim);
    name.position.set(x + tileH + 6, y + 11);
    if (name.width > tileW - tileH - 18) name.scale.set((tileW - tileH - 18) / name.width);
    const status = text(
      e.got
        ? soldOut
          ? 'Bought, at the second try'
          : 'In the basket'
        : soldOut
          ? 'Sold out'
          : 'Another day',
      20,
      e.got ? DONE : U.textDim,
      '500',
    );
    status.position.set(x + tileH + 6, y + 45);
    card.addChild(tile, name, status);
  });

  // ---- New walk (bottom of the right column).
  const button = new Container();
  button.eventMode = 'static';
  button.cursor = 'pointer';
  const bw = 360;
  button.addChild(new Graphics().roundRect(-bw / 2, -32, bw, 64, 32).fill(DONE));
  const bl = text(o.isTouch ? 'New walk' : 'New walk  (Enter)', 28, U.panel, '600');
  bl.anchor.set(0.5);
  button.addChild(bl);
  button.position.set(RX + RW / 2, H / 2 - 64);
  button.on('pointerdown', (ev) => {
    ev.stopPropagation();
    o.onNewWalk();
  });
  card.addChild(button);
  return { root: card, tick: picture.tick };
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
