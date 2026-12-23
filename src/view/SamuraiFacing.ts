import type { Graphics } from 'pixi.js';
import { clamp, clamp01, lerp, smoothstep } from '@/core/math';
import { COLLAR_Y, HEAD_Y, HEM_Y, OwnerFacing, SHOULDER_Y, orientedEllipse } from './OwnerFacing';
import { PALETTE } from './palette';
import { drawHand } from './rig/hands';

const S = PALETTE.samurai;
/** His landmarks (px above the ground) where they differ from hers. */
const OBI_TOP = -273;
const OBI_BOTTOM = -249;
const NECK_W = 17; // where the trapezius leaves the neck
const SHOULDER_W = 56; // a broad back: deltoids beyond the shoulder joints
const LAT_W = 49;
const WAIST_W = 33;
const HAKAMA_W = 48;
const HEAD_W = 27;
/**
 * Turning, the far eye (and its lens) goes behind the bridge of his nose once it's
 * this shallow (depth): about 40° round, before the lens would stand off his face.
 */
const FAR_EYE_HIDES = 10;
/** Torso depth relative to width: his profile's (see OwnerFacing's TORSO_DEPTH). */
const TORSO_DEPTH = 0.6;

/**
 * The samurai as a turntable figure (front, back and the angles between): the same
 * pose and projection as hers (OwnerFacing), dressed as he is in profile.
 */
export class SamuraiFacing extends OwnerFacing {
  protected override shoulderX = 46;
  protected override handRestX = 54;

  // Hakama hide the legs: the step has to read through the cloth, so he steps higher
  // and shifts his weight more than she does.
  protected override stepLift = 26;
  protected override swayPx = 3.5;

  protected override paintLeg(
    g: Graphics,
    hx: number,
    hy: number,
    kx: number,
    ky: number,
    fx: number,
    fy: number,
    isFar: boolean,
    front: boolean,
    toe: number,
    step: number,
  ): void {
    if (this.seat?.kneel) {
      // Seiza: the feet are tucked under him and the near thigh is the lap (drawLap); of
      // the far leg only the knee shows, beside the near one, in shadow.
      if (isFar) {
        this.limb(g, hx, hy, kx, ky, 20, 18, S.hakamaShade);
        g.circle(kx, ky, 18).fill(S.hakamaShade);
      }
      return;
    }
    // Wide hakama legs, flaring toward the ankle, a pleat down each. The swinging leg's
    // knee pushes the cloth out and its hem kicks forward (toward us, so lower and
    // wider from the front); the leg pushing off behind trails, its hem drawn in.
    const col = isFar ? S.hakamaShade : S.hakama;
    const fwd = (front ? 1 : -1) * step * this.c; // + = toward the viewer
    const swing = Math.max(0, step);
    const knee = 19 + 4 * swing;
    const hemW = 22 * (1 + 0.14 * fwd);
    const hemY = fy - 4 + 5 * Math.max(0, fwd);
    this.limb(g, hx, hy, kx, ky, 21, knee, col);
    this.limb(g, kx, ky, fx, hemY, knee, hemW, col);
    // The pleat bends over the knee as it comes forward.
    g.moveTo(hx, hy + 4)
      .lineTo(kx + 3 * swing, ky)
      .lineTo(fx, hemY - 4)
      .stroke({ width: 1.6, color: S.pleat });
    g.roundRect(fx - hemW, hemY - 8, hemW * 2, 8, 4).fill(isFar ? S.pleat : S.hakamaShade); // hem
    // Tabi on a straw sandal; the toe points toward his front. The lifted foot shows
    // the sole's edge (the sandal tips, heel up) under the hem.
    const sx = fx - 9 + Math.min(0, toe) * 14;
    const sw = 18 + Math.abs(toe) * 14;
    const tip = 3 * swing;
    g.roundRect(sx - 1, fy + 8 - tip, sw + 2, 5 + tip, 2.5).fill(S.straw);
    g.roundRect(sx, fy - 4, sw, 14, 6).fill(isFar ? S.tabiShade : S.tabi);
    if (front && this.c > 0.3) {
      const tx = fx + toe * 9;
      g.moveTo(fx - 7, fy - 1)
        .lineTo(tx, fy + 6)
        .lineTo(fx + 7, fy - 1)
        .stroke({ width: 2.4, color: S.thong, cap: 'round', join: 'round' });
    }
  }

  protected override paintShoulder(
    g: Graphics,
    sx: number,
    sy: number,
    ex: number,
    ey: number,
  ): void {
    // The puffed sleeve's top, over the deltoid.
    const ox = sx + (ex - sx) * 0.4;
    const oy = sy + (ey - sy) * 0.4;
    this.limb(g, sx, sy - 2, ox, oy, 23.5, 21.5, S.kimonoRim);
    this.limb(g, sx, sy - 2, ox, oy, 22, 20, S.kimono);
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
    // Big bare arms (forearm, then biceps), under a puffed sleeve tied back over the
    // shoulder: it carries the deltoid's bulk and opens above the elbow.
    const skin = isFar ? S.skinFar : S.skin;
    const cloth = isFar ? S.kimonoShade : S.kimono;
    this.limb(g, ex, ey, hx, hy, 12, 9, skin);
    this.limb(g, sx, sy, ex, ey, 14.5, 12.5, skin);
    const dx = ex - sx;
    const dy = ey - sy;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    const ox = sx + dx * 0.72;
    const oy = sy + dy * 0.72;
    this.limb(g, sx, sy - 2, ox, oy, 23.5, 20.5, S.kimonoRim);
    this.limb(g, sx, sy - 2, ox, oy, 22, 19, cloth);
    // The opening, seen a little from below, and the cord round the sleeve.
    const ang = Math.atan2(dy, dx);
    g.save().transform(Math.cos(ang), Math.sin(ang), -Math.sin(ang), Math.cos(ang), ox, oy);
    g.ellipse(0, 0, 4.5, 19).fill(S.kimonoRim).ellipse(-0.5, 0, 3, 16.5).fill(0x10152a);
    g.restore();
    const cx = sx + dx * 0.48;
    const cy = sy + dy * 0.48;
    g.moveTo(cx + nx * 21, cy + ny * 21)
      .lineTo(cx - nx * 21, cy - ny * 21)
      .stroke({ width: 3.2, color: S.band, cap: 'round' });
    g.moveTo(sx + dx * 0.15 + nx * 15, sy + dy * 0.15 + ny * 15)
      .quadraticCurveTo(
        sx + dx * 0.3 + nx * 11,
        sy + dy * 0.3 + ny * 11,
        cx + nx * 15,
        cy + ny * 15,
      )
      .stroke({ width: 1.5, color: S.kimonoRim, alpha: 0.5, cap: 'round' }); // a fold
    const crease = isFar ? S.skinFarCrease : S.skinShade;
    if (this.restDir) {
      this.flatHand(g, hx, hy, this.restDir.x, this.restDir.y, sx, skin, crease);
      return;
    }
    const fl = Math.hypot(hx - ex, hy - ey) || 1;
    const ux = (hx - ex) / fl;
    const uy = (hy - ey) / fl;
    drawHand(g, this.handOpen ? 'open' : this.handGrips ? 'grip' : 'relaxed', {
      x: hx,
      y: hy,
      ux,
      uy,
      thumb: -uy * (Math.sign(sx) || 1) > 0 ? -1 : 1,
      skin,
      line: S.handLine,
      scale: 1.2,
    });
  }

  /**
   * A hand lying flat (on the thigh): the back of it, a broad palm narrowing into the
   * fingers (pointing along (ax, ay)), the knuckles across, and the thumb along the
   * inner edge.
   */
  private flatHand(
    g: Graphics,
    hx: number,
    hy: number,
    ax: number,
    ay: number,
    sx: number,
    skin: number,
    crease: number,
  ): void {
    let nx = -ay;
    let ny = ax;
    if (nx * Math.sign(sx || 1) > 0) {
      nx = -nx;
      ny = -ny;
    }
    const at = (u: number, v: number): [number, number] => [
      hx + ax * u + nx * v,
      hy + ay * u + ny * v,
    ];
    orientedEllipse(g, ...at(7, 8.5), ax + nx * 0.5, ay + ny * 0.5, 3.8, 8, crease); // thumb
    orientedEllipse(g, ...at(6.5, 8), ax + nx * 0.5, ay + ny * 0.5, 3, 7, skin);
    g.poly([
      ...at(-1, -8),
      ...at(-1, 8),
      ...at(14, 9.5),
      ...at(26, 7),
      ...at(29, 0),
      ...at(26, -7),
      ...at(14, -9),
    ]).fill(skin);
    // Knuckles, and the fingers' seams running on from them.
    for (const v of [-5.5, -1.8, 1.8, 5.5]) g.circle(...at(15, v), 1.3).fill(crease);
    for (const v of [-3.7, 0, 3.7])
      g.moveTo(...at(18, v))
        .lineTo(...at(27, v * 0.9))
        .stroke({ width: 1, color: crease, alpha: 0.8, cap: 'round' });
  }

  protected override thighHalf = 20;

  /**
   * Seated, the hakama over the lap. In seiza it's one clean wedge: from the hip down
   * over the thigh to a rounded knee on the mat, and straight down to the mat behind
   * (the skirt carries on above it), with the pleats running down it.
   */
  protected override drawLap(g: Graphics, side: -1 | 1, front: boolean, y0: number): void {
    const { hx, hy, kx, ky } = this.seatedThigh(side, front, y0);
    const r = 20;
    const fwd = Math.sign(kx - hx) || 1;
    const bx = hx - fwd * 8;
    const floor = ky + r;
    g.moveTo(bx, hy - 16)
      .lineTo(kx, ky - r)
      .arc(kx, ky, r, -Math.PI / 2, Math.PI / 2, fwd < 0)
      .lineTo(bx, floor)
      .closePath()
      .fill(S.hakama);
    // Shade under the thigh, where it folds onto the calf.
    g.moveTo(bx, floor - 10)
      .lineTo(kx - fwd * 6, floor - 4)
      .lineTo(kx - fwd * 4, floor)
      .lineTo(bx, floor)
      .closePath()
      .fill({ color: S.hakamaShade, alpha: 0.7 });
    for (const t of [0.35, 0.7]) {
      const x0 = bx + fwd * 6 * t;
      g.moveTo(x0, hy - 14 + 6 * t)
        .lineTo(kx - fwd * (r * 0.9 - 14 * t), ky - r * (0.6 - 0.9 * t))
        .stroke({ width: 1.6, color: S.pleat, cap: 'round' });
    }
  }

  override drawFist(g: Graphics, x: number, y: number, isFar = false): void {
    drawHand(g, 'grip', {
      x,
      y: y + 1,
      ux: 0,
      uy: 1,
      thumb: isFar ? -1 : 1,
      skin: isFar ? S.skinFar : S.skin,
      line: S.handLine,
      scale: 1.2,
    });
  }

  protected override drawProps(g: Graphics, front: boolean, y0: number, over: boolean): void {
    // The katana through his obi on his left hip: hilt forward and up, scabbard back.
    const L = front ? 1 : -1; // his left, in figure X
    const F = front ? 1 : -1; // his forward, in figure Z
    const pt = (X: number, Z: number, y: number) => ({ x: this.px(L * X, F * Z), y: y + y0, Z });
    const guard = pt(30, 18, -262);
    const hilt = pt(26, 72, -280);
    const tail = pt(35, -168, -205);
    const shown = (a: { Z: number }, b: { Z: number }) =>
      this.pz(L * 30, (F * (a.Z + b.Z)) / 2) > 0 === over;
    if (shown(guard, tail)) {
      g.moveTo(guard.x, guard.y)
        .lineTo(tail.x, tail.y)
        .stroke({ width: 9, color: S.saya, cap: 'round' });
    }
    if (shown(guard, hilt)) {
      g.moveTo(guard.x, guard.y)
        .lineTo(hilt.x, hilt.y)
        .stroke({ width: 8, color: S.tsuka, cap: 'round' });
      g.circle(hilt.x, hilt.y, 4.6).fill(S.tsuba);
      // The guard, seen edge-on in profile and face-on square to us.
      g.ellipse(guard.x, guard.y, 3 + 8 * this.c, 11).fill(S.tsuba);
    }
  }

  protected override drawTorso(g: Graphics, front: boolean, y0: number, turn: number): void {
    const k = Math.hypot(this.c, TORSO_DEPTH * this.s);
    const X = (x: number) => x * k;
    const Y = (y: number) => y + y0;
    // Hakama: from the waist, flaring over the hips.
    g.moveTo(X(-WAIST_W), Y(OBI_TOP + 10))
      .bezierCurveTo(X(-34), Y(-230), X(-40), Y(-200), X(-HAKAMA_W), Y(HEM_Y + 2))
      .bezierCurveTo(X(-15), Y(HEM_Y + 6), X(15), Y(HEM_Y + 6), X(HAKAMA_W), Y(HEM_Y + 2))
      .bezierCurveTo(X(40), Y(-200), X(34), Y(-230), X(WAIST_W), Y(OBI_TOP + 10))
      .closePath()
      .fill(S.hakama);
    // Kimono: the trapezius sloping off a thick neck to broad, round shoulders, lats,
    // and a V down to the waist.
    g.moveTo(X(-NECK_W), Y(COLLAR_Y))
      .bezierCurveTo(
        X(-30),
        Y(COLLAR_Y + 3),
        X(-44),
        Y(SHOULDER_Y - 12),
        X(-SHOULDER_W + 4),
        Y(SHOULDER_Y - 6),
      )
      .bezierCurveTo(
        X(-SHOULDER_W - 2),
        Y(SHOULDER_Y),
        X(-SHOULDER_W),
        Y(SHOULDER_Y + 14),
        X(-LAT_W - 3),
        Y(-298),
      )
      .bezierCurveTo(X(-LAT_W), Y(-290), X(-38), Y(-282), X(-WAIST_W), Y(OBI_TOP))
      .lineTo(X(WAIST_W), Y(OBI_TOP))
      .bezierCurveTo(X(38), Y(-282), X(LAT_W), Y(-290), X(LAT_W + 3), Y(-298))
      .bezierCurveTo(
        X(SHOULDER_W),
        Y(SHOULDER_Y + 14),
        X(SHOULDER_W + 2),
        Y(SHOULDER_Y),
        X(SHOULDER_W - 4),
        Y(SHOULDER_Y - 6),
      )
      .bezierCurveTo(X(44), Y(SHOULDER_Y - 12), X(30), Y(COLLAR_Y + 3), X(NECK_W), Y(COLLAR_Y))
      .closePath()
      .fill(S.kimono);
    // Shade on the side away from the light and, as he turns, the far flank.
    const shadeW = 14 + 22 * Math.abs(turn);
    const sx = turn >= 0 ? -1 : 1;
    g.moveTo(X(sx * SHOULDER_W), Y(SHOULDER_Y + 6))
      .lineTo(X(sx * (LAT_W + 3)), Y(-298))
      .lineTo(X(sx * WAIST_W), Y(OBI_TOP))
      .lineTo(X(sx * WAIST_W) - sx * shadeW * 0.5, Y(OBI_TOP))
      .lineTo(X(sx * (LAT_W + 2)) - sx * shadeW * 0.6, Y(-298))
      .lineTo(X(sx * SHOULDER_W) - sx * shadeW * 0.6, Y(SHOULDER_Y + 2))
      .closePath()
      .fill({ color: S.kimonoShade, alpha: 0.8 });
    g.moveTo(X(sx * WAIST_W), Y(OBI_TOP + 12))
      .lineTo(X(sx * HAKAMA_W), Y(HEM_Y + 2))
      .lineTo(X(sx * HAKAMA_W) - sx * shadeW, Y(HEM_Y + 4))
      .lineTo(X(sx * WAIST_W) - sx * shadeW * 0.5, Y(OBI_TOP + 12))
      .closePath()
      .fill({ color: S.hakamaShade, alpha: 0.7 });
    // Pleats ride round with the turn (and slip over the edge).
    const D = 24;
    for (const pl of [-26, -12, 4, 18, 30]) {
      if (this.pz(pl, D) <= 2) continue;
      const x0 = this.px(pl * 0.75, D);
      const x1 = this.px(pl, D);
      g.moveTo(x0, Y(OBI_BOTTOM)).lineTo(x1, Y(HEM_Y + 4));
    }
    g.stroke({ width: 1.6, color: S.pleat });
    // Chest (front) or shoulder blades (back), modelled through the cloth.
    for (const side of [-1, 1] as const) {
      if (this.pz(side * 24, D) <= 4) continue;
      const a = this.px(side * 8, D);
      const b = this.px(side * 40, D * 0.8);
      const yy = front ? -296 : -300;
      g.moveTo(a, Y(yy + 2))
        .quadraticCurveTo((a + b) / 2, Y(yy + 8), b, Y(yy - 4))
        .stroke({ width: 1.8, color: S.kimonoShade, alpha: 0.9, cap: 'round' });
    }
    // Obi, and the hakama ties over it.
    g.rect(X(-WAIST_W - 1), Y(OBI_TOP), X(2 * WAIST_W + 2), OBI_BOTTOM - OBI_TOP).fill(S.obi);
    g.moveTo(X(-WAIST_W), Y(OBI_TOP + 10))
      .lineTo(X(WAIST_W), Y(OBI_TOP + 10))
      .stroke({ width: 1.4, color: S.obiShade });
    g.rect(X(-WAIST_W - 1), Y(OBI_BOTTOM - 4), X(2 * WAIST_W + 2), 4).fill(S.hakamaShade);
    if (front) {
      if (this.pz(0, D) > 2) {
        const cx = this.px(0, D);
        g.roundRect(cx - 6 * this.c - 2, Y(OBI_BOTTOM - 7), 12 * this.c + 4, 10, 3).fill(
          S.hakamaShade,
        ); // the ties' knot
      }
    } else {
      // The back board, and the tasuki crossed over his back.
      const cx = this.px(0, D);
      if (this.pz(0, D) > 2) {
        g.moveTo(cx - 20 * this.c, Y(OBI_BOTTOM - 10))
          .lineTo(cx + 20 * this.c, Y(OBI_BOTTOM - 10))
          .lineTo(cx + 16 * this.c, Y(OBI_BOTTOM + 16))
          .lineTo(cx - 16 * this.c, Y(OBI_BOTTOM + 16))
          .closePath()
          .fill(S.hakamaShade);
      }
      const a = this.px(-40, D * 0.6);
      const b = this.px(40, D * 0.6);
      const wa = this.px(-26, D);
      const wb = this.px(26, D);
      g.moveTo(a, Y(SHOULDER_Y + 2))
        .lineTo(wb, Y(OBI_TOP))
        .moveTo(b, Y(SHOULDER_Y + 2))
        .lineTo(wa, Y(OBI_TOP))
        .stroke({ width: 3, color: S.band, cap: 'round' });
    }
  }

  protected override drawNeckAndScarf(g: Graphics, front: boolean, y0: number): void {
    // A thick neck, flaring into the trapezius.
    const nk = 15.5 * Math.hypot(this.c, 0.9 * this.s);
    const nx = this.px(0, front ? 2 : -2);
    const top = HEAD_Y + 8 + y0;
    const bot = COLLAR_Y + 6 + y0;
    g.moveTo(nx - nk, top)
      .lineTo(nx + nk, top)
      .quadraticCurveTo(nx + nk, bot - 10, nx + nk + 7, bot)
      .lineTo(nx - nk - 7, bot)
      .quadraticCurveTo(nx - nk, bot - 10, nx - nk, top)
      .fill(front ? S.skin : S.skinShade);
    // The jaw's shadow on the neck (painted before the collar, which goes over it).
    if (front) g.ellipse(nx, top + 4, nk + 1, 6).fill({ color: S.skinShade, alpha: 0.75 });
    if (front && this.c > 0.4) {
      // The neck's muscles, meeting at the throat.
      g.moveTo(nx - nk * 0.75, top + 6)
        .quadraticCurveTo(nx - 4, bot - 12, nx - 2, bot - 2)
        .moveTo(nx + nk * 0.75, top + 6)
        .quadraticCurveTo(nx + 4, bot - 12, nx + 2, bot - 2)
        .stroke({ width: 1.2, color: S.skinShade, alpha: 0.7 * this.c, cap: 'round' });
    }
    // The collar standing off the back of the neck…
    const cw = (NECK_W + 2) * Math.hypot(this.c, 0.95 * this.s);
    g.moveTo(-cw, COLLAR_Y + 5 + y0)
      .quadraticCurveTo(0, COLLAR_Y - (front ? 7 : -3) + y0, cw, COLLAR_Y + 5 + y0)
      .stroke({ width: 10, color: S.collar, cap: 'round' });
    if (!front) return;
    // …and crossing in front, left over right (a "y": the top lapel runs from his left
    // shoulder down to his right hip), the white under-collar showing along it.
    const D = 26;
    const lapel = (x0: number, x1: number, y1: number, out: number) => {
      if (this.pz(x0, D) <= 0 && this.pz(x1, D) <= 0) return;
      const ax = this.px(x0, D * 0.7);
      const bx = this.px(x1, D);
      const ay = COLLAR_Y + 3 + y0;
      g.moveTo(ax, ay)
        .lineTo(bx, y1 + y0)
        .stroke({ width: 15, color: S.juban, cap: 'round' })
        .moveTo(ax + out * 4 * this.c, ay)
        .lineTo(bx + out * 4 * this.c, y1 + y0)
        .stroke({ width: 10, color: S.collar, cap: 'round' });
    };
    lapel(-NECK_W, 3, -296, -1);
    lapel(NECK_W, -22, OBI_TOP + 2, 1);
  }

  protected override drawFace(g: Graphics, y: number, blink: boolean, turn: number): void {
    const { c } = this;
    const sgn = Math.sign(this.s) || 1;
    const hx = this.px(0, -2);
    const fx = this.px(0, 6);
    const fw = 25 * (0.75 + 0.25 * c);
    const L = fw;
    const R = fw;
    this.ears(g, y, false);
    // Bald head, and a square, clean-shaven jaw.
    const rw = HEAD_W * (0.9 + 0.1 * c);
    g.ellipse(hx, y - 6, rw, 32).fill(S.skin);
    // The jaw is a solid in the head, not a flat shape: its sides (under the ears), the
    // angles of the jaw and the chin are points at depth, so turned it narrows to the
    // near side's jawline running down from the ear to the chin, as in profile.
    const j = (X: number, Z: number) => this.px(X, Z);
    g.moveTo(j(-L, 0), y - 4)
      .bezierCurveTo(j(-L, 1), y + 10, j(-L + 1, 3), y + 18, j(-L * 0.7, 9), y + 26)
      .bezierCurveTo(j(-L * 0.5, 13), y + 31, j(-11, 18), y + 33, j(0, 20), y + 33.5)
      .bezierCurveTo(j(11, 18), y + 33, j(R * 0.5, 13), y + 31, j(R * 0.7, 9), y + 26)
      .bezierCurveTo(j(R - 1, 3), y + 18, j(R, 1), y + 10, j(R, 0), y - 4)
      .fill(S.skin);
    // Shade down the jaw on the side away from the light (square on: turned, that edge
    // is inside the head's outline, and the ear marks the side instead).
    const sh = turn >= 0 ? -1 : 1;
    const jawShade = 0.5 * clamp01(1 - Math.abs(turn) * 2.5);
    if (jawShade > 0.02) {
      g.moveTo(fx + sh * fw, y - 2)
        .bezierCurveTo(fx + sh * fw, y + 12, fx + sh * (fw - 1), y + 19, fx + sh * fw * 0.7, y + 26)
        .bezierCurveTo(
          fx + sh * fw * 0.55,
          y + 29,
          fx + sh * fw * 0.6,
          y + 22,
          fx + sh * (fw - 5),
          y + 12,
        )
        .closePath()
        .fill({ color: S.skinShade, alpha: jawShade });
    }
    // Turned, the face's own profile stands off the cheek: forehead, brow, the bridge and
    // a strong nose, lips, chin, then under the jaw. Each point is on the face's midline
    // at depth z (y down from the eyes), so it projects with the turn like everything
    // else; square on it's all inside the face.
    const prof: readonly (readonly [number, number])[] = [
      [-24, 19],
      [-14, 24],
      [-8, 26.5],
      [-3, 23.5],
      [1, 25],
      [11, 35],
      [14, 29.5],
      [16, 26.5],
      [19.5, 27.2],
      [22, 25.6],
      [24.5, 26.4],
      [28, 23.8],
      [31.5, 25.2],
      [34.5, 20],
      [36.5, 8],
    ];
    this.faceProfile(g, y, prof, S.skin, -24, 36);
    this.ears(g, y, true);
    // The scalp's shine, up and back from the light (well inside the skull's outline).
    g.ellipse(hx - 5 - 4 * this.s, y - 27, 8, 3.6).fill({ color: 0xffffff, alpha: 0.2 });
    // Hachimaki: a band round the skull (its ends are the skull's edges, not past them),
    // dipping a touch at the front; turned, the knot's tails show at the back.
    const half = (dy: number) => rw * Math.sqrt(Math.max(0, 1 - (dy / 32) ** 2));
    const bt = y - 22;
    const bb = y - 11;
    g.moveTo(hx - half(bt - (y - 6)), bt)
      .quadraticCurveTo(fx, bt - 3, hx + half(bt - (y - 6)), bt)
      .lineTo(hx + half(bb - (y - 6)), bb)
      .quadraticCurveTo(fx, bb - 2, hx - half(bb - (y - 6)), bb)
      .closePath()
      .fill(S.band);
    g.moveTo(hx - half(bb - (y - 6)) + 2, bb - 2.5)
      .quadraticCurveTo(fx, bb - 4.5, hx + half(bb - (y - 6)) - 2, bb - 2.5)
      .stroke({ width: 1.4, color: S.bandShade, cap: 'round' });
    if (Math.abs(turn) > 0.3) {
      const kx = hx - sgn * half(bb - 3 - (y - 6)) * 0.97;
      const ky = bb - 5;
      const a = clamp01((Math.abs(turn) - 0.3) / 0.3);
      g.ellipse(kx, ky, 3.5 * a, 4.5).fill(S.bandShade); // the knot
      g.poly([
        kx,
        ky - 2,
        kx - sgn * 9 * a,
        ky + 14,
        kx - sgn * 3 * a,
        ky + 16,
        kx + sgn * 1,
        ky + 3,
      ])
        .fill(S.band)
        .poly([kx, ky, kx - sgn * 14 * a, ky + 8, kx - sgn * 10 * a, ky + 12, kx + sgn * 1, ky + 3])
        .fill(S.band); // the tails
    }
    // Heavy, level brows; steady eyes with a smile in them.
    for (const ex of [-11, 11]) {
      const z = this.pz(ex, 22);
      if (z < FAR_EYE_HIDES) continue;
      const k = clamp01(z / 22);
      const x = this.px(ex, 22);
      const out = Math.sign(x - fx) || 1;
      g.moveTo(x - out * 5 * k, y - 10)
        .quadraticCurveTo(x + out * 1.5 * k, y - 13, x + out * 7.5 * k, y - 10)
        .stroke({ width: 4.4, color: S.brow, cap: 'round' });
      if (blink) {
        g.moveTo(x - 5 * k, y - 1)
          .quadraticCurveTo(x, y + 1.5, x + 5 * k, y - 1)
          .stroke({ width: 2, color: S.eye, cap: 'round' });
      } else {
        g.ellipse(x, y - 1, 3.4 * lerp(0.45, 1, k), 3.5).fill(S.eye);
        g.circle(x + 1.1 * k, y - 2.3, 1.1).fill(0xffffff);
        g.moveTo(x - 4.5 * k, y - 4.2)
          .quadraticCurveTo(x, y - 6.2, x + 4.5 * k, y - 4.2)
          .stroke({ width: 1.6, color: S.eye, cap: 'round' }); // upper lid
        g.moveTo(x - 4 * k, y + 3.2)
          .quadraticCurveTo(x, y + 1.4, x + 4 * k, y + 3.2)
          .stroke({ width: 1.1, color: S.skinShade, cap: 'round' }); // cheek pushed up
      }
      g.moveTo(x + out * 6.5 * k, y + 1)
        .lineTo(x + out * 9 * k, y + 2.5)
        .stroke({ width: 1, color: S.skinShade, cap: 'round' });
      if (this.pz(ex * 1.3, 18) > 2) {
        g.ellipse(this.px(ex * 1.3, 18), y + 9, 6 * lerp(0.5, 1, c), 3.5).fill({
          color: 0xc9805e,
          alpha: 0.28,
        });
      }
    }
    // A strong nose: a ridge and the wings of the nostrils. Turned, its outline is in the
    // profile above; here the shade along its near side and the nostril's wing, which
    // turn with it.
    const nx = this.px(0, 28);
    if (Math.abs(turn) < 0.35) {
      g.moveTo(nx - 2, y - 2)
        .quadraticCurveTo(nx + 3, y + 6, nx + 1, y + 11)
        .stroke({ width: 1.8, color: S.skinShade, cap: 'round' });
      g.moveTo(nx - 6, y + 11)
        .quadraticCurveTo(nx - 3, y + 14.5, nx, y + 13)
        .quadraticCurveTo(nx + 3, y + 14.5, nx + 6, y + 11)
        .stroke({ width: 1.5, color: S.skinShade, cap: 'round' });
    } else {
      const k = clamp01((Math.abs(turn) - 0.35) / 0.2);
      // Down the near side of the bridge to the wing of the nostril.
      g.moveTo(this.px(-sgn * 3, 24), y + 1)
        .quadraticCurveTo(this.px(-sgn * 4.5, 27), y + 9, this.px(-sgn * 5.5, 25), y + 12.5)
        .quadraticCurveTo(this.px(-sgn * 2, 26), y + 15.5, this.px(sgn * 1, 29), y + 13.5)
        .stroke({ width: 1.6, color: S.skinShade, alpha: k, cap: 'round' });
      g.ellipse(this.px(sgn * 1.5, 30), y + 13, 1.8, 1.1).fill({ color: 0x9a5f45, alpha: 0.8 * k });
    }
    // A closed, confident smile: a curve between the corners of the mouth, which ride
    // round the face (the far one goes out of sight past the profile).
    const m0 = this.pz(-9, 22) > 0 ? this.px(-9, 22) : this.px(-2, 26.5);
    const m1 = this.pz(9, 22) > 0 ? this.px(9, 22) : this.px(2, 26.5);
    const mc = this.px(0, 27);
    g.moveTo(m0, y + 19.5)
      .quadraticCurveTo(mc, y + 23.5, m1, y + 19.5)
      .stroke({ width: 2, color: 0x8a4f3d, cap: 'round' });
    const marks = 0.8 * clamp01(1 - Math.abs(turn) * 1.8);
    if (marks > 0.02) {
      const mx = this.px(0, 26);
      g.ellipse(mx, y + 25, 5 * lerp(0.5, 1, c), 1.4).fill({ color: S.skinShade, alpha: marks });
      g.moveTo(mx - 3 * lerp(0.5, 1, c), y + 30)
        .quadraticCurveTo(mx, y + 31.5, mx + 3 * lerp(0.5, 1, c), y + 30)
        .stroke({ width: 1, color: S.skinShade, alpha: marks, cap: 'round' }); // chin
    }
    // Browline glasses: soft, slightly upswept lenses in thin dark-blue rims under a dark
    // brow bar that flicks up at the outer corners; silver rivets, a blue bridge. They ride
    // round the face like the eyes; the arms run back to the ears.
    const gy = y + 1.5; // (sitting a little below the brows)
    const LW = 9; // half the lens width (square on)
    const lens: { x: number; hw: number }[] = [];
    for (const ex of [-11.5, 11.5]) {
      // (Gone behind the bridge of his nose together with the eye behind it.)
      if (this.pz(ex, 22) < FAR_EYE_HIDES) continue;
      const z = this.pz(ex, 24);
      const k = clamp01(z / 24);
      const x = this.px(ex, 24);
      const hw = LW * lerp(0.35, 1, k);
      const side = ex < 0 ? -1 : 1;
      const o = Math.sign(this.px(side * HEAD_W, 0) - x) || side; // toward his temple
      lens.push({ x, hw });
      const xi = x - o * hw; // inner (nose) edge
      const xo = x + o * hw; // outer edge
      g.moveTo(xi, gy - 5.5)
        .lineTo(xo, gy - 6.5)
        .bezierCurveTo(xo + o * 0.6, gy - 1, xo - o * hw * 0.25, gy + 5, x + o * hw * 0.1, gy + 6.2)
        .bezierCurveTo(x - o * hw * 0.6, gy + 6.4, xi - o * 0.4, gy + 1, xi, gy - 5.5)
        .fill({ color: 0xe4eef2, alpha: 0.2 })
        .stroke({ width: 1.7, color: S.glassesRim });
      g.moveTo(xi - o * 0.6, gy - 4.6)
        .bezierCurveTo(
          x - o * hw * 0.2,
          gy - 6.8,
          x + o * hw * 0.6,
          gy - 7.6,
          xo + o * 1.6,
          gy - 9.4,
        )
        .lineTo(xo + o * 1.2, gy - 6.4)
        .bezierCurveTo(x + o * hw * 0.5, gy - 5.4, x - o * hw * 0.2, gy - 5, xi - o * 0.4, gy - 3.8)
        .closePath()
        .fill(S.glasses); // brow bar
      g.circle(xo - o * hw * 0.25, gy - 6.4, 0.9 * lerp(0.6, 1, k))
        .circle(xi + o * hw * 0.25, gy - 4.9, 0.8 * lerp(0.6, 1, k))
        .fill(S.rivet); // rivets
      g.moveTo(x - hw * 0.5, gy - 1.5)
        .lineTo(x - hw * 0.1, gy - 3)
        .stroke({ width: 1, color: 0xffffff, alpha: 0.6, cap: 'round' }); // glint
      if (this.pz(side * HEAD_W, 0) > -6) {
        g.moveTo(xo + o * 1, gy - 7)
          .lineTo(this.px(side * HEAD_W, 0), gy - 5)
          .stroke({ width: 2, color: S.glasses, cap: 'round' });
      }
    }
    if (lens.length === 2) {
      const [a, b] = lens[0]!.x < lens[1]!.x ? [lens[0]!, lens[1]!] : [lens[1]!, lens[0]!];
      g.moveTo(a.x + a.hw, gy - 3.5)
        .quadraticCurveTo((a.x + b.x) / 2, gy - 6.5, b.x - b.hw, gy - 3.5)
        .stroke({ width: 1.4, color: S.glassesRim, cap: 'round' }); // bridge
    }
  }

  protected override drawBackOfHead(g: Graphics, y: number, turn: number): void {
    const a = Math.abs(turn);
    const lead = Math.sign(turn) || 1; // the side his face is turning toward
    const bx = -6 * turn;
    // The near ear, coming round from the skull's edge onto the side of the head (`over`);
    // the far one slides behind the skull. Always drawn, so neither blinks out as his head
    // goes to and fro along a shelf.
    const come = smoothstep(clamp01((a - 0.12) / 0.4));
    const ear = (x: number, w: number, side: number, alpha: number) => {
      g.ellipse(x, y + 4, w, 9.5).fill({ color: S.skinShade, alpha });
      g.ellipse(x - side * 1.2, y + 4, w * 0.66, 7.5).fill({ color: S.skin, alpha });
    };
    const nearX = bx + lead * (HEAD_W - 3 * smoothstep(clamp01(a / 0.4)));
    const nearW = 4.6 + 1.4 * come;
    ear(nearX, nearW, lead, 1);
    ear(-lead * HEAD_W * this.c, 4.6, -lead, 1);
    // Late in the turn the angle of his jaw just shows under the ear (from behind it's
    // mostly hidden by the skull: only a sliver).
    if (a > 0.5) {
      const k = clamp01((a - 0.5) / 0.5);
      // (Out from under the skull.)
      g.ellipse(bx + lead * (HEAD_W - 9 + 3 * k), y + 15 - 9 * (1 - k) ** 2, 3 + 3 * k, 10).fill(
        S.skin,
      );
    }
    // (No glasses arms from behind: what shows of them over the ears reads as specks.)
    g.ellipse(bx, y - 6, HEAD_W, 32).fill(S.skin);
    g.ellipse(bx - 8 * clamp(turn / 0.2, -1, 1), y + 4, HEAD_W * 0.55, 25).fill({
      color: S.skinShade,
      alpha: 0.35,
    });
    g.ellipse(bx + 8, y - 28, 10, 5).fill({ color: 0xffffff, alpha: 0.2 }); // shine
    // Three-quarters from behind, the near ear's on the side of his head (its back to
    // us: the rim, and the hollow behind it in shadow).
    if (come > 0) ear(nearX, nearW, lead, come);
    // Headband round the back, knotted a little off-centre (always the same side), its
    // tails hanging down the back of his head toward the nape.
    g.moveTo(bx - HEAD_W - 1, y - 14)
      .quadraticCurveTo(bx, y - 9, bx + HEAD_W + 1, y - 14)
      .stroke({ width: 10, color: S.band, cap: 'round' });
    const kx = bx - 6;
    g.poly([kx - 2, y - 10, kx - 5, y + 20, kx - 1, y + 21, kx + 2, y - 10]).fill(S.bandShade);
    g.poly([kx, y - 10, kx + 3, y + 15, kx + 7, y + 14, kx + 4, y - 11]).fill(S.band);
    g.ellipse(kx - 6, y - 13, 5.5, 4.5)
      .ellipse(kx + 6, y - 13, 5.5, 4.5)
      .fill(S.band);
    g.circle(kx, y - 12, 3.6).fill(S.bandShade);
  }

  /**
   * The ears, face on: at the skull's edge (drawn under it, sticking out) square on;
   * turned, the one on the side we see comes onto the head (`over`), a little behind the
   * jaw's hinge, and the other slides behind it.
   */
  private ears(g: Graphics, y: number, over: boolean): void {
    const near = -(Math.sign(this.s) || 1);
    const come = smoothstep(clamp01((Math.abs(this.s) - 0.15) / 0.35));
    for (const side of [-1, 1] as const) {
      if (over && (side !== near || come <= 0)) continue;
      const x = this.px(side * HEAD_W * (side === near ? 1 - 0.08 * come : 1), -6);
      const w = 4.4 + (side === near ? 2.4 * Math.abs(this.s) : 0);
      const alpha = over ? come : 1;
      const rim = over ? S.skinShade : S.skin;
      g.ellipse(x, y + 4, w, 9.5).fill({ color: rim, alpha });
      g.ellipse(x - side * come, y + 4, w * 0.55, 6).fill({
        color: over ? S.skin : S.skinShade,
        alpha,
      });
      if (over) g.ellipse(x, y + 4.5, w * 0.25, 3).fill({ color: S.skinShade, alpha: 0.9 * come });
    }
  }
}
