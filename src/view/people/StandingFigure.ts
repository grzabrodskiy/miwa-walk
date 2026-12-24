import type { Graphics } from 'pixi.js';
import { lerp } from '@/core/math';
import {
  COLLAR_Y,
  HEAD_Y,
  HEM_Y,
  HIP_Y,
  KNEE_Y,
  LEG_X,
  OwnerFacing,
  SHOULDER_X,
  SHOULDER_Y,
  SQUAT_DOWN,
  SQUAT_OUT,
} from '../OwnerFacing';
import { shade } from '../palette';
import { drawHand, type HandPose } from '../rig/hands';
import type { Look } from './cast';
import { blossom, drawHead, type Expression, Turned } from './face';

/** Torso depth relative to its width (as the owner's). */
const DEPTH = 0.6;
const WAIST_Y = -256;
/** Crouching, coats and skirts stop this far off the ground. */
const CLOTH_FLOOR = -20;
/** How deep in front the buttons and lapels are. */
const FRONT = 22;

type Pt = readonly [number, number];

/** An arm as drawn this frame: shoulder, elbow, wrist, and the hand on the end. */
interface PosedArm {
  sx: number;
  sy: number;
  ex: number;
  ey: number;
  hx: number;
  hy: number;
  dx: number;
  dy: number;
  isFar: boolean;
  pose: HandPose;
}

/** Someone standing on the street, seen from the front: the owner's figure, dressed as `look`. */
export class StandingFigure extends OwnerFacing {
  readonly expression: Expression = { blink: false, joy: 0, hatLift: 0, petHop: 0 };
  /** Half the body's width every few px down from the shoulder, before turning. */
  private readonly side: readonly Pt[];

  constructor(private readonly look: Look) {
    super();
    this.showBasket = false;
    this.armsInFront = true;
    this.shoulderX = 28.5 * look.build;
    this.handRestX = 36 * look.build + 4 + 7 * (look.belly ?? 0);
    this.side = this.outline();
  }

  /** Shoulder to hem: curves through the waist (or over the tummy), sampled. */
  private outline(): Pt[] {
    const { belly = 0, hem } = this.look;
    const S = SHOULDER_X;
    const waist = 25 + 11 * belly;
    const hip = 30 + 8 * belly;
    const robe = hem > -60;
    const bottom = robe ? 28 + 6 * belly : hem > HEM_Y ? 43 + 5 * belly : hip + 1;
    const pts: Pt[] = [];
    const curve = (a: Pt, b: Pt, c: Pt, d: Pt) => {
      for (let i = pts.length ? 1 : 0; i <= 10; i++) {
        const t = i / 10;
        const u = 1 - t;
        const w = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t] as const;
        const at = (k: 0 | 1) => a[k] * w[0] + b[k] * w[1] + c[k] * w[2] + d[k] * w[3];
        pts.push([at(0), at(1)]);
      }
    };
    curve([S, SHOULDER_Y + 6], [S - 1, -297], [waist, -278], [waist, WAIST_Y]);
    curve([waist, WAIST_Y], [waist + 1, -236], [hip + 1, Math.min(-210, hem - 6)], [bottom, hem]);
    return pts;
  }

  private halfAt(y: number): number {
    const s = this.side;
    for (let i = 1; i < s.length; i++) {
      const [x1, y1] = s[i]!;
      if (y > y1) continue;
      const [x0, y0] = s[i - 1]!;
      return lerp(x0, x1, y1 === y0 ? 0 : Math.max(0, (y - y0) / (y1 - y0)));
    }
    return s[s.length - 1]![0];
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
    const tone = (c: number) => (isFar ? shade(c, 0.13) : c);
    const col = tone(look.legs);
    const boots = look.footwear === 'boots';
    if (look.shorts) {
      const skin = tone(look.skin);
      this.limb(g, kx, ky - 8, fx, fy, 8.5, 6.5, skin);
      const cx = kx + (fx - kx) * 0.12;
      const cy = ky + 12;
      this.limb(g, hx, hy, cx, cy, 15, 15.5, col);
      g.roundRect(cx - 16.5, cy + 1, 33, 8, 2).fill(tone(shade(look.legs, 0.14)));
      this.limb(g, fx, fy - 26, fx, fy, 7.6, 7.6, tone(0xf4f1e8)); // socks
      if (!isFar && look.face?.smudge !== undefined)
        // A plaster on the knee.
        g.roundRect(kx - 7, ky + 27, 14, 7, 3)
          .fill(0xf0dcc0)
          .rect(kx - 2, ky + 28.5, 4, 4)
          .fill(0xd9bd98);
    } else {
      const w = skirt ? 0.74 : 1.06; // (stockinged legs under a skirt, else trousers)
      this.limb(g, hx, hy, kx, ky, 13.5 * w, 11.5 * w, col);
      this.limb(g, kx, ky, fx, fy, 11.5 * w, (boots ? 8.5 : 10) * w, col);
      if (!skirt) {
        // A crease at the knee, and a turn-up.
        const e = Math.sign(fx) || 1;
        g.moveTo(kx - e * 9, ky + 3)
          .quadraticCurveTo(kx - e * 3, ky + 7, kx + e * 3, ky + 5)
          .stroke({ width: 1.6, color: shade(look.legs, 0.2), alpha: 0.6, cap: 'round' });
        if (!boots)
          g.roundRect(fx - 11.5, fy - 9, 23, 9, 3).fill(shade(look.legs, isFar ? 0.24 : 0.16));
      }
    }
    this.shoe(g, fx, fy, toe, tone);
  }

  private shoe(
    g: Graphics,
    fx: number,
    fy: number,
    toe: number,
    tone: (c: number) => number,
  ): void {
    const { look } = this;
    const shoe = tone(look.shoe);
    const sole = shade(look.shoe, 0.4);
    const tx = fx + toe * 8;
    switch (look.footwear) {
      case 'boots':
        g.roundRect(fx - 11, fy - 38, 22, 44, 5).fill(shoe);
        g.ellipse(tx, fy + 5, 13.5, 8.5).fill(shoe);
        g.roundRect(fx - 12, fy - 40, 24, 7, 3).fill(tone(shade(look.shoe, -0.14)));
        g.roundRect(tx - 13, fy + 9.5, 26, 4, 2).fill(sole);
        break;
      case 'trainers':
        g.roundRect(fx - 9, fy - 5, 18, 12, 5).fill(shoe);
        g.ellipse(tx, fy + 5, 14, 8).fill(shoe);
        g.moveTo(tx - 6, fy + 1)
          .lineTo(tx + 6, fy - 0.5)
          .moveTo(tx - 6, fy + 5)
          .lineTo(tx + 6, fy + 3.5);
        g.stroke({ width: 1.8, color: 0x7f9fb8, cap: 'round' });
        g.roundRect(tx - 13.5, fy + 8, 27, 5.5, 2.5).fill(0xf6f3ea);
        break;
      case 'sandals':
        // White tabi socks on robes, bare toes otherwise; a thong over them.
        g.ellipse(tx, fy + 5.5, 11, 6.5).fill(
          tone(look.hem > -80 && !look.belly ? 0xf6f2ea : look.skin),
        );
        g.moveTo(tx - 9, fy + 7)
          .quadraticCurveTo(tx, fy - 3, tx + 9, fy + 7)
          .stroke({ width: 3, color: tone(shade(look.shoe, 0.25)) });
        g.roundRect(tx - 13, fy + 9.5, 26, 4.5, 2).fill(shoe);
        break;
      default:
        g.roundRect(fx - 8, fy - 2, 16, 10, 4).fill(shoe);
        g.ellipse(tx, fy + 6.5, 12.5, 7).fill(shoe);
        g.ellipse(tx - 3, fy + 3.5, 4, 1.8).fill({ color: 0xffffff, alpha: 0.18 });
        g.rect(tx - 10.5, fy + 11.5, 21, 2.2).fill(sole);
    }
  }

  /** Down low in trousers (a skirt or an apron just hangs over the knees). */
  private get squatting(): boolean {
    const { hem, over } = this.look;
    return this.crouch > 0 && hem <= HEM_Y && over?.kind !== 'apron';
  }

  /** (In a skirt or a kimono, knees together.) */
  protected override get kneesOut(): number {
    return this.look.hem > HEM_Y ? 0.04 : SQUAT_OUT;
  }

  /** Crouching in trousers: the thighs come forward, over the body. */
  protected override drawProps(g: Graphics, _front: boolean, y0: number, over: boolean): void {
    const { look, crouch } = this;
    if (!over || !this.squatting) return;
    const k = Math.min(1, crouch / 50);
    for (const e of [-1, 1] as const) {
      const hx = e * (LEG_X + 3);
      const kx = e * (LEG_X + crouch * SQUAT_OUT);
      const ky = KNEE_Y + y0 - crouch * (1 - SQUAT_DOWN);
      this.limb(g, hx, Math.min(HIP_Y + y0 + 12, ky - 2), kx, ky, 13 * k, 15 * k, look.legs);
      g.moveTo(kx - e * 11, ky + 10)
        .quadraticCurveTo(kx, ky + 15, kx + e * 11, ky + 9)
        .stroke({ width: 1.8, color: shade(look.legs, 0.2), alpha: 0.7 * k, cap: 'round' });
    }
  }

  protected override drawTorso(g: Graphics, _front: boolean, y0: number, turn: number): void {
    const { look } = this;
    const k = Math.hypot(this.c, DEPTH * this.s) * look.build;
    const hem = look.hem;
    // (Crouching, whatever hangs below the waist gathers over the knees, off the ground.)
    const lowest = look.over?.kind === 'apron' ? Math.max(hem, -110) : hem;
    // (Over trousers, it ends in the lap.)
    const floor = this.squatting
      ? Math.min(
          CLOTH_FLOOR,
          lerp(lowest + y0, HIP_Y + y0 + 12, 0.8 * Math.min(1, this.crouch / 40)),
        )
      : CLOTH_FLOOR;
    const gather = Math.min(1, (floor - WAIST_Y - y0) / (lowest - WAIST_Y));
    const Y = (y: number) => (y <= WAIST_Y ? y : WAIST_Y + (y - WAIST_Y) * gather) + y0;
    /** The body's edge on side `e` at height `y`, pulled in by `inset`. */
    const X = (e: number, y: number, inset = 0) => e * (this.halfAt(y) - inset) * k;
    const cx = this.px(0, FRONT) * Math.min(1.1, look.build);
    const fall = 5 + 2 * (look.belly ?? 0);
    /** The region from `top` to `bottom`, between insets from the two edges. */
    const panel = (
      top: number,
      bottom: number,
      l: (y: number) => number,
      r: (y: number) => number,
    ) => {
      const pts: number[] = [];
      const n = 14;
      for (let i = 0; i <= n; i++) {
        const y = lerp(top, bottom, i / n);
        pts.push(l(y), Y(y));
      }
      for (let i = n; i >= 0; i--) {
        const y = lerp(top, bottom, i / n);
        pts.push(r(y), Y(y));
      }
      return g.poly(pts);
    };
    const shoulders = (color: number) =>
      g
        .moveTo(-10 * k, Y(COLLAR_Y))
        .bezierCurveTo(
          -22 * k,
          Y(COLLAR_Y + 2),
          X(-1, -317),
          Y(SHOULDER_Y - 9),
          X(-1, -317),
          Y(-316),
        )
        .lineTo(X(1, -317), Y(-316))
        .bezierCurveTo(X(1, -317), Y(SHOULDER_Y - 9), 22 * k, Y(COLLAR_Y + 2), 10 * k, Y(COLLAR_Y))
        .closePath()
        .fill(color);
    const body = (color: number, bottom: number) => {
      shoulders(color);
      panel(
        -317,
        bottom,
        (y) => X(-1, y),
        (y) => X(1, y),
      ).fill(color);
      g.moveTo(X(-1, bottom), Y(bottom - 1))
        .quadraticCurveTo(0, Y(bottom + fall * 2), X(1, bottom), Y(bottom - 1))
        .fill(color);
    };
    body(look.top, hem);
    this.pattern(g, X, Y, hem);
    this.overgarment(g, { X, Y, cx, k, panel, body });
    // Shade down the side away from the light, over everything.
    const e = turn >= 0 ? -1 : 1;
    const inner = (y: number) => X(e, y, 9 + 3 * Math.sin((y + 317) * 0.02));
    const edge = (y: number) => X(e, y);
    const low = look.over?.kind === 'apron' ? Math.min(hem + 46, -116) : hem;
    panel(-318, low, edge, inner).fill({ color: 0x2b2340, alpha: 0.13 });
  }

  /** Printed on the cloth: rows that follow the body round. */
  private pattern(
    g: Graphics,
    X: (e: number, y: number, i?: number) => number,
    Y: (y: number) => number,
    hem: number,
  ): void {
    const { look } = this;
    if (!look.pattern) return;
    const color = look.patternColor ?? 0xffffff;
    const rows = (step: number) => {
      const out: number[] = [];
      for (let y = -312; y < hem - 3; y += step) out.push(y);
      return out;
    };
    const stripes = (step: number, width: number, alpha = 1) => {
      for (const y of rows(step))
        g.moveTo(X(-1, y, 0.5), Y(y))
          .quadraticCurveTo(0, Y(y + 5), X(1, y, 0.5), Y(y))
          .stroke({ width, color, alpha });
    };
    switch (look.pattern) {
      case 'stripes':
        stripes(15, 5);
        break;
      case 'checks': {
        stripes(17, 2.6, 0.75);
        for (const f of [-0.72, -0.36, 0, 0.36, 0.72])
          g.moveTo(X(1, -316) * f, Y(-326))
            .lineTo(X(1, WAIST_Y) * f, Y(WAIST_Y))
            .lineTo(X(1, hem) * f, Y(hem + 3))
            .stroke({ width: 2.6, color, alpha: 0.75 });
        break;
      }
      case 'dots':
      case 'flowers': {
        const step = look.pattern === 'dots' ? 16 : 25;
        for (const [i, y] of rows(step).entries()) {
          const half = X(1, y);
          const gap = look.pattern === 'dots' ? 15 : 25;
          for (let x = (i % 2) * gap * 0.5; x < half - 4; x += gap)
            for (const e of x === 0 ? [1] : [-1, 1])
              if (look.pattern === 'dots') g.circle(e * x, Y(y + 5), 2.4).fill(color);
              else blossom(g, e * x, Y(y + 5), 4.6, color);
        }
      }
    }
  }

  /** The yoke of something worn over the shirt: neck to shoulder point, down to its front edge. */
  private yoke(g: Graphics, e: number, k: number, y0: number, edgeX: number, color: number): void {
    const sx = e * (this.halfAt(-317) + 1) * k;
    g.moveTo(e * 12 * k, COLLAR_Y + y0)
      .bezierCurveTo(e * 22 * k, COLLAR_Y + 1 + y0, sx, SHOULDER_Y - 10 + y0, sx, -313 + y0)
      .lineTo(edgeX, -290 + y0)
      .closePath()
      .fill(color);
  }

  private overgarment(
    g: Graphics,
    b: {
      X: (e: number, y: number, inset?: number) => number;
      Y: (y: number) => number;
      cx: number;
      k: number;
      panel: (t: number, b: number, l: (y: number) => number, r: (y: number) => number) => Graphics;
      body: (color: number, bottom: number) => void;
    },
  ): void {
    const { look } = this;
    const { X, Y, cx, k, panel } = b;
    const y0 = Y(WAIST_Y) - WAIST_Y; // (not from the hem: crouching, that gathers up)
    const { over, hem } = look;
    const buttons = (x: number, ys: readonly number[], color: number) => {
      for (const y of ys) g.circle(x, Y(y), 2.5).fill(color);
    };
    if (!over) {
      if (look.neck === 'crew') return;
      const crease = shade(look.top, 0.22);
      g.moveTo(cx, Y(COLLAR_Y + 10))
        .lineTo(cx, Y(hem + 4))
        .stroke({ width: 1.8, color: crease });
      buttons(cx + 5 * this.c, [-302, -274, -246, -218], shade(look.top, 0.4));
      return;
    }
    const { color, trim } = over;
    const dark = shade(color, 0.18);
    switch (over.kind) {
      case 'apron': {
        const low = Math.min(hem + 46, -116);
        const at = (e: number, y: number) => {
          const w = Math.min(this.halfAt(Math.min(y, hem)) * 0.98, 48) * k;
          const edge =
            cx * 0.7 +
            e * (y < WAIST_Y ? lerp(16 * k, w, (y + 302) / 46) : w + (y - WAIST_Y) * 0.03);
          // Below the strings it wraps right round: no shirt tail beside it.
          return y < WAIST_Y ? edge : e * Math.max(e * edge, e * X(e, Math.min(y, hem)));
        };
        for (const e of [-1, 1])
          g.moveTo(at(e, -300) - e * 2, Y(-300)).lineTo(cx * 0.4 + e * 13 * k, Y(COLLAR_Y + 4));
        g.stroke({ width: 4.5, color: dark });
        panel(
          -302,
          low,
          (y) => at(-1, y),
          (y) => at(1, y),
        ).fill(color);
        if (trim !== undefined && trim !== color)
          for (const f of [-0.66, -0.33, 0, 0.33, 0.66])
            g.poly([
              lerp(cx * 0.7, at(1, -300), f) - 2,
              Y(-301),
              lerp(cx * 0.7, at(1, -300), f) + 2,
              Y(-301),
              lerp(cx * 0.7, at(1, low), f) + 3,
              Y(low),
              lerp(cx * 0.7, at(1, low), f) - 3,
              Y(low),
            ]).fill({ color: trim, alpha: 0.8 });
        g.moveTo(X(-1, WAIST_Y + 2), Y(WAIST_Y))
          .quadraticCurveTo(cx, Y(WAIST_Y + 9), X(1, WAIST_Y + 2), Y(WAIST_Y))
          .stroke({ width: 5, color: dark });
        g.roundRect(cx * 0.7 - 20 * k, Y(-224), 40 * k, 29, 5)
          .fill(shade(color, 0.07))
          .stroke({ width: 1.8, color: dark });
        break;
      }
      case 'dungarees': {
        const at = (e: number, y: number) =>
          y < WAIST_Y
            ? cx * 0.7 + e * 18 * k
            : X(e, y) * (y > -240 ? 1 : lerp(0.86, 1, (y - WAIST_Y) / 16));
        panel(
          -299,
          hem + 9,
          (y) => at(-1, y),
          (y) => at(1, y),
        ).fill(color);
        for (const e of [-1, 1]) {
          g.moveTo(cx * 0.7 + e * 14 * k, Y(-296))
            .lineTo(cx * 0.3 + e * 17 * k, Y(COLLAR_Y + 6))
            .stroke({ width: 6.5, color: dark });
          g.circle(cx * 0.7 + e * 13.5 * k, Y(-292), 3.4).fill(0xe0c56a);
        }
        g.roundRect(cx * 0.7 - 11 * k, Y(-284), 22 * k, 19, 4)
          .fill(shade(color, 0.09))
          .stroke({ width: 1.6, color: dark });
        g.moveTo(cx * 0.7, Y(-236))
          .lineTo(cx * 0.7, Y(hem + 5))
          .stroke({ width: 1.8, color: dark });
        break;
      }
      case 'waistcoat':
      case 'cardigan': {
        const open = over.kind === 'cardigan';
        const low = open ? hem + 6 : -200;
        /** Its front edge: a V from the neck, then straight down. */
        const edge = (e: number) => (y: number) => {
          const v = Math.max(0, (-292 - y) / 44);
          return cx * (1 - v * 0.6) + e * (open ? 10 + v * 3 : 0.5 + v * 13) * k;
        };
        for (const e of [-1, 1])
          panel(
            -333,
            low,
            (y) => (y < -317 ? e * lerp(20, this.halfAt(-317), (y + 333) / 16) * k : X(e, y, -0.8)),
            edge(e),
          ).fill(color);
        for (const e of [-1, 1]) this.yoke(g, e, k, y0, edge(e)(-290), color);
        if (!open)
          for (const e of [-1, 1])
            g.poly([
              cx,
              Y(low - 2),
              X(e, low, -0.8),
              Y(low - 2),
              cx + e * 12 * k,
              Y(low + 11),
            ]).fill(color);
        for (const e of [-1, 1]) {
          const f = edge(e);
          g.moveTo(f(-333), Y(-333)).lineTo(f(-292), Y(-292)).lineTo(f(low), Y(low));
        }
        g.stroke({ width: open ? 4 : 1.8, color: open ? shade(color, 0.12) : dark });
        buttons(
          open ? cx + 10 * k : cx,
          open ? [-280, -254, -228] : [-280, -262, -244, -226],
          trim ?? dark,
        );
        if (!open)
          g.moveTo(cx, Y(-244))
            .quadraticCurveTo(cx + 12 * k, Y(-226), cx + 21 * k, Y(-238))
            .stroke({ width: 1.8, color: 0xd9bd62 });
        break;
      }
      case 'shawl': {
        g.moveTo(-13 * k, Y(COLLAR_Y - 2))
          .bezierCurveTo(-30 * k, Y(-338), -43 * k, Y(-318), -44 * k, Y(-290))
          .lineTo(cx, Y(-238))
          .lineTo(44 * k, Y(-290))
          .bezierCurveTo(43 * k, Y(-318), 30 * k, Y(-338), 13 * k, Y(COLLAR_Y - 2))
          .quadraticCurveTo(cx, Y(-318), -13 * k, Y(COLLAR_Y - 2))
          .fill(color);
        for (const i of [0.12, 0.3, 0.5, 0.7, 0.88])
          for (const e of [-1, 1]) {
            const x = lerp(e * 44 * k, cx, i);
            const y = lerp(-290, -238, i);
            g.moveTo(x, Y(y)).lineTo(x, Y(y + 11));
          }
        g.stroke({ width: 2.6, color: trim ?? dark, cap: 'round' });
        for (const f of [0.78, 0.55])
          g.moveTo(-44 * k * f, Y(-290 - 14 * (1 - f)))
            .lineTo(cx, Y(-238 - 62 * (1 - f)))
            .lineTo(44 * k * f, Y(-290 - 14 * (1 - f)));
        g.stroke({ width: 3, color: trim ?? dark, alpha: 0.75, join: 'round' });
        g.circle(cx, Y(-312), 5).fill(0xe0c56a).circle(cx, Y(-312), 2.4).fill(0x8a7399);
        break;
      }
      case 'suit': {
        // Shirt front, tie (drawNeckAndScarf), waistcoat, then the jacket's two sides.
        if (trim !== undefined) {
          panel(
            -222,
            hem + 5,
            (y) => X(-1, y, 3),
            (y) => X(1, y, 3),
          ).fill(look.legs);
          g.poly([
            cx - 15 * k,
            Y(-318),
            cx,
            Y(-290),
            cx + 15 * k,
            Y(-318),
            cx + 17 * k,
            Y(-214),
            cx,
            Y(-203),
            cx - 17 * k,
            Y(-214),
          ]).fill(trim);
          buttons(cx, [-280, -264, -248, -232], shade(trim, 0.4));
          g.moveTo(cx, Y(-256))
            .quadraticCurveTo(cx - 10 * k, Y(-236), cx - 17 * k, Y(-250))
            .stroke({ width: 1.8, color: 0xf0dc9a });
        }
        const close = trim === undefined ? -262 : -244;
        const edge = (e: number) => (y: number) =>
          y < close
            ? cx * 0.8 + e * lerp(12, trim === undefined ? 0.5 : 9, (y + 334) / (close + 334)) * k
            : cx + e * (trim === undefined ? 0.5 + (y - close) * 0.06 : 9 + (y - close) * 0.12) * k;
        for (const e of [-1, 1])
          panel(
            -334,
            hem + 6,
            (y) => (y < -317 ? e * lerp(20, this.halfAt(-317), (y + 334) / 17) * k : X(e, y, -0.8)),
            edge(e),
          ).fill(color);
        for (const e of [-1, 1]) {
          const f = edge(e);
          this.yoke(g, e, k, y0, f(-290), color);
          // Notched lapels.
          g.poly([
            f(-334),
            Y(-336),
            e * 21 * k,
            Y(-319),
            cx * 0.6 + e * 17 * k,
            Y(-314),
            cx * 0.7 + e * 22 * k,
            Y(-308),
            f(close),
            Y(close + 2),
          ])
            .fill(shade(color, -0.1))
            .stroke({ width: 1.3, color: shade(color, 0.28), join: 'round' });
          g.roundRect(cx * 0.8 + e * 20 * k - 8 * k, Y(-220), 16 * k, 5, 2).fill(dark);
        }
        g.moveTo(edge(1)(close), Y(close))
          .lineTo(edge(1)(hem), Y(hem + 7))
          .stroke({ width: 1.8, color: dark });
        if (trim === undefined) buttons(cx + 4 * k, [close + 8, close + 30], shade(color, 0.35));
        // A pocket square.
        g.poly([
          cx + 13 * k,
          Y(-297),
          cx + 25 * k,
          Y(-300),
          cx + 24 * k,
          Y(-291),
          cx + 14 * k,
          Y(-289),
        ]).fill(dark);
        g.poly([
          cx + 14 * k,
          Y(-297),
          cx + 17 * k,
          Y(-305),
          cx + 20 * k,
          Y(-299),
          cx + 23 * k,
          Y(-304),
          cx + 24.5 * k,
          Y(-299),
        ]).fill(0xf4efe2);
        break;
      }
      case 'wrap':
      case 'hakama': {
        // Crossed left over right (their left: the other way is only for funerals).
        const band = trim ?? dark;
        const robe = hem > -60;
        const inner = shade(look.top, -0.6);
        g.poly([
          cx * 0.4 - 11 * k,
          Y(-345),
          cx,
          Y(-313),
          cx * 0.4 + 11 * k,
          Y(-345),
          cx,
          Y(-335),
        ]).fill(look.skin);
        const sash = robe ? -276 : WAIST_Y - 8;
        g.moveTo(cx * 0.4 - 12 * k, Y(-344))
          .lineTo(X(1, sash, 13), Y(sash))
          .stroke({ width: 13, color: inner });
        g.moveTo(cx * 0.4 - 12 * k, Y(-344))
          .lineTo(X(1, sash, 13), Y(sash))
          .stroke({ width: 8, color: shade(look.top, 0.2) });
        g.moveTo(cx * 0.4 + 12 * k, Y(-344))
          .lineTo(X(-1, sash, 13), Y(sash))
          .stroke({ width: 13, color: inner });
        g.moveTo(cx * 0.4 + 12 * k, Y(-344))
          .lineTo(X(-1, sash, 13), Y(sash))
          .stroke({ width: 8, color: shade(look.top, 0.2) });
        // The overlap runs on down below the sash.
        g.moveTo(cx - 8 * k, Y(sash + 24))
          .quadraticCurveTo(cx - 14 * k, Y((sash + hem) / 2), cx - 13 * k, Y(hem + 5))
          .stroke({ width: 2.4, color: shade(look.top, 0.24) });
        const wide = robe ? ((look.belly ?? 0) > 0.8 ? 17 : 37) : 12;
        panel(
          sash - 2,
          sash + wide,
          (y) => X(-1, y, -1.6),
          (y) => X(1, y, -1.6),
        ).fill(band);
        if (wide > 30) {
          // A lady's obi: brocade, a cord round it and a jewelled clasp.
          for (const dx of [-24, -8, 8, 24])
            g.poly([
              dx * k,
              Y(sash + 5),
              (dx + 6) * k,
              Y(sash + 11),
              dx * k,
              Y(sash + 17),
              (dx - 6) * k,
              Y(sash + 11),
            ]).fill({ color: 0xf6ecc4, alpha: 0.8 });
          g.rect(X(-1, sash, -1.6), Y(sash - 5), X(1, sash, -1.6) * 2, 5).fill(0xf0d9e6);
          g.rect(X(-1, sash + 22, -1.6), Y(sash + 21), X(1, sash + 22, -1.6) * 2, 5).fill(0x8a6b93);
          g.roundRect(cx - 7, Y(sash + 18), 14, 11, 4)
            .fill(0xf4efe2)
            .circle(cx, Y(sash + 23.5), 3)
            .fill(0x5fa39c);
        } else {
          g.moveTo(X(-1, sash, -1.6), Y(sash + wide * 0.5))
            .lineTo(X(1, sash, -1.6), Y(sash + wide * 0.5))
            .stroke({ width: 1.5, color: shade(band, 0.2) });
          // The knot, low on the hip.
          g.poly([cx + 6 * k, Y(sash + 5), cx + 26 * k, Y(sash - 1), cx + 24 * k, Y(sash + 15)])
            .poly([cx + 6 * k, Y(sash + 5), cx + 17 * k, Y(sash + 32), cx + 6 * k, Y(sash + 34)])
            .fill(shade(band, 0.1))
            .circle(cx + 7 * k, Y(sash + 6), 5.5)
            .fill(band);
        }
        if (robe)
          g.moveTo(X(-1, hem, -0.5), Y(hem - 6))
            .quadraticCurveTo(0, Y(hem + 5), X(1, hem, -0.5), Y(hem - 6))
            .stroke({ width: 5, color: shade(look.top, 0.22) });
        break;
      }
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
    const side: -1 | 1 = sx < 0 ? -1 : 1;
    const aim = this.handAim ?? { x: hx - ex, y: hy - ey };
    const l = Math.hypot(aim.x, aim.y) || 1;
    const arm: PosedArm = {
      sx,
      sy,
      ex,
      ey,
      hx,
      hy,
      isFar,
      dx: aim.x / l,
      dy: aim.y / l,
      pose: this.handOpen ? 'open' : this.hold[side],
    };
    this.arms[side] = arm;
    this.arm(g, arm);
  }

  /** How each hand is when it isn't waving. */
  readonly hold: Record<-1 | 1, HandPose> = { [-1]: 'relaxed', 1: 'relaxed' };
  private readonly arms: Partial<Record<-1 | 1, PosedArm>> = {};

  /** The middle of a hand: its palm, or what's in its fist. */
  palm(side: -1 | 1): { x: number; y: number } {
    const a = this.arms[side];
    if (!a) return { x: 0, y: 0 };
    return { x: a.hx + a.dx * 11, y: a.hy + a.dy * 11 };
  }

  /**
   * An arm again, over whatever it's holding (drawn after the figure): the very same arm
   * in the same place, so it's one arm in front of the thing.
   */
  drawArmOver(g: Graphics, side: -1 | 1): void {
    const a = this.arms[side];
    if (a) this.arm(g, a);
  }

  private arm(g: Graphics, a: PosedArm): void {
    const { sx, sy, ex, ey, hx, hy, isFar } = a;
    const { look } = this;
    // A jacket or cardigan has sleeves of its own; an apron or a waistcoat doesn't.
    const kind = look.over?.kind;
    const cover = kind === 'suit' || kind === 'cardigan' ? look.over!.color : look.top;
    const cloth = isFar ? shade(cover, 0.05) : cover;
    const line = shade(cover, 0.24);
    const skin = isFar ? shade(look.skin, 0.1) : look.skin;
    const b = Math.min(look.build, 1.3);
    const fl = Math.hypot(hx - ex, hy - ey) || 1;
    const ux = (hx - ex) / fl;
    const uy = (hy - ey) / fl;
    const side = sx < 0 ? -1 : 1;
    const hang = look.hanging ?? 0;
    const bare = look.sleeves === 'short' || look.sleeves === 'rolled';
    const bareLine = shade(look.skin, 0.24);
    if (bare) {
      this.limb(g, ex, ey, hx, hy, 9.4 * b, 7.6, bareLine);
      this.limb(g, ex, ey, hx, hy, 8.4 * b, 6.6, skin);
      if (look.tattoo && !isFar) {
        const at = (d: number): Pt => [ex + ux * d, ey + uy * d];
        blossom(g, ...at(26), 5, 0x4f7a88);
        g.moveTo(...at(36))
          .lineTo(...at(46))
          .stroke({ width: 2.4, color: 0x4f7a88, cap: 'round' });
        g.circle(...at(16), 2.6).fill(0x4f7a88);
      }
    } else if (hang) {
      // A kimono sleeve: a deep bag of cloth hanging from the forearm.
      const d = Math.sign(hx - ex) || -side;
      const outX = ex - d * (5 + 0.6 * Math.max(0, 30 - Math.abs(hx - ex)));
      const inX = hx + ux * 3;
      const low = Math.max(ey, hy) + hang;
      g.moveTo(ex - d * 6, ey - 11)
        .lineTo(inX, hy - 10)
        .lineTo(inX - d, low - 4)
        .quadraticCurveTo((outX + inX) / 2, low + 5, outX, low)
        .quadraticCurveTo(outX - d * 7, low - 8, outX - d * 4, ey)
        .closePath()
        .fill(cloth)
        .stroke({ width: 1.8, color: line, join: 'round' });
      if (look.pattern === 'flowers')
        for (const [u, v] of [
          [0.3, 0.3],
          [0.65, 0.55],
          [0.35, 0.8],
        ] as const)
          blossom(
            g,
            lerp(outX, inX, u),
            lerp(Math.max(ey, hy), low, v),
            5.4,
            look.patternColor ?? 0xffffff,
          );
      g.moveTo(inX - d * 1.5, hy - 8)
        .lineTo(inX - d * 2.5, low - 5)
        .stroke({ width: 3, color: shade(look.top, -0.55) });
    } else {
      this.limb(g, ex, ey, hx, hy, 11 * b, 9 * b, line);
      this.limb(g, ex, ey, hx, hy, 9.8 * b, 7.8 * b, cloth);
    }
    // The upper arm: its line starts a little way down, so the shoulder runs into the body.
    const from = 0.3;
    const mx = sx + (ex - sx) * from;
    const my = sy + (ey - sy) * from;
    const up = look.sleeves === 'short' ? 12.6 * b : 11.2 * b;
    this.limb(g, mx, my, ex, ey, up + 1, up - 0.4, line);
    this.limb(g, sx, sy, ex, ey, 12.4 * b, up - 1.6, cloth);
    if (!bare && !hang) this.limb(g, ex, ey, ex + ux * 14, ey + uy * 14, 9.6 * b, 9.3 * b, cloth);
    if (look.pattern === 'stripes' && cover === look.top)
      for (const t of [0.3, 0.52, 0.74, 0.96]) {
        const al = Math.hypot(ex - sx, ey - sy) || 1;
        const nx = (-(ey - sy) / al) * (up - 2.4);
        const ny = ((ex - sx) / al) * (up - 2.4);
        const px = sx + (ex - sx) * t;
        const py = sy + (ey - sy) * t;
        g.moveTo(px - nx, py - ny)
          .lineTo(px + nx, py + ny)
          .stroke({
            width: 4.4,
            color: isFar ? shade(look.patternColor!, 0.12) : look.patternColor!,
          });
      }
    if (look.sleeves === 'rolled') {
      const w = 9.4 * b + 1.2;
      const [px, py] = [ex + ux * 7, ey + uy * 7];
      this.limb(g, ex, ey, px, py, up - 1.6, w - 0.6, cloth);
      g.moveTo(px - uy * w, py + ux * w)
        .lineTo(px + uy * w, py - ux * w)
        .stroke({ width: 6, color: shade(cover, isFar ? 0.2 : 0.11) });
    }
    const cuff = !bare && !hang;
    if (cuff) {
      const w = 8.2 * b;
      g.moveTo(hx - ux * 2 - uy * w, hy - uy * 2 + ux * w)
        .lineTo(hx - ux * 2 + uy * w, hy - uy * 2 - ux * w)
        .stroke({ width: 5.5, color: kind === 'suit' ? look.top : shade(cover, 0.16) });
    }
    drawHand(g, a.pose, {
      x: hx,
      y: hy,
      ux: a.dx,
      uy: a.dy,
      // The thumb on top when the hand's level; else on the inside, toward the body (or,
      // waving, the head).
      thumb: Math.abs(a.dx) > 0.75 ? (a.dx > 0 ? -1 : 1) : -a.dy * side > 0 ? -1 : 1,
      skin,
      line: shade(look.skin, 0.34),
      scale: (look.size < 0.7 ? 1.14 : 1.04) * Math.min(b, 1.14),
      cuffed: cuff || hang > 0,
    });
  }

  protected override drawNeckAndScarf(g: Graphics, _front: boolean, y0: number): void {
    const { look } = this;
    const nk = 9.8 * Math.hypot(this.c, 0.9 * this.s) * Math.min(look.build, 1.24);
    const nx = this.px(0, 2);
    const Y = COLLAR_Y + y0;
    if (look.hairStyle === 'long') this.longHair(g, y0);
    g.roundRect(nx - nk, HEAD_Y + 8 + y0, nk * 2, COLLAR_Y - HEAD_Y + 3, 6).fill(
      shade(look.skin, 0.1),
    );
    const kind = look.over?.kind;
    if (kind === 'wrap' || kind === 'hakama') {
      // The collar stands off the nape, then runs down into the crossing (drawn with the robe).
      const bx = this.px(0, FRONT) * Math.min(1.1, look.build) * 0.4;
      const bk = Math.hypot(this.c, DEPTH * this.s) * look.build;
      for (const e of [-1, 1])
        g.moveTo(nx + e * (nk + 0.5), Y - 9)
          .lineTo(bx + e * 12.5 * bk, Y - 1)
          .stroke({ width: 7.5, color: shade(look.top, 0.2) });
      return;
    }
    const k = Math.hypot(this.c, 0.75 * this.s) * Math.min(look.build, 1.2);
    const cx = this.px(0, 14) * Math.min(1.1, look.build);
    const own = look.neckColor ?? shade(look.top, -0.25);
    switch (look.neck) {
      case 'crew':
        g.moveTo(nx - nk - 3, Y - 4)
          .quadraticCurveTo(cx, Y + 14, nx + nk + 3, Y - 4)
          .stroke({ width: 6, color: shade(look.top, 0.14), cap: 'round' });
        return;
      case 'scarf': {
        // Wound once round, an end hanging.
        const e = this.s >= 0 ? -1 : 1;
        g.poly([
          cx + e * 5,
          Y + 4,
          cx + e * 18,
          Y + 3,
          cx + e * 21,
          Y + 46,
          cx + e * 8,
          Y + 48,
        ]).fill(shade(own, 0.13));
        for (const d of [10, 14, 18]) g.moveTo(cx + e * d, Y + 46).lineTo(cx + e * d, Y + 53);
        g.stroke({ width: 2, color: shade(own, 0.13) });
        g.moveTo(nx - nk - 5, Y - 5)
          .quadraticCurveTo(cx, Y + 15, nx + nk + 5, Y - 5)
          .stroke({ width: 15, color: own, cap: 'round' });
        g.moveTo(nx - nk - 4, Y - 3)
          .quadraticCurveTo(cx, Y + 13, nx + nk + 2, Y - 2)
          .stroke({ width: 1.8, color: shade(own, 0.2), cap: 'round' });
        return;
      }
      default:
    }
    // The shirt's collar, folded over: two leaves lying on the shoulders (they start below
    // the shoulder line, so they never float off it), the throat between them.
    const leaf = look.neckColor !== undefined ? shade(look.top, -0.3) : own;
    if (look.neck === 'tie') {
      g.poly([
        cx - 3.5,
        Y + 15,
        cx + 3.5,
        Y + 15,
        cx + 6.5,
        Y + 62,
        cx,
        Y + 72,
        cx - 6.5,
        Y + 62,
      ]).fill(own);
      for (const d of [28, 41, 54]) g.moveTo(cx - 5, Y + d).lineTo(cx + 5, Y + d - 6);
      g.stroke({ width: 2, color: shade(own, -0.35) });
      g.poly([cx - 5, Y + 8, cx + 5, Y + 8, cx + 3, Y + 17, cx - 3, Y + 17]).fill(shade(own, 0.14));
      if (look.over?.trim !== undefined)
        g.poly([cx - 9, Y + 50, cx, Y + 52, cx + 9, Y + 50, cx + 12, Y + 76, cx - 12, Y + 76]).fill(
          look.over.trim,
        );
    }
    for (const e of [-1, 1])
      g.moveTo(nx + e * (nk - 0.5), Y - 8)
        .quadraticCurveTo(nx + e * (nk + 3), Y - 2, e * 17 * k, Y + 3)
        .lineTo(cx + e * 12 * k, Y + 18)
        .quadraticCurveTo(cx + e * 5 * k, Y + 14, cx, Y + 9)
        .quadraticCurveTo(nx + e * nk * 0.85, Y + 4, nx + e * (nk - 0.5), Y - 8)
        .fill(leaf)
        .stroke({ width: 1.4, color: shade(look.top, 0.26), join: 'round' });
    if (look.neck === 'bowtie') {
      for (const e of [-1, 1])
        g.moveTo(cx, Y + 10)
          .quadraticCurveTo(cx + e * 9, Y - 1, cx + e * 17, Y + 2)
          .quadraticCurveTo(cx + e * 14, Y + 10, cx + e * 17, Y + 19)
          .quadraticCurveTo(cx + e * 9, Y + 20, cx, Y + 11)
          .fill(own);
      g.roundRect(cx - 4, Y + 5.5, 8, 10, 3).fill(shade(own, 0.2));
    }
  }

  private longHair(g: Graphics, y0: number): void {
    const { look } = this;
    const hx = this.px(0, -8);
    const y = HEAD_Y + y0 + (look.stoop ?? 0);
    g.moveTo(hx - 28, y - 14)
      .bezierCurveTo(hx - 34, y + 14, hx - 33, y + 40, hx - 27, y + 66)
      .quadraticCurveTo(hx, y + 74, hx + 27, y + 66)
      .bezierCurveTo(hx + 33, y + 40, hx + 34, y + 14, hx + 28, y - 14)
      .fill(shade(look.hair, 0.16));
  }

  protected override drawFace(g: Graphics, y: number, blink: boolean): void {
    // Scaled up about the chin (children's more so), undoing the body's stretch.
    const { look } = this;
    const k = look.head ?? 1.1;
    const kx = k / (look.wide ?? 1);
    const ky = k / (look.tall ?? 1);
    const chin = y + 31 + (look.stoop ?? 0);
    g.save().transform(kx, 0, 0, ky, 0, chin - (y + 31) * ky);
    this.expression.blink = blink;
    drawHead(g, look, new Turned(this.c, this.s), y, this.expression);
    g.restore();
  }
}
