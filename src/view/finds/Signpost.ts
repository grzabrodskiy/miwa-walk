import { Container, Graphics, Text, type PointData } from 'pixi.js';
import { clamp, damp } from '@/core/math';
import type { Special, WalkSim } from '@/sim/WalkSim';
import { messageBox } from '../messageBox';
import { BUBBLE, PALETTE, UI_FONT, UI_FONT_SCALE } from '../palette';
import { GROUND_Y, PX_PER_M } from '../projection';

const U = PALETTE.ui;
/** What each thing is, and what Miwa does if you stop for it. */
const SAYS: Record<Special['kind'], readonly [string, string]> = {
  glove: ['Somebody’s lost glove', 'Miwa picks it up'],
  biscuits: ['A bag of dog biscuits!', 'Miwa finds them'],
  ball: ['A ball!', 'Miwa picks it up'],
  butterfly: ['A butterfly', 'Miwa takes a look'],
  kittens: ['A box of kittens!', 'Miwa says hello'],
  puppy: ['A lost puppy!', 'Miwa goes to her'],
  shy: ['Somebody shy…', 'Miwa waits with them'],
};
/** How far over the pavement the tip is (px), and how near the screen's edge it stops. */
const TIP_Y = 708;
const OVER_PERSON_Y = 520;
const EDGE = 26;
/** Half the width of what's under it, for a fingertip (px). */
const TAP_HALF = 90;
/** …and how high it waits there: between the shopping list and a phone's buttons. */
const EDGE_Y = 632;

interface Told {
  /** Street metres. */
  x: number;
  y: number;
  lines: readonly [string, string];
  /** Off the screen, it waits at the edge, pointing. */
  follow: boolean;
}

/** What there is to say, and about what: something to stop for, or where to take what she has. */
export function signFor(sim: WalkSim): Told | null {
  const it = sim.special;
  const home = sim.takeBack;
  // (On an errand, it's the errand that counts, but for what's right here.)
  if (it && (!home || sim.inReach(it)))
    return { x: it.x, y: TIP_Y, lines: [SAYS[it.kind][0], whatToDo(sim, it)], follow: false };
  if (home) {
    const lines =
      home.kind === 'puppy'
        ? (['Kinako’s home', 'Bring her here'] as const)
        : (['It’s their glove!', 'Bring it here'] as const);
    return { x: home.x, y: OVER_PERSON_Y, lines, follow: true };
  }
  return null;
}

/** The very next thing to do about it, from where you are: it has to work if you do just that. */
function whatToDo(sim: WalkSim, it: Special): string {
  if (it.hiding) return 'Scared of the scream! Give them a moment';
  if (sim.inReach(it)) return `Stand still: ${SAYS[it.kind][1]}`;
  const passed = (it.x - sim.owner.x) * sim.owner.heading < 0;
  return passed ? 'Go back to it' : 'Walk up to it';
}

/**
 * A sign with a pointer, over whatever it's about: like the ones on the shop doors, for the
 * things that turn up along the street.
 */
export class Signpost {
  readonly root = new Container({ label: BUBBLE });
  private readonly bg = new Graphics();
  private readonly title = line(27, U.text, '700');
  private readonly how = line(23, 0xf2c46b, '600');
  private told: Told | null = null;
  private shown = '';
  private box = '';
  private pointer = 0;
  private on = 0;
  private time = 0;

  constructor() {
    this.root.eventMode = 'none';
    this.root.visible = false;
    this.title.y = -86;
    this.how.y = -52;
    this.root.addChild(this.bg, this.title, this.how);
  }

  /** Up, over something to stop for: nothing else to read just now. */
  get telling(): boolean {
    return this.root.visible && !this.told?.follow;
  }

  /** `touch`: there are buttons in the corner to keep clear of. */
  update(
    sim: WalkSim,
    offset: number,
    viewW: number,
    scale: number,
    touch: boolean,
    dt: number,
  ): void {
    const told = signFor(sim);
    if (told) this.told = told;
    this.on = damp(this.on, told ? 1 : 0, 12, dt);
    this.time += dt;
    this.root.visible = this.on > 0.02 && this.told !== null;
    if (!this.root.visible) return;
    const { x, y, lines, follow } = this.told!;
    const at = x * PX_PER_M + offset;
    const side = !follow ? 0 : at < EDGE ? -1 : at > viewW - EDGE ? 1 : 0;
    const far = `${Math.max(1, Math.round(Math.abs(x - sim.owner.x)))} m`;
    const title = side < 0 ? `◀ ${lines[0]}` : side > 0 ? `${lines[0]} ▶` : lines[0];
    // (Always all on screen, with the pointer still over what it's about.)
    const how = side ? `${lines[1]} · ${far}` : lines[1];
    const w = this.write(title, how);
    const half = (w / 2) * scale;
    const px = clamp(at, half + EDGE, viewW - half - EDGE);
    this.draw(w, side ? null : Math.round(clamp((at - px) / scale, 28 - w / 2, w / 2 - 28)));
    this.root.position.set(
      px,
      (side ? EDGE_Y : touch ? Math.min(y, EDGE_Y) : y) + Math.sin(this.time * 3) * 4,
    );
    this.root.alpha = this.on;
    this.root.scale.set(scale * (0.9 + 0.1 * this.on));
  }

  /** Whether a screen point's on it, or on whatever it's over (with room for a finger). */
  hit(global: PointData): boolean {
    if (!this.root.visible) return false;
    const p = this.root.toLocal(global);
    const b = this.bg.bounds;
    const onSign = p.x >= b.minX && p.x <= b.maxX && p.y >= b.minY && p.y <= 0;
    const foot = (GROUND_Y + 40 - this.root.y) / this.root.scale.y;
    return onSign || (Math.abs(p.x - this.pointer) <= TAP_HALF && p.y > 0 && p.y <= foot);
  }

  /** What it says, and how wide that makes it. */
  private write(title: string, how: string): number {
    const key = `${title}|${how}`;
    if (key !== this.shown) {
      this.shown = key;
      this.title.text = title;
      this.how.text = how;
    }
    return Math.max(this.title.width, this.how.width) + 36;
  }

  /** `pointAt`: where the pointer is, from the middle (null: none). */
  private draw(w: number, pointAt: number | null): void {
    this.pointer = pointAt ?? 0;
    const box = `${w}|${pointAt}`;
    if (box === this.box) return;
    this.box = box;
    messageBox(this.bg.clear(), -w / 2, -94, w, 78, pointAt === null ? 0 : 16, this.pointer);
  }
}

function line(size: number, fill: number, fontWeight: '600' | '700'): Text {
  const t = new Text({
    text: '',
    style: { fontFamily: UI_FONT, fontSize: size * UI_FONT_SCALE, fontWeight, fill },
  });
  t.anchor.set(0.5, 0);
  return t;
}
