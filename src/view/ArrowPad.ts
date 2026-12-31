import { Container, Graphics, Text } from 'pixi.js';
import { damp } from '@/core/math';
import type { PadGeometry, PadKey } from './padKeys';
import { KEY_COLORS, PALETTE, UI_FONT } from './palette';

const U = PALETTE.ui;
const SPENT = 0xb88aa6;
const OFF = 0.35;

export interface PadFrame {
  /** Pressing it does something; it's down (or just been used); it'd be just the thing now. */
  keys: Record<PadKey, { on: boolean; down: boolean; glow?: boolean }>;
  /** What ▲ does here. */
  door: string;
  /** How much more fuss Miwa can take: this many, of so many. */
  room: number;
  of: number;
  dt: number;
}

interface Key {
  c: Container;
  art: Graphics;
  lit: Graphics;
  color: number;
  pop: number;
  glowing: boolean;
}

const TURNS: Record<PadKey, number> = { walk: 0, pet: 0.5, back: 1, enter: 1.5 };

/** The arrows: along the street, in at a door, and down to Miwa. The same on every device. */
export class ArrowPad {
  readonly root = new Container();
  private readonly keys: Record<PadKey, Key>;
  private readonly door = word('Go in');
  private readonly pet = word('Pet');
  private readonly pips = new Graphics();
  private pipsKey = '';
  private time = 0;

  constructor() {
    this.keys = {
      back: this.key('back', KEY_COLORS.walk),
      pet: this.key('pet', KEY_COLORS.pet),
      walk: this.key('walk', KEY_COLORS.walk),
      enter: this.key('enter', KEY_COLORS.enter),
    };
    this.keys.enter.c.addChild(this.door);
    this.keys.pet.c.addChild(this.pet, this.pips);
    this.door.y = 17;
    this.pet.y = 12;
  }

  place({ x, y, cell }: PadGeometry): void {
    const at: Record<PadKey, [number, number]> = {
      back: [x - cell, y],
      pet: [x, y],
      walk: [x + cell, y],
      enter: [x, y - cell],
    };
    for (const k of Object.keys(at) as PadKey[]) {
      this.keys[k].c.position.set(...at[k]);
      this.keys[k].c.scale.set(cell / CELL);
    }
  }

  update({ keys, door, room, of, dt }: PadFrame): void {
    this.time += dt;
    if (this.door.text !== door) {
      this.door.text = door;
      this.door.scale.set(Math.min(1, (SIZE - 10) / (this.door.width / this.door.scale.x)));
      this.keys.enter.pop = 1; // (that's new)
    }
    for (const name of Object.keys(keys) as PadKey[]) {
      const k = this.keys[name];
      const { on, down, glow = false } = keys[name];
      if (glow && !k.glowing) k.pop = 1;
      k.glowing = glow;
      k.pop = damp(k.pop, 0, 5, dt);
      k.c.alpha = down ? 1 : damp(k.c.alpha, on ? 1 : OFF, 10, dt);
      const beat = glow ? 0.38 + 0.22 * Math.sin(this.time * 5) : 0;
      k.lit.alpha = down ? 0.75 : damp(k.lit.alpha, Math.max(beat, k.pop * 0.6), 14, dt);
      k.art.scale.set((down ? 0.93 : 1) + 0.16 * k.pop);
      k.lit.scale.copyFrom(k.art.scale);
    }
    const key = `${room}/${of}`;
    if (key === this.pipsKey) return;
    this.pipsKey = key;
    this.pips.clear();
    for (let i = 0; i < of; i++)
      this.pips
        .circle((i - (of - 1) / 2) * 9, 23, 2.7)
        .fill(i < room ? KEY_COLORS.pet : room ? { color: U.text, alpha: 0.22 } : SPENT);
  }

  private key(name: PadKey, color: number): Key {
    const c = new Container();
    const h = SIZE / 2;
    const art = new Graphics()
      .roundRect(-h, -h, SIZE, SIZE, 15)
      .fill({ color: U.button, alpha: 0.85 })
      .roundRect(-h, -h, SIZE, SIZE, 15)
      .stroke({ width: 3, color });
    const lit = new Graphics().roundRect(-h + 2, -h + 2, SIZE - 4, SIZE - 4, 13).fill(color);
    lit.alpha = 0;
    const glyph = drawArrowHead(new Graphics(), name === 'walk' || name === 'back' ? 15 : 11.5);
    glyph.rotation = TURNS[name] * Math.PI;
    glyph.y = name === 'enter' ? -8 : name === 'pet' ? -10 : 0;
    c.addChild(art, lit, glyph);
    this.root.addChild(c);
    return { c, art, lit, color, pop: 0, glowing: false };
  }
}

/** A key's design size, and with the room round it. */
const SIZE = 64;
const CELL = 71;

/** Pointing right, centred on (0, 0). */
export function drawArrowHead(g: Graphics, size: number, color: number = U.text): Graphics {
  return g
    .roundShape(
      [
        { x: size, y: 0 },
        { x: -size * 0.75, y: -size },
        { x: -size * 0.75, y: size },
      ],
      size * 0.24,
    )
    .fill(color);
}

function word(text: string): Text {
  const t = new Text({
    text,
    style: { fontFamily: UI_FONT, fontSize: 17, fontWeight: '700', fill: U.text },
  });
  t.anchor.set(0.5);
  return t;
}
