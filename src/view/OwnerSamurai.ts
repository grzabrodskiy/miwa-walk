import { Container, Graphics } from 'pixi.js';
import type { FootGeometry } from './rig/gait';
import type { Limb, LimbShape } from './rig/limb';
import type { SideLayers } from './OwnerView';
import { PALETTE } from './palette';

const S = PALETTE.samurai;

/**
 * His limbs: broad kimono sleeves (tied back with a tasuki cord) over bare, thick
 * forearms; wide hakama legs that flare toward the ankle. Same bones as hers.
 */
export const SAMURAI_LIMBS: Record<'nearLeg' | 'farLeg' | 'nearArm' | 'farArm', LimbShape> = {
  nearLeg: { widths: [50, 44, 50], bulge: [2, 1], color: S.hakama },
  farLeg: { widths: [50, 44, 50], bulge: [2, 1], color: S.hakamaShade },
  nearArm: {
    widths: [31, 25, 19],
    bulge: [1, 5],
    color: S.kimono,
    rim: S.kimonoRim,
    lowerColor: S.skin,
  },
  farArm: {
    widths: [30, 24, 18],
    bulge: [1, 5],
    color: S.kimonoShade,
    rim: S.kimonoRim,
    lowerColor: S.skinShade,
  },
};

export interface SideParts {
  nearLeg: Limb;
  farLeg: Limb;
  nearArm: Limb;
  farArm: Limb;
  nearShoe: Container;
  farShoe: Container;
  head: Container;
  eyes: Container;
  /** Swings with acceleration (her bob; his headband tails). */
  hair: Container;
  umbrellaFist: Container;
  foot: FootGeometry;
}

/**
 * The samurai in profile, facing right, hip joint at the origin (same body space as
 * hers): a big, bald man with a white hachimaki, a short black beard, an indigo
 * kimono over a charcoal hakama, an ochre obi with a katana through it on the far
 * hip, tabi socks and straw sandals.
 */
export function buildSamuraiSide(p: SideParts): SideLayers {
  // Tabi and zori (ankle at the origin, ground at y = ankleHeight).
  const { heel, toe, ankleHeight: g } = p.foot;
  for (const [shoe, sock] of [
    [p.nearShoe, S.tabi],
    [p.farShoe, S.tabiShade],
  ] as const) {
    shoe.addChild(
      new Graphics()
        .roundRect(-heel - 2, g - 3, heel + toe + 4, 5, 2.5)
        .fill(S.straw) // the sandal's straw sole
        .moveTo(-heel, g - 3)
        .lineTo(toe - 5, g - 3)
        .quadraticCurveTo(toe + 1, g - 3, toe, g - 8)
        .bezierCurveTo(toe - 1, g - 13, toe - 12, g - 14, 9, -5)
        .lineTo(8, -15)
        .lineTo(-9, -15)
        .quadraticCurveTo(-heel - 2, -6, -heel, g - 3)
        .closePath()
        .fill(sock)
        .moveTo(toe - 9, g - 11)
        .lineTo(toe - 6, g - 4)
        .stroke({ width: 1.2, color: S.tabiShade === sock ? 0xbdb5a4 : S.tabiShade }) // split toe
        .moveTo(toe - 7, g - 3)
        .quadraticCurveTo(toe - 14, g - 13, 6, g - 9)
        .stroke({ width: 2.6, color: S.thong, cap: 'round' }), // thong strap
    );
  }
  // Hakama hems: a darker turned edge round each ankle.
  for (const [leg, color] of [
    [p.nearLeg, S.hakamaShade],
    [p.farLeg, S.pleat],
  ] as const) {
    leg.end.addChild(new Graphics().roundRect(-7, -25.5, 9, 51, 4).fill(color));
    // A pleat running down each leg.
    leg.upper.addChild(
      new Graphics().moveTo(10, -4).lineTo(88, -2).stroke({ width: 1.6, color: S.pleat }),
    );
    leg.lower.addChild(
      new Graphics().moveTo(4, -3).lineTo(84, -5).stroke({ width: 1.6, color: S.pleat }),
    );
  }

  // Bare fists: the near one round the leash loop, thumb on top; the far one loose.
  const fist = (gfx: Graphics, skin: number, shade: number) =>
    gfx
      .roundRect(2, -10, 18, 20, 8)
      .fill(skin)
      .ellipse(11, -9, 7.5, 4.2)
      .fill(skin) // thumb
      .moveTo(9, 1)
      .lineTo(18, 1)
      .moveTo(9, 5)
      .lineTo(17, 5)
      .stroke({ width: 1.3, color: shade, cap: 'round' }); // fingers
  p.nearArm.end.addChild(fist(new Graphics(), S.skin, S.skinShade));
  p.farArm.end.addChild(
    new Graphics()
      .roundRect(1, -8.5, 17, 17, 7)
      .fill(S.skinShade)
      .roundRect(12, -6.5, 10, 13, 5)
      .fill(S.skinShade)
      .ellipse(9, -7.5, 6.5, 3.6)
      .fill(S.skinShade),
  );
  p.umbrellaFist.addChild(
    new Graphics()
      .roundRect(-6, -10.5, 24, 21, 8)
      .fill(S.skinShade) // closed hand
      .circle(18.5, -5, 3.9)
      .circle(19, 0, 3.9)
      .circle(18.5, 5, 3.7)
      .fill(S.skinShade) // knuckles
      .ellipse(10, -9, 7, 3.8)
      .fill(S.skin) // thumb over the handle
      .moveTo(14, -6.5)
      .lineTo(14, 7)
      .stroke({ width: 1.2, color: 0xa06f50, cap: 'round' }),
  );
  // Sleeves tied back: the cloth bunches at the elbow, held by the tasuki cord.
  for (const [arm, cloth] of [
    [p.nearArm, S.kimono],
    [p.farArm, S.kimonoShade],
  ] as const) {
    arm.upper.addChild(
      new Graphics()
        .moveTo(18, -11)
        .quadraticCurveTo(30, -6, 40, -12)
        .moveTo(26, 12)
        .quadraticCurveTo(38, 7, 50, 12)
        .stroke({ width: 1.5, color: S.kimonoRim, alpha: 0.6, cap: 'round' }) // folds
        .moveTo(54, -15)
        .lineTo(56, 15)
        .stroke({ width: 3.2, color: S.band, cap: 'round' }), // the cord round the sleeve
    );
    arm.lower.addChild(
      new Graphics()
        .roundRect(-12, -15.5, 15, 31, 7)
        .fill(S.kimonoRim)
        .roundRect(-11, -14.5, 13, 29, 6)
        .fill(cloth), // the sleeve's rolled end over the elbow
    );
  }

  // Kimono and hakama, side on. A broad back and a deep chest; the obi at the waist.
  const torso = new Graphics()
    // Hakama: from the waist, stiff board at the back, flaring over the hips.
    .moveTo(-29, -66)
    .lineTo(-40, 30)
    .lineTo(-46, 50)
    .bezierCurveTo(-16, 55, 16, 55, 44, 50)
    .lineTo(32, -10)
    .bezierCurveTo(29, -30, 27, -50, 27, -66)
    .closePath()
    .fill(S.hakama)
    .moveTo(-30, -72)
    .lineTo(-35, -46)
    .lineTo(-28, -44)
    .lineTo(-26, -70)
    .closePath()
    .fill(S.hakamaShade) // koshiita (the back board)
    .moveTo(10, -56)
    .lineTo(18, 44)
    .moveTo(20, -56)
    .lineTo(30, 44)
    .moveTo(-6, -56)
    .lineTo(-2, 46)
    .moveTo(-18, -58)
    .lineTo(-22, 45)
    .stroke({ width: 1.6, color: S.pleat }) // pleats
    // Kimono: nape, broad shoulders and back, waist; then the chest out front.
    .moveTo(-12, -150)
    .bezierCurveTo(-22, -149, -30, -142, -32, -128)
    .bezierCurveTo(-34, -112, -33, -96, -28, -76)
    .lineTo(27, -76)
    .bezierCurveTo(29, -84, 31, -88, 34, -98)
    .bezierCurveTo(39, -112, 37, -128, 28, -140)
    .bezierCurveTo(22, -148, 6, -152, -12, -150)
    .closePath()
    .fill(S.kimono)
    .moveTo(-12, -150)
    .bezierCurveTo(-22, -149, -30, -142, -32, -128)
    .bezierCurveTo(-34, -112, -33, -96, -28, -76)
    .lineTo(-19, -76)
    .bezierCurveTo(-23, -96, -23, -118, -19, -138)
    .closePath()
    .fill({ color: S.kimonoShade, alpha: 0.8 }) // the back, turned from the light
    .moveTo(14, -106)
    .quadraticCurveTo(26, -97, 33, -101)
    .stroke({ width: 1.8, color: S.kimonoShade, cap: 'round' }) // under the chest
    .moveTo(-6, -142)
    .lineTo(-29, -94)
    .stroke({ width: 3, color: S.band, alpha: 0.9, cap: 'round' }) // tasuki across the back
    // Obi, and the hakama ties knotted over it at the front.
    .roundRect(-30, -80, 59, 20, 3)
    .fill(S.obi)
    .moveTo(-29, -70)
    .lineTo(28, -70)
    .stroke({ width: 1.4, color: S.obiShade })
    .moveTo(-28, -61)
    .lineTo(28, -62)
    .stroke({ width: 3.5, color: S.hakamaShade }) // ties round the waist
    .roundRect(24, -66, 9, 9, 3)
    .fill(S.hakamaShade);

  // The crossed collar: a dark band from the nape over the shoulder to the obi, a
  // white under-collar showing at the throat. Drawn over the near sleeve's shoulder.
  const collar = new Graphics()
    .moveTo(-10, -150)
    .bezierCurveTo(4, -149, 16, -140, 22, -122)
    .bezierCurveTo(26, -108, 27, -94, 26, -80)
    .stroke({ width: 8, color: S.collar, cap: 'round' })
    .moveTo(12, -147)
    .bezierCurveTo(18, -142, 22, -134, 24, -124)
    .stroke({ width: 3, color: S.juban, cap: 'round' });

  // The katana through the obi on his far hip: hilt forward and up, scabbard trailing.
  const sword = new Graphics();
  {
    const tx = 32;
    const ty = -70; // the guard, just in front of the obi
    const a = 0.32;
    const ux = Math.cos(a);
    const uy = -Math.sin(a);
    const at = (d: number) => [tx + ux * d, ty + uy * d] as const;
    const [hx, hy] = at(56);
    const [kx, ky] = at(-188);
    sword
      .moveTo(tx, ty)
      .lineTo(kx, ky)
      .stroke({ width: 9, color: S.saya, cap: 'round' })
      .moveTo(...at(-10))
      .lineTo(...at(-178))
      .stroke({ width: 1.6, color: 0x4a4a55, alpha: 0.9 }) // lacquer sheen
      .moveTo(...at(4))
      .lineTo(hx, hy)
      .stroke({ width: 8, color: S.tsuka, cap: 'round' });
    // The hilt's diamond wrap.
    for (let d = 10; d < 52; d += 8) {
      const [x0, y0] = at(d);
      const [x1, y1] = at(d + 5);
      sword
        .moveTo(x0 - uy * 3.4, y0 + ux * 3.4)
        .lineTo(x1 + uy * 3.4, y1 - ux * 3.4)
        .stroke({ width: 1.3, color: S.juban, alpha: 0.85 });
    }
    sword
      .circle(hx, hy, 4.6)
      .fill(S.tsuba) // pommel cap
      .ellipse(tx, ty, 3, 11)
      .fill(S.tsuba); // guard
  }

  // Head in profile (origin at the base of the neck): bald, big-jawed, bearded.
  p.head.position.set(0, -142);
  const face = new Graphics()
    .poly([-13, -6, 12, -6, 12, -26, -12, -27])
    .fill(S.skin) // a thick neck
    .poly([-13, -6, -5, -6, -4, -26, -12, -27])
    .fill(S.skinShade)
    .ellipse(3, -50, 32, 33)
    .fill(S.skin) // cranium
    // Profile: forehead, brow ridge, a strong straight nose, moustache, square chin.
    .moveTo(14, -80)
    .bezierCurveTo(25, -78, 31, -70, 32, -61)
    .bezierCurveTo(32, -58, 30.5, -56, 31, -54)
    .lineTo(38.5, -43)
    .bezierCurveTo(39.5, -41, 38, -39.5, 35, -39.5)
    .lineTo(34, -37)
    .lineTo(35, -24)
    .bezierCurveTo(35, -19, 32, -16, 26, -16)
    .bezierCurveTo(18, -16, 10, -18, 2, -24)
    .lineTo(0, -50)
    .closePath()
    .fill(S.skin)
    // Beard along the jaw and chin, moustache under the nose.
    .moveTo(4, -24)
    .bezierCurveTo(12, -19, 20, -15, 28, -14.5)
    .bezierCurveTo(33, -14.5, 36, -17, 36, -23)
    .lineTo(35.5, -29)
    .bezierCurveTo(31, -27, 27, -27.5, 25, -30)
    .bezierCurveTo(18, -29, 12, -31, 8, -36)
    .closePath()
    .fill(S.beard)
    .moveTo(35.5, -38.5)
    .bezierCurveTo(33, -35, 28, -33.5, 23.5, -35)
    .bezierCurveTo(26, -37.5, 30, -39, 35.5, -38.5)
    .fill(S.beard)
    .moveTo(34.5, -31.5)
    .quadraticCurveTo(31.5, -30.5, 29.5, -32)
    .stroke({ width: 1.6, color: 0x8a4f3d, cap: 'round' }) // a small smile
    .moveTo(13, -63)
    .lineTo(31, -61)
    .stroke({ width: 4.6, color: S.beard, cap: 'round' }) // heavy brow
    .moveTo(12, -46)
    .lineTo(9, -43.5)
    .moveTo(12.5, -50)
    .lineTo(9, -50)
    .stroke({ width: 1, color: S.skinShade, cap: 'round' }) // laughter lines
    .ellipse(-3, -44, 6.5, 9.5)
    .fill(S.skin) // ear
    .ellipse(-2, -44, 3.5, 6)
    .fill(S.skinShade)
    .ellipse(-6, -74, 13, 5)
    .fill({ color: 0xffffff, alpha: 0.22 }) // the shine on his scalp
    // Hachimaki round the head, knotted at the back.
    .moveTo(31, -70)
    .bezierCurveTo(16, -67, -12, -64, -29, -57)
    .stroke({ width: 9, color: S.band, cap: 'round' })
    .moveTo(30, -66.5)
    .bezierCurveTo(14, -63.5, -12, -60.5, -28, -53.5)
    .stroke({ width: 2, color: S.bandShade, cap: 'round' })
    .circle(-30, -56, 6)
    .fill(S.band);
  // A narrow, steady eye under the brow (its own container, so it can blink).
  p.eyes.position.set(23, -51);
  p.eyes.addChild(
    new Graphics()
      .ellipse(0.4, 0, 4.4, 2.9)
      .fill(0xfbf6f0)
      .ellipse(1.8, 0.2, 2.6, 2.9)
      .fill(S.eye)
      .circle(2.6, -0.8, 0.9)
      .fill(0xffffff)
      .moveTo(-4.6, -1)
      .quadraticCurveTo(0, -4.2, 5, -1.8)
      .stroke({ width: 2, color: S.eye, cap: 'round' })
      .moveTo(-3.4, 2.6)
      .quadraticCurveTo(0.6, 4, 4.4, 2.3)
      .stroke({ width: 1.1, color: S.skinShade, cap: 'round' }),
  );
  // Headband tails, streaming back from the knot (they swing like her hair).
  p.hair.position.set(-30, -56);
  p.hair.addChild(
    new Graphics()
      .moveTo(-2, -2)
      .bezierCurveTo(-10, 8, -14, 22, -20, 34)
      .lineTo(-13, 35)
      .bezierCurveTo(-8, 22, -4, 10, 3, 2)
      .closePath()
      .fill(S.bandShade)
      .moveTo(0, -1)
      .bezierCurveTo(-4, 10, -6, 24, -8, 40)
      .lineTo(-1, 40)
      .bezierCurveTo(0, 26, 2, 12, 5, 2)
      .closePath()
      .fill(S.band),
  );
  p.head.addChild(face, p.eyes, p.hair);

  const behind = new Container();
  behind.addChild(sword);
  const front = new Container();
  const neck = new Container();
  neck.addChild(collar);
  const torsoBox = new Container();
  torsoBox.addChild(torso);
  return { behind, torso: torsoBox, front, neck };
}
