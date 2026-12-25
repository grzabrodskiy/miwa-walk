import { Container, Graphics, Text } from 'pixi.js';
import { clamp, damp } from '@/core/math';
import type { Special, WalkSim } from '@/sim/WalkSim';
import { PALETTE, UI_FONT, UI_FONT_SCALE } from '../palette';
import { PX_PER_M } from '../projection';

const U = PALETTE.ui;
/** What each thing is, and what happens if you stop for it. */
const SAYS: Record<Special['kind'], readonly [string, string]> = {
  glove: ['Somebody’s lost glove', 'Stand still here: Miwa picks it up'],
  biscuits: ['A bag of dog biscuits!', 'Stand still here: Miwa finds them'],
  ball: ['A ball!', 'Stand still here: Miwa picks it up'],
  butterfly: ['A butterfly', 'Stand still here: Miwa takes a look'],
  kittens: ['A box of kittens!', 'Stand still here: Miwa says hello'],
  puppy: ['A lost puppy!', 'Stand still here: Miwa goes to her'],
  shy: ['Somebody shy…', 'Stand still here: Miwa waits with them'],
};
/** How far over the pavement the tip is (px), and how near the screen's edge it stops. */
const TIP_Y = 708;
const OVER_PERSON_Y = 520;
const EDGE = 26;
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
  const home = sim.takeBack;
  if (home) {
    const lines =
      home.kind === 'puppy'
        ? (['Kinako’s home', 'Bring her here'] as const)
        : (['It’s their glove!', 'Bring it here'] as const);
    return { x: home.x, y: OVER_PERSON_Y, lines, follow: true };
  }
  const it = sim.special;
  return it && { x: it.x, y: TIP_Y, lines: SAYS[it.kind], follow: false };
}

/**
 * A sign with a pointer, over whatever it's about: like the ones on the shop doors, for the
 * things that turn up along the street.
 */
export class Signpost {
  readonly root = new Container({ label: 'signpost' });
  private readonly bg = new Graphics();
  private readonly title = line(27, U.text, '700');
  private readonly how = line(23, 0xf2c46b, '600');
  private told: Told | null = null;
  private shown = '';
  private on = 0;
  private time = 0;

  constructor() {
    this.root.eventMode = 'none';
    this.root.visible = false;
    this.root.addChild(this.bg, this.title, this.how);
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
    this.draw(title, side ? `${lines[1]} · ${far}` : lines[1], side);
    const half = (this.root.getLocalBounds().width / 2) * scale;
    this.root.position.set(
      side ? clamp(at, half + EDGE, viewW - half - EDGE) : at,
      (side ? EDGE_Y : touch ? Math.min(y, EDGE_Y) : y) + Math.sin(this.time * 3) * 4,
    );
    this.root.alpha = this.on;
    this.root.scale.set(scale * (0.9 + 0.1 * this.on));
  }

  private draw(title: string, how: string, side: number): void {
    const key = `${title}|${how}`;
    if (key === this.shown) return;
    this.shown = key;
    this.title.text = title;
    this.how.text = how;
    const w = Math.max(this.title.width, this.how.width) + 36;
    this.bg
      .clear()
      .roundRect(-w / 2, -94, w, 78, 14)
      .fill({ color: U.panel, alpha: 0.92 })
      .roundRect(-w / 2, -94, w, 78, 14)
      .stroke({ width: 2, color: 0xf2c46b, alpha: 0.75 });
    if (!side) this.bg.poly([-11, -17, 11, -17, 0, 0]).fill({ color: U.panel, alpha: 0.92 });
    this.title.y = -86;
    this.how.y = -52;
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
