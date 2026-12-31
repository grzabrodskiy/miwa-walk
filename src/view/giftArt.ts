import type { FriendId } from '@/sim/Friend';
import type { HelloGift } from '@/sim/types';
import type { Special } from '@/sim/WalkSim';
import { PALETTE } from './palette';
import { drawKitten, MAME } from './finds/findArt';
import { drawTreat } from './treatArt';
import { Container, Graphics } from 'pixi.js';

/** What there is to be had, as a picture: the same ones wherever it comes up. */
export type GiftIcon = HelloGift | 'guard' | 'calm' | 'sun' | 'kitten';

/** What's about the missing kitten: her face is on it. */
const KITTENISH: ReadonlySet<Special['kind']> = new Set<Special['kind']>([
  ...(['poster', 'prints', 'witness', 'hiding'] as const),
]);

export const FRIEND_ICONS: Readonly<Record<FriendId, GiftIcon>> = {
  kuro: 'guard',
  goma: 'tip',
  mochi: 'calm',
  kinako: 'sun',
};

/** What stopping for this gets you, if it isn't said in words. */
export function giftIcon(it: Special | undefined): GiftIcon | null {
  if (!it) return null;
  if (it.gift) return it.gift;
  if (it.friend) return FRIEND_ICONS[it.friend];
  if (KITTENISH.has(it.kind)) return 'kitten';
  return it.kind === 'dog' || it.kind === 'cat' ? 'cheer' : null;
}

const INK = 0x3a3230;
const HEART = 0xf0a08c;

/** Centred on (0, 0), about 24 px across. */
export function drawGift(icon: GiftIcon): Container {
  const c = new Container();
  const g = c.addChild(new Graphics());
  switch (icon) {
    case 'treat':
      c.addChild(drawTreat(new Graphics())).scale.set(1.45);
      break;
    case 'kitten':
      c.addChild(kittenFace(new Graphics()));
      break;
    case 'cheer':
      heart(g, 0, 0, 10, HEART);
      break;
    case 'rest': // (a cup of something hot)
      g.roundRect(-9, -3, 15, 12, 4)
        .fill(PALETTE.ui.strength)
        .arc(6.5, 2.5, 4, -Math.PI / 2, Math.PI / 2)
        .stroke({ width: 2.4, color: PALETTE.ui.strength });
      for (const x of [-5, 0])
        g.moveTo(x, -6)
          .bezierCurveTo(x - 3, -8, x + 3, -10, x, -12.5)
          .stroke({ width: 1.8, color: INK, alpha: 0.6, cap: 'round' });
      break;
    case 'tip': // (a pin on a map)
      g.moveTo(0, 12)
        .bezierCurveTo(-4, 5, -9, 2, -9, -3.5)
        .arc(0, -3.5, 9, Math.PI, 0)
        .bezierCurveTo(9, 2, 4, 5, 0, 12)
        .fill(0x4f93b8)
        .circle(0, -3.5, 3.6)
        .fill(0xffffff);
      break;
    case 'guard': // (a shield)
      g.moveTo(0, -11)
        .lineTo(9.5, -8)
        .bezierCurveTo(10, 2, 6, 8, 0, 11.5)
        .bezierCurveTo(-6, 8, -10, 2, -9.5, -8)
        .closePath()
        .fill(0x5a6b8c)
        .moveTo(-4, 0)
        .lineTo(-0.8, 3.4)
        .lineTo(4.6, -3.6)
        .stroke({ width: 2.6, color: 0xffffff, cap: 'round', join: 'round' });
      break;
    case 'calm': // (a leaf)
      g.moveTo(-9, 9)
        .bezierCurveTo(-11, -5, 0, -11, 11, -10)
        .bezierCurveTo(11, 2, 4, 11, -9, 9)
        .fill(0x7fb58f)
        .moveTo(-10, 10)
        .quadraticCurveTo(-1, 2, 6, -5)
        .stroke({ width: 1.8, color: 0xffffff, alpha: 0.85, cap: 'round' });
      break;
    case 'sun':
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        g.moveTo(Math.cos(a) * 8.6, Math.sin(a) * 8.6).lineTo(Math.cos(a) * 12, Math.sin(a) * 12);
      }
      g.stroke({ width: 2.4, color: 0xeda63a, cap: 'round' }).circle(0, 0, 6.2).fill(0xf2b544);
      break;
  }
  return c;
}

/** Mame's, on a bit of blue so she shows; centred on (0, 0), to fit 30 px. */
export function kittenFace(g: Graphics): Graphics {
  g.roundRect(-16, -15, 32, 30, 7).fill(0x9cc4d6);
  g.save().transform(0.78, 0, 0, 0.78, 0, 17.5);
  drawKitten(g, MAME, 0, false);
  return g.restore();
}

export function heart(g: Graphics, x: number, y: number, r: number, color: number): void {
  g.moveTo(x, y + r)
    .bezierCurveTo(x - r * 1.9, y - r * 0.2, x - r, y - r * 1.4, x, y - r * 0.4)
    .bezierCurveTo(x + r, y - r * 1.4, x + r * 1.9, y - r * 0.2, x, y + r)
    .fill(color);
}
