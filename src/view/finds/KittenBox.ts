import { Container, Graphics, type Point } from 'pixi.js';
import { clamp } from '@/core/math';
import { Spring } from '@/core/Spring';
import { BOX, drawBoxBack, drawBoxFront, drawKitten, KITTENS } from './findArt';

const DOWN = 34; // (ear tips showing over the rim)
const HID = 52;
const UP = 2;

/**
 * A cardboard box with three kittens in it. Ear tips show over the rim from the start; let
 * Miwa come and look, and up they pop to look right back.
 */
export class KittenBox {
  readonly root = new Container();
  private readonly kittens: { g: Graphics; rise: Spring; x: number; wait: number }[] = [];
  private time = 0;
  private out = 0;

  constructor() {
    const inside = new Container();
    const rim = -BOX.h - 1;
    KITTENS.forEach((_, i) => {
      const g = new Graphics();
      const x = (i - 1) * 31;
      g.position.set(x, rim + DOWN);
      inside.addChild(g);
      this.kittens.push({ g, rise: new Spring(DOWN, 170, 13), x, wait: [0.12, 0, 0.3][i]! });
    });
    this.root.addChild(drawBoxBack(new Graphics()), inside, drawBoxFront(new Graphics()));
  }

  /** `toMiwa`: metres from the box to her. */
  update(toMiwa: number, up: boolean, hid: boolean, dt: number): void {
    this.time += dt;
    this.out = up ? this.out + dt : 0;
    const t = this.time;
    this.kittens.forEach((k, i) => {
      // (Now and then an ear twitches up a little higher: something's in there.)
      const peek = 7 * Math.max(0, Math.sin(t * 1.3 + i * 2.1)) ** 4;
      const target = hid ? HID : up && this.out > k.wait ? UP - bob(t, i) : DOWN - peek;
      const y = k.rise.update(target, dt);
      k.g.visible = y < HID - 6; // (right down in the box: nothing pokes out underneath)
      k.g.y = -BOX.h - 1 + y;
      const look = clamp(toMiwa * 1.6, -1, 1) * (up ? 1 : 0.4);
      const blink = (t * 0.6 + i * 0.37) % 1.4 < 0.05;
      k.g.rotation = up ? 0.07 * Math.sin(t * 2.6 + i * 1.9) : 0;
      drawKitten(k.g.clear(), KITTENS[i]!, look, blink);
    });
  }

  /** The nose of whichever's nearest her, for her to sniff (global). */
  noseGlobal(side: number, out: Point): Point {
    const k = this.kittens[side < 0 ? 0 : 2]!;
    return k.g.toGlobal({ x: side * 6, y: -17 }, out);
  }
}

const bob = (t: number, i: number) => 3 * Math.max(0, Math.sin(t * 3.1 + i * 2.4));
