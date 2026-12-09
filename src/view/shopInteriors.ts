import type { Graphics } from 'pixi.js';
import { hash2, Rng } from '@/core/Rng';
import type { ShopKind } from '@/sim/street';
import { shade } from './palette';

/**
 * What you see through a shop's door and window: one continuous room per kind of
 * shop (a café counter and chalkboard, bread on wooden racks, walls of books…),
 * drawn once per shop and clipped to the openings by DoorView.
 *
 * Coordinates: DoorView-local px, x0..x1 = the room's span, y = 0 at the street's
 * ground line, negative up. Heads of anyone inside come to about y = −365, so
 * nothing hat-shaped sits there and lamps hang above it. Muted colors (it's
 * dimmer in here, and red stays reserved for the owner's hair and Miwa).
 */

/** Where the back wall meets the shop floor. */
export const ROOM_FLOOR_Y = -110;
const TOP = -440;

type Paint = (g: Graphics, x0: number, x1: number, rng: Rng) => void;

export function drawShopInterior(
  g: Graphics,
  kind: ShopKind,
  x0: number,
  x1: number,
  chunk: number,
  seed = 0,
): void {
  const rng = new Rng(hash2(chunk, 0x1a7e ^ seed));
  // Every shop is its own: the same kind of shop, but its own paint, floor, wallpaper,
  // lamps and layout (its own stream, so the stock on the shelves doesn't change).
  const own = new Rng(hash2(chunk, 0x5eed ^ seed));
  const look = LOOKS[kind];
  const wall = shade(look.wall, own.range(-0.14, 0.12));
  const floor = shade(look.floor, own.range(-0.12, 0.12));
  // Back wall (with its wallpaper), skirting, floor, a warm wash of ceiling light.
  g.rect(x0, TOP, x1 - x0, ROOM_FLOOR_Y - TOP).fill(wall);
  wallpaper(g, x0, x1, wall, own.int(0, 3));
  floorCovering(g, x0, x1, floor, own.int(0, 2));
  g.rect(x0, ROOM_FLOOR_Y - 8, x1 - x0, 8).fill(shade(wall, 0.35));
  // Some shops are laid out the other way round.
  const mirror = own.chance(0.5);
  if (mirror) g.save().transform(-1, 0, 0, 1, x0 + x1, 0);
  look.paint(g, x0, x1, rng);
  if (mirror) g.restore();
  // Ceiling light: a soft band high up, plus lamps above head height.
  g.rect(x0, TOP, x1 - x0, 60).fill({ color: LAMP, alpha: 0.12 });
  lamps(g, x0, x1, own.int(0, 3), own.range(180, 250));
}

/** 0 plain, 1 stripes, 2 a dot pattern, 3 a panelled dado (all faint, under the shop). */
function wallpaper(g: Graphics, x0: number, x1: number, wall: number, style: number): void {
  const ink = { color: shade(wall, 0.12), alpha: 0.55 };
  if (style === 1) {
    for (let x = x0; x < x1; x += 40) g.rect(x, TOP, 16, ROOM_FLOOR_Y - TOP).fill(ink);
  } else if (style === 2) {
    for (let y = TOP + 20; y < ROOM_FLOOR_Y - 10; y += 34) {
      for (let x = x0 + ((y / 34) % 2 ? 17 : 0); x < x1; x += 34) g.circle(x, y, 3).fill(ink);
    }
  } else if (style === 3) {
    const top = ROOM_FLOOR_Y - 120;
    g.rect(x0, top, x1 - x0, 112).fill({ color: shade(wall, 0.1), alpha: 0.8 });
    g.rect(x0, top - 6, x1 - x0, 6).fill(shade(wall, 0.25));
    for (let x = x0 + 16; x < x1 - 60; x += 90) {
      g.rect(x, top + 16, 70, 80).stroke({ width: 2, color: shade(wall, 0.22), alpha: 0.7 });
    }
  }
}

/** 0 boards, 1 a checkerboard of tiles, 2 big pale flagstones. */
function floorCovering(g: Graphics, x0: number, x1: number, floor: number, style: number): void {
  g.rect(x0, ROOM_FLOOR_Y, x1 - x0, -ROOM_FLOOR_Y + 10).fill(floor);
  if (style === 0) {
    for (let y = ROOM_FLOOR_Y + 22; y < 0; y += 26) {
      g.rect(x0, y, x1 - x0, 2).fill({ color: shade(floor, 0.18), alpha: 0.6 });
    }
  } else if (style === 1) {
    const dark = shade(floor, 0.22);
    let row = 0;
    for (let y = ROOM_FLOOR_Y; y < 10; y += 28, row++) {
      for (let x = x0 + (row % 2) * 28; x < x1; x += 56) g.rect(x, y, 28, 28).fill(dark);
    }
  } else {
    for (let y = ROOM_FLOOR_Y + 36; y < 0; y += 36) {
      g.rect(x0, y, x1 - x0, 2).fill({ color: shade(floor, 0.15), alpha: 0.6 });
    }
    for (let x = x0 + 30; x < x1; x += 90) {
      g.rect(x, ROOM_FLOOR_Y, 2, -ROOM_FLOOR_Y).fill({ color: shade(floor, 0.15), alpha: 0.5 });
    }
  }
}

/** 0 iron cones, 1 glass globes, 2 paper lanterns, 3 bare bulbs on long flexes. */
function lamps(g: Graphics, x0: number, x1: number, style: number, gap: number): void {
  for (let x = x0 + 70; x < x1 - 40; x += gap) {
    if (style === 0) {
      g.rect(x - 1, TOP, 2, 26).fill(IRON);
      g.poly([x - 16, TOP + 40, x + 16, TOP + 40, x + 7, TOP + 26, x - 7, TOP + 26]).fill(IRON);
      g.ellipse(x, TOP + 44, 30, 9).fill({ color: LAMP, alpha: 0.35 });
    } else if (style === 1) {
      g.rect(x - 1, TOP, 2, 22).fill(IRON);
      g.circle(x, TOP + 36, 14).fill({ color: 0xfff1d6, alpha: 0.85 });
      g.circle(x, TOP + 36, 24).fill({ color: LAMP, alpha: 0.18 });
    } else if (style === 2) {
      g.rect(x - 1, TOP, 2, 16).fill(IRON);
      g.ellipse(x, TOP + 38, 18, 22).fill(0xf6e7c8);
      for (let y = TOP + 24; y < TOP + 56; y += 8) g.rect(x - 16, y, 32, 1.2).fill(0xd8c29a);
      g.circle(x, TOP + 38, 30).fill({ color: LAMP, alpha: 0.12 });
    } else {
      g.rect(x - 0.75, TOP, 1.5, 48).fill(IRON);
      g.circle(x, TOP + 52, 6).fill(0xfff4dc);
      g.circle(x, TOP + 52, 18).fill({ color: LAMP, alpha: 0.2 });
    }
  }
}

const LAMP = 0xffd9a0;
const IRON = 0x2f3436;
const WOOD = 0x6b4a36;
const WOOD_DARK = 0x4a3328;
const WOOD_LIGHT = 0x9a7052;
const CREAM = 0xf1e6d2;
const GLASS = 0xcfe3e6;
const LEAF = 0x5f8a4a;
const LEAF_DARK = 0x46703a;

/** A plank shelf with a shadow under it. */
function shelf(g: Graphics, x0: number, x1: number, y: number, c = WOOD): void {
  g.rect(x0, y, x1 - x0, 7).fill(c);
  g.rect(x0, y + 7, x1 - x0, 5).fill({ color: 0x000000, alpha: 0.12 });
}

/** A counter in front of the back wall: top at y, down to the floor line. */
function counter(g: Graphics, x0: number, x1: number, y: number, c = WOOD): void {
  g.rect(x0, y, x1 - x0, ROOM_FLOOR_Y + 30 - y).fill(c);
  g.rect(x0 - 6, y - 8, x1 - x0 + 12, 10).fill(shade(c, -0.25));
  for (let x = x0 + 40; x < x1 - 20; x += 60) {
    g.rect(x, y + 12, 2, ROOM_FLOOR_Y + 14 - y).fill({ color: shade(c, 0.3), alpha: 0.7 });
  }
}

/** A glass display case (call after drawing what's inside it). */
function glassFront(g: Graphics, x0: number, x1: number, y: number): void {
  g.rect(x0, y, x1 - x0, ROOM_FLOOR_Y - 20 - y).fill({ color: GLASS, alpha: 0.22 });
  g.poly([x0 + 20, y, x0 + 60, y, x0 + 30, ROOM_FLOOR_Y - 20, x0 - 10, ROOM_FLOOR_Y - 20]).fill({
    color: 0xffffff,
    alpha: 0.12,
  });
  g.rect(x0 - 4, y - 6, x1 - x0 + 8, 6).fill(0xb8bcc0);
  g.rect(x0 - 4, ROOM_FLOOR_Y - 20, x1 - x0 + 8, 50).fill(WOOD_DARK);
}

/** Spans of a room cut into bays (counter, shelving…) between x0 and x1. */
function bays(x0: number, x1: number, w: number): [number, number][] {
  const out: [number, number][] = [];
  for (let x = x0 + 20; x < x1 - 40; x += w + 24) out.push([x, Math.min(x + w, x1 - 20)]);
  return out;
}

// ---- The shops ---------------------------------------------------------------

const cafe: Paint = (g, x0, x1, rng) => {
  g.rect(x0, ROOM_FLOOR_Y - 120, x1 - x0, 112).fill(WOOD); // wainscot
  // Chalkboard menus.
  for (let x = x0 + 60; x < x1 - 160; x += 330) {
    g.roundRect(x, -390, 150, 96, 6).fill(WOOD_DARK);
    g.rect(x + 6, -384, 138, 84).fill(0x2f3a36);
    for (let i = 0; i < 5; i++) {
      const w = rng.range(50, 110);
      g.rect(x + 16, -370 + i * 15, w, 3).fill({ color: CREAM, alpha: 0.7 });
      g.rect(x + 124, -370 + i * 15, 10, 3).fill({ color: CREAM, alpha: 0.7 });
    }
  }
  // Cups and jars on a shelf.
  shelf(g, x0, x1, -268);
  for (let x = x0 + 14; x < x1 - 20; x += 26) {
    if (rng.chance(0.25)) {
      g.roundRect(x, -302, 18, 34, 4).fill({ color: GLASS, alpha: 0.6 });
      g.rect(x + 2, -290, 14, 22).fill(0x6b4430); // beans
    } else {
      g.roundRect(x, -286, 18, 18, 4).fill(CREAM);
      g.circle(x + 20, -278, 5).stroke({ width: 3, color: CREAM });
    }
  }
  // The counter, an espresso machine and a cake stand on it.
  counter(g, x0 + 10, x1 - 10, -175, WOOD_DARK);
  for (let x = x0 + 50; x < x1 - 120; x += 380) {
    g.roundRect(x, -240, 96, 64, 8).fill(0xb8bcc0);
    g.rect(x + 6, -232, 84, 14).fill(0x8d9296);
    g.rect(x + 22, -212, 12, 18).fill(IRON);
    g.rect(x + 62, -212, 12, 18).fill(IRON);
    g.roundRect(x + 20, -192, 16, 14, 3).fill(CREAM);
    g.roundRect(x + 140, -204, 60, 28, 10).fill({ color: GLASS, alpha: 0.4 });
    g.ellipse(x + 170, -186, 22, 8).fill(0xe8cfa6);
  }
};

const bakery: Paint = (g, x0, x1, rng) => {
  // Wooden racks of loaves.
  for (const [a, b] of bays(x0, x1, 230)) {
    g.rect(a, -400, b - a, 230).fill({ color: WOOD_DARK, alpha: 0.35 });
    for (const y of [-330, -260, -190]) {
      shelf(g, a, b, y);
      for (let x = a + 10; x < b - 30;) {
        const w = rng.range(30, 44);
        const crust = rng.pick([0xc98a45, 0xb8763a, 0xd9a35c]);
        g.ellipse(x + w / 2, y - 11, w / 2, 12).fill(crust);
        g.ellipse(x + w / 2 - 3, y - 15, w / 3, 5).fill({ color: 0xffffff, alpha: 0.18 });
        for (let s = 1; s <= 2; s++) {
          g.rect(x + (w * s) / 3, y - 19, 3, 9).fill({ color: shade(crust, 0.3), alpha: 0.8 });
        }
        x += w + 4;
      }
    }
  }
  // Baguettes standing in a wicker basket at each end.
  for (const bx of [x0 + 6, x1 - 70]) {
    for (let i = 0; i < 5; i++) {
      const x = bx + 10 + i * 10;
      g.roundRect(x, -250 + (i % 2) * 8, 9, 110, 4).fill(0xc98a45);
    }
    g.roundRect(bx, -160, 64, 50, 6).fill(0xb08a64);
    for (let y = -152; y < -114; y += 9) g.rect(bx + 3, y, 58, 2).fill(0x8f6c4c);
  }
  // Pastries under glass at the counter.
  const ca = x0 + 90;
  const cb = x1 - 90;
  g.rect(ca, -170, cb - ca, 60).fill(0xf0e2c8);
  for (let x = ca + 14; x < cb - 24; x += 30) {
    g.ellipse(x + 10, -146, 13, 8).fill(0xd9973f); // croissant-ish
    g.ellipse(x + 10, -150, 7, 3).fill({ color: 0xffffff, alpha: 0.2 });
  }
  glassFront(g, ca, cb, -175);
};

const patisserie: Paint = (g, x0, x1, rng) => {
  // Pastel stripes.
  for (let x = x0; x < x1; x += 44) g.rect(x, TOP, 22, ROOM_FLOOR_Y - TOP).fill(0xcfe1d4);
  const cakes = [0xf3e6d0, 0xe8c4c8, 0x6b4430, 0xa9c08a, 0xf2d6a0];
  // Cake stands on a back shelf.
  shelf(g, x0, x1, -280, CREAM);
  for (let x = x0 + 30; x < x1 - 40; x += 90) {
    const c = rng.pick(cakes);
    g.rect(x + 20, -300, 4, 20).fill(0xd8d2c8);
    g.ellipse(x + 22, -300, 28, 5).fill(0xe8e2d8);
    g.roundRect(x, -336, 44, 34, 6).fill(c);
    g.rect(x, -324, 44, 4).fill({ color: CREAM, alpha: 0.8 });
    g.circle(x + 22, -340, 5).fill(0xf6f1e8);
  }
  // A long display case of little cakes.
  const ca = x0 + 30;
  const cb = x1 - 30;
  g.rect(ca, -200, cb - ca, 90).fill(0xf6efe4);
  for (const y of [-160, -118]) {
    for (let x = ca + 12; x < cb - 30; x += 34) {
      const c = rng.pick(cakes);
      g.roundRect(x, y - 26, 24, 24, 4).fill(c);
      g.rect(x, y - 18, 24, 3).fill({ color: CREAM, alpha: 0.8 });
      g.circle(x + 12, y - 28, 3).fill(0xf6f1e8);
    }
  }
  glassFront(g, ca, cb, -205);
};

const flowers: Paint = (g, x0, x1, rng) => {
  const blooms = [0xf3d35b, 0xf6f1e8, 0xb9a3d6, 0xeab0c0, 0xf2c27a, 0x9fb8e0];
  // Hanging plants, trailing.
  for (let x = x0 + 50; x < x1 - 30; x += 150) {
    g.rect(x - 1, TOP, 2, 50).fill(0x8f6c4c);
    g.roundRect(x - 18, TOP + 48, 36, 22, 6).fill(0xa8765a);
    for (let i = 0; i < 6; i++) {
      const lx = x - 22 + i * 9;
      const len = rng.range(30, 70);
      g.rect(lx, TOP + 62, 2, len).fill(LEAF_DARK);
      for (let y = TOP + 70; y < TOP + 62 + len; y += 12) g.ellipse(lx + 3, y, 5, 3).fill(LEAF);
    }
  }
  // Tiered stand of buckets, each with a bunch.
  for (const [y, inset] of [
    [-250, 30],
    [-180, 0],
  ] as const) {
    shelf(g, x0 + inset, x1 - inset, y, WOOD_LIGHT);
    for (let x = x0 + inset + 12; x < x1 - inset - 40; x += 46) {
      const c = rng.pick(blooms);
      for (let i = 0; i < 5; i++) {
        const sx = x + 8 + i * 5;
        const top = y - 70 - rng.range(0, 30);
        g.rect(sx, top, 2, y - 30 - top).fill(LEAF_DARK);
        g.circle(sx + 1, top, rng.range(6, 9)).fill(c);
        g.circle(sx + 1, top, 2.5).fill({ color: shade(c, 0.35), alpha: 0.9 });
      }
      g.ellipse(x + 18, y - 36, 18, 7).fill(LEAF);
      g.poly([x, y - 34, x + 36, y - 34, x + 32, y, x + 4, y]).fill(0x8e9aa0);
      g.rect(x + 2, y - 28, 32, 3).fill({ color: 0xffffff, alpha: 0.2 });
    }
  }
  // Big potted greenery on the floor.
  for (let x = x0 + 40; x < x1 - 40; x += 260) {
    for (let i = 0; i < 7; i++) {
      g.ellipse(x + 20 + Math.sin(i * 1.7) * 26, -160 + i * 6, 22, 9).fill(
        i % 2 ? LEAF : LEAF_DARK,
      );
    }
    g.poly([x, -130, x + 44, -130, x + 38, -96, x + 6, -96]).fill(0xa8765a);
  }
};

const books: Paint = (g, x0, x1, rng) => {
  const spines = [0x3f6f73, 0x8a6bb1, 0xd2b36a, 0x5a6fa8, 0x6f9b52, 0xc7b8a0, 0x2f3e46, 0xa77d58];
  g.rect(x0, TOP, x1 - x0, ROOM_FLOOR_Y - TOP).fill(WOOD_DARK);
  for (let y = ROOM_FLOOR_Y - 10; y > TOP + 20; y -= 64) {
    shelf(g, x0, x1, y, WOOD);
    for (let x = x0 + 4; x < x1 - 12;) {
      const w = rng.range(8, 15);
      const h = rng.range(38, 54);
      if (rng.chance(0.06)) {
        x += 18; // a gap, a book leaning into it
        g.poly([x - 16, y, x - 6, y, x + 10, y - h + 6, x, y - h + 2]).fill(rng.pick(spines));
        continue;
      }
      const c = rng.pick(spines);
      g.rect(x, y - h, w, h).fill(c);
      g.rect(x, y - h + 8, w, 2).fill({ color: CREAM, alpha: 0.45 });
      x += w + 1;
    }
  }
  // The rolling ladder.
  for (let x = x0 + 120; x < x1 - 80; x += 520) {
    g.poly([x, TOP + 20, x + 8, TOP + 20, x + 58, ROOM_FLOOR_Y, x + 50, ROOM_FLOOR_Y]).fill(
      WOOD_LIGHT,
    );
    g.poly([x + 40, TOP + 20, x + 48, TOP + 20, x + 98, ROOM_FLOOR_Y, x + 90, ROOM_FLOOR_Y]).fill(
      WOOD_LIGHT,
    );
    for (let i = 1; i < 8; i++) {
      const t = i / 8;
      const y = TOP + 20 + t * (ROOM_FLOOR_Y - TOP - 20);
      g.rect(x + 4 + t * 50, y, 42, 4).fill(WOOD_LIGHT);
    }
  }
};

const ramen: Paint = (g, x0, x1, rng) => {
  // Dark slatted wall, wooden menu tags, paper lanterns.
  g.rect(x0, TOP, x1 - x0, ROOM_FLOOR_Y - TOP).fill(0x6e5240);
  for (let x = x0; x < x1; x += 18) g.rect(x, TOP, 3, ROOM_FLOOR_Y - TOP).fill(0x5c4434);
  for (let x = x0 + 20; x < x1 - 30; x += 34) {
    g.rect(x, -330, 24, 74).fill(0xeadbc0);
    for (let i = 0; i < 4; i++) g.rect(x + 9, -322 + i * 15, 6, 8).fill(0x3a2a22);
  }
  // The kitchen pass with its noren curtain.
  for (let x = x0 + 80; x < x1 - 200; x += 420) {
    g.rect(x, -250, 180, 70).fill(0x3a2a22);
    g.rect(x, -250, 180, 16).fill(0x2e3f5c);
    for (let i = 0; i < 4; i++) g.rect(x + i * 45, -234, 43, 30).fill(0x2e3f5c);
    g.circle(x + 90, -226, 9).fill({ color: CREAM, alpha: 0.8 });
  }
  // Counter, bowls with steam, stools.
  counter(g, x0 + 10, x1 - 10, -170, WOOD_LIGHT);
  for (let x = x0 + 40; x < x1 - 40; x += 90) {
    g.poly([x - 18, -180, x + 18, -180, x + 11, -168, x - 11, -168]).fill(0x2b2b2b);
    g.rect(x - 18, -182, 36, 3).fill(CREAM);
    for (let i = -1; i <= 1; i++) {
      g.ellipse(x + i * 8, -200 - rng.range(0, 10), 3, 10).fill({ color: 0xffffff, alpha: 0.22 });
    }
  }
  for (let x = x0 + 60; x < x1 - 40; x += 120) {
    g.ellipse(x, -104, 22, 6).fill(WOOD_DARK);
    g.rect(x - 14, -100, 4, 90).fill(IRON);
    g.rect(x + 10, -100, 4, 90).fill(IRON);
  }
  for (let x = x0 + 120; x < x1 - 60; x += 260) {
    g.rect(x - 1, TOP, 2, 20).fill(IRON);
    g.ellipse(x, TOP + 46, 22, 28).fill(0xf2c27a);
    for (let y = TOP + 30; y < TOP + 66; y += 9) g.rect(x - 20, y, 40, 1.5).fill(0xc99a56);
  }
};

const tea: Paint = (g, x0, x1, rng) => {
  const tins = [0x3f7f7a, 0x6f9b52, 0xd6a03a, 0x2f3e46, 0x8c6bb1, 0x5a6fa8];
  for (const y of [-340, -270, -200]) {
    shelf(g, x0, x1, y, WOOD);
    for (let x = x0 + 10; x < x1 - 30; x += 30) {
      const c = rng.pick(tins);
      const h = rng.range(30, 44);
      g.rect(x, y - h, 24, h).fill(c);
      g.ellipse(x + 12, y - h, 12, 4).fill(shade(c, -0.2));
      g.rect(x, y - h * 0.6, 24, 10).fill({ color: CREAM, alpha: 0.85 });
    }
  }
  counter(g, x0 + 30, x1 - 30, -160, WOOD_DARK);
  for (let x = x0 + 70; x < x1 - 60; x += 140) {
    const c = rng.chance(0.5) ? 0x3a3a3a : 0x9fbfa8;
    g.ellipse(x, -184, 22, 20).fill(c);
    g.poly([x + 18, -190, x + 38, -206, x + 40, -200, x + 22, -180]).fill(c); // spout
    g.circle(x - 24, -186, 9).stroke({ width: 4, color: c }); // handle
    g.ellipse(x, -204, 9, 4).fill(shade(c, 0.2));
    g.roundRect(x + 46, -176, 14, 12, 3).fill(0xeae2d0); // a cup
  }
};

const garden: Paint = (g, x0, x1, rng) => {
  // Pegboard of tools.
  g.rect(x0 + 30, -400, x1 - x0 - 60, 130).fill(0xc4ad85);
  for (let x = x0 + 40; x < x1 - 40; x += 16) {
    for (let y = -392; y < -276; y += 16) g.circle(x, y, 1.5).fill(0x9a8462);
  }
  for (let x = x0 + 60; x < x1 - 80; x += 110) {
    const k = rng.int(0, 2);
    if (k === 0) {
      g.rect(x, -390, 4, 100).fill(WOOD_LIGHT); // rake
      g.rect(x - 16, -296, 36, 5).fill(0x6f7478);
      for (let i = 0; i < 6; i++) g.rect(x - 15 + i * 6.5, -292, 2, 10).fill(0x6f7478);
    } else if (k === 1) {
      g.rect(x + 8, -380, 5, 40).fill(WOOD_LIGHT); // trowel
      g.poly([x, -340, x + 21, -340, x + 10, -300]).fill(0x8d9296);
    } else {
      g.roundRect(x - 10, -350, 46, 36, 8).fill(0x6f9b52); // watering can
      g.poly([x + 34, -342, x + 60, -366, x + 62, -360, x + 36, -332]).fill(0x6f9b52);
      g.circle(x + 12, -356, 12).stroke({ width: 4, color: 0x5a8244 });
    }
  }
  // Tiers of potted plants.
  for (const y of [-230, -160]) {
    shelf(g, x0, x1, y, WOOD_LIGHT);
    for (let x = x0 + 12; x < x1 - 40; x += 44) {
      const kind = rng.int(0, 2);
      if (kind === 0) {
        for (let i = 0; i < 5; i++) {
          g.ellipse(x + 16 + Math.sin(i * 2.1) * 10, y - 36 - i * 6, 12, 6).fill(
            i % 2 ? LEAF : LEAF_DARK,
          );
        }
      } else if (kind === 1) {
        g.roundRect(x + 10, y - 66, 14, 44, 7).fill(0x7ea85a); // cactus
        g.roundRect(x + 2, y - 54, 10, 18, 5).fill(0x7ea85a);
      } else {
        for (let i = 0; i < 6; i++) {
          const a = -2.6 + i * 0.4;
          g.moveTo(x + 17, y - 26)
            .lineTo(x + 17 + Math.cos(a) * 30, y - 26 + Math.sin(a) * 30)
            .stroke({ width: 4, color: LEAF });
        }
      }
      g.poly([x + 2, y - 28, x + 32, y - 28, x + 28, y, x + 6, y]).fill(0xa8765a);
      g.rect(x + 2, y - 28, 30, 5).fill(0xb98a6c);
    }
  }
  // Sacks of compost.
  for (let x = x0 + 20; x < x1 - 60; x += 200) {
    g.roundRect(x, -150, 54, 46, 10).fill(0xc4ad85);
    g.rect(x + 10, -136, 34, 14).fill(0x6f9b52);
  }
};

const stationery: Paint = (g, x0, x1, rng) => {
  const notes = [0xbccbd8, 0xd8c9e0, 0xe6cdb4, 0xc8d4cb, 0xf3d35b, 0x9fb8e0, 0x3f7f7a];
  // A wall grid of notebooks.
  for (let y = -400; y < -250; y += 50) {
    for (let x = x0 + 20; x < x1 - 40; x += 36) {
      const c = rng.pick(notes);
      g.rect(x, y, 28, 40).fill(c);
      g.rect(x, y, 4, 40).fill(shade(c, 0.25));
      g.rect(x + 8, y + 10, 14, 3).fill({ color: 0xffffff, alpha: 0.5 });
    }
  }
  // Counter with cups of pens and a spinner of cards.
  counter(g, x0 + 20, x1 - 20, -180, WOOD_LIGHT);
  for (let x = x0 + 50; x < x1 - 40; x += 70) {
    for (let i = 0; i < 5; i++) {
      g.rect(x + 3 + i * 4, -214 + (i % 2) * 4, 2.5, 30).fill(rng.pick(notes));
    }
    g.roundRect(x, -200, 24, 22, 3).fill(0xe3dccf);
  }
  for (let x = x0 + 140; x < x1 - 140; x += 400) {
    g.rect(x + 28, -270, 4, 90).fill(IRON);
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        g.rect(x + c * 21, -266 + r * 26, 18, 22).fill(rng.pick(notes));
      }
    }
  }
  // Rolls of wrapping paper in a bin.
  for (let x = x0 + 10; x < x1 - 60; x += 330) {
    for (let i = 0; i < 4; i++) g.rect(x + 6 + i * 11, -220 - i * 6, 9, 120).fill(rng.pick(notes));
    g.rect(x, -130, 54, 30).fill(WOOD_DARK);
  }
};

const bento: Paint = (g, x0, x1, rng) => {
  // Pale tiles.
  for (let y = TOP; y < ROOM_FLOOR_Y; y += 24) {
    g.rect(x0, y, x1 - x0, 1.5).fill({ color: 0xb8bcb4, alpha: 0.7 });
  }
  // A row of menu photos.
  for (let x = x0 + 20; x < x1 - 50; x += 60) {
    g.rect(x, -400, 48, 36).fill(CREAM);
    g.rect(x + 4, -396, 40, 22).fill(0x8a5a3a);
    g.circle(x + 16, -386, 6).fill(0xf5f1e8);
    g.circle(x + 30, -382, 5).fill(0x7ea85a);
  }
  // The chiller: a cool glow and shelves of bento boxes.
  const ca = x0 + 20;
  const cb = x1 - 20;
  g.rect(ca, -330, cb - ca, 220).fill(0xdfeeea);
  g.rect(ca, -330, cb - ca, 10).fill(0xffffff);
  for (const y of [-270, -200, -130]) {
    g.rect(ca, y, cb - ca, 5).fill(0xb8c4c2);
    for (let x = ca + 8; x < cb - 46; x += 50) {
      g.roundRect(x, y - 30, 44, 28, 3).fill(0x262626);
      g.rect(x + 3, y - 27, 20, 22).fill(0xf5f1e8); // rice
      g.rect(x + 25, y - 27, 16, 10).fill(rng.pick([0x7ea85a, 0xf2d06b]));
      g.rect(x + 25, y - 15, 16, 10).fill(rng.pick([0x8a5a3a, 0xe8a48a, 0xf2d06b]));
      g.rect(x + 8, y - 4, 26, 4).fill(0xf3d35b); // price tag
    }
  }
  g.rect(ca, -330, cb - ca, 220).fill({ color: 0xffffff, alpha: 0.12 });
  g.rect(ca - 6, -110, cb - ca + 12, 40).fill(0x8d9296);
};

const pet: Paint = (g, x0, x1, rng) => {
  const bags = [0x5a6fa8, 0x6f9b52, 0xe0a458, 0x3f7f7a, 0x8c6bb1];
  // Shelves of food bags with a paw on each.
  for (const y of [-320, -230]) {
    shelf(g, x0, x1, y, WOOD_LIGHT);
    for (let x = x0 + 10; x < x1 - 40; x += 40) {
      const c = rng.pick(bags);
      const h = rng.range(46, 62);
      g.roundRect(x, y - h, 34, h, 4).fill(c);
      g.rect(x, y - h, 34, 6).fill(shade(c, 0.25));
      const px = x + 17;
      const py = y - h / 2;
      g.ellipse(px, py + 4, 6, 5).fill({ color: 0xffffff, alpha: 0.8 });
      for (let i = 0; i < 3; i++) {
        g.circle(px - 6 + i * 6, py - 5, 2.4).fill({ color: 0xffffff, alpha: 0.8 });
      }
    }
  }
  // Collars and leads on pegs.
  for (let x = x0 + 30; x < x1 - 30; x += 40) {
    g.circle(x, -392, 3).fill(IRON);
    g.ellipse(x, -372, 9, 18).stroke({ width: 4, color: rng.pick(bags) });
  }
  // A bin of balls and a dog bed on the floor.
  for (let x = x0 + 30; x < x1 - 100; x += 320) {
    for (let i = 0; i < 6; i++) {
      g.circle(x + 10 + (i % 3) * 18, -158 - Math.floor(i / 3) * 14, 9).fill(
        rng.pick([0xd8e05a, 0x5a6fa8, 0x8c6bb1, 0xf6f1e8]),
      );
    }
    g.rect(x, -150, 66, 46).fill(0x8e9aa0);
    g.ellipse(x + 160, -112, 60, 18).fill(0x8c6bb1);
    g.ellipse(x + 160, -116, 44, 10).fill(0xd8c9e0);
  }
};

const greengrocer: Paint = (g, x0, x1, rng) => {
  const produce = [0xe9a23b, 0xf3d35b, 0x9cc25a, 0x6fae52, 0x5b3f6e, 0x8fbf6a, 0xe8c56a];
  // A striped canvas valance along the top.
  for (let x = x0; x < x1; x += 40) {
    g.poly([x, -410, x + 40, -410, x + 40, -392, x + 20, -382, x, -392]).fill(
      Math.floor((x - x0) / 40) % 2 ? 0xe9e1cf : 0x6f9b52,
    );
  }
  // Tiers of tilted crates, each heaped with something.
  for (const [y, inset] of [
    [-300, 40],
    [-232, 20],
    [-164, 0],
  ] as const) {
    for (let x = x0 + inset + 10; x < x1 - inset - 60; x += 64) {
      const c = rng.pick(produce);
      const big = c === 0x8fbf6a; // (cabbages)
      for (let row = 0; row < 2; row++) {
        for (let i = 0; i < (big ? 3 : 5); i++) {
          const r = big ? 10 : 6.5;
          const px = x + 6 + r + i * r * 2 + (row ? r : 0);
          if (px > x + 54) continue;
          if (c === 0x5b3f6e) g.ellipse(px, y - 12 - row * 9, r, r * 0.7).fill(c);
          else g.circle(px, y - 10 - row * (r * 1.4), r).fill(c);
        }
      }
      g.poly([x, y - 12, x + 58, y - 12, x + 56, y + 8, x + 2, y + 8]).fill(WOOD_LIGHT);
      g.rect(x + 2, y - 4, 54, 2).fill({ color: WOOD_DARK, alpha: 0.5 });
      g.rect(x + 18, y - 9, 22, 12).fill(0x2f3a36); // chalk price
      g.rect(x + 22, y - 5, 14, 2).fill({ color: CREAM, alpha: 0.8 });
    }
  }
  // A hanging scale over a crate of potatoes on the floor.
  for (let x = x0 + 120; x < x1 - 80; x += 380) {
    g.rect(x - 1, -400, 2, 120).fill(IRON);
    g.circle(x, -270, 14).fill(0xd8d2c8);
    g.circle(x, -270, 14).stroke({ width: 3, color: IRON });
    g.moveTo(x, -256)
      .lineTo(x - 22, -226)
      .stroke({ width: 1.5, color: IRON });
    g.moveTo(x, -256)
      .lineTo(x + 22, -226)
      .stroke({ width: 1.5, color: IRON });
    g.ellipse(x, -224, 26, 5).fill(0xb8bcc0);
    for (let i = 0; i < 6; i++) g.circle(x - 30 + i * 13, -138, 7).fill(0xb08a5a);
    g.rect(x - 40, -132, 80, 26).fill(WOOD);
  }
};

const gelato: Paint = (g, x0, x1, rng) => {
  const flavours = [0xb5cf8a, 0xf3e6c4, 0x6b4430, 0xf2c06b, 0x8a84c2, 0xbfe3d0, 0xf0b8c8];
  // A menu of scoops along the top.
  for (let x = x0 + 30; x < x1 - 40; x += 70) {
    g.circle(x + 20, -380, 16).fill(rng.pick(flavours));
    g.poly([x + 8, -372, x + 32, -372, x + 20, -340]).fill(0xd9a35c);
    g.rect(x + 4, -330, 32, 3).fill({ color: CREAM, alpha: 0.7 });
  }
  // Cones stacked by the till; a glow sign.
  for (let x = x0 + 60; x < x1 - 60; x += 420) {
    g.circle(x + 60, -280, 34).stroke({ width: 4, color: 0xf6c9d4, alpha: 0.9 });
    g.circle(x + 60, -280, 40).stroke({ width: 8, color: 0xf6c9d4, alpha: 0.15 });
    g.circle(x + 60, -288, 12).fill(0xf6c9d4);
    g.poly([x + 50, -282, x + 70, -282, x + 60, -260]).fill(0xf6c9d4);
  }
  // The freezer counter: a row of tubs under curved glass.
  const ca = x0 + 24;
  const cb = x1 - 24;
  g.rect(ca, -196, cb - ca, 86).fill(0xeef3f2);
  for (let x = ca + 10; x < cb - 40; x += 46) {
    const c = rng.pick(flavours);
    g.rect(x, -170, 40, 24).fill(0xb8bcc0);
    g.ellipse(x + 20, -172, 20, 10).fill(c);
    g.ellipse(x + 14, -176, 6, 3).fill({ color: 0xffffff, alpha: 0.35 });
    g.rect(x + 10, -142, 20, 6).fill(shade(c, 0.1));
  }
  glassFront(g, ca, cb, -200);
  for (let x = ca + 30; x < cb - 30; x += 300) {
    for (let i = 0; i < 5; i++)
      g.poly([x + i * 5, -230 + i * 6, x + 18 + i * 5, -230 + i * 6, x + 9 + i * 5, -200]).fill(
        0xd9a35c,
      );
  }
};

const toys: Paint = (g, x0, x1, rng) => {
  const bright = [0x5a6fa8, 0xf3d35b, 0x6f9b52, 0x8c6bb1, 0x3f7f7a, 0xe0a458, 0xeab0c0];
  // Bunting across the top.
  for (let x = x0; x < x1 - 30; x += 36) {
    g.poly([x, -405, x + 30, -405, x + 15, -380]).fill(rng.pick(bright));
  }
  g.rect(x0, -407, x1 - x0, 2).fill(IRON);
  for (const y of [-310, -230]) {
    shelf(g, x0, x1, y, CREAM);
    for (let x = x0 + 12; x < x1 - 50;) {
      const k = rng.int(0, 3);
      const c = rng.pick(bright);
      if (k === 0) {
        // Teddy.
        g.circle(x + 16, y - 16, 14).fill(0xc89a5c);
        g.circle(x + 16, y - 38, 10).fill(0xc89a5c);
        g.circle(x + 8, y - 46, 4).fill(0xc89a5c);
        g.circle(x + 24, y - 46, 4).fill(0xc89a5c);
        g.ellipse(x + 16, y - 35, 4, 3).fill(0xe6c79a);
        x += 40;
      } else if (k === 1) {
        // A stack of blocks.
        for (let i = 0; i < 3; i++)
          g.rect(x + (i % 2) * 6, y - 16 - i * 16, 16, 16).fill(rng.pick(bright));
        x += 32;
      } else if (k === 2) {
        // A toy car.
        g.roundRect(x, y - 22, 40, 14, 5).fill(c);
        g.roundRect(x + 8, y - 32, 22, 12, 4).fill(shade(c, -0.25));
        g.circle(x + 9, y - 6, 5).fill(IRON);
        g.circle(x + 31, y - 6, 5).fill(IRON);
        x += 48;
      } else {
        // A spinning top.
        g.poly([x + 4, y - 26, x + 32, y - 26, x + 18, y]).fill(c);
        g.ellipse(x + 18, y - 26, 14, 5).fill(shade(c, -0.2));
        g.rect(x + 16, y - 38, 4, 12).fill(WOOD_DARK);
        x += 40;
      }
    }
  }
  // Kites hang between the lamps; a rocking horse and a train on the floor.
  for (let x = x0 + 170; x < x1 - 60; x += 420) {
    const c = rng.pick(bright);
    g.poly([x, -436, x + 22, -410, x, -380, x - 22, -410]).fill(c);
    g.moveTo(x, -380)
      .bezierCurveTo(x + 10, -360, x - 10, -350, x + 4, -330)
      .stroke({ width: 1.5, color: IRON });
  }
  for (let x = x0 + 40; x < x1 - 160; x += 460) {
    g.moveTo(x, -112)
      .quadraticCurveTo(x + 50, -96, x + 100, -112)
      .stroke({ width: 6, color: WOOD_DARK });
    g.roundRect(x + 20, -160, 60, 26, 10).fill(0xf3e6d0);
    g.roundRect(x + 64, -186, 20, 34, 8).fill(0xf3e6d0);
    g.rect(x + 28, -136, 5, 26).fill(0xf3e6d0);
    g.rect(x + 66, -136, 5, 26).fill(0xf3e6d0);
    g.rect(x + 70, -190, 10, 6).fill(WOOD_DARK); // mane
    const tx = x + 140;
    g.rect(tx, -126, 120, 3).fill(IRON);
    g.rect(tx + 4, -152, 36, 22).fill(0x3f7f7a);
    g.rect(tx + 26, -168, 14, 16).fill(0x3f7f7a);
    g.rect(tx + 8, -164, 6, 12).fill(IRON);
    g.rect(tx + 46, -148, 30, 18).fill(0xf3d35b);
    g.rect(tx + 82, -148, 30, 18).fill(0x8c6bb1);
    for (const wx of [12, 32, 54, 70, 90, 106]) g.circle(tx + wx, -128, 5).fill(IRON);
  }
};

const records: Paint = (g, x0, x1, rng) => {
  const sleeves = [0x3f6f73, 0xd2b36a, 0x8a6bb1, 0x2f3e46, 0xe0a458, 0x5a6fa8, 0xc7b8a0, 0x6f9b52];
  // Posters, and LPs displayed face out.
  for (let x = x0 + 24; x < x1 - 100; x += 230) {
    const c = rng.pick(sleeves);
    g.rect(x, -410, 80, 110).fill(shade(c, 0.2));
    g.circle(x + 40, -375, 24).fill({ color: CREAM, alpha: 0.75 });
    g.rect(x + 10, -330, 60, 6).fill({ color: CREAM, alpha: 0.75 });
    g.rect(x + 10, -318, 40, 4).fill({ color: CREAM, alpha: 0.5 });
    for (let i = 0; i < 2; i++) {
      const sx = x + 100 + i * 58;
      const sc = rng.pick(sleeves);
      g.rect(sx, -400 + i * 20, 52, 52).fill(sc);
      g.circle(sx + 26, -374 + i * 20, 16).fill({ color: shade(sc, -0.3), alpha: 0.8 });
    }
  }
  // Crates of LPs on low tables, sleeves fanned up.
  for (let x = x0 + 20; x < x1 - 140; x += 250) {
    for (let i = 0; i < 10; i++) {
      const sx = x + 8 + i * 11;
      g.poly([
        sx,
        -150,
        sx + 44,
        -150,
        sx + 50 + i * 0.6,
        -196 + (i % 3) * 4,
        sx + 6 + i * 0.6,
        -196 + (i % 3) * 4,
      ]).fill(rng.pick(sleeves));
    }
    g.rect(x, -152, 170, 44).fill(WOOD);
    g.rect(x, -152, 170, 6).fill(WOOD_LIGHT);
    g.rect(x + 10, -108, 6, 0 - -108 - 10).fill(WOOD_DARK);
    g.rect(x + 154, -108, 6, 0 - -108 - 10).fill(WOOD_DARK);
  }
  // The turntable on the counter, headphones on a hook.
  for (let x = x1 - 150; x > x0 + 100; x -= 600) {
    g.rect(x, -230, 120, 30).fill(WOOD_DARK);
    g.ellipse(x + 50, -232, 40, 8).fill(0x1f1f22);
    g.ellipse(x + 50, -232, 10, 3).fill(0xf3d35b);
    g.moveTo(x + 100, -236)
      .lineTo(x + 76, -232)
      .stroke({ width: 3, color: 0xb8bcc0 });
    g.arc(x + 140, -270, 16, Math.PI, 0).stroke({ width: 4, color: IRON });
    g.roundRect(x + 120, -272, 10, 16, 4).fill(IRON);
    g.roundRect(x + 150, -272, 10, 16, 4).fill(IRON);
  }
};

const cheese: Paint = (g, x0, x1, rng) => {
  const wheels = [0xf2cf6a, 0xe8a85a, 0xeee6d2, 0xf6dc8a, 0xd9b26a];
  // White tiles.
  for (let y = TOP; y < ROOM_FLOOR_Y; y += 30) {
    g.rect(x0, y, x1 - x0, 1.5).fill({ color: 0xb8bcb4, alpha: 0.6 });
  }
  // Shelves of whole wheels, a few cut open.
  for (const y of [-330, -250]) {
    shelf(g, x0, x1, y, WOOD);
    for (let x = x0 + 10; x < x1 - 70;) {
      const c = rng.pick(wheels);
      const w = rng.range(46, 64);
      const h = rng.range(22, 30);
      g.roundRect(x, y - h, w, h, 8).fill(shade(c, 0.12));
      g.roundRect(x + 3, y - h + 3, w - 6, h - 6, 6).fill(c);
      if (rng.chance(0.3)) {
        g.poly([x + w * 0.55, y - h, x + w, y - h, x + w, y]).fill(shade(c, -0.15));
        g.circle(x + w * 0.8, y - h * 0.55, 2.5).fill(shade(c, 0.2));
      }
      x += w + 6;
    }
  }
  // The counter: wedges under glass, a chalkboard, a cheese knife.
  const ca = x0 + 40;
  const cb = x1 - 40;
  g.rect(ca, -190, cb - ca, 80).fill(0xf3eee4);
  for (let x = ca + 12; x < cb - 40; x += 44) {
    const c = rng.pick(wheels);
    g.poly([x, -132, x + 34, -132, x + 34, -150, x, -140]).fill(c);
    g.poly([x, -140, x + 34, -150, x + 22, -162]).fill(shade(c, -0.15));
  }
  glassFront(g, ca, cb, -195);
  for (let x = x0 + 60; x < x1 - 160; x += 520) {
    g.roundRect(x, -230, 100, 34, 4).fill(WOOD_DARK);
    g.rect(x + 5, -226, 90, 26).fill(0x2f3a36);
    g.rect(x + 14, -218, 60, 3).fill({ color: CREAM, alpha: 0.75 });
    g.rect(x + 14, -210, 40, 3).fill({ color: CREAM, alpha: 0.6 });
  }
};

const LOOKS: Record<ShopKind, { wall: number; floor: number; paint: Paint }> = {
  cafe: { wall: 0xc9ad8f, floor: 0x9b7457, paint: cafe },
  bakery: { wall: 0xd8b98f, floor: 0xa27a55, paint: bakery },
  patisserie: { wall: 0xbfd6c8, floor: 0xc9b8a2, paint: patisserie },
  flowers: { wall: 0xa8b89a, floor: 0x8e8272, paint: flowers },
  books: { wall: 0x5b4032, floor: 0x7d5a42, paint: books },
  ramen: { wall: 0x6e5240, floor: 0x6b5446, paint: ramen },
  tea: { wall: 0xc9b48e, floor: 0x8f6c4c, paint: tea },
  garden: { wall: 0xb9b29a, floor: 0x8e8272, paint: garden },
  stationery: { wall: 0xe3dccf, floor: 0xb59a7c, paint: stationery },
  bento: { wall: 0xd5d9d2, floor: 0xa9a49a, paint: bento },
  pet: { wall: 0xc8d4cb, floor: 0xa98b6c, paint: pet },
  greengrocer: { wall: 0xd6dcc6, floor: 0x9b8a72, paint: greengrocer },
  gelato: { wall: 0xf1dfe2, floor: 0xd8cfc2, paint: gelato },
  toys: { wall: 0xe8dfb8, floor: 0xb59a7c, paint: toys },
  records: { wall: 0x3b4a4c, floor: 0x5c4a3e, paint: records },
  cheese: { wall: 0xeee8da, floor: 0xa9947a, paint: cheese },
};
