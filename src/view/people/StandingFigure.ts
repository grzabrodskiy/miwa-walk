import type { Graphics } from 'pixi.js';
import { clamp, clamp01 } from '@/core/math';
import {
  COLLAR_Y,
  HEAD_R,
  HEAD_Y,
  HEM_Y,
  OwnerFacing,
  orientedEllipse,
  SHOULDER_X,
  SHOULDER_Y,
} from '../OwnerFacing';
import { shade } from '../palette';
import type { Look } from './cast';

const EYE = 0x2a1d18;
const SMILE = 0xa65f52;
const BLUSH = 0xec9c8a;
/** Torso depth relative to its width (as the owner's). */
const DEPTH = 0.6;

/** Someone standing on the street, seen from the front: the owner's figure, dressed as `look`. */
export class StandingFigure extends OwnerFacing {
  constructor(private readonly look: Look) {
    super();
    this.showBasket = false;
    this.shoulderX = SHOULDER_X * look.build;
    this.handRestX = 37 * look.build + 3;
  }

  protected override paintLeg(
    g: Graphics,
    hx: number,
    hy: number,
    kx: number,
    ky: number,
    fx: number,
    fy: number,
    isFar: boolean,
    _front: boolean,
    toe: number,
  ): void {
    const { look } = this;
    const skirt = look.hem > HEM_Y;
    const col = isFar ? shade(look.legs, 0.14) : look.legs;
    const w = skirt ? 0.72 : 1; // (stockinged legs under a skirt, else trousers)
    this.limb(g, hx, hy, kx, ky, 13 * w, 11 * w, col);
    this.limb(g, kx, ky, fx, fy, 11 * w, 9.5 * w, col);
    if (!skirt) g.roundRect(fx - 10.5, fy - 7, 21, 9, 3).fill(shade(look.legs, 0.18));
    const shoe = isFar ? shade(look.shoe, 0.2) : look.shoe;
    g.roundRect(fx - 8, fy - 1, 16, 9, 4).fill(shoe);
    g.ellipse(fx + toe * 9, fy + 7.5, 11 + 5 * Math.abs(toe), 6.4).fill(shoe);
    g.rect(fx + toe * 9 - 9, fy + 12, 18, 2).fill(shade(look.shoe, 0.4));
  }

  protected override drawTorso(g: Graphics, _front: boolean, y0: number, turn: number): void {
    const { look } = this;
    const k = Math.hypot(this.c, DEPTH * this.s) * look.build;
    const X = (x: number) => x * k;
    const Y = (y: number) => y + y0;
    const S = SHOULDER_X;
    const hem = look.hem;
    const hw = hem > HEM_Y ? 41 : 30; // (a skirt flares)
    const shadeCol = shade(look.top, 0.2);
    const side = (sx: number) => {
      g.bezierCurveTo(X(sx * 31), Y(-292), X(sx * 26), Y(-275), X(sx * 26), Y(-256));
      g.bezierCurveTo(X(sx * 27), Y(-232), X(sx * 30), Y(-212), X(sx * hw), Y(hem));
    };
    g.moveTo(X(-10), Y(COLLAR_Y)).bezierCurveTo(
      X(-22),
      Y(COLLAR_Y + 2),
      X(-S),
      Y(SHOULDER_Y - 8),
      X(-S),
      Y(SHOULDER_Y + 6),
    );
    side(-1);
    g.bezierCurveTo(X(-14), Y(hem + 5), X(14), Y(hem + 5), X(hw), Y(hem))
      .bezierCurveTo(X(30), Y(-212), X(27), Y(-232), X(26), Y(-256))
      .bezierCurveTo(X(26), Y(-275), X(31), Y(-292), X(S), Y(SHOULDER_Y + 6))
      .bezierCurveTo(X(S), Y(SHOULDER_Y - 8), X(22), Y(COLLAR_Y + 2), X(10), Y(COLLAR_Y))
      .closePath()
      .fill(look.top);
    // Shade down the side away from the light.
    const sx = turn >= 0 ? -1 : 1;
    g.moveTo(X(sx * S), Y(SHOULDER_Y + 6));
    side(sx);
    g.lineTo(X(sx * (hw - 13)), Y(hem + 3))
      .lineTo(X(sx * 17), Y(-256))
      .lineTo(X(sx * (S - 9)), Y(SHOULDER_Y))
      .closePath()
      .fill({ color: shadeCol, alpha: 0.75 });
    const D = 22;
    const cx = this.px(0, D) * look.build;
    if (look.apron !== undefined) {
      // A bib apron: straps, bib, a tie at the waist and a pocket.
      const a = look.apron;
      const as = shade(a, 0.16);
      const bw = 17 * this.c + 2;
      const aw = 27 * Math.hypot(this.c, DEPTH * this.s) * look.build;
      g.moveTo(cx - bw, Y(-296))
        .lineTo(cx - 9 * this.c, Y(COLLAR_Y + 2))
        .moveTo(cx + bw, Y(-296))
        .lineTo(cx + 9 * this.c, Y(COLLAR_Y + 2))
        .stroke({ width: 4, color: as });
      g.poly([cx - bw, Y(-300), cx + bw, Y(-300), cx + aw * 0.86, Y(-252), cx - aw * 0.86, Y(-252)])
        .poly([
          cx - aw * 0.88,
          Y(-253),
          cx + aw * 0.88,
          Y(-253),
          cx + aw,
          Y(-124),
          cx - aw,
          Y(-124),
        ])
        .fill(a);
      g.rect(cx - aw * 0.9, Y(-256), aw * 1.8, 6).fill(as);
      g.roundRect(cx - aw * 0.5, Y(-222), aw, 27, 4).stroke({ width: 2, color: as });
    } else {
      g.moveTo(cx, Y(COLLAR_Y + 6))
        .lineTo(cx, Y(hem + 2))
        .stroke({ width: 1.8, color: shadeCol });
      for (const y of [-304, -274, -244, -214])
        g.circle(cx + 5 * this.c, Y(y), 2.2).fill(shade(look.top, 0.38));
    }
  }

  protected override paintArm(
    g: Graphics,
    sx: number,
    sy: number,
    ex: number,
    ey: number,
    hx: number,
    hy: number,
    isFar: boolean,
  ): void {
    const { look } = this;
    const cloth = isFar ? shade(look.top, 0.16) : look.top;
    const rim = shade(look.top, 0.26);
    const skin = isFar ? shade(look.skin, 0.1) : look.skin;
    const b = look.build;
    this.limb(g, sx, sy, ex, ey, 12.5 * b, 11 * b, rim);
    if (look.shortSleeves) {
      this.limb(g, ex, ey, hx, hy, 8, 6.5, skin);
      this.limb(g, sx, sy, ex, ey, 11 * b, 9.5 * b, cloth);
    } else {
      this.limb(g, ex, ey, hx, hy, 11 * b, 9 * b, rim);
      this.limb(g, sx, sy, ex, ey, 11 * b, 9.5 * b, cloth);
      this.limb(g, ex, ey, hx, hy, 9.5 * b, 7.5 * b, cloth);
    }
    const fl = Math.hypot(hx - ex, hy - ey) || 1;
    const ux = (hx - ex) / fl;
    const uy = (hy - ey) / fl;
    if (!this.handOpen) {
      orientedEllipse(g, hx + ux * 8, hy + uy * 8, ux, uy, 7, 9.5, skin);
      return;
    }
    // An open palm: four fingers and a thumb on the head's side.
    let nx = -uy;
    let ny = ux;
    if (nx * Math.sign(sx || 1) > 0) {
      nx = -nx;
      ny = -ny;
    }
    const at = (u: number, v: number): [number, number] => [
      hx + ux * u + nx * v,
      hy + uy * u + ny * v,
    ];
    orientedEllipse(g, ...at(7, 8), ux + nx * 0.9, uy + ny * 0.9, 3, 7, skin);
    for (const [v, len] of [
      [-5.6, 17],
      [-1.9, 20],
      [1.9, 20.5],
      [5.4, 18],
    ] as const) {
      const [x1, y1] = at(len, v * 1.25);
      const [x0, y0] = at(7, v);
      g.moveTo(x0, y0).lineTo(x1, y1).stroke({ width: 4.4, color: skin, cap: 'round' });
    }
    orientedEllipse(g, ...at(6, 0), ux, uy, 8, 8.5, skin);
  }

  protected override drawNeckAndScarf(g: Graphics, _front: boolean, y0: number): void {
    const { look } = this;
    if (look.hairStyle === 'long') {
      // Long hair falls behind the neck, onto the shoulders.
      const hx = this.px(0, -8);
      const y = HEAD_Y + y0;
      g.moveTo(hx - 28, y - 14)
        .bezierCurveTo(hx - 34, y + 14, hx - 33, y + 40, hx - 27, y + 66)
        .quadraticCurveTo(hx - 15, y + 71, hx - 8, y + 60)
        .lineTo(hx + 8, y + 60)
        .quadraticCurveTo(hx + 15, y + 71, hx + 27, y + 66)
        .bezierCurveTo(hx + 33, y + 40, hx + 34, y + 14, hx + 28, y - 14)
        .fill(shade(look.hair, 0.16));
    }
    const nk = 9.5 * Math.hypot(this.c, 0.9 * this.s) * Math.min(look.build, 1.08);
    const nx = this.px(0, 2);
    g.roundRect(nx - nk, HEAD_Y + 8 + y0, nk * 2, COLLAR_Y - HEAD_Y + 2, 6).fill(
      shade(look.skin, 0.1),
    );
    // A collar round it.
    const cw = 15 * Math.hypot(this.c, 0.9 * this.s) * look.build;
    g.moveTo(nx - cw, COLLAR_Y - 1 + y0)
      .quadraticCurveTo(nx, COLLAR_Y + 13 + y0, nx + cw, COLLAR_Y - 1 + y0)
      .stroke({ width: 6, color: shade(look.top, -0.25), cap: 'round' });
  }

  protected override drawFace(g: Graphics, y: number, blink: boolean, turn: number): void {
    // Children's heads are bigger on their bodies: scaled up about the chin.
    const k = this.look.head ?? 1;
    const chin = y + 31;
    g.save().transform(k, 0, 0, k, 0, chin - chin * k);
    this.head(g, y, blink, turn);
    g.restore();
  }

  private head(g: Graphics, y: number, blink: boolean, turn: number): void {
    const { look, c, s } = this;
    const hair = look.hair;
    const hairShade = shade(hair, -0.14);
    const back = -s * 9;
    // Hair behind the head.
    if (look.hairStyle === 'bun') g.circle(back * 1.4, y - 52, 15).fill(shade(hair, 0.1));
    if (look.hairStyle === 'pigtails')
      for (const e of [-1, 1]) {
        const x = this.px(e * 29, -4);
        g.moveTo(x, y - 14)
          .bezierCurveTo(x + e * 20, y - 14, x + e * 22, y + 16, x + e * 11, y + 30)
          .bezierCurveTo(x + e * 2, y + 20, x + e * 2, y + 2, x, y - 14)
          .fill(shade(hair, 0.1));
        g.circle(x + e * 3, y - 12, 4.5).fill(0x6fa3a0); // a hair tie
      }
    if (look.hairStyle !== 'balding')
      g.moveTo(back - 28, y - 4)
        .bezierCurveTo(back - 34, y - 58, back + 34, y - 58, back + 28, y - 4)
        .bezierCurveTo(back + 27, y + 12, back + 16, y + 17, back, y + 17)
        .bezierCurveTo(back - 16, y + 17, back - 27, y + 12, back - 28, y - 4)
        .closePath()
        .fill(hair);
    // Behind the temples too, so nothing shows between fringe and cheek as they turn.
    if (look.hairStyle !== 'balding') g.ellipse(this.px(0, 5), y - 14, 25.5, 20).fill(hair);
    // Ears, then the face (its near cheek narrows as they look round).
    for (const e of [-1, 1] as const)
      if (this.pz(e * HEAD_R, 0) > -8)
        g.ellipse(this.px(e * (HEAD_R - 0.5), 0), y + 1, 4.6, 7).fill(shade(look.skin, 0.1));
    const fx = this.px(0, 6);
    const fw = 24 * (0.78 + 0.22 * c);
    const narrow = 1 - 0.18 * Math.abs(s);
    const L = s > 0 ? fw : fw * narrow;
    const R = s > 0 ? fw * narrow : fw;
    g.moveTo(fx - L, y - 8)
      .bezierCurveTo(fx - L - 1, y - 40, fx + R + 1, y - 40, fx + R, y - 8)
      .bezierCurveTo(fx + R, y + 14, fx + R * 0.5, y + 30, fx + s * 4, y + 31)
      .bezierCurveTo(fx - L * 0.5, y + 30, fx - L, y + 14, fx - L, y - 8)
      .fill(look.skin);
    // Hair over the brow.
    const top = this.px(0, 5);
    if (look.hairStyle === 'balding') {
      for (const e of [-1, 1])
        if (this.pz(e * HEAD_R, 0) > -12) g.ellipse(this.px(e * 24, -2), y - 6, 6.5, 12).fill(hair);
    } else {
      const part = look.hairStyle === 'short' ? 9 : -4;
      g.moveTo(top - 26, y - 8)
        .bezierCurveTo(top - 32, y - 57, top + 32, y - 57, top + 26, y - 8)
        .bezierCurveTo(top + 24, y - 20, top + 18, y - 25, this.px(part, 20), y - 27)
        .bezierCurveTo(top - 8, y - 23, top - 22, y - 21, top - 26, y - 8)
        .fill(hair);
      g.moveTo(top - 16, y - 33)
        .quadraticCurveTo(top - 2, y - 41, top + 13, y - 35)
        .stroke({ width: 2.4, color: hairShade, alpha: 0.7, cap: 'round' });
    }
    // Eyes and brows.
    for (const ex of [-9.5, 9.5]) {
      const z = this.pz(ex, 21);
      if (z < 7) continue;
      const k = clamp01(z / 21);
      const x = this.px(ex, 21);
      g.moveTo(x - 5.5 * k, y - 13)
        .quadraticCurveTo(x, y - 15.5, x + 5.5 * k, y - 13)
        .stroke({ width: 2, color: shade(hair, 0.1), cap: 'round' });
      if (blink)
        g.moveTo(x - 4.5 * k, y - 4)
          .quadraticCurveTo(x, y - 1.5, x + 4.5 * k, y - 4)
          .stroke({ width: 2, color: EYE, cap: 'round' });
      else {
        g.ellipse(x, y - 4, 3.3 * (0.5 + 0.5 * k), 4.1).fill(EYE);
        g.circle(x + 1.1 * k, y - 5.6, 1.2).fill(0xffffff);
      }
      if (look.glasses) g.circle(x, y - 4, 8.4 * k).stroke({ width: 1.8, color: 0x3b4048 });
    }
    if (look.glasses)
      g.moveTo(this.px(-1.8, 24), y - 5)
        .lineTo(this.px(1.8, 24), y - 5)
        .stroke({ width: 1.8, color: 0x3b4048 });
    // Nose, cheeks, and a smile (or a moustache over it).
    const nx = this.px(0, 26);
    const nd = turn >= 0 ? 1 : -1;
    g.moveTo(nx - nd, y + 1)
      .quadraticCurveTo(nx + nd * 3.4, y + 6.5, nx - nd * 1.5, y + 8)
      .stroke({ width: 1.8, color: shade(look.skin, 0.22), cap: 'round' });
    for (const bx of [-14, 14])
      if (this.pz(bx, 18) > 3)
        g.ellipse(clamp(this.px(bx, 18), fx - L + 7.5, fx + R - 7.5), y + 8, 5.5, 3.3).fill({
          color: BLUSH,
          alpha: 0.4,
        });
    const mx = this.px(0, 23);
    const mw = 7.5 * (0.55 + 0.45 * c);
    g.moveTo(mx - mw, y + 15)
      .quadraticCurveTo(mx, y + 21.5, mx + mw, y + 15)
      .stroke({ width: 2.2, color: SMILE, cap: 'round' });
    if (look.moustache)
      g.moveTo(nx, y + 10)
        .bezierCurveTo(nx + 7, y + 9, nx + 12, y + 14, nx + 14, y + 17)
        .bezierCurveTo(nx + 7, y + 17, nx + 3, y + 16, nx, y + 14)
        .bezierCurveTo(nx - 3, y + 16, nx - 7, y + 17, nx - 14, y + 17)
        .bezierCurveTo(nx - 12, y + 14, nx - 7, y + 9, nx, y + 10)
        .fill(hair);
    this.drawHat(g, y);
  }

  private drawHat(g: Graphics, y: number): void {
    const { look } = this;
    if (!look.hat) return;
    const col = look.hatColor ?? 0x6a6f63;
    const dark = shade(col, 0.18);
    const x = this.px(0, 3);
    const peak = this.px(0, 24); // where the brow is, as they look round
    switch (look.hat) {
      case 'baker':
        g.moveTo(x - 25, y - 26)
          .bezierCurveTo(x - 46, y - 48, x - 30, y - 74, x - 12, y - 66)
          .bezierCurveTo(x - 4, y - 80, x + 16, y - 78, x + 17, y - 66)
          .bezierCurveTo(x + 38, y - 70, x + 44, y - 44, x + 25, y - 26)
          .fill(col);
        g.roundRect(x - 26, y - 38, 52, 15, 4).fill(shade(col, 0.07));
        for (const f of [-11, 3, 15])
          g.moveTo(x + f, y - 42)
            .lineTo(x + f * 1.15, y - 58)
            .stroke({ width: 1.8, color: dark, alpha: 0.6, cap: 'round' });
        break;
      case 'flatcap':
      case 'kidcap':
        g.moveTo(x - 28, y - 20)
          .bezierCurveTo(x - 35, y - 64, x + 35, y - 64, x + 28, y - 20)
          .quadraticCurveTo(x, y - 28, x - 28, y - 20)
          .fill(col);
        g.ellipse(peak, y - 22, look.hat === 'kidcap' ? 21 : 25, 5.5).fill(dark);
        break;
      case 'beanie':
        g.moveTo(x - 28, y - 18)
          .bezierCurveTo(x - 34, y - 68, x + 34, y - 68, x + 28, y - 18)
          .closePath()
          .fill(col);
        g.roundRect(x - 29, y - 27, 58, 12, 5).fill(dark);
        break;
      case 'headband':
        g.moveTo(x - 27, y - 17)
          .quadraticCurveTo(peak, y - 27, x + 27, y - 17)
          .stroke({ width: 8, color: col, cap: 'round' });
        break;
    }
  }
}
