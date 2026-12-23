import { Container, Graphics } from 'pixi.js';
import { shade } from '../palette';
import type { Look } from './cast';
import { blossom } from './face';

const FRAME = 0x3b4048;
const EYE = 0x2a1d18;
const LIP = 0xa65f52;

/** A walker's head in profile, facing right, its neck at the origin. */
export interface ProfileHead {
  root: Container;
  /** Squashed to blink. */
  eye: Container;
  /** The mouth when they're pleased to see Miwa (fades in). */
  grin: Graphics;
}

export function profileHead(look: Look): ProfileHead {
  const root = new Container();
  const { skin, hair } = look;
  const f = look.face ?? {};
  const dark = shade(skin, 0.12);
  const behind = new Graphics();
  hairBehind(behind, look);
  const face = new Graphics()
    .poly([-9, 6, 9, 6, 10, -24, -8, -25])
    .fill(dark)
    .ellipse(2, -50, 30, 32)
    .fill(skin)
    .moveTo(14, -78)
    .bezierCurveTo(24, -76, 30, -68, 30, -60)
    .bezierCurveTo(30, -55, 31, -52, 32, -49)
    .bezierCurveTo(35, -46, 38, -43.5, 38, -41.5)
    .bezierCurveTo(37.5, -39, 34.5, -38.5, 32.5, -38.5)
    .bezierCurveTo(33.4, -36, 34, -35, 33.6, -33.4)
    .lineTo(32.4, -32)
    .bezierCurveTo(33.8, -31, 34, -28.6, 32.4, -27.6)
    .bezierCurveTo(31.6, -25, 32.2, -21, 28.6, -19)
    .bezierCurveTo(22, -16, 12, -18, 2, -24)
    .lineTo(0, -50)
    .fill(skin)
    .ellipse(18, -37, 7, 4.6)
    .fill({ color: 0xec9c8a, alpha: 0.42 })
    .moveTo(32.6, -31.8)
    .quadraticCurveTo(28.6, -29.4, 25.6, -33.4)
    .stroke({ width: 2, color: LIP, cap: 'round' })
    .moveTo(16, -61)
    .quadraticCurveTo(22, -64.5, 28.5, -61)
    .stroke({ width: 2.6, color: shade(hair, 0.1), cap: 'round' });
  const grin = new Graphics()
    .moveTo(34, -33.5)
    .quadraticCurveTo(27, -33, 22, -36)
    .bezierCurveTo(21, -27, 28, -23, 33, -27.5)
    .closePath()
    .fill(0x6e3a3a)
    .moveTo(33.4, -33)
    .quadraticCurveTo(27, -32.6, 23, -35)
    .lineTo(24.5, -31.4)
    .quadraticCurveTo(29, -29.6, 33.4, -30.4)
    .fill(0xfdf8ee);
  grin.alpha = 0;
  const eye = new Container();
  eye.position.set(22, -49);
  const eg = new Graphics().ellipse(1, 0, 3.5, 4.5).fill(EYE).circle(2.2, -1.7, 1.4).fill(0xffffff);
  if (f.eyes === 'lashes')
    eg.moveTo(1, -4.4)
      .quadraticCurveTo(4, -5.2, 6.4, -4.2)
      .stroke({ width: 1.7, color: EYE, cap: 'round' });
  eye.addChild(eg);
  if (look.glasses === 'sun') eye.visible = false;
  const over = new Graphics();
  hairOver(over, look);
  over.ellipse(-4, -44, 4.8, 7.7).fill(dark); // ear
  if (f.earrings !== undefined) over.circle(-4, -34, 2.8).fill(f.earrings);
  if (f.moustache)
    over
      .moveTo(37, -39)
      .bezierCurveTo(30, -42, 20, -39, 18, -28)
      .bezierCurveTo(25, -28, 32, -30, 36, -33)
      .closePath()
      .fill(hair);
  hat(over, look);
  glasses(over, look);
  if (look.tucked === 'ribbon') {
    const c = look.tuckedColor ?? 0x7a6fb0;
    over
      .poly([-29, -68, -52, -86, -56, -62])
      .poly([-29, -68, -46, -45, -54, -58])
      .fill(c)
      .poly([-30, -66, -43, -30, -32, -26, -26, -60])
      .fill(shade(c, 0.14))
      .roundRect(-35, -74, 10, 13, 4)
      .fill(shade(c, 0.2));
  }
  if (look.headphones !== undefined)
    over
      .moveTo(-4, -44)
      .bezierCurveTo(-9, -72, -8, -90, 0, -97)
      .stroke({ width: 5.5, color: shade(look.headphones, 0.12), cap: 'round' })
      .circle(-4, -45, 12)
      .fill(look.headphones)
      .circle(-4, -45, 6.5)
      .fill(0x3a3f4a);
  if (look.earpiece)
    over
      .circle(-3, -45, 2.6)
      .fill(0xf0efe8)
      .moveTo(-4, -42)
      .bezierCurveTo(-13, -36, -3, -30, -11, -24)
      .bezierCurveTo(-17, -18, -7, -14, -12, -6)
      .stroke({ width: 1.6, color: 0xf0efe8 });
  root.addChild(behind, face, grin, eye, over);
  if (look.toast)
    root.addChild(
      new Graphics()
        .moveTo(29, -34)
        .lineTo(46, -43)
        .bezierCurveTo(56, -47, 61, -38, 56, -33)
        .lineTo(60, -21)
        .lineTo(38, -13)
        .lineTo(35, -23)
        .closePath()
        .fill(0xf0d6a0)
        .stroke({ width: 3.4, color: 0xb88245, join: 'round' })
        .roundRect(44, -34, 9, 8, 2)
        .fill(0xf8ecc0),
    );
  return { root, eye, grin };
}

function hairBehind(g: Graphics, look: Look): void {
  const { hair } = look;
  const c = shade(hair, 0.12);
  switch (look.hairStyle) {
    case 'long':
      g.moveTo(-8, -80)
        .bezierCurveTo(-38, -80, -40, -44, -36, -20)
        .bezierCurveTo(-35, 0, -36, 20, -28, 34)
        .bezierCurveTo(-18, 28, -10, 6, -6, -20)
        .closePath()
        .fill(c);
      break;
    case 'wavy':
      g.moveTo(-4, -82)
        .bezierCurveTo(-42, -82, -34, -52, -40, -38)
        .bezierCurveTo(-48, -22, -34, -14, -40, 0)
        .bezierCurveTo(-46, 14, -28, 22, -20, 14)
        .bezierCurveTo(-8, 10, -8, -6, -2, -22)
        .closePath()
        .fill(c);
      break;
    case 'bun':
      if (look.hat !== 'kerchief') g.circle(-31, -62, 14).fill(c);
      break;
    default:
  }
}

function hairOver(g: Graphics, look: Look): void {
  const { hair, hairStyle } = look;
  if (hairStyle === 'bob')
    g.moveTo(31, -66)
      .bezierCurveTo(28, -94, -34, -98, -36, -52)
      .bezierCurveTo(-37, -38, -36, -26, -32, -17)
      .quadraticCurveTo(-14, -11, -1, -17)
      .bezierCurveTo(4, -30, 4, -44, 6, -55)
      .bezierCurveTo(14, -56, 24, -57, 31, -66)
      .fill(hair);
  else
    g.moveTo(30, -63)
      .bezierCurveTo(28, -92, -32, -96, -33, -52)
      .bezierCurveTo(-33, -38, -27, -28, -17, -25)
      .bezierCurveTo(-13, -32, -12, -38, -11, -44)
      .bezierCurveTo(-4, -50, 2, -56, 5, -64)
      .bezierCurveTo(14, -64, 23, -67, 30, -63)
      .fill(hair);
  g.moveTo(-22, -70)
    .bezierCurveTo(-10, -84, 8, -85, 19, -76)
    .stroke({ width: 2.6, color: shade(hair, -0.14), alpha: 0.7, cap: 'round' });
  if (hairStyle === 'messy' && !look.hat)
    for (const p of [
      [-31, -50, -47, -60, -27, -70],
      [-28, -64, -40, -82, -14, -80],
      [-16, -76, -19, -96, 3, -82],
      [2, -80, 10, -96, 19, -74],
      [16, -68, 38, -72, 29, -57],
    ])
      g.poly(p).fill(hair);
  if (hairStyle === 'messy' && look.hat)
    g.poly([16, -66, 37, -56, 30, -70]).poly([4, -66, 19, -54, 16, -68]).fill(hair);
}

function hat(g: Graphics, look: Look): void {
  if (!look.hat) return;
  const c = look.hatColor ?? 0x5f7d78;
  const dark = shade(c, 0.18);
  switch (look.hat) {
    case 'beanie':
      g.moveTo(32, -64)
        .bezierCurveTo(30, -108, -36, -108, -35, -58)
        .closePath()
        .fill(c)
        .poly([-37, -64, 33, -73, 34, -60, -36, -50])
        .fill(dark);
      for (let i = 0; i < 7; i++)
        g.moveTo(-30 + i * 9.4, -62 - i * 1.2).lineTo(-29.5 + i * 9.4, -53 - i * 1.4);
      g.stroke({ width: 1.4, color: shade(c, 0.32), alpha: 0.7 });
      break;
    case 'sunhat':
      g.moveTo(-31, -67)
        .bezierCurveTo(-33, -112, 29, -114, 30, -73)
        .closePath()
        .fill(c)
        .poly([-32, -66, 31, -73, 31, -82, -32, -76])
        .fill(look.neckColor ?? dark)
        .moveTo(-62, -56)
        .bezierCurveTo(-40, -74, 34, -84, 63, -66)
        .bezierCurveTo(40, -62, -30, -52, -62, -56)
        .fill(shade(c, -0.1));
      break;
    case 'beret':
      g.moveTo(31, -68)
        .bezierCurveTo(36, -88, 4, -102, -24, -94)
        .bezierCurveTo(-52, -86, -52, -62, -34, -58)
        .quadraticCurveTo(-2, -72, 31, -68)
        .fill(c)
        .moveTo(-3, -97)
        .lineTo(-1, -105)
        .stroke({ width: 3, color: dark, cap: 'round' })
        .moveTo(31, -69)
        .quadraticCurveTo(-2, -73, -34, -59)
        .stroke({ width: 4, color: dark, cap: 'round' });
      break;
    case 'kerchief':
      // Over the head, tied under the chin.
      g.moveTo(27, -72)
        .bezierCurveTo(16, -100, -42, -100, -39, -50)
        .bezierCurveTo(-38, -32, -30, -18, -14, -12)
        .lineTo(16, -14)
        .bezierCurveTo(4, -28, 2, -52, 27, -72)
        .fill(c)
        .poly([12, -17, 27, -7, 21, 3])
        .poly([12, -17, 13, 6, 5, 3])
        .fill(dark);
      for (const [x, y] of [
        [-26, -66],
        [-10, -80],
        [-28, -44],
        [-12, -58],
        [-14, -34],
        [8, -78],
      ] as const)
        g.circle(x, y, 2.6).fill(shade(c, -0.55));
      break;
    case 'flatcap':
      g.moveTo(34, -67)
        .bezierCurveTo(28, -96, -30, -102, -38, -70)
        .bezierCurveTo(-40, -62, -34, -56, -30, -56)
        .quadraticCurveTo(4, -66, 34, -67)
        .fill(c)
        .moveTo(20, -69)
        .quadraticCurveTo(44, -72, 52, -61)
        .quadraticCurveTo(36, -60, 20, -64)
        .fill(dark)
        .circle(12, -77, 5)
        .fill(0xe0c56a);
      break;
    default:
  }
}

function glasses(g: Graphics, look: Look): void {
  if (!look.glasses) return;
  if (look.glasses === 'sun') {
    g.moveTo(14, -55)
      .lineTo(33, -56)
      .quadraticCurveTo(33, -43, 25, -42)
      .quadraticCurveTo(15, -42, 14, -55)
      .fill(0x23262e)
      .moveTo(18, -51)
      .lineTo(23, -52)
      .stroke({ width: 1.6, color: 0x8d95a5, cap: 'round' })
      .moveTo(15, -53)
      .lineTo(-4, -49)
      .stroke({ width: 2.6, color: 0x23262e });
    return;
  }
  const r = look.glasses === 'big' ? 9 : 7.6;
  g.ellipse(23, -49, r * 0.92, r)
    .moveTo(23 - r * 0.92, -50)
    .lineTo(-3, -49)
    .stroke({ width: 2, color: FRAME });
}

/** Body space (hip at 0, facing right): the torso and what's worn on it. */
export function profileTorso(look: Look, h: number): Graphics {
  const { top, build: b, over } = look;
  const flare = h > 40 ? (over?.kind === 'hakama' ? 38 : 34) : 25;
  const X = (x: number) => x * b;
  const shape = (g: Graphics) =>
    g
      .moveTo(X(-10), -147)
      .bezierCurveTo(X(-16), -146, X(-20), -141, X(-21), -132)
      .bezierCurveTo(X(-21.5), -116, X(-21.5), -90, X(-21), -72)
      .bezierCurveTo(X(-21), -58, X(-23), -30, X(-flare), h);
  const outer = over?.kind === 'suit' ? over.color : top;
  const g = shape(new Graphics())
    .quadraticCurveTo(0, h + 5, X(flare), h)
    .bezierCurveTo(X(24), -34, X(20), -50, X(20), -66)
    .bezierCurveTo(X(21), -82, X(28), -90, X(27), -106)
    .bezierCurveTo(X(26), -124, X(20), -140, X(14), -146)
    .bezierCurveTo(X(6), -150, X(-4), -150, X(-10), -147)
    .fill(outer);
  // Pattern: rows round the body.
  const pc = look.patternColor ?? 0xffffff;
  const front = (y: number) =>
    X(
      y < -70 ? 25 - Math.abs(y + 104) * 0.1 : 21 + Math.max(0, (y + 60) / (h + 60)) * (flare - 21),
    );
  const rear = (y: number) => X(-21 - Math.max(0, (y + 50) / (h + 50)) * (flare - 21));
  const low = over?.kind === 'hakama' ? -70 : h;
  if (look.pattern === 'stripes')
    for (let y = -128; y < low - 4; y += 16)
      g.moveTo(rear(y), y)
        .quadraticCurveTo(0, y + 5, front(y), y)
        .stroke({ width: 5, color: pc });
  if (look.pattern === 'checks') {
    for (let y = -128; y < low - 4; y += 17)
      g.moveTo(rear(y), y).quadraticCurveTo(0, y + 5, front(y), y);
    for (const f of [0.2, 0.45, 0.7])
      g.moveTo(rear(-130) + (front(-130) - rear(-130)) * f, -136)
        .lineTo(rear(-60) + (front(-60) - rear(-60)) * f, -60)
        .lineTo(rear(low) + (front(low) - rear(low)) * f, low);
    g.stroke({ width: 2.4, color: pc, alpha: 0.75 });
  }
  if (over?.kind === 'hakama') {
    const c = over.color;
    g.moveTo(X(-23), -74)
      .bezierCurveTo(X(-26), -30, X(-34), 0, X(-flare - 3), h)
      .quadraticCurveTo(0, h + 6, X(flare + 4), h)
      .bezierCurveTo(X(32), 0, X(26), -30, X(22), -74)
      .fill(c);
    for (const f of [-0.6, -0.2, 0.2, 0.6])
      g.moveTo(X(f * 21), -66).quadraticCurveTo(X(f * 27), -10, X(f * (flare + 2)), h + 2);
    g.stroke({ width: 2.4, color: shade(c, 0.24) });
    g.poly([X(-24), -80, X(24), -82, X(24), -68, X(-24), -66]).fill(over.trim ?? c);
    g.poly([X(22), -78, X(34), -88, X(33), -70])
      .poly([X(22), -72, X(31), -48, X(22), -48])
      .fill(over.trim ?? c);
    // The kimono's collar, crossed at the front.
    g.moveTo(X(-6), -148)
      .quadraticCurveTo(X(14), -130, X(23), -98)
      .stroke({ width: 10, color: 0xfbf8f2, cap: 'round' });
    g.moveTo(X(-8), -147)
      .quadraticCurveTo(X(11), -128, X(20), -96)
      .stroke({ width: 6, color: shade(top, 0.22), cap: 'round' });
  } else if (over?.kind === 'suit') {
    // Shirt front and lapel.
    g.moveTo(X(4), -148)
      .lineTo(X(15), -146)
      .bezierCurveTo(X(22), -138, X(27), -122, X(27), -104)
      .lineTo(X(20), -88)
      .closePath()
      .fill(top);
    g.moveTo(X(-2), -149)
      .lineTo(X(7), -147)
      .lineTo(X(21), -86)
      .lineTo(X(9), -112)
      .lineTo(X(13), -118)
      .lineTo(X(2), -126)
      .closePath()
      .fill(shade(over.color, -0.12))
      .stroke({ width: 1.3, color: shade(over.color, 0.3), join: 'round' });
    g.moveTo(X(20), -86)
      .quadraticCurveTo(X(18), -50, X(flare - 5), h)
      .stroke({ width: 2, color: shade(over.color, 0.26) });
    g.circle(X(18), -76, 2.6).fill(shade(over.color, 0.4));
  } else {
    g.moveTo(X(13), -140)
      .bezierCurveTo(X(24), -116, X(20), -84, X(16), -66)
      .lineTo(X(flare - 8), h)
      .stroke({ width: 2, color: shade(top, 0.24) });
    if (h > 40 && !look.pattern) {
      // A belted coat.
      g.poly([X(-22), -70, X(21), -72, X(21), -62, X(-22), -60]).fill(shade(top, 0.2));
      g.roundRect(X(9), -74, 11, 15, 2).stroke({ width: 2.4, color: 0xc9a657 });
    }
  }
  // Shade down the back.
  shape(g)
    .lineTo(X(-flare + 12), h)
    .bezierCurveTo(X(-14), -30, X(-14), -60, X(-15), -128)
    .closePath()
    .fill({ color: 0x2b2340, alpha: 0.13 });
  neckwear(g, look, X);
  return g;
}

function neckwear(g: Graphics, look: Look, X: (x: number) => number): void {
  const c = look.neckColor ?? shade(look.top, -0.18);
  if (look.over?.kind === 'hakama') return;
  if (look.neck === 'scarf') {
    g.poly([X(6), -146, X(19), -144, X(25), -98, X(13), -96]).fill(shade(c, 0.14));
    g.moveTo(X(-11), -149)
      .quadraticCurveTo(X(2), -141, X(15), -148)
      .stroke({ width: 16, color: c, cap: 'round' });
    g.moveTo(X(-12), -147)
      .quadraticCurveTo(X(2), -138, X(16), -146)
      .stroke({ width: 1.8, color: shade(c, 0.2) });
    return;
  }
  if (look.neck === 'tie') {
    g.moveTo(X(-10), -153)
      .lineTo(X(15), -153)
      .lineTo(X(17), -142)
      .lineTo(X(-11), -143)
      .closePath()
      .fill(look.top);
    return;
  }
  g.roundRect(X(-13), -153, X(28), 13, 6).fill(
    shade(look.top, look.neck === 'crew' ? 0.14 : -0.18),
  );
}

/** What's slung on their back (body space), behind the torso. */
export function profilePack(look: Look): Graphics {
  const g = new Graphics();
  if (look.carries === 'cello') {
    const c = 0x5a4f6a;
    // A case the shape of what's in it, taller than she is.
    g.moveTo(-34, 74)
      .bezierCurveTo(-86, 74, -92, 18, -66, 2)
      .bezierCurveTo(-58, -8, -60, -22, -68, -30)
      .bezierCurveTo(-88, -52, -76, -92, -50, -98)
      .lineTo(-52, -214)
      .quadraticCurveTo(-42, -228, -31, -214)
      .lineTo(-28, -98)
      .bezierCurveTo(-14, -92, -14, 70, -34, 74)
      .fill(c)
      .stroke({ width: 3, color: shade(c, 0.25), join: 'round' });
    g.moveTo(-62, 52)
      .bezierCurveTo(-76, 38, -72, 14, -56, 4)
      .stroke({ width: 4, color: shade(c, -0.22), cap: 'round' });
    for (const [x, y, k] of [
      [-52, 34, 0xe0c56a],
      [-58, -58, 0x7fb0a8],
      [-41, -70, 0xe6b8cf],
    ] as const)
      g.circle(x, y, 9).fill(k).circle(x, y, 4.5).fill(shade(k, 0.25));
    return g;
  }
  if (look.backpack === undefined) return g;
  const c = look.backpack;
  g.roundRect(-54, -138, 38, 82, 14).fill(c);
  g.roundRect(-59, -100, 19, 36, 8).fill(shade(c, 0.16));
  g.roundRect(-52, -138, 34, 22, 10).fill(shade(c, -0.12));
  g.moveTo(-50, -60).lineTo(-52, -44).stroke({ width: 1.6, color: 0xd8d2c0 });
  blossom(g, -52, -40, 5.5, 0xe0c05a);
  if (look.carries === 'skateboard') {
    g.roundRect(-72, -152, 13, 112, 7).fill(0x7a6fb0);
    g.roundRect(-72, -124, 13, 9, 0).fill(0xe0c05a);
    for (const y of [-134, -62])
      g.circle(-77, y, 6.5).fill(0xf0ead8).circle(-77, y, 2.4).fill(0x5a6070);
    for (const y of [-112, -80])
      g.moveTo(-73, y)
        .lineTo(-46, y)
        .stroke({ width: 3.6, color: shade(c, 0.3) });
  }
  return g;
}

/** What hangs from (or rides on) the near hand; origin at the grip. */
export function profileBag(g: Graphics, look: Look): void {
  switch (look.held) {
    case 'briefcase':
      g.roundRect(-8, 0, 16, 10, 4)
        .stroke({ width: 3.5, color: 0x3a2f2a })
        .roundRect(-32, 8, 64, 43, 5)
        .fill(0x6b5240)
        .rect(-32, 23, 64, 3)
        .fill(0x4d3a2d)
        .roundRect(-4, 20, 8, 8, 2)
        .fill(0xc9a657);
      // A page trying to get away.
      g.poly([22, 9, 41, 1, 45, 13, 30, 20]).fill(0xf6f2e6);
      break;
    case 'tote':
      for (const [dx, a] of [
        [-9, -0.12],
        [2, 0.05],
      ] as const)
        g.moveTo(dx, 28)
          .lineTo(dx + a * 70, -26)
          .stroke({ width: 10, color: 0xc79a58, cap: 'round' });
      for (const e of [-5, 2, 9]) g.moveTo(14, 26).quadraticCurveTo(14 + e, 6, 16 + e * 1.8, -6);
      g.stroke({ width: 5, color: 0x7aa06a, cap: 'round' });
      g.poly([-23, 22, 23, 22, 27, 72, -27, 72]).fill(0xe9e0cc);
      g.moveTo(-14, 24).quadraticCurveTo(0, -20, 14, 24).stroke({ width: 3.6, color: 0xcfc2a6 });
      blossom(g, 0, 47, 11, 0x7d9a6a);
      break;
    case 'strappedbooks':
      for (const [y, h, w, c] of [
        [12, 13, 50, 0x5f7f96],
        [25, 10, 44, 0xc9b06a],
        [35, 14, 52, 0x7c6a9c],
      ] as const) {
        g.roundRect(-w / 2, y, w, h, 2).fill(c);
        g.rect(-w / 2 + 6, y + 2.4, w - 6, h - 4.8).fill(0xf4ecd8);
      }
      g.rect(-13, 11, 4, 39).rect(9, 11, 4, 39).fill(0x4f3b2f);
      g.moveTo(-11, 12).quadraticCurveTo(0, -12, 11, 12).stroke({ width: 4, color: 0x4f3b2f });
      break;
    default:
  }
}

/** The courier's tower of parcels, on his forearms (body space); `sway` tips the top. */
export function parcels(g: Graphics, x: number, y: number, sway: number): void {
  let base = y;
  for (const [i, [w, h, c, tape]] of (
    [
      [92, 46, 0xc6a478, 0xe9dcbc],
      [74, 38, 0xb59266, 0x7fb0a8],
      [56, 32, 0xcfb088, 0x9a86c0],
      [38, 24, 0xbd9a6c, 0xe0c56a],
    ] as const
  ).entries()) {
    const dx = sway * i * i * 1.5 + (i % 2 ? 4 : -2);
    const top = base - h;
    g.roundRect(x - w / 2 + dx, top, w, h, 3)
      .fill(c)
      .rect(x - 6 + dx, top, 12, h)
      .fill(tape)
      .roundRect(x - w / 2 + dx, top, w, h, 3)
      .stroke({ width: 1.8, color: shade(c, 0.24) });
    if (i < 2) g.roundRect(x + w * 0.16 + dx, top + 8, w * 0.24, 12, 1.5).fill(0xf6f2e6);
    base = top;
  }
}
