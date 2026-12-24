import { Container, Graphics, Text } from 'pixi.js';
import { type FriendId, LOST_PUPPY } from '@/sim/Friend';
import type { GagId } from '@/sim/gags';
import { NpcDog } from '@/sim/NpcDog';
import { TUNING } from '@/sim/tuning';
import { FRIEND_LOOKS } from '../finds/FriendView';
import { drawBall, drawGlove } from '../finds/findArt';
import { drawMouthful } from '../gags/gagArt';
import {
  type Actors,
  cakeSlice,
  cup,
  direct,
  type Life,
  pawPrint,
  sideTable,
  still,
  zzz,
} from '../homeStage';
import { NpcDogView } from '../NpcDogView';
import { SPEECH_FONT } from '../palette';
import type { StandingPerson } from '../people/cast';
import { SamuraiFacing } from '../SamuraiFacing';
import { StandingView } from '../people/StandingView';
import { MIWA } from '../shibaCoats';
import { type ShibaScript, ShibaView } from '../ShibaView';
import { drawTreat } from '../treatArt';
import { friendName } from '../walkDiary';
import type { EndingId } from './endings';

/** Who and what this walk's ending is about. */
export interface EndingCast {
  /** Whose glove it was, or whose puppy. */
  visitor: StandingPerson | null;
  /** The two friends who played. */
  pals: readonly [FriendId, FriendId];
  /** What she walked out of the shop with. */
  goods: GagId;
}

const WOOL = 0xe0b94e; // (the glove's yellow, and its teal cuff: a scarf to match)
const CUFF = 0x4f8a86;
const PAPER = 0xf3e6c4;
const INK = 0x3a332c;

export function endingCaption(id: EndingId, cast: EndingCast): string {
  switch (id) {
    case 'treasure':
      return 'It’s hers now. It goes everywhere she goes, and you may look but not touch.';
    case 'thanks':
      return 'Whose glove it was came round to say thank you, with a scarf for Miwa to match.';
    case 'bandits':
      return 'Home free. You split the loot fifty-fifty: she got the bigger fifty.';
    case 'honest':
      return 'The shop sent a hamper round. The card says “For the honest one”. Miwa thinks it means her.';
    case 'escort':
      return 'Kinako and her very best friend came to tea, and brought the portrait. It’s a good likeness.';
    case 'sleepover':
      return 'Her people said she could stay for tea. She stayed for tea, and all through the evening.';
    case 'lasttreat':
      return 'The shy one came to visit. It brought its own biscuits. Miwa may have one. One.';
    case 'party':
      return `${friendName(cast.pals[0])} and ${friendName(cast.pals[1])} came home with you, and nobody’s leaving before the biscuits.`;
    case 'dawdle':
      return 'The shops will still be there tomorrow. An evening like this one won’t.';
  }
}

/** Places everyone and everything for an ending; returns its animation. */
export function stageEnding(
  id: EndingId,
  a: Actors,
  cast: EndingCast,
  props: Graphics,
  front: Graphics,
  fx: Container,
  actors: Container,
): Life {
  const { pose, shibaView } = a;
  const { placeFig, hand, placeMiwa } = direct(a);
  switch (id) {
    case 'treasure': {
      // Sitting up in front of her basket with the glove in her mouth, very pleased; a
      // hand's held out for it, and it isn't going to get it.
      dogBed(props, 205, 26);
      const ball = drawBall(new Graphics());
      ball.position.set(318, 38);
      ball.scale.set(1.5);
      fx.addChild(ball);
      placeFig(-165, 0.5, 0.1, 0.35);
      pose.reach = {
        side: 1,
        x: 100,
        y: -232,
        amount: 1,
        bend: { ex: 62, ey: -262, dx: 0.96, dy: 0.28, k: 1 },
      };
      pose.openHand = true;
      placeMiwa(105, 44, -1, { sit: 1, head: -0.3, ears: 0.45, tail: 0.7, wag: 1 }, Math.PI - 0.5);
      const glove = drawGlove(new Graphics());
      glove.scale.set(1.25);
      shibaView.carry(glove);
      return still;
    }
    case 'thanks': {
      // The very person, their glove back in their hand; Miwa between them in her new scarf.
      placeFig(-235, 0.45, 0.15, 0.2);
      hand(14, -248);
      pose.palmUp = true;
      placeMiwa(10, 46, 1, { sit: 1, head: -0.35, ears: 0.45, tail: 0.6, wag: 1 }, 0.5);
      shibaView.wearAtCollar(scarf(WOOL, CUFF));
      const guest = cast.visitor && new StandingView({ ...cast.visitor, side: -1 }, 3);
      if (guest) {
        guest.root.position.set(225, 26);
        actors.addChildAt(guest.root, 0);
        guest.update(-0.9, false, 1, 1 / 30);
        guest.takeGlove(1.15, -1);
        for (let i = 0; i < 150; i++) guest.update(-0.9, false, 1, 1 / 30);
      }
      return {
        ...still,
        basketX: -350,
        update: (_, dt) => guest?.update(-0.9, false, 1, dt),
        // (They brought cake.)
        hold: cakeSlice,
      };
    }
    case 'bandits': {
      // Half each, under the poster.
      poster(fx, 262, -322);
      placeFig(-150, 0.45, 0.2, 0.3);
      hand(20, -258);
      pose.palmUp = true;
      placeMiwa(105, 44, -1, { sit: 1, head: -0.1, ears: 0.4, tail: 0.7, wag: 0.9 }, Math.PI - 0.5);
      shibaView.carry(drawMouthful(new Graphics(), cast.goods, 0.8));
      crumbs(front, 60, 48);
      // (Her share, already bitten: cheese on the flat of a hand, anything longer in a fist.)
      const { goods } = cast;
      const share = (g: Graphics, x: number, y: number) => {
        g.save().transform(1.25, 0, 0, 1.25, x, y);
        drawMouthful(g, goods, 0.7);
        g.restore();
      };
      if (goods === 'cheese') return { ...still, hold: (g, x, y) => share(g, x + 8, y - 10) };
      pose.palmUp = false;
      return { ...still, grip: (g, { x, y }) => share(g, x, y) };
    }
    case 'honest': {
      // The hamper's as big as she is. She's read the label.
      sideTable(props, 95, 345, -78);
      hamper(props, 220, -78, cast.goods, fx);
      placeFig(-215, 0.5, 0.15, 0.3);
      hand(34, -262);
      placeMiwa(
        0,
        46,
        1,
        { sit: 1, head: -0.4, ears: 0.5, tail: 0.6, wag: 1, snuffle: true },
        0.45,
      );
      return {
        ...still,
        basketX: -350,
        // The card that came with it: folded, a paw print on the front.
        grip: (g, { x, y }) => {
          g.poly([x - 14, y + 8, x + 26, y, x + 20, y - 54, x - 20, y - 46]).fill(0xfffaf0);
          g.poly([x - 14, y + 8, x - 22, y + 3, x - 28, y - 48, x - 20, y - 46]).fill(0xe2d9c6);
          pawPrint(g, x + 2, y - 27, 0.7, 0x5f8a86);
        },
      };
    }
    case 'escort': {
      // Captain Miwa, as drawn by the child whose puppy it was, and all of them there to see
      // it hung.
      // (Beside the window at home; in the dojo the scroll hangs there.)
      if (a.fig instanceof SamuraiFacing) portrait(fx, 20, -318, 1);
      else portrait(fx, 266, -320, 0.74);
      placeFig(-250, 0.45, 0.25, -0.05);
      hand(30, -262);
      pose.palmUp = true;
      placeMiwa(-60, 46, 1, { sit: 1, head: -0.35, ears: 0.45, tail: 0.6, wag: 1 }, 0.5);
      shibaView.wearAtThroat(rosette(), 8);
      const friend = pal(actors, LOST_PUPPY, 105, 40, begging(1.4));
      const guest = cast.visitor && new StandingView({ ...cast.visitor, side: 1 }, 5);
      if (guest) {
        guest.root.position.set(255, 26);
        actors.addChildAt(guest.root, 0);
        for (let i = 0; i < 90; i++) guest.update(-1, false, 1, 1 / 30);
      }
      let again = 0.8;
      return {
        ...still,
        basketX: -372,
        update: (_, dt) => {
          friend(dt);
          if ((again -= dt) <= 0) {
            again = 4.5;
            guest?.wave();
          }
          guest?.update(-1, false, 1, dt);
        },
        hold: (g, x, y) => cup(g, x + 8, y - 2),
      };
    }
    case 'sleepover': {
      // Out for the count: the big one round the little one, a blanket over the pair of them.
      dogBed(props, 120, 26);
      placeFig(-190, 0.55, 0.2, 0.42);
      hand(20, -252);
      pose.palmUp = true;
      a.shiba.force('flop', 'active');
      placeMiwa(150, 22, -1, { sleep: true, ears: -0.6, tail: 0.1, wag: 0 });
      const puppy = pal(actors, LOST_PUPPY, 40, 40, { sleep: true, ears: -0.7, tail: 0.1 }, true);
      blanket(front, 120, 34);
      const zs = zzz(fx, 60, -70);
      return {
        ...still,
        basketX: -345,
        update: (t, dt) => {
          puppy(dt);
          zs(t);
        },
        hold: (g, x, y) => cup(g, x + 8, y - 2),
      };
    }
    case 'lasttreat': {
      // Nose to nose over the biscuit tin it came with (a present: there's a bow on it).
      placeFig(-245, 0.5, 0.2, 0.25);
      hand(28, -258);
      placeMiwa(-20, 46, 1, { sit: 0, head: 0.05, ears: 0.4, tail: 0.7, wag: 1 });
      const dog = new NpcDog(0, 0, 'friendly', TUNING.shy.breed);
      const view = new NpcDogView(dog, { free: true });
      view.root.position.set(272, 40);
      view.root.scale.set(1.2);
      a.dog = { view, dx: -1.2 };
      const tin = drawTin(new Graphics());
      tin.position.set(126, 58);
      fx.addChild(tin);
      return {
        ...still,
        basketX: -365,
        grip: biscuit,
      };
    }
    case 'party': {
      // Three shibas in a row, all very good, all looking at one biscuit.
      placeFig(-255, 0.5, 0.1, 0.1);
      hand(82, -318, 1);
      pose.elbowFlat = 0.5;
      placeMiwa(-45, 48, -1, begging(0.9), Math.PI - 0.5);
      const [x0, x1] = [130, 292];
      const pals = cast.pals.map((who, i) => pal(actors, who, i ? x1 : x0, i ? 30 : 38));
      return {
        ...still,
        basketX: -365,
        update: (_, dt) => pals.forEach((p) => p(dt)),
        grip: biscuit,
      };
    }
    case 'dawdle': {
      // Side by side on the garden bench, watching the sun go down.
      bench(props, -150, 190);
      placeFig(-55, 0.32, 0.25, -0.05, 26);
      pose.seat = { height: 132 };
      hand(112, -222, 1); // (an arm round her)
      placeMiwa(
        74,
        -112,
        -1,
        { sit: 1, head: -0.15, ears: 0.3, tail: 0.4, wag: 0.5 },
        Math.PI - 0.8,
      );
      return { ...still, basketX: -245, basketOut: true };
    }
  }
}

/** A biscuit held up in a fist: across it, an end showing either side. */
const biscuit: Life['grip'] = (g, { x, y, angle }) => {
  const c = Math.cos(angle + Math.PI / 2) * 1.9;
  const n = Math.sin(angle + Math.PI / 2) * 1.9;
  g.save().transform(c, n, -n, c, x, y);
  drawTreat(g);
  g.restore();
};

/** Sitting nicely, eyes on the biscuit. */
const begging = (wag: number): ShibaScript => ({ sit: 1, head: -0.5, ears: 0.45, tail: 0.5, wag });

/** One of her friends, sitting in the row (returns their animation). */
function pal(
  actors: Container,
  who: FriendId,
  x: number,
  y: number,
  script = begging(FRIEND_LOOKS[who].wag[1]),
  lying = false,
): (dt: number) => void {
  const look = FRIEND_LOOKS[who];
  const view = new ShibaView(look.coat);
  if (look.wear) {
    const g = new Graphics();
    look.wear(g);
    view.wearAtThroat(g, 6);
  }
  view.root.position.set(x, y);
  view.root.scale.set(TUNING.finds.friends[who].size);
  view.setScript(script);
  if (!lying) view.setYawOverride(Math.PI - 0.5);
  actors.addChildAt(view.root, 0);
  const tick = (dt: number) =>
    view.update(
      {
        behavior: lying ? 'flop' : 'trot',
        phase: 'active',
        x: 0,
        targetX: null,
        actualVelocity: 0,
        facing: -1,
        mood: 0.9,
        moodState: 'happy',
        heelLeft: 0,
        focused: false,
        misbehaving: false,
        screaming: false,
        recoverKind: null,
      },
      0,
      dt,
    );
  for (let i = 0; i < 90; i++) tick(1 / 60);
  return tick;
}

// ---------------------------------------------------------------- props

/** A knitted scarf, worn (in the collar's frame: see ShibaView.wearAtCollar). */
function scarf(wool: number, stripe: number): Graphics {
  const g = new Graphics()
    .roundRect(-6, 10, 14, 44, 6)
    .fill(wool)
    .rect(-6, 30, 14, 5)
    .fill(stripe)
    .roundRect(-12, -22, 24, 44, 11)
    .fill(wool)
    .rect(-6, -22, 4, 44)
    .fill(stripe)
    .rect(3, -22, 4, 44)
    .fill(stripe);
  for (const x of [-4, 0, 4]) g.rect(x, 53, 2, 6).fill(wool);
  g.rotation = 0.15;
  return g;
}

/** A first-prize rosette (at her throat, middle at x = 0). */
function rosette(): Graphics {
  const [blue, dark, gold] = [0x5d86b5, 0x47699a, 0xe8c25a];
  const g = new Graphics();
  for (const s of [-1, 1]) g.poly([s * 2, 26, s * 15, 54, s * 7, 52, s * 3, 58]).fill(dark);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    g.circle(12 * Math.cos(a), 24 + 12 * Math.sin(a), 5).fill(i % 2 ? blue : dark);
  }
  g.circle(0, 24, 12).fill(gold).circle(0, 24, 9).fill(0xf6dd93);
  pawPrint(g, 0, 27, 0.5, 0x9a7a2c);
  return g;
}

/** CAPTAIN MIWA, in crayon: a cape, a very small friend, the sun. Middle at (x, y). */
function portrait(parent: Container, x: number, y: number, size: number): void {
  const c = new Container();
  const g = new Graphics()
    .rect(-101, -76, 208, 160)
    .fill({ color: 0x000000, alpha: 0.16 })
    .rect(-104, -80, 208, 160)
    .fill(0xfdfaf0);
  const line = (w: number, color: number) =>
    g.stroke({ width: w, color, cap: 'round', join: 'round', alpha: 0.92 });
  // Sky in one corner, the sun in it, and all the grass there was time for.
  g.circle(-80, -56, 15).fill(0xf6d765);
  for (let i = 0; i < 7; i++) {
    const a = 0.1 + i * 0.36;
    g.moveTo(-80 + 20 * Math.cos(a), -56 + 20 * Math.sin(a));
    g.lineTo(-80 + 30 * Math.cos(a), -56 + 30 * Math.sin(a));
  }
  line(3.5, 0xf2c23e);
  for (let i = 0; i < 24; i++) g.moveTo(-98 + i * 8.5, 72).lineTo(-95 + i * 8.5, 58 + (i % 3) * 3);
  line(3.5, 0x86b06a);
  // The cape, streaming.
  g.moveTo(8, -18).lineTo(-58, -34).lineTo(-66, -14).lineTo(-54, 2).lineTo(-62, 16).lineTo(0, 14);
  g.closePath().fill(0x7b9fd4);
  line(3, 0x4d74ad);
  // Her: a sausage, a circle, two triangles, four sticks and a swirl.
  const F = MIWA.fur;
  g.moveTo(-18, 26).lineTo(-20, 56).moveTo(-6, 28).lineTo(-6, 56);
  g.moveTo(16, 28).lineTo(18, 56).moveTo(28, 24).lineTo(32, 56);
  line(7, F);
  g.ellipse(6, 14, 36, 17).fill(F);
  g.circle(44, -14, 23).fill(F);
  g.poly([28, -28, 27, -54, 43, -36]).fill(F).poly([48, -36, 60, -53, 62, -27]).fill(F);
  g.ellipse(50, -6, 14, 10).fill(0xfbf0dd);
  g.moveTo(-28, 6)
    .bezierCurveTo(-52, -2, -46, -30, -30, -22)
    .bezierCurveTo(-22, -16, -30, -8, -36, -12);
  line(6, F);
  g.circle(39, -18, 3).circle(54, -18, 3).circle(50, -8, 3.6).fill(INK);
  g.moveTo(41, 0).quadraticCurveTo(50, 9, 60, -1);
  line(2.6, INK);
  // Kinako, very small, very safe.
  const K = 0xdfbb7b;
  g.moveTo(78, 44).lineTo(78, 56).moveTo(88, 44).lineTo(88, 56);
  line(4, K);
  g.ellipse(83, 40, 12, 8).fill(K).circle(92, 28, 9).fill(K);
  g.poly([85, 22, 85, 12, 92, 20]).fill(K).poly([93, 20, 99, 12, 100, 23]).fill(K);
  g.circle(90, 27, 1.6).circle(96, 27, 1.6).fill(INK);
  // A heart between them.
  g.moveTo(74, 2).bezierCurveTo(62, -10, 70, -18, 74, -9).bezierCurveTo(78, -18, 86, -10, 74, 2);
  g.fill(0xe59ab8);
  c.addChild(g);
  const t = new Text({
    text: 'CAPTAIN MIWA',
    style: { fontFamily: SPEECH_FONT, fontSize: 19, fill: 0x4d74ad },
  });
  t.anchor.set(0.5);
  t.position.set(18, -66);
  c.addChild(t);
  // (Sticky tape at the corners.)
  for (const s of [-1, 1]) {
    const tape = new Graphics().rect(-14, -6, 28, 12).fill({ color: 0xe9dfb8, alpha: 0.95 });
    tape.position.set(s * 98, -76);
    tape.rotation = s * 0.75;
    c.addChild(tape);
  }
  c.position.set(x, y);
  c.scale.set(size);
  c.rotation = -0.03;
  parent.addChild(c);
}

/** Over the two of them, tucked in. */
function blanket(g: Graphics, x: number, y: number): void {
  g.moveTo(x - 8, y - 62)
    .bezierCurveTo(x + 40, y - 92, x + 118, y - 84, x + 128, y - 30)
    .bezierCurveTo(x + 112, y + 8, x + 20, y + 10, x - 12, y - 4)
    .closePath()
    .fill(0x6f9a96);
  for (const k of [0.25, 0.5, 0.75])
    g.moveTo(x - 6 + 132 * k, y - 80 + 12 * Math.abs(k - 0.5))
      .quadraticCurveTo(x + 134 * k, y - 40, x - 14 + 134 * k, y + 1)
      .stroke({ width: 7, color: 0xe8c48a });
}

/** A biscuit tin with a bow on, lid off. */
function drawTin(g: Graphics): Graphics {
  g.ellipse(0, 0, 40, 8).fill({ color: 0x000000, alpha: 0.15 });
  for (const [x, r] of [
    [-18, -0.5],
    [0, 0.2],
    [17, 0.6],
  ] as const) {
    const c = Math.cos(r);
    const s = Math.sin(r);
    g.moveTo(x - 9 * s, -44 - 9 * c)
      .lineTo(x + 5 * s, -30)
      .stroke({ width: 9, color: 0xd2a464, cap: 'round' });
    for (const k of [-4.5, 4.5])
      g.circle(x - 11 * s + k * c, -47 - 9 * c + k * s, 5).fill(0xd2a464);
  }
  g.roundRect(-36, -38, 72, 40, 5).fill(0x6f9ac0);
  g.rect(-36, -38, 72, 6).fill(0x8db3d3);
  g.rect(-5, -38, 10, 40).fill(0xf3e6c4);
  pawPrint(g, -20, -12, 0.65, 0xf3e6c4);
  pawPrint(g, 21, -12, 0.65, 0xf3e6c4);
  return g;
}

/** A round dog bed with a cushion in it. */
function dogBed(g: Graphics, x: number, y: number): void {
  g.ellipse(x, y - 8, 128, 34).fill(0x50708a);
  g.ellipse(x, y - 16, 104, 24).fill(0xe9dcc0);
  g.ellipse(x, y - 13, 92, 18).fill(0xf4ecda);
  g.moveTo(x - 128, y - 8)
    .bezierCurveTo(x - 128, y + 38, x + 128, y + 38, x + 128, y - 8)
    .bezierCurveTo(x + 110, y + 16, x - 110, y + 16, x - 128, y - 8)
    .fill(0x64879f);
}

function crumbs(g: Graphics, x: number, y: number): void {
  for (const [dx, dy, r] of [
    [-22, 0, 3],
    [-8, 6, 2.2],
    [6, -2, 2.6],
    [18, 5, 2],
    [-34, 6, 1.8],
  ] as const)
    g.circle(x + dx, y + dy, r).fill(0xd9a94e);
}

/** WANTED: one shiba. Pinned up a little crooked, middle at (x, y). */
function poster(parent: Container, x: number, y: number): void {
  const c = new Container();
  const g = new Graphics()
    .rect(-73, -96, 150, 198)
    .fill({ color: 0x000000, alpha: 0.16 })
    .rect(-76, -100, 152, 200)
    .fill(PAPER)
    .rect(-68, -92, 136, 184)
    .stroke({ width: 2, color: INK, alpha: 0.35 })
    .rect(-52, -48, 104, 92)
    .fill(0xe2cf9f);
  // Her, as the police artist saw her: chin up, eyes narrowed.
  const F = MIWA.fur;
  g.poly([-34, -8, -30, -44, -8, -24]).fill(F).poly([34, -8, 30, -44, 8, -24]).fill(F);
  g.poly([-28, -18, -27, -36, -15, -24])
    .fill(0xf3e2cc)
    .poly([28, -18, 27, -36, 15, -24])
    .fill(0xf3e2cc);
  g.ellipse(0, 6, 37, 32).fill(F);
  g.ellipse(-19, 16, 17, 16).fill(0xfbf3e4).ellipse(19, 16, 17, 16).fill(0xfbf3e4);
  g.ellipse(0, 19, 15, 14).fill(0xfbf3e4);
  g.circle(-13, -10, 3.6).fill(0xfbf3e4).circle(13, -10, 3.6).fill(0xfbf3e4);
  g.moveTo(-20, 0).lineTo(-9, 3).moveTo(20, 0).lineTo(9, 3);
  g.stroke({ width: 4, color: INK, cap: 'round' });
  g.ellipse(0, 12, 5.5, 4).fill(INK);
  g.moveTo(-8, 21).quadraticCurveTo(-4, 25, 0, 20).quadraticCurveTo(4, 25, 8, 21);
  g.stroke({ width: 2, color: INK, cap: 'round' });
  for (const px of [-68, 68]) g.circle(px, -91, 4.5).fill(0x5f8a86);
  c.addChild(g);
  const word = (s: string, size: number, ty: number) => {
    const t = new Text({ text: s, style: { fontFamily: SPEECH_FONT, fontSize: size, fill: INK } });
    t.anchor.set(0.5);
    t.position.set(0, ty);
    c.addChild(t);
  };
  word('WANTED', 31, -71);
  word('Reward:', 17, 57);
  word('1 biscuit', 21, 77);
  c.position.set(x, y);
  c.rotation = 0.045;
  parent.addChild(c);
}

/** A wicker hamper with a ribbon round it, more of what she took sticking out of the top. */
function hamper(g: Graphics, x: number, top: number, goods: GagId, fx: Container): void {
  g.moveTo(x - 82, top - 66)
    .bezierCurveTo(x - 76, top - 210, x + 76, top - 210, x + 82, top - 66)
    .stroke({ width: 9, color: 0x9a7038 });
  // Leaning out this way and that, stuck in straw.
  for (const [dx, dy, r, k] of [
    [-44, -92, -1.9, 1.5],
    [38, -96, -1.15, 1.6],
    [-6, -108, -1.55, 1.7],
  ] as const) {
    const item = drawMouthful(new Graphics(), goods, 1);
    item.position.set(x + dx, top + dy);
    item.rotation = r;
    item.scale.set(k);
    fx.addChild(item);
  }
  const near = new Graphics();
  for (let i = 0; i < 17; i++)
    near
      .moveTo(x - 80 + i * 10, top - 68)
      .lineTo(x - 84 + i * 10 + ((i * 7) % 9), top - 88 - ((i * 5) % 12));
  near.stroke({ width: 4, color: 0xe9d692, cap: 'round' });
  near.poly([x - 92, top - 74, x + 92, top - 74, x + 78, top, x - 78, top]).fill(0xc2924e);
  for (let r = 0; r < 4; r++)
    for (let i = 0; i < 9; i++)
      near
        .roundRect(x - 78 + i * 18 + (r % 2) * 9 - 6, top - 60 + r * 15, 14, 9, 3)
        .fill({ color: 0x9a7038, alpha: 0.55 });
  near.roundRect(x - 97, top - 82, 194, 14, 7).fill(0xd8ab66);
  // The ribbon, and its bow.
  const R = 0x6f9ac0;
  const D = 0x557fa6;
  near.poly([x - 9, top - 82, x + 9, top - 82, x + 8, top, x - 8, top]).fill(R);
  near.poly([x - 4, top - 66, x - 34, top - 24, x - 16, top - 22]).fill(D);
  near.poly([x + 4, top - 66, x + 34, top - 24, x + 16, top - 22]).fill(D);
  for (const s of [-1, 1])
    near
      .moveTo(x, top - 70)
      .bezierCurveTo(x + s * 14, top - 104, x + s * 54, top - 100, x + s * 46, top - 72)
      .bezierCurveTo(x + s * 50, top - 48, x + s * 14, top - 50, x, top - 70)
      .fill(R);
  near.roundRect(x - 9, top - 80, 18, 20, 6).fill(D);
  fx.addChild(near);
}

function bench(g: Graphics, x0: number, x1: number): void {
  const w = x1 - x0;
  const [wood, dark] = [0xa77a4c, 0x80592f];
  for (const x of [x0 + 14, x1 - 28]) g.rect(x, -262, 14, 282).fill(dark);
  for (const y of [-256, -222, -188]) g.roundRect(x0, y, w, 20, 5).fill(wood);
  g.roundRect(x0 - 8, -118, w + 16, 16, 5).fill(wood);
  g.roundRect(x0 - 8, -100, w + 16, 9, 4).fill(dark);
  for (const x of [x0 + 6, x1 - 24]) g.rect(x, -92, 18, 124).fill(dark);
}
