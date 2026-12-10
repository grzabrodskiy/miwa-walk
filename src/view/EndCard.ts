import { Container, Graphics, Text, type TextStyleFontWeight } from 'pixi.js';
import type { OwnerId } from '@/scenes/voices';
import type { MoodState } from '@/sim/types';
import { TUNING } from '@/sim/tuning';
import type { WalkSim } from '@/sim/WalkSim';
import { PALETTE, shade, UI_FONT } from './palette';
import { drawItem, itemName } from './shopItems';
import { type WalkDiary, writeStory } from './walkDiary';

const U = PALETTE.ui;
const DONE = 0x8fc6a8;
const HURRY = 0xf2b544;
/** Miwa's mood line on the ribbon (warm, not red: red is hers and the owner's hair). */
const MOOD_LINE = 0xf0b26a;
const RAIN = 0x7fa6c9;

/** The card's design size (the HUD scales it to the screen). */
export const END_W = 1500;
export const END_H = 880;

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
  owner: OwnerId;
  isTouch: boolean;
  onNewWalk: () => void;
}

/**
 * The end of the walk: most of the screen. A title and a stamp, how it went against the
 * clock and a few sentences of what happened; then the basket (what got bought, what
 * didn't and why), Miwa (her mood over the whole walk, with the showers marked, and the
 * bond she ends on) and the walk in numbers; and a new walk.
 */
export function buildEndCard(o: EndCardOptions): Container {
  const { sim, diary } = o;
  const won = sim.won;
  const accent = won ? DONE : HURRY;
  const card = new Container();
  const W = END_W;
  const H = END_H;
  const L = -W / 2 + 64; // left margin
  const R = W / 2 - 64;
  const top = -H / 2;

  card.addChild(
    new Graphics()
      .roundRect(-W / 2, -H / 2, W, H, 34)
      .fill({ color: U.panel, alpha: 0.97 })
      .roundRect(-W / 2, -H / 2, W, H, 34)
      .stroke({ width: 3, color: accent, alpha: 0.75 }),
  );

  // ---- Header: title, stamp, against the clock, the story.
  const got = sim.list.filter((e) => e.got).length;
  const end = won ? sim.wonAt : sim.deadline;
  const minutes = Math.round((end / sim.deadline) * sim.deadlineMinutes);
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
    66,
  );
  title.position.set(L, top + 44);
  const verdict = stamp(story.verdict, accent, R - 10, top + 92);
  // The subtitle keeps clear of the stamp: shrinks a little, or wraps, if it's long.
  const subtitle = text(story.subtitle, 30, accent, '500');
  const room = verdict.x - verdict.width / 2 - 28 - L;
  if (subtitle.width > room) subtitle.scale.set(Math.max(0.86, room / subtitle.width));
  if (subtitle.width > room) {
    subtitle.style.wordWrap = true;
    subtitle.style.wordWrapWidth = room / subtitle.scale.x;
  }
  subtitle.position.set(L, top + 132);
  const tale = text(story.story, 29, U.text, '400', W - 128);
  tale.position.set(L, subtitle.y + subtitle.height + 16);
  card.addChild(title, subtitle, tale, verdict);

  const ruleY = top + 318;
  card.addChild(new Graphics().rect(L, ruleY, R - L, 2).fill({ color: U.textDim, alpha: 0.25 }));

  // ---- Left: the basket.
  const colTop = ruleY + 34;
  card.addChild(section('The basket', L, colTop));
  const tileW = 316;
  const tileH = 88;
  sim.list.forEach((e, i) => {
    const x = L + (i % 2) * (tileW + 16);
    const y = colTop + 44 + Math.floor(i / 2) * (tileH + 12);
    const soldOut = diary.soldOut.includes(e.kind);
    const tile = new Graphics()
      .roundRect(x, y, tileW, tileH, 16)
      .fill({ color: e.got ? 0x2c3d36 : 0x262c2f, alpha: 1 })
      .roundRect(x + 10, y + 10, tileH - 20, tileH - 20, 12)
      .fill({ color: e.got ? 0x3d5a4a : 0x2f3639 });
    drawItem(tile, e.kind, x + tileH / 2, y + tileH - 16, 1.1, 0, sim.seed);
    if (!e.got)
      tile
        .roundRect(x + 10, y + 10, tileH - 20, tileH - 20, 12)
        .fill({ color: U.panel, alpha: 0.55 });
    const name = text(itemName(e.kind, sim.seed, o.owner), 24, e.got ? U.text : U.textDim);
    name.position.set(x + tileH + 6, y + 14);
    if (name.width > tileW - tileH - 18) name.scale.set((tileW - tileH - 18) / name.width);
    const status = text(
      e.got
        ? soldOut
          ? 'Bought, at the second try'
          : 'In the basket'
        : soldOut
          ? 'Sold out'
          : 'Another day',
      21,
      e.got ? DONE : U.textDim,
      '500',
    );
    status.position.set(x + tileH + 6, y + 50);
    card.addChild(tile, name, status);
  });

  // ---- Right: Miwa and the walk in numbers.
  const RX = 70; // right column's left edge (card space)
  const RW = R - RX;
  card.addChild(section('Miwa', RX, colTop));
  const bondEnd = Math.round(sim.shiba.bond);
  const bondStart = Math.round(diary.bondStart);
  const delta = bondEnd - bondStart;
  const bond = text(
    `♥ ${bondEnd}${delta !== 0 ? `  (${delta > 0 ? '+' : ''}${delta} this walk)` : ''}`,
    22,
    U.bond,
    '600',
  );
  bond.anchor.set(1, 0);
  bond.position.set(R, colTop + 2);
  card.addChild(bond);
  card.addChild(moodRibbon(diary, sim.shiba.mood, RX, colTop + 44, RW, 136));
  const finished = text(
    `Finished the walk ${moodWord(sim.shiba.moodState).toLowerCase()}${diary.smiles ? `, and smiled ${diary.smiles === 1 ? 'once' : `${diary.smiles} times`} along the way` : ''}.`,
    21,
    U.textDim,
    '500',
  );
  finished.position.set(RX, colTop + 190);
  card.addChild(finished);

  const stats: [string, string][] = [
    ['Walked', `${Math.round(diary.distance)} m`],
    ['Took', `${minutes} min`],
    ['Shops visited', `${diary.shopVisits}`],
    ['Came when called', diary.calls ? `${diary.callsAnswered} of ${diary.calls}` : '–'],
    ['Treats', `${diary.treats}`],
    ['Tugs', `${diary.tugs}`],
    ['Cats chased', `${diary.chases}`],
    ['Dogs met', `${diary.dogsMet.length + diary.yappy.length}`],
  ];
  const statsTop = colTop + 236;
  const colW = RW / 4;
  stats.forEach(([k, v], i) => {
    const x = RX + (i % 4) * colW;
    const y = statsTop + Math.floor(i / 4) * 78;
    const value = text(v, 32, U.text, '600');
    value.position.set(x, y);
    const key = text(k, 20, U.textDim, '500');
    key.position.set(x, y + 41);
    if (key.width > colW - 12) key.scale.set((colW - 12) / key.width);
    card.addChild(value, key);
  });

  // ---- New walk.
  const button = new Container();
  button.eventMode = 'static';
  button.cursor = 'pointer';
  const bw = 360;
  button.addChild(new Graphics().roundRect(-bw / 2, -32, bw, 64, 32).fill(DONE));
  const bl = text(o.isTouch ? 'New walk' : 'New walk  (Enter)', 28, U.panel, '600');
  bl.anchor.set(0.5);
  button.addChild(bl);
  button.position.set(0, H / 2 - 64);
  button.on('pointerdown', (ev) => {
    ev.stopPropagation();
    o.onNewWalk();
  });
  card.addChild(button);
  return card;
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

/** The verdict as a rubber stamp, tilted, top right (its right edge at x). */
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
