import { Container, Graphics } from 'pixi.js';
import type { FootGeometry } from './rig/gait';
import type { Limb, LimbShape } from './rig/limb';
import type { SideLayers } from './OwnerView';
import { PALETTE } from './palette';

const S = PALETTE.samurai;

/**
 * His limbs: big bare arms with the kimono sleeves tied back over the shoulders (a
 * tasuki cord), wide hakama legs. Same bones as hers.
 */
/** Creases on the far (shaded) hand: as the near hand's, a step darker. */
const FAR_CREASE = 0xa06f50;

export const SAMURAI_LIMBS: Record<'nearLeg' | 'farLeg' | 'nearArm' | 'farArm', LimbShape> = {
  // (Narrow at the ankle: the flared hem is drawn on the shin, so nothing pokes below.)
  nearLeg: { widths: [50, 44, 22], bulge: [2, 1], color: S.hakama },
  farLeg: { widths: [50, 44, 22], bulge: [2, 1], color: S.hakamaShade },
  // Bare, heavy arms (biceps, forearm belly); the sleeve is drawn over the upper arm.
  nearArm: { widths: [32, 25, 20], bulge: [5, 6], color: S.skin, rim: S.skinShade },
  farArm: { widths: [31, 24, 19], bulge: [5, 6], color: S.skinShade, rim: 0xa77355 },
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
 * hers): a big, broad-shouldered, clean-shaven bald man with a white hachimaki, an
 * indigo kimono over a charcoal hakama, an ochre obi with a katana through it on the far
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
        .roundRect(-heel - 2, g - 5, heel + toe + 4, 5, 2.5) // (sole ends at the ground)
        .fill(S.straw) // the sandal's straw sole
        .moveTo(-heel, g - 3)
        .lineTo(toe - 5, g - 3)
        .quadraticCurveTo(toe + 1, g - 3, toe, g - 8)
        .bezierCurveTo(toe - 1, g - 13, toe - 12, g - 14, 12, -3)
        .lineTo(12, -4)
        .lineTo(-12, -4)
        .quadraticCurveTo(-heel - 2, 2, -heel, g - 3)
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
  // Hakama legs flare out to a wide hem that ends square just above the ankle, with a
  // darker turned edge. The tabi start at the ankle, just under it.
  for (const [leg, cloth, edge] of [
    [p.nearLeg, S.hakama, S.hakamaShade],
    [p.farLeg, S.hakamaShade, S.pleat],
  ] as const) {
    const L = leg.end.x; // ankle, along the shin
    leg.lower.addChild(
      // One panel from the knee (as wide as the thigh ends: no step) widening steadily
      // to the hem, the sides bowing out a touch the way the cloth hangs.
      new Graphics()
        .moveTo(0, -22)
        .quadraticCurveTo(L * 0.55, -24.5, L - 2, -25)
        .lineTo(L - 2, 25)
        .quadraticCurveTo(L * 0.55, 24.5, 0, 22)
        .closePath()
        .fill(cloth)
        .rect(L - 9, -25, 7, 50)
        .fill(edge)
        .moveTo(L - 46, 4)
        .lineTo(L - 3, 7)
        .stroke({ width: 1.4, color: S.pleat }), // a pleat into the hem
    );
    // A pleat running down each leg.
    leg.upper.addChild(
      new Graphics().moveTo(10, -4).lineTo(88, -2).stroke({ width: 1.6, color: S.pleat }),
    );
    leg.lower.addChild(
      new Graphics().moveTo(4, -3).lineTo(84, -5).stroke({ width: 1.6, color: S.pleat }),
    );
  }

  // Bare fists, drawn alike: the near one round the leash loop, thumb on top; the far
  // one (it tosses Miwa her treats) the same hand, in the far arm's shade.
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
  p.farArm.end.addChild(fist(new Graphics(), S.skinShade, FAR_CREASE));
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
  // Sleeves tied back: a full, puffed sleeve over the shoulder and upper arm (it makes
  // the deltoid's bulk), open just above the elbow, held up by the tasuki cord.
  for (const [arm, cloth, shade] of [
    [p.nearArm, S.kimono, S.kimonoShade],
    [p.farArm, S.kimonoShade, S.kimonoRim],
  ] as const) {
    const sleeve = (g: Graphics, grow: number) =>
      g
        .moveTo(-2, -25 - grow)
        .bezierCurveTo(16, -27 - grow, 38, -24 - grow, 49 + grow, -19 - grow)
        .lineTo(51 + grow, 20 + grow)
        .bezierCurveTo(38, 25 + grow, 16, 27 + grow, -2, 25 + grow)
        .arc(-2, 0, 25 + grow, Math.PI / 2, (Math.PI * 3) / 2);
    const g = new Graphics();
    sleeve(g, 2).fill(S.kimonoRim).ellipse(50, 0.5, 5, 19.5).fill(S.kimonoRim); // lip
    sleeve(g, 0)
      .fill(cloth)
      .ellipse(49, 0.5, 3.5, 17.5)
      .fill(shade) // inside the sleeve
      .moveTo(6, 20)
      .bezierCurveTo(18, 14, 30, 16, 42, 21)
      .moveTo(14, -22)
      .quadraticCurveTo(24, -17, 34, -21)
      .stroke({ width: 1.6, color: S.kimonoRim, alpha: 0.55, cap: 'round' }) // folds
      .moveTo(30, -25)
      .lineTo(34, 25)
      .stroke({ width: 3.5, color: S.band, cap: 'round' }); // the cord round the sleeve
    arm.upper.addChild(g);
  }

  // Kimono and hakama, side on: a V of a torso, with a thick back (trapezius, lats)
  // and a deep chest over a narrower waist; the obi at the waist.
  const torso = new Graphics()
    // Hakama: from the waist, stiff board at the back, flaring over the hips.
    .moveTo(-31, -66)
    .lineTo(-44, 30)
    .lineTo(-50, 52)
    .bezierCurveTo(-18, 57, 18, 57, 48, 52)
    .lineTo(35, -10)
    .bezierCurveTo(33, -30, 31, -50, 31, -66)
    .closePath()
    .fill(S.hakama)
    .moveTo(-33, -76)
    .lineTo(-41, -45)
    .lineTo(-32, -43)
    .lineTo(-28, -72)
    .closePath()
    .fill(S.hakamaShade) // koshiita (the back board)
    .moveTo(12, -58)
    .lineTo(22, 52)
    .moveTo(24, -58)
    .lineTo(36, 51)
    .moveTo(-4, -58)
    .lineTo(0, 54)
    .moveTo(-19, -60)
    .lineTo(-25, 53)
    .stroke({ width: 1.6, color: S.pleat }) // pleats
    // Kimono: nape, the slope of the trapezius, broad back, then the chest out front.
    .moveTo(-12, -154)
    .bezierCurveTo(-22, -152, -32, -146, -38, -134)
    .bezierCurveTo(-43, -120, -43, -102, -39, -92)
    .bezierCurveTo(-36, -86, -33, -83, -32, -80)
    .lineTo(30, -80)
    .bezierCurveTo(31, -86, 34, -92, 39, -100)
    .bezierCurveTo(46, -110, 47, -124, 40, -136)
    .bezierCurveTo(32, -148, 14, -156, -12, -154)
    .closePath()
    .fill(S.kimono)
    .moveTo(-12, -154)
    .bezierCurveTo(-22, -152, -32, -146, -38, -134)
    .bezierCurveTo(-43, -120, -43, -102, -39, -92)
    .bezierCurveTo(-36, -86, -33, -83, -32, -80)
    .lineTo(-22, -80)
    .bezierCurveTo(-29, -98, -30, -122, -24, -142)
    .closePath()
    .fill({ color: S.kimonoShade, alpha: 0.8 }) // the back, turned from the light
    .moveTo(18, -106)
    .bezierCurveTo(28, -98, 37, -97, 42, -104)
    .stroke({ width: 2, color: S.kimonoShade, cap: 'round' }) // under the chest
    .moveTo(-30, -112)
    .quadraticCurveTo(-34, -98, -31, -88)
    .stroke({ width: 1.6, color: S.kimonoRim, alpha: 0.5, cap: 'round' }) // lats
    .moveTo(-10, -148)
    .lineTo(-36, -96)
    .stroke({ width: 3.2, color: S.band, alpha: 0.9, cap: 'round' }) // tasuki across the back
    // Obi, and the hakama ties knotted over it at the front.
    .roundRect(-34, -85, 66, 24, 3)
    .fill(S.obi)
    .moveTo(-33, -75)
    .lineTo(31, -75)
    .moveTo(-33, -70)
    .lineTo(31, -70)
    .stroke({ width: 1.2, color: S.obiShade })
    .moveTo(-32, -62)
    .lineTo(32, -63)
    .stroke({ width: 4, color: S.hakamaShade }) // ties round the waist
    .roundRect(27, -68, 10, 10, 3)
    .fill(S.hakamaShade);

  // The crossed collar: a broad dark band standing off the nape, crossing the chest
  // down to the obi, with the white under-collar along it at the throat. Drawn over
  // the near sleeve's shoulder.
  const collar = new Graphics()
    .moveTo(-18, -151)
    .bezierCurveTo(-8, -158, 4, -157, 12, -151)
    .bezierCurveTo(24, -142, 31, -128, 33, -114)
    .bezierCurveTo(34, -102, 32, -90, 31, -82)
    .stroke({ width: 11, color: S.collar, cap: 'round' })
    .moveTo(9, -153)
    .quadraticCurveTo(17, -147, 21, -139)
    .stroke({ width: 3.2, color: S.juban, cap: 'round' });

  // The katana through the obi on his far hip: hilt forward and up, scabbard trailing.
  const sword = new Graphics();
  {
    const tx = 36;
    const ty = -73; // the guard, just in front of the obi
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

  // Head in profile (origin at the base of the neck): bald, clean-shaven, a square
  // jaw and a strong nose, on a thick neck. A touch small for his frame, which makes
  // the frame read bigger.
  p.head.position.set(0, -144);
  p.head.scale.set(0.96);
  const face = new Graphics()
    .poly([-16, -2, 15, -2, 13, -30, -13, -32])
    .fill(S.skin) // a thick neck
    .poly([-16, -2, -7, -2, -5, -30, -13, -32])
    .fill(S.skinShade)
    .ellipse(2, -52, 31, 32)
    .fill(S.skin) // cranium
    // Profile: forehead, brow ridge, a strong straight nose, firm lips, square chin.
    .moveTo(12, -83)
    .bezierCurveTo(24, -80, 30, -72, 31.5, -63)
    .bezierCurveTo(32, -60, 31, -58, 30.5, -56.5)
    .lineTo(37.5, -45.5)
    .bezierCurveTo(39, -43, 38, -41, 35.5, -40.8)
    .lineTo(33, -40.5)
    .bezierCurveTo(33.4, -38.5, 34.4, -36.6, 35, -35)
    .bezierCurveTo(35.2, -34, 34.6, -33.2, 33.6, -33)
    .bezierCurveTo(34.8, -32, 35, -30.6, 34, -29.6)
    .bezierCurveTo(33, -28.6, 32.4, -27.6, 33, -26.4)
    .bezierCurveTo(35.5, -24, 36, -20, 34.5, -17.5)
    .bezierCurveTo(33, -15.5, 29, -15, 25, -15.2)
    .lineTo(9, -18)
    .bezierCurveTo(4, -19, 1, -24, 0, -30)
    .lineTo(-1, -52)
    .closePath()
    .fill(S.skin)
    // Jaw and cheekbone modelling, a soft smile.
    .moveTo(10, -18.6)
    .lineTo(26, -16)
    .stroke({ width: 1.8, color: S.skinShade, alpha: 0.5, cap: 'round' })
    .ellipse(20, -40, 7, 4)
    .fill({ color: 0xc9805e, alpha: 0.3 })
    .moveTo(33.6, -33)
    .quadraticCurveTo(31, -32.2, 28.8, -34.6)
    .stroke({ width: 1.7, color: 0x8a4f3d, cap: 'round' })
    .moveTo(28.4, -35.6)
    .quadraticCurveTo(27.6, -34.2, 28.4, -33)
    .stroke({ width: 1, color: S.skinShade, cap: 'round' })
    .moveTo(14, -63.5)
    .bezierCurveTo(19, -66, 26, -66, 31, -62.5)
    .stroke({ width: 4.4, color: S.brow, cap: 'round' }) // heavy brow
    .moveTo(12, -49)
    .lineTo(9, -47)
    .stroke({ width: 1, color: S.skinShade, cap: 'round' }) // a crease from smiling
    .ellipse(-4, -46, 6.5, 9.5)
    .fill(S.skin) // ear
    .ellipse(-3, -46, 3.5, 6)
    .fill(S.skinShade)
    .ellipse(-6, -76, 13, 5)
    .fill({ color: 0xffffff, alpha: 0.22 }) // the shine on his scalp
    // Hachimaki round the head, knotted at the back.
    .moveTo(30, -72)
    .bezierCurveTo(15, -69, -12, -66, -29, -59)
    .stroke({ width: 9, color: S.band, cap: 'round' })
    .moveTo(29, -68.5)
    .bezierCurveTo(13, -65.5, -12, -62.5, -28, -55.5)
    .stroke({ width: 2, color: S.bandShade, cap: 'round' })
    .circle(-30, -58, 6)
    .fill(S.band);
  // A narrow, steady eye under the brow (its own container, so it can blink).
  p.eyes.position.set(23, -53);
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
  p.hair.position.set(-30, -58);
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
  // Browline glasses: a dark brow bar sweeping up at the outer corner over a thin
  // dark-blue rim, a matching bridge and a silver rivet. In profile the near lens stands
  // edge-on just in front of the eye and the arm runs back over the ear. (Not in the
  // eyes container, which squashes to blink.)
  const glasses = new Graphics()
    .moveTo(27.4, -57)
    .lineTo(30.4, -57)
    .bezierCurveTo(31.2, -53, 30.8, -49.5, 29.4, -47.6)
    .bezierCurveTo(28.2, -48, 27.4, -51, 27.4, -57)
    .fill({ color: 0xe4eef2, alpha: 0.25 })
    .stroke({ width: 1.6, color: S.glassesRim })
    .moveTo(25.6, -61)
    .bezierCurveTo(27, -59.8, 29.5, -59.4, 31.6, -59.6)
    .lineTo(31.4, -56.6)
    .bezierCurveTo(29.5, -56.4, 27.4, -56.6, 25.8, -57.6)
    .closePath()
    .fill(S.glasses) // the brow bar, swept up at the back
    .moveTo(30.8, -57)
    .lineTo(32.4, -56.8)
    .stroke({ width: 1.3, color: S.glassesRim, cap: 'round' }) // bridge, on the nose
    .moveTo(26, -59)
    .lineTo(0, -56.4)
    .quadraticCurveTo(-3.5, -56.2, -4.5, -51.5)
    .stroke({ width: 2.2, color: S.glasses, cap: 'round' }) // arm, hooked over the ear
    .circle(27.3, -58.6, 0.9)
    .fill(S.rivet) // rivet
    .moveTo(29.8, -55)
    .lineTo(29.6, -51)
    .stroke({ width: 0.9, color: 0xffffff, alpha: 0.6, cap: 'round' }); // glint
  p.head.addChild(face, p.eyes, glasses, p.hair);

  const behind = new Container();
  behind.addChild(sword);
  const front = new Container();
  const neck = new Container();
  neck.addChild(collar);
  const torsoBox = new Container();
  torsoBox.addChild(torso);
  return { behind, torso: torsoBox, front, neck };
}
