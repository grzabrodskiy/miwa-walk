import { type Container, Graphics, Point } from 'pixi.js';
import { clamp, lerp, smoothstep } from '@/core/math';
import { Spring } from '@/core/Spring';
import { TUNING } from '@/sim/tuning';
import type { SimEvent } from '@/sim/types';
import type { WalkSim } from '@/sim/WalkSim';
import { SpeechBubble } from '../people/SpeechBubble';
import { Planter } from '../Planter';
import { GROUND_Y, laneScale, laneY, PX_PER_M } from '../projection';
import { drawTreat } from '../treatArt';
import { drawKitten, drawLeap, drawPaws, drawPoster, MAME } from './findArt';

/** The planter's lane, and where its rim is over the ground (px). */
const LANE = 0.15;
const RIM = -42;
/** The kitten behind it: only ear tips, right down, and up as far as it dares (px from the rim). */
const EARS = 27;
const DOWN = 48;
const UP = 1;
/** A poster's middle (px). */
const POSTER_Y = GROUND_Y - 176;
/** Prints: how far they run (m), and between two of them. */
const TRAIL = 1.5;
const PRINT_EVERY = 0.13;
const PRINT_LANE = 0.32;
/** How near Miwa is when it mews (m), and how often (s). */
const HEARD = 6.5;
const MEW_EVERY = 3.1;
const MEWS = ['Mew?', 'Mew…', '…mew?', 'Mew mew?'] as const;

export interface KittenFrame {
  anchorX: number;
  cameraPx: number;
  viewW: number;
  tint: number;
  textScale: number;
  /** There's something to read at the top, or somebody's talking. */
  busy: boolean;
  dt: number;
}

/**
 * The missing kitten's side of the street (sim/Kitten.ts): the posters, the prints, and the planter
 * with somebody small behind it. (In the basket, it's the owner's view that has it; at home, it's a cat.)
 */
export class KittenView {
  private readonly posters: { g: Container; x: number }[] = [];
  private readonly prints: Graphics | null = null;
  private readonly planter: Planter | null = null;
  private readonly kitten = new Graphics();
  private readonly treat = drawTreat(new Graphics());
  private readonly bubble = new SpeechBubble();
  private readonly rise = new Spring(DOWN, 120, 14);
  private time = 0;
  private nextMew = 1;
  private mews = 0;
  /** It's out from behind there. */
  private out = false;

  constructor(
    private readonly sim: WalkSim,
    parent: Container,
    /** Into the owner's basket it hops, from here (global). */
    private readonly hopIn: (g: Graphics, from: Point) => void,
    private readonly mew: (x: number) => void,
  ) {
    const { hunt } = sim;
    if (!hunt) return;
    const lamps = sim.scentSpots.filter((s) => s.kind === 'lamp' && s.x > 4).map((s) => s.x);
    // (They're up all along here; it's the first one you see that you stop at.)
    const up = hunt.step === 'poster' ? [hunt.clue!] : [lamps[0], lamps[3]];
    for (const x of up) {
      if (x === undefined) continue;
      const g = drawPoster();
      g.zIndex = 4;
      this.posters.push({ g, x });
      parent.addChild(g);
    }
    if (hunt.step === 'prints') {
      this.prints = drawPaws(
        new Graphics(),
        Math.round(TRAIL / PRINT_EVERY),
        PRINT_EVERY * PX_PER_M,
        sim.snowy,
      );
      this.prints.zIndex = 3;
      parent.addChild(this.prints);
    }
    if (hunt.planter !== null) {
      this.planter = new Planter(sim.snowy);
      this.planter.back.zIndex = 10 + LANE * 10 - 0.3;
      this.kitten.zIndex = this.planter.back.zIndex + 0.1;
      this.planter.front.zIndex = this.planter.back.zIndex + 0.2;
      this.treat.zIndex = this.planter.front.zIndex + 0.1;
      this.treat.visible = false;
      this.bubble.root.zIndex = 59;
      parent.addChild(
        this.planter.back,
        this.kitten,
        this.planter.front,
        this.treat,
        this.bubble.root,
      );
    }
  }

  onEvent(e: SimEvent): void {
    if (e.type !== 'kitten') return;
    if (e.what === 'scared') {
      this.out = true;
      this.bubble.hush();
      this.planter?.rustle();
    } else if (e.what === 'found') {
      // Over the rim, and into the basket.
      this.out = true;
      this.bubble.hush();
      this.planter?.rustle();
      this.treat.visible = false;
      this.hopIn(
        drawLeap(new Graphics(), this.sim.owner.x > this.sim.hunt!.planter! ? 1 : -1),
        this.kitten.toGlobal({ x: 0, y: 0 }, new Point()),
      );
    }
  }

  /** Where a treat for it lands (global), just in front of the planter; and it's there. */
  mouthGlobal(out: Point): Point {
    return (this.planter?.front ?? this.kitten).toGlobal({ x: 26 * this.side, y: 6 }, out);
  }
  catchTreat(): void {
    this.treat.visible = !this.out;
    this.planter?.rustle();
    this.bubble.say('Mew!', 0.9);
  }

  /** Which side of it Miwa is. */
  private get side(): -1 | 1 {
    return this.sim.shiba.x < (this.sim.hunt?.planter ?? 0) ? -1 : 1;
  }

  update(f: KittenFrame): void {
    const { sim, planter } = this;
    const { hunt, shiba } = sim;
    if (!hunt) return;
    const offset = f.anchorX - f.cameraPx;
    const put = (c: Container, x: number, y: number, k: number) => {
      c.position.set(x * PX_PER_M + offset, y);
      c.scale.set(k);
      c.tint = f.tint;
      c.visible = c.x > -260 && c.x < f.viewW + 260;
    };
    for (const p of this.posters) put(p.g, p.x, POSTER_Y, 1);
    if (this.prints) put(this.prints, hunt.clue! - 0.35, laneY(PRINT_LANE), laneScale(PRINT_LANE));
    if (!planter) return;
    const x = hunt.planter!;
    const y = laneY(LANE);
    const k = laneScale(LANE);
    put(planter.back, x, y, k);
    put(planter.front, x, y, k);
    const treat = this.treat.visible;
    put(this.treat, x, y, k);
    this.treat.visible = treat;
    this.treat.position.set(planter.front.x + 26 * this.side * k, y + 6);
    this.treat.scale.set(k * 1.2);
    if (f.dt <= 0) return;
    this.time += f.dt;
    planter.update(f.dt);
    // Up behind the rim, bit by bit: the longer nobody frightens it, the more of it there is.
    const there = sim.kittenHides !== null && !this.out;
    const dares = sim.kittenDares;
    const d = shiba.x - x;
    const twitch = 5 * Math.max(0, Math.sin(this.time * 1.7)) ** 6 * (1 - dares);
    const shy = there ? lerp(EARS, UP, smoothstep(dares)) - twitch : DOWN;
    const at = this.rise.update(shy, f.dt);
    this.kitten.visible = there && at < DOWN - 6 && planter.back.visible;
    this.kitten.position.set(planter.back.x + 4 * k, y + (RIM + at) * k);
    this.kitten.scale.set(k);
    this.kitten.tint = f.tint;
    // (All a-tremble, at first.)
    this.kitten.x += there && dares < 0.6 ? Math.sin(this.time * 31) * 0.7 : 0;
    if (this.kitten.visible)
      drawKitten(this.kitten.clear(), MAME, clamp(d * 1.4, -1, 1), (this.time * 0.6) % 1.5 < 0.05);
    this.bubble.root.position.set(planter.back.x + 6, y + (RIM - 46) * k);
    this.bubble.update(f.textScale, f.dt);
    if (!there) return;
    this.nextMew -= f.dt;
    if (this.nextMew > 0 || Math.abs(d) > HEARD || f.busy) return;
    this.nextMew = MEW_EVERY;
    this.bubble.say(MEWS[this.mews++ % MEWS.length]!, 1.2);
    if (dares < 0.2) planter.rustle();
    this.mew(planter.back.x);
  }
}

/** How long it takes it to hop into the basket, or out (s): then its head comes up. */
export const HOP_S = TUNING.kitten.hops;
