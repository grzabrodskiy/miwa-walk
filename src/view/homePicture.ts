import { Container, Graphics, Text } from 'pixi.js';
import { Rng } from '@/core/Rng';
import { cloudRandom, drawCumulus } from './clouds';
import type { OwnerId } from '@/scenes/voices';
import { NpcDog } from '@/sim/NpcDog';
import { Shiba } from '@/sim/Shiba';
import type { ShopKind } from '@/sim/street';
import { OwnerFacing, type FacingPose } from './OwnerFacing';
import { NpcDogView } from './NpcDogView';
import type { EndingId } from './endings/endings';
import { type EndingCast, endingCaption, stageEnding } from './endings/endingScenes';
import {
  type Actors,
  armchair,
  bowl,
  cake,
  cakeStand,
  cup,
  diningTable,
  direct,
  knitting,
  type Life,
  pawPrint,
  sideTable,
  sofa,
  still,
  teapot,
  wisps,
  zzz,
} from './homeStage';
import { SamuraiFacing } from './SamuraiFacing';
import { ShibaView } from './ShibaView';
import { drawBasket } from './shopItems';
import { SNOW, SNOW_SHADE, snowCap, snowDome } from './snowArt';

/** What they hurried home for (one per deadline reason). */
export type Activity =
  | 'nap'
  | 'lunch'
  | 'playdate'
  | 'grandma'
  | 'teatime'
  | 'shodo'
  | 'bushido'
  | 'kumite'
  | 'kata'
  | 'zazen'
  | 'kendo';

export interface HomePicture {
  root: Container;
  /** A line under the picture. */
  caption: string;
  /** Gentle life: a wagging tail, sleepy z's, steam, smoke, a blink. */
  tick(dt: number): void;
}

/** The picture's window onto the scene (scene units: the figures' own px, feet at 0). */
const VIEW = { x0: -400, x1: 400, y0: -500, y1: 62 };
export const PICTURE_ASPECT = (VIEW.x1 - VIEW.x0) / (VIEW.y1 - VIEW.y0);
/** Where the back wall meets the floor (the figures stand a little in front of it). */
const WALL_FOOT = -40;

const CAPTIONS: Record<Activity, [won: string, late: string]> = {
  nap: [
    'Nap time. Miwa was asleep before the shopping was unpacked.',
    'Home late, but the nap happened anyway. It always does.',
  ],
  lunch: [
    'Lunch at last. Miwa supervised every bite.',
    'A late lunch. Miwa forgave you by the last crust.',
  ],
  playdate: [
    'Playdate! Two dogs, one ball, no rules.',
    'Late for the playdate, but the ball was still there.',
  ],
  grandma: [
    "Grandma's visit: cake for you, a hand-knitted scarf for Miwa.",
    'Grandma let herself in. She brought cake anyway.',
  ],
  teatime: [
    'Teatime. Miwa has her eye on the shortbread.',
    'Teatime, a little late. The tea was still hot. Just.',
  ],
  shodo: [
    'Shodo practice. Today: 犬, "dog". Miwa added her signature.',
    'Late to shodo. Miwa signed the paper anyway.',
  ],
  bushido: [
    'Bushido practice. Courtesy first: Miwa bows too, mostly.',
    'Late to practice. A long bow to make up for it.',
  ],
  kumite: ['Kumite. Miwa takes the other corner.', 'Late for kumite. Miwa was warmed up already.'],
  kata: ['Kata training. Miwa knows this one by heart.', 'Late for kata, so: twice through.'],
  zazen: [
    'Zazen. Miwa found the cushion first.',
    'Late for zazen. Miwa meditated in the meantime.',
  ],
  kendo: [
    'Kendo class. Miwa guards the helmet.',
    'Late for kendo. Miwa held the dojo till you got there.',
  ],
};

/** Kanji on the dojo's hanging scroll (samurai scenes). */
const SCROLL: Partial<Record<Activity, string>> = {
  shodo: '書',
  bushido: '武士道',
  kumite: '組手',
  kata: '型',
  zazen: '禅',
  kendo: '剣道',
};

/** …and for the endings (none where the poster hangs). */
const ENDING_SCROLL: Record<EndingId, string> = {
  treasure: '宝',
  thanks: '恩',
  bandits: '',
  honest: '義',
  escort: '家',
  sleepover: '夢',
  lasttreat: '分',
  party: '友',
  dawdle: '',
};

const BRUSH_FONT =
  '"Hiragino Mincho ProN", "Yu Mincho", "Noto Serif JP", "Noto Serif CJK JP", serif';
const INK = 0x24211f;

/**
 * The end card's picture: the owner and Miwa at home, doing what they hurried back
 * for. The real rigs, posed (the owner's turntable figure, Miwa's view on a stand-in
 * sim Shiba), in a small set (a living room, the garden, a dojo) with props, then
 * scaled into a w × h frame.
 */
export function buildHomePicture(o: {
  owner: OwnerId;
  activity: Activity;
  /** What the walk came to, if it came to something: instead of the activity. */
  ending?: { id: EndingId; cast: EndingCast } | null;
  items: readonly ShopKind[];
  seed: number;
  won: boolean;
  /** Home from an evening walk: a sunset sky outside. */
  evening: boolean;
  /** Home from a snowy one: it's still coming down outside. */
  snowy: boolean;
  w: number;
  h: number;
}): HomePicture {
  const root = new Container();
  const scene = new Container();
  const s = Math.max(o.w / (VIEW.x1 - VIEW.x0), o.h / (VIEW.y1 - VIEW.y0));
  scene.scale.set(s);
  scene.position.set(
    o.w / 2 - ((VIEW.x0 + VIEW.x1) / 2) * s,
    o.h / 2 - ((VIEW.y0 + VIEW.y1) / 2) * s,
  );
  const mask = new Graphics().roundRect(0, 0, o.w, o.h, 18).fill(0xffffff);
  root.addChild(scene, mask);
  scene.mask = mask;

  const back = new Graphics();
  const props = new Graphics();
  const basket = new Graphics();
  const actors = new Container();
  const front = new Graphics();
  const fx = new Container();
  const held = new Graphics();
  scene.addChild(back, props, basket, actors, front, held, fx);

  const samurai = o.owner === 'samurai';
  const fig = samurai ? new SamuraiFacing() : new OwnerFacing();
  fig.showBasket = false;
  const pose: FacingPose = {
    view: 'front',
    phase: 0,
    walk: 0,
    reach: null,
    leashSide: -1,
    blink: false,
  };
  const shiba = new Shiba(new Rng(o.seed), () => undefined, { x: 0, bond: 70 });
  shiba.mood = 0.85;
  const shibaView = new ShibaView();
  const a: Actors = { fig, pose, shiba, shibaView };

  // The set, then who's where.
  const { ending } = o;
  const outdoors = ending ? ending.id === 'dawdle' : o.activity === 'playdate';
  if (outdoors) {
    garden(back, o.evening || !!ending, o.snowy, !!ending);
    // (Everything in the last of the light.)
    if (ending)
      back
        .rect(VIEW.x0, VIEW.y0, VIEW.x1 - VIEW.x0, VIEW.y1 - VIEW.y0)
        .fill({ color: 0xf08a4a, alpha: 0.12 });
  } else if (samurai)
    dojo(back, ending ? ENDING_SCROLL[ending.id] : (SCROLL[o.activity] ?? '道'), scene);
  else livingRoom(back, o.evening, o.snowy);
  const life = ending
    ? stageEnding(ending.id, a, ending.cast, props, front, fx, actors)
    : stage(o.activity, a, props, front, fx, scene);
  // The shopping, home and put down (not in the dojo).
  if (life.basketOut || (!samurai && !outdoors)) {
    drawBasket(basket, o.items, 1.15, o.seed);
    basket.position.set(life.basketX, -10);
  }
  actors.addChild(fig.root, shibaView.root);
  if (a.dog) actors.addChildAt(a.dog.view.root, 0);
  if (life.shibaInFront === false) actors.setChildIndex(shibaView.root, 0);

  // Settle Miwa's springs into her pose before the first frame.
  for (let i = 0; i < 90; i++) shibaView.update(shiba, 0, 1 / 60);
  let t = 0;
  let blinkAt = 2.5;
  const tick = (dt: number) => {
    t += dt;
    shibaView.update(shiba, 0, dt);
    a.dog?.view.update(a.dog.dx, true, dt);
    // A blink every few seconds (unless her eyes are meant to be shut).
    blinkAt -= dt;
    if (blinkAt < -0.12) blinkAt = 2.5 + ((t * 7.3) % 2.5);
    life.update(t, dt);
    fig.draw({ ...pose, blink: life.eyesShut || blinkAt < 0 });
    // What's in her hand goes where her hand really is (it can't be stretched).
    held.clear();
    if (life.hold && pose.reach) {
      life.hold(held, fig.root.x + fig.reachHand.x, fig.root.y + fig.reachHand.y, t);
      // A grip: the fingers close over the handle (drawn again, over it).
      if (life.grip) {
        fig.drawFist(held, fig.root.x + fig.reachHand.x, fig.root.y + fig.reachHand.y);
        if (pose.reachOther)
          fig.drawFist(held, fig.root.x + fig.otherHand.x, fig.root.y + fig.otherHand.y, true);
      }
    }
    if (life.holdOther && pose.reachOther) {
      const ox = fig.root.x + fig.otherHand.x;
      const oy = fig.root.y + fig.otherHand.y;
      life.holdOther(held, ox, oy, t);
    }
  };
  tick(0);
  const caption = ending
    ? endingCaption(ending.id, ending.cast)
    : CAPTIONS[o.activity][o.won ? 0 : 1];
  return { root, caption, tick };
}

/** Places the actors and props for one activity; returns its animation. */
function stage(
  act: Activity,
  a: Actors,
  props: Graphics,
  front: Graphics,
  fx: Container,
  scene: Container,
): Life {
  const { pose, shiba, shibaView } = a;
  const { placeFig, hand, placeMiwa } = direct(a);
  switch (act) {
    case 'nap': {
      // Asleep on the sofa under a blanket, curled up beside her; she sits with a hand
      // resting on Miwa's back, looking down at her.
      sofa(props, -60, 370);
      placeFig(40, 0.5, 0.2, 0.45, 26);
      pose.seat = { height: 138 };
      hand(105, -214, 1); // (on her head, stroking it)
      shiba.force('flop', 'active');
      placeMiwa(215, -118, -1, { sleep: true, ears: -0.6, tail: 0.1, wag: 0 });
      front
        .roundRect(225, -150, 140, 52, 22)
        .fill(0x6f9a96)
        .rect(240, -150, 10, 52)
        .fill(0xe8c48a)
        .rect(275, -150, 10, 52)
        .fill(0xe8c48a)
        .rect(310, -150, 10, 52)
        .fill(0xe8c48a);
      const zs = zzz(fx, 150, -205);
      return { ...still, basketX: -335, update: (t) => zs(t) };
    }
    case 'lunch': {
      // Her lunch on a plate in her hand; Miwa sits at her feet, begging, by an empty
      // bowl (the table's set behind them).
      diningTable(props, front, 200, 390, -165);
      placeFig(-150, 0.45, 0.15, 0.3);
      hand(14, -248);
      placeMiwa(85, 40, -1, { sit: 1, head: -0.5, ears: 0.45, tail: 0.6, wag: 1 }, Math.PI - 0.45);
      bowl(props, 150, 52);
      return {
        ...still,
        hold: (g, x, y) => {
          g.ellipse(x + 6, y - 4, 40, 9)
            .fill(0xf8f4ea)
            .ellipse(x + 6, y - 6, 32, 6)
            .fill(0xece4d2);
          g.poly([x - 16, y - 8, x + 26, y - 8, x + 6, y - 30]).fill(0xe8c48a);
          g.rect(x - 14, y - 13, 38, 5).fill(0x8cbf6a);
        },
      };
    }
    case 'playdate': {
      // Two dogs and a ball; she waves from the side (a small wave, elbow bent).
      placeFig(-270, 0.4, 0.15, 0);
      hand(74, -398, 1);
      pose.openHand = true;
      pose.elbowFlat = true;
      placeMiwa(40, 40, 1, { sit: 0, head: 0.05, ears: 0.45, tail: 0.8, wag: 1 });
      const dog = new NpcDog(1, 0, 'friendly', 'spaniel');
      const view = new NpcDogView(dog, { free: true });
      view.root.position.set(300, 40);
      view.root.scale.set(-1.25, 1.25); // (a friend about Miwa's size, facing her)
      a.dog = { view, dx: -260 };
      const ball = new Graphics()
        .circle(0, 0, 15)
        .fill(0xd8e05a)
        .moveTo(11 * Math.cos(-0.9), 11 * Math.sin(-0.9))
        .arc(0, 0, 11, -0.9, 0.9)
        .stroke({ width: 2.5, color: 0xf8f8f0 });
      fx.addChild(ball);
      return {
        ...still,
        update: (t) => {
          ball.position.set(175, 20 - Math.abs(Math.sin(t * 3.2)) * 60);
          hand(74 + Math.sin(t * 6) * 9, -398 + Math.cos(t * 6) * 3, 1);
        },
      };
    }
    case 'grandma': {
      // Grandma's cake on the table and a slice on her plate; Miwa in her new scarf.
      armchair(props, 225, 385);
      sideTable(props, -60, 60, -120);
      cake(props, 0, -120);
      cup(props, -45, -120);
      cup(props, 45, -120);
      knitting(props, 340, 22);
      placeFig(-230, 0.45, 0.15, 0.25);
      hand(14, -248);
      placeMiwa(
        140,
        40,
        -1,
        { sit: 1, head: -0.15, ears: 0.45, tail: 0.5, wag: 0.6 },
        Math.PI - 0.55,
      );
      // Grandma's scarf, worn: wrapped round her neck (in the collar's frame, so it
      // turns and tilts with her), one end hanging down her chest, fringed.
      const wool = 0xe8c48a;
      const stripe = 0x5f8a86;
      const scarf = new Graphics()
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
      for (const fxp of [-4, 0, 4]) scarf.rect(fxp, 53, 2, 6).fill(wool);
      scarf.rotation = 0.15;
      shibaView.wearAtCollar(scarf);
      return {
        ...still,
        hold: (g, x, y) => {
          g.ellipse(x + 6, y - 4, 34, 8).fill(0xf8f4ea);
          g.poly([x - 12, y - 7, x + 24, y - 7, x + 24, y - 30]).fill(0xf0d6a0);
          g.rect(x - 12, y - 19, 36, 5).fill(0xfff3df);
          g.circle(x + 18, y - 34, 4).fill(0xc9a0dc);
        },
      };
    }
    case 'teatime': {
      // Settled in the armchair: the saucer in one hand on her lap, the cup lifted in the
      // other by its handle, the pot steaming on the table; Miwa after the shortbread.
      armchair(props, -330, -110);
      sideTable(props, -20, 220, -95);
      teapot(props, 40, -95);
      cakeStand(props, 175, -95);
      placeFig(-235, 0.5, 0.12, 0.15, 26);
      pose.seat = { height: 132 };
      hand(34, -160);
      pose.reachOther = { side: 1, x: 62, y: -236, amount: 1 };
      placeMiwa(
        285,
        40,
        -1,
        { sit: 1, head: -0.45, ears: 0.45, tail: 0.5, wag: 0.5, snuffle: true },
        Math.PI - 0.35,
      );
      const steam = wisps(fx, 52, -165, 2);
      return {
        ...still,
        update: (t) => steam(t),
        hold: (g, x, y) => {
          // The saucer on her palm, her thumb over its rim.
          g.ellipse(x + 8, y + 6, 26, 6).fill(0xf8f4ea);
          g.ellipse(x + 8, y + 5, 15, 3).fill({ color: 0xd8d0c0, alpha: 0.7 });
          g.ellipse(x - 6, y + 4, 4.5, 3.4).fill(0xeee0c6);
        },
        holdOther: (g, x, y) => {
          // The cup by its handle, pinched at her fingertips (the cup beyond them), her
          // thumb over the handle.
          const cx = x + 30;
          const top = y + 18;
          g.roundRect(cx - 13, top - 24, 26, 22, 7).fill(0xf8f4ea);
          g.ellipse(cx, top - 23, 12, 3.5).fill(0xb07a4a);
          g.moveTo(cx - 15 + 6 * Math.cos(Math.PI - 1.4), top - 14 + 6 * Math.sin(Math.PI - 1.4))
            .arc(cx - 15, top - 14, 6, Math.PI - 1.4, Math.PI + 1.4, true)
            .stroke({ width: 3, color: 0xf8f4ea });
          g.ellipse(cx - 19, top - 17, 4, 3.2).fill(0xe2d3b6); // thumb
        },
      };
    }
    case 'shodo': {
      // Kneeling in seiza at his low writing desk, brush on the paper, the character
      // nearly done. Miwa's inky paw prints run from the desk to her: she's signed it.
      const top = -92;
      props
        .roundRect(-115, top, 230, 14, 4)
        .fill(0x2b2522)
        .rect(-103, top + 14, 12, -top + 14)
        .fill(0x231e1b)
        .rect(91, top + 14, 12, -top + 14)
        .fill(0x231e1b);
      props.poly([-95, top - 6, 95, top - 6, 101, top + 2, -101, top + 2]).fill(0xf7f1e1);
      const kanji = new Text({
        text: '犬',
        style: { fontFamily: BRUSH_FONT, fontSize: 60, fill: INK, fontWeight: '700' },
      });
      kanji.anchor.set(0.5);
      kanji.scale.y = 0.3; // (flat on the desk, foreshortened)
      kanji.position.set(-10, top - 2);
      scene.addChild(kanji);
      pawPrint(props, 62, top - 2, 0.45, INK);
      for (let i = 0; i < 4; i++) pawPrint(props, 160 + i * 30, 24 + (i % 2) * 12, 0.6, INK);
      props.roundRect(-88, top - 12, 30, 8, 3).fill(0x3a3634); // inkstone
      placeFig(-190, 0.68, 0, 0.6, 26);
      pose.seat = { height: 62, kneel: true };
      hand(118, -126, 1);
      placeMiwa(
        300,
        40,
        -1,
        { sit: 1, head: 0.1, ears: 0.45, tail: 0.5, wag: 0.8, look: 0.4 },
        Math.PI - 0.6,
      );
      return {
        ...still,
        hold: (g, x, y) => {
          // Held upright, tip down on the paper.
          g.moveTo(x + 2, y - 40)
            .lineTo(x + 4, y + 8)
            .stroke({ width: 6, color: 0x8a6a3c, cap: 'round' })
            .poly([x + 1, y + 6, x + 8, y + 6, x + 5, y + 22])
            .fill(INK);
        },
      };
    }
    case 'bushido': {
      // A formal bow to his student, who bows back (more or less).
      placeFig(-170, 0.65, 0.2, 0.5);
      placeMiwa(150, 40, -1, { sit: 1, head: 0.55, ears: 0.2, tail: 0.3, wag: 0.2 });
      return still;
    }
    case 'kumite': {
      // Guard up (both fists, elbows down and in), squared up to his sparring partner,
      // who stands square to him, ready.
      placeFig(-170, 0.55, 0.15, 0.1);
      hand(12, -300);
      pose.reachOther = { side: 1, x: 62, y: -318, amount: 1 };
      placeMiwa(170, 40, -1, { sit: 0, head: 0.1, ears: 0.45, tail: 0.8, wag: 0.6 });
      return still;
    }
    case 'kata': {
      // Chudan no kamae: the bokken held at the belly, its tip up toward the eyes of an
      // opponent who is, today, a shiba.
      placeFig(-170, 0.55, 0.25, 0.05);
      hand(6, -236);
      pose.reachOther = { side: 1, x: 30, y: -256, amount: 1 };
      placeMiwa(170, 40, -1, { sit: 0, head: -0.3, ears: 0.45, tail: 0.9, wag: 0 });
      return {
        ...still,
        grip: true,
        hold: (g, x, y) => {
          g.moveTo(x - 18, y + 24)
            .lineTo(x + 150, y - 100)
            .stroke({ width: 9, color: 0xc49a62, cap: 'round' });
        },
      };
    }
    case 'zazen': {
      // The zafu's taken: Miwa's asleep on it. He sits seiza beside her on the bare mat,
      // eyes closed, hands resting on his thighs, and lets her be.
      props.ellipse(170, 12, 90, 30).fill(0x2f3a4a).ellipse(170, 2, 86, 24).fill(0x3b4a5e);
      shiba.force('flop', 'active');
      placeMiwa(185, 4, -1, { sleep: true, ears: -0.5, tail: 0.2, wag: 0 });
      props.roundRect(10, -12, 46, 22, 5).fill(0x4b3527).rect(31, -72, 3, 62).fill(0x7a5a3c);
      placeFig(-160, 0.68, -0.05, 0.2, 26);
      pose.seat = { height: 62, kneel: true };
      const smoke = wisps(fx, 33, -80, 1, 0xd9d4cc);
      const zs = zzz(fx, 120, -95);
      return {
        ...still,
        eyesShut: true,
        shibaInFront: true,
        update: (t) => {
          smoke(t);
          zs(t);
        },
      };
    }
    case 'kendo': {
      // At ease after class: the shinai upright at his side, its tip on the floor; Miwa
      // sits by the helmet, guarding it.
      props
        .roundRect(240, -40, 110, 70, 30)
        .fill(0x23304a)
        .roundRect(255, -30, 80, 46, 18)
        .fill(0x3d4a64);
      for (let i = 0; i < 6; i++) props.rect(262 + i * 13, -28, 2.5, 42).fill(0xc9c1b6);
      placeFig(-170, 0.45, 0.3, 0.15);
      hand(-46, -212);
      placeMiwa(150, 40, 1, { sit: 1, head: -0.15, ears: 0.45, tail: 0.4, wag: 0.4 }, 0.6);
      return {
        ...still,
        grip: true,
        hold: (g, x, y) => {
          g.moveTo(x + 2, y - 40)
            .lineTo(x + 8, y + 240)
            .stroke({ width: 8, color: 0xd9c27a, cap: 'round' })
            .moveTo(x + 1, y - 40)
            .lineTo(x + 2, y + 18)
            .stroke({ width: 10, color: 0xf2ead8, cap: 'round' });
        },
      };
    }
  }
}

// ---------------------------------------------------------------- sets

const SNOW_SKY = 0xc3d1de;
/** The sky outside: a fair afternoon, or the last of the sunset. */
const SKY = { day: 0xbfdfeb, evening: 0xf4bd90 } as const;

/** Snow falling past a view: soft dots, big and small. */
function flurry(g: Graphics, x0: number, y0: number, x1: number, y1: number, n: number): void {
  const rng = new Rng(77);
  for (let i = 0; i < n; i++)
    g.circle(rng.range(x0 + 5, x1 - 5), rng.range(y0 + 5, y1 - 5), rng.range(1.8, 4.4)).fill({
      color: 0xffffff,
      alpha: 0.92,
    });
}

function livingRoom(g: Graphics, evening: boolean, snowy: boolean): void {
  g.rect(VIEW.x0, VIEW.y0, VIEW.x1 - VIEW.x0, WALL_FOOT - VIEW.y0).fill(0xe6d8bd);
  // Soft wallpaper stripes.
  for (let x = VIEW.x0; x < VIEW.x1; x += 44)
    g.rect(x, VIEW.y0, 16, WALL_FOOT - VIEW.y0).fill({ color: 0xdccba9, alpha: 0.6 });
  // A window with the afternoon in it, and curtains.
  g.roundRect(-110, -470, 210, 230, 6)
    .fill(0xf6efe2)
    .rect(-98, -458, 186, 206)
    .fill(evening ? SKY.evening : snowy ? SNOW_SKY : SKY.day);
  if (snowy) {
    // The garden wall under a good few inches, and more coming.
    g.rect(-98, -286, 186, 34).fill(0x8d9aa8);
    snowCap(g, new Rng(5), -98, 88, -284, 14, 8);
    flurry(g, -98, -458, 88, -290, 26);
  } else drawCumulus(g, -30, -282, 120, 52, cloudRandom(7)); // (a cloud going by)
  g.rect(-6, -458, 10, 206)
    .fill(0xf6efe2)
    .rect(-98, -360, 186, 10)
    .fill(0xf6efe2)
    .poly([-140, -485, -95, -485, -110, -230, -150, -230])
    .fill(0x6f8fa6)
    .poly([95, -485, 140, -485, 150, -230, 110, -230])
    .fill(0x6f8fa6)
    .rect(-160, -492, 320, 9)
    .fill(0x8a6a4a);
  // A framed picture (a little shiba, of course) and a lamp.
  g.roundRect(-400, -440, 110, 86, 4)
    .fill(0x8a6a4a)
    .rect(-392, -432, 94, 70)
    .fill(0xf3ead6)
    .circle(-345, -392, 16)
    .fill(0xd98b4a)
    .poly([-356, -404, -350, -420, -344, -404])
    .fill(0xd98b4a)
    .poly([-346, -404, -340, -420, -334, -404])
    .fill(0xd98b4a);
  // A wall shelf: a few books and a little plant.
  g.rect(-400, -296, 118, 8).fill(0x8a6a4a);
  const books = [0x5f8a86, 0xe8c48a, 0x6f8fa6, 0xc9a0dc, 0x8d6040];
  books.forEach((c, k) => g.rect(-394 + k * 13, -340 + (k % 2) * 6, 11, 44 - (k % 2) * 6).fill(c));
  g.roundRect(-318, -318, 26, 22, 4)
    .fill(0xc9a27a)
    .ellipse(-312, -326, 10, 13)
    .fill(0x6aa35a)
    .ellipse(-298, -330, 9, 12)
    .fill(0x5f9550);
  // Skirting and floorboards.
  g.rect(VIEW.x0, WALL_FOOT - 14, VIEW.x1 - VIEW.x0, 14).fill(0xf4ecdc);
  g.rect(VIEW.x0, WALL_FOOT, VIEW.x1 - VIEW.x0, VIEW.y1 - WALL_FOOT).fill(0xa8774e);
  for (let y = WALL_FOOT + 18; y < VIEW.y1; y += 20)
    g.rect(VIEW.x0, y, VIEW.x1 - VIEW.x0, 2).fill({ color: 0x8c6240, alpha: 0.6 });
  // Afternoon light from the window, falling across the floor.
  g.poly([-98, WALL_FOOT, 88, WALL_FOOT, 160, VIEW.y1, -40, VIEW.y1]).fill({
    color: evening ? 0xffc98a : 0xfff4d6,
    alpha: evening ? 0.3 : 0.16,
  });
  // A rug under it all.
  g.ellipse(40, 32, 330, 40)
    .fill(0x5f8a86)
    .ellipse(40, 32, 300, 30)
    .stroke({ width: 4, color: 0xe8c48a });
}

/** The sun going down behind the fence, and all it lights up. */
function sunset(g: Graphics): void {
  const [x, y] = [262, -262];
  for (const [r, a] of [
    [250, 0.1],
    [175, 0.14],
    [112, 0.22],
  ] as const)
    g.circle(x, y, r).fill({ color: 0xffe2a0, alpha: a });
  g.circle(x, y, 62).fill(0xffe9b8);
  for (const [cx, cy, w] of [
    [-20, -392, 150],
    [300, -352, 190],
    [120, -318, 120],
  ] as const)
    g.roundRect(cx - w / 2, cy, w, 9, 5).fill({ color: 0xffd9a8, alpha: 0.75 });
}

function garden(g: Graphics, evening: boolean, snowy: boolean, sundown = false): void {
  g.rect(VIEW.x0, VIEW.y0, VIEW.x1 - VIEW.x0, WALL_FOOT - VIEW.y0).fill(
    evening ? SKY.evening : snowy ? SNOW_SKY : SKY.day,
  );
  const rng = new Rng(9);
  if (sundown) sunset(g);
  else {
    drawCumulus(g, -200, -392, 220, 78, cloudRandom(3));
    drawCumulus(g, 250, -372, 160, 58, cloudRandom(11));
  }
  // A tree, the fence, the hedge.
  g.rect(-405, -330, 26, 300)
    .fill(0x7a5a3c)
    .circle(-392, -380, 95)
    .fill(snowy ? 0x55786a : 0x6aa35a)
    .circle(-330, -330, 60)
    .fill(snowy ? 0x4c6e5c : 0x5f9550);
  if (snowy)
    for (const [x, y, r] of [
      [-392, -380, 95],
      [-330, -330, 60],
    ] as const)
      snowDome(g, rng, x, y, r);
  g.rect(VIEW.x0, -210, VIEW.x1 - VIEW.x0, 12)
    .fill(0xe9e0cc)
    .rect(VIEW.x0, -130, VIEW.x1 - VIEW.x0, 12)
    .fill(0xe9e0cc);
  for (let x = VIEW.x0 + 10; x < VIEW.x1; x += 42)
    g.poly([x, -230, x + 13, -246, x + 26, -230, x + 26, WALL_FOOT, x, WALL_FOOT]).fill(0xf2ead8);
  if (snowy) {
    for (let x = VIEW.x0 + 10; x < VIEW.x1; x += 42)
      g.moveTo(x - 3, -226)
        .quadraticCurveTo(x - 2, -240, x + 13, -254)
        .quadraticCurveTo(x + 28, -240, x + 29, -226)
        .quadraticCurveTo(x + 13, -236, x - 3, -226)
        .fill(SNOW);
    g.rect(VIEW.x0, WALL_FOOT - 40, VIEW.x1 - VIEW.x0, 40).fill(0x4c6e5c);
    snowCap(g, rng, VIEW.x0 - 10, VIEW.x1 + 10, WALL_FOOT - 40, 17, 14);
    g.rect(VIEW.x0, WALL_FOOT, VIEW.x1 - VIEW.x0, VIEW.y1 - WALL_FOOT).fill(0xe9f0f7);
    for (let i = 0; i < 9; i++)
      g.ellipse(VIEW.x0 + 60 + i * 86, WALL_FOOT + 18 + ((i * 41) % 74), 64, 6).fill({
        color: i % 2 ? 0xffffff : SNOW_SHADE,
        alpha: 0.7,
      });
    flurry(g, VIEW.x0, VIEW.y0, VIEW.x1, WALL_FOOT - 60, 70);
    return;
  }
  g.rect(VIEW.x0, WALL_FOOT - 36, VIEW.x1 - VIEW.x0, 36).fill(0x5f8f55);
  for (let x = VIEW.x0; x < VIEW.x1; x += 34) g.circle(x + 17, WALL_FOOT - 36, 20).fill(0x5f8f55);
  // Flowers in the hedge (no red: that's Miwa's and the owner's hair).
  const cols = [0xf2c46b, 0xffffff, 0xc9a0dc, 0x9cc3e6];
  for (let i = 0; i < 18; i++)
    g.circle(VIEW.x0 + 30 + i * 52, WALL_FOOT - 40 + (i % 3) * 9, 6).fill(cols[i % cols.length]!);
  g.rect(VIEW.x0, WALL_FOOT, VIEW.x1 - VIEW.x0, VIEW.y1 - WALL_FOOT).fill(0x8cbf6a);
  for (let i = 0; i < 40; i++) {
    const x = VIEW.x0 + ((i * 97) % (VIEW.x1 - VIEW.x0));
    const y = WALL_FOOT + 8 + ((i * 37) % 90);
    g.moveTo(x, y)
      .lineTo(x - 3, y - 9)
      .moveTo(x, y)
      .lineTo(x + 4, y - 8)
      .stroke({ width: 2, color: 0x76a85a });
  }
}

function dojo(g: Graphics, scroll: string, scene: Container): void {
  g.rect(VIEW.x0, VIEW.y0, VIEW.x1 - VIEW.x0, WALL_FOOT - VIEW.y0).fill(0xf1ead9);
  // Beams and posts.
  g.rect(VIEW.x0, -490, VIEW.x1 - VIEW.x0, 18).fill(0x4b3527);
  for (const x of [-300, 110]) g.rect(x, VIEW.y0, 18, WALL_FOOT - VIEW.y0).fill(0x4b3527);
  // Shoji on the left: paper and lattice, lit from outside.
  g.rect(VIEW.x0, -482, -300 - VIEW.x0, 442).fill(0xfbf6ea);
  for (let x = VIEW.x0 + 30; x < -300; x += 42) g.rect(x, -482, 3, 442).fill(0x8a6a4a);
  for (let y = -440; y < -40; y += 56) g.rect(VIEW.x0, y, -300 - VIEW.x0, 3).fill(0x8a6a4a);
  // The tokonoma on the right: an alcove with the hanging scroll.
  g.rect(128, -482, VIEW.x1 - 128, 442)
    .fill(0xe6dcc4)
    .rect(128, -70, VIEW.x1 - 128, 30)
    .fill(0x5a4030);
  if (scroll) {
    g.rect(260, -460, 90, 8)
      .fill(0x4b3527)
      .rect(266, -452, 78, 300)
      .fill(0xf7f1e1)
      .rect(260, -152, 90, 8)
      .fill(0x4b3527);
    const t = new Text({
      text: scroll.split('').join('\n'),
      style: {
        fontFamily: BRUSH_FONT,
        fontSize: scroll.length > 2 ? 52 : 74,
        fill: INK,
        fontWeight: '700',
        align: 'center',
        lineHeight: scroll.length > 2 ? 62 : 90,
      },
    });
    t.anchor.set(0.5);
    t.position.set(305, -302);
    scene.addChild(t);
  }
  // A rack of bokken on the wall, right of where he stands (clear of his head), and
  // ikebana in the far corner of the alcove.
  g.rect(-36, -350, 9, 90).fill(0x4b3527).rect(84, -350, 9, 90).fill(0x4b3527);
  for (let n = 0; n < 3; n++) {
    const y = -340 + n * 28;
    g.roundRect(-56, y, 170, 8, 4).fill(0xc49a62).rect(-56, y, 40, 8).fill(0x9a7448);
  }
  const vx = 368;
  g.ellipse(vx, -76, 26, 9)
    .fill(0x3d4a5e)
    .roundRect(vx - 20, -94, 40, 20, 8)
    .fill(0x4d5c74);
  g.moveTo(vx - 4, -94)
    .quadraticCurveTo(vx - 30, -166, vx + 6, -214)
    .stroke({ width: 4, color: 0x6b4f35, cap: 'round' })
    .moveTo(vx + 4, -94)
    .quadraticCurveTo(vx + 26, -134, vx + 16, -160)
    .stroke({ width: 3, color: 0x6b4f35, cap: 'round' });
  for (const [bx, by] of [
    [vx + 6, -216],
    [vx - 14, -176],
    [vx + 18, -160],
    [vx - 22, -142],
    [vx + 12, -192],
  ] as const)
    g.circle(bx, by, 7).fill(0xf6e6ee).circle(bx, by, 2.6).fill(0xe8c48a);
  // Tatami: woven mats with dark cloth borders.
  g.rect(VIEW.x0, WALL_FOOT, VIEW.x1 - VIEW.x0, VIEW.y1 - WALL_FOOT).fill(0xd2c58e);
  for (let y = WALL_FOOT + 6; y < VIEW.y1; y += 7)
    g.rect(VIEW.x0, y, VIEW.x1 - VIEW.x0, 1.5).fill({ color: 0xbfb27a, alpha: 0.7 });
  // Sunlight through the shoji, lying across the mats.
  g.poly([VIEW.x0, WALL_FOOT, -300, WALL_FOOT, -200, VIEW.y1, VIEW.x0, VIEW.y1]).fill({
    color: 0xffffff,
    alpha: 0.22,
  });
  g.rect(VIEW.x0, WALL_FOOT + 48, VIEW.x1 - VIEW.x0, 6).fill(0x3f4a3a);
  for (const x of [-260, 60, 380]) g.rect(x, WALL_FOOT, 6, 48).fill(0x3f4a3a);
}
