import { type Container, Graphics, Text } from 'pixi.js';
import type { Shiba } from '@/sim/Shiba';
import type { NpcDogView } from './NpcDogView';
import type { FacingPose, OwnerFacing, Palm } from './OwnerFacing';
import type { ShibaScript, ShibaView } from './ShibaView';

export interface Actors {
  fig: OwnerFacing;
  pose: FacingPose;
  shiba: Shiba;
  shibaView: ShibaView;
  dog?: { view: NpcDogView; dx: number };
}

export interface Life {
  update(t: number, dt: number): void;
  /** Draws what's in her reaching hand, at its wrist (after the figure is posed). */
  hold?: (g: Graphics, x: number, y: number) => void;
  /**
   * Draws what's gripped (a sword, a cup's handle), through the palm of the reaching hand and
   * maybe the other's: then both hands are drawn over it, fingers closed.
   */
  grip?: (g: Graphics, palm: Palm, other: Palm) => void;
  eyesShut: boolean;
  basketX: number;
  /** The shopping's in the picture even out of doors, or in the dojo. */
  basketOut?: boolean;
  shibaInFront?: boolean;
}

/** Nothing moving but them. */
export const still: Life = { update: () => undefined, eyesShut: false, basketX: -345 };

/** Puts the two of them in their places. */
export function direct(a: Actors) {
  const { pose, shiba, shibaView } = a;
  // Every pose is one a person standing there would really hold: the free arm hangs,
  // the other holds something close to the body or makes a small gesture, well within
  // the arm's reach; she's turned three-quarters toward Miwa and looks at her.
  const placeFig = (x: number, turn: number, look: number, nod: number, y = 30) => {
    a.fig.root.position.set(x, y);
    pose.turn = turn;
    pose.look = look;
    pose.nod = nod;
  };
  // Things are held in the near hand (turned toward Miwa, that's the one on screen
  // left), in front of the body where you can see it; x is relative to her centre.
  const hand = (x: number, y: number, side: -1 | 1 = -1) => {
    pose.reach = { side, x, y, amount: 1 };
  };
  const placeMiwa = (x: number, y: number, facing: 1 | -1, script: ShibaScript, yaw?: number) => {
    shibaView.root.position.set(x, y);
    shiba.facing = facing;
    shiba.heading = facing;
    shibaView.setScript(script);
    if (yaw !== undefined) shibaView.setYawOverride(yaw);
  };
  return { placeFig, hand, placeMiwa };
}

/** Little z's drifting up from a sleeper (returns its animation). */
export function zzz(fx: Container, x: number, y: number): (t: number) => void {
  const zs = [0, 1, 2].map((i) => {
    const z = new Text({
      text: 'z',
      style: {
        fontFamily: '"Kiwi Maru", sans-serif',
        fontSize: 30 + i * 8,
        fill: 0x5d6f86,
        fontWeight: '500',
      },
    });
    z.anchor.set(0.5);
    fx.addChild(z);
    return z;
  });
  return (t) =>
    zs.forEach((z, i) => {
      const k = (t * 0.35 + i / 3) % 1;
      z.position.set(x + k * 50 + Math.sin(k * 6) * 6, y - k * 110);
      z.alpha = Math.sin(k * Math.PI);
    });
}

/** Rising wisps (steam, incense smoke). */
export function wisps(
  fx: Container,
  x: number,
  y: number,
  n: number,
  color = 0xffffff,
): (t: number) => void {
  const g = new Graphics();
  fx.addChild(g);
  return (t) => {
    g.clear();
    for (let i = 0; i < n; i++) {
      const ph = t * 0.8 + i * 1.7;
      g.moveTo(x + i * 14, y);
      for (let k = 1; k <= 8; k++) {
        const yy = y - k * 12;
        g.lineTo(x + i * 14 + Math.sin(ph + k * 0.7) * (3 + k * 1.2), yy);
      }
      g.stroke({ width: 3.5, color, alpha: 0.5, cap: 'round', join: 'round' });
    }
  };
}

// ---------------------------------------------------------------- props

export function sofa(g: Graphics, x0: number, x1: number): void {
  const body = 0x5d7b8c;
  g.roundRect(x0, -250, x1 - x0, 140, 26).fill(0x506d7d); // back
  g.roundRect(x0 - 18, -160, 50, 150, 20)
    .fill(body)
    .roundRect(x1 - 32, -160, 50, 150, 20)
    .fill(body); // arms
  g.roundRect(x0 + 20, -125, x1 - x0 - 40, 50, 14).fill(0x6a8a9b); // seat
  g.rect(x0 + 10, -80, x1 - x0 - 20, 60).fill(body);
  g.rect(x0 + 20, -20, 10, 26)
    .fill(0x4b3527)
    .rect(x1 - 30, -20, 10, 26)
    .fill(0x4b3527);
  g.roundRect(x0 + 30, -215, 80, 70, 18).fill(0xe8c48a); // cushion
}

export function diningTable(
  g: Graphics,
  front: Graphics,
  x0: number,
  x1: number,
  top: number,
): void {
  // The rest of lunch on the top (a salad, a glass of water: her sandwich is in her
  // hand); the legs and apron in front.
  g.roundRect(x0 - 10, top - 4, x1 - x0 + 20, 14, 5).fill(0x8d6040);
  const sx = x0 + 60;
  g.ellipse(sx, top - 8, 44, 10)
    .fill(0xf8f4ea)
    .ellipse(sx, top - 15, 30, 9)
    .fill(0x7fb069)
    .circle(sx - 8, top - 19, 5)
    .fill(0xf2c46b)
    .circle(sx + 9, top - 17, 4)
    .fill(0xf8f4ea);
  g.roundRect(x0 + 125, top - 46, 18, 42, 4).fill({ color: 0xcfe6f0, alpha: 0.85 });
  g.rect(x0 + 127, top - 30, 14, 2).fill({ color: 0xffffff, alpha: 0.7 });
  front
    .rect(x0, top + 10, 16, -top + 20)
    .fill(0x7a5236)
    .rect(x1 - 16, top + 10, 16, -top + 20)
    .fill(0x7a5236);
  front.rect(x0 - 10, top + 6, x1 - x0 + 20, 16).fill(0x7a5236);
}

export function sideTable(g: Graphics, x0: number, x1: number, top: number): void {
  g.roundRect(x0, top, x1 - x0, 14, 5).fill(0x8d6040);
  g.rect(x0 + 10, top + 14, 12, -top + 16)
    .fill(0x7a5236)
    .rect(x1 - 22, top + 14, 12, -top + 16)
    .fill(0x7a5236);
}

export function armchair(g: Graphics, x0: number, x1: number): void {
  g.roundRect(x0, -290, x1 - x0, 230, 40).fill(0x7c6a95); // back
  g.roundRect(x0 - 16, -150, 50, 160, 20)
    .fill(0x8b79a5)
    .roundRect(x1 - 34, -150, 50, 160, 20)
    .fill(0x8b79a5);
  g.roundRect(x0 + 20, -120, x1 - x0 - 40, 120, 14).fill(0x8b79a5);
  // Grandma's cardigan over the back.
  g.roundRect(x0 + 30, -282, 110, 60, 14)
    .fill(0xe8d9b6)
    .rect(x0 + 80, -282, 6, 60)
    .fill(0xcbb98f);
}

export function knitting(g: Graphics, x: number, y: number): void {
  g.roundRect(x - 40, y - 34, 80, 40, 10).fill(0xb08a5a);
  g.circle(x - 16, y - 38, 16)
    .fill(0xe8c48a)
    .circle(x + 14, y - 40, 14)
    .fill(0x5f8a86);
  g.moveTo(x - 24, y - 66)
    .lineTo(x + 10, y - 26)
    .moveTo(x - 8, y - 70)
    .lineTo(x + 20, y - 28)
    .stroke({ width: 3, color: 0xc9c1b6 });
}

export function cake(g: Graphics, x: number, top: number): void {
  g.ellipse(x, top - 2, 40, 9).fill(0xf8f4ea);
  g.rect(x - 30, top - 40, 60, 36)
    .fill(0xf0d6a0)
    .rect(x - 30, top - 24, 60, 6)
    .fill(0xfff3df);
  g.ellipse(x, top - 40, 30, 8).fill(0xfff3df);
  for (const dx of [-14, 0, 14]) g.circle(x + dx, top - 46, 5).fill(0xc9a0dc);
}

export function cup(g: Graphics, x: number, top: number): void {
  g.ellipse(x, top - 1, 20, 5).fill(0xf8f4ea);
  g.roundRect(x - 13, top - 24, 26, 22, 7).fill(0xf8f4ea);
  g.ellipse(x, top - 23, 12, 3.5).fill(0xb07a4a);
  g.moveTo(x + 12, top - 20)
    .bezierCurveTo(x + 23, top - 23, x + 23, top - 7, x + 11, top - 8)
    .stroke({ width: 3, color: 0xf8f4ea });
}

/** A slice of cake on its plate, on the flat of a hand at (x, y). */
export function cakeSlice(g: Graphics, x: number, y: number): void {
  g.ellipse(x + 6, y - 3, 34, 7).fill(0xf8f4ea);
  g.ellipse(x + 6, y - 5, 26, 4.5).fill(0xe4dccb);
  g.poly([x - 13, y - 28, x + 24, y - 28, x + 24, y - 7, x - 13, y - 7]).fill(0xf0d6a0);
  g.rect(x - 13, y - 19, 37, 4).fill(0xfff3df);
  // Icing, run a little way down the side.
  g.roundRect(x - 14, y - 32, 39, 7, 3).fill(0xd9c4ea);
  for (const [dx, h] of [
    [-9, 6],
    [1, 9],
    [11, 5],
    [19, 8],
  ] as const)
    g.roundRect(x + dx - 3, y - 29, 6, h, 3).fill(0xd9c4ea);
  g.circle(x + 5, y - 35, 5)
    .fill(0x8a6bab)
    .circle(x + 3.5, y - 36.6, 1.4)
    .fill(0xe8def2);
}

export function teapot(g: Graphics, x: number, top: number): void {
  g.ellipse(x, top - 30, 38, 30).fill(0x6f9a96);
  g.poly([x + 30, top - 34, x + 64, top - 58, x + 66, top - 52, x + 36, top - 20]).fill(0x6f9a96);
  g.moveTo(x - 38, top - 14)
    .arc(x - 38, top - 30, 16, Math.PI * 0.5, Math.PI * 1.5)
    .stroke({ width: 6, color: 0x5d8580 });
  g.ellipse(x, top - 58, 18, 6)
    .fill(0x5d8580)
    .circle(x, top - 66, 6)
    .fill(0x5d8580);
}

export function cakeStand(g: Graphics, x: number, top: number): void {
  g.rect(x - 2, top - 70, 4, 70).fill(0xc9c1b6);
  g.ellipse(x, top - 30, 34, 7)
    .fill(0xf8f4ea)
    .ellipse(x, top - 68, 24, 6)
    .fill(0xf8f4ea);
  for (const dx of [-18, 0, 18]) g.roundRect(x + dx - 8, top - 42, 16, 10, 3).fill(0xe8c48a);
  for (const dx of [-8, 8]) g.roundRect(x + dx - 7, top - 79, 14, 9, 3).fill(0xe8c48a);
}

export function bowl(g: Graphics, x: number, y: number): void {
  g.ellipse(x, y, 34, 9)
    .fill(0x5f8a86)
    .ellipse(x, y - 4, 26, 6)
    .fill(0xb07a4a);
}

export function pawPrint(g: Graphics, x: number, y: number, s: number, color: number): void {
  g.ellipse(x, y, 9 * s * 1.4, 7 * s).fill(color);
  for (const [dx, dy] of [
    [-9, -9],
    [-3, -13],
    [4, -13],
    [10, -9],
  ] as const)
    g.ellipse(x + dx * s * 1.3, y + dy * s, 3.2 * s * 1.3, 3 * s).fill(color);
}
