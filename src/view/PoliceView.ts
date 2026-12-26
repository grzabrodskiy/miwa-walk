import { type Container, Graphics, type Point } from 'pixi.js';
import { damp, lerp } from '@/core/math';
import type { Officer } from '@/sim/Police';
import { laneScale, laneY, PX_PER_M } from './projection';
import { KUMA } from './shibaCoats';
import { type ShibaScript, ShibaView } from './ShibaView';

const LANE = 0.62;
const SIZE = 1.08;
const NAVY = 0x2c3e5e;
const NAVY_DARK = 0x1d2a42;
const GOLD = 0xe8b64a;

/** Miwa, stopped: down she sits, ears back, looking anywhere but at the officer. */
export const GUILTY: ShibaScript = { sit: 1, ears: -0.9, head: 0.3, tail: 0.5, look: 0.9 };

/** A peaked cap, a little over one eye; its middle on the crown, the peak to the right. */
function drawCap(g: Graphics): void {
  g.moveTo(-19, 0)
    .bezierCurveTo(-27, -8, -25, -17, -13, -19)
    .bezierCurveTo(-2, -23, 13, -23, 20, -15)
    .bezierCurveTo(25, -10, 21, -4, 18, 0)
    .closePath()
    .fill(NAVY);
  g.moveTo(-19, 1)
    .quadraticCurveTo(0, -7, 18, 0)
    .lineTo(18, 6)
    .quadraticCurveTo(0, 0, -18, 7)
    .closePath()
    .fill(NAVY_DARK);
  // The peak, and a shine along it.
  g.moveTo(5, 1)
    .quadraticCurveTo(22, -1, 32, 9)
    .quadraticCurveTo(18, 6, 5, 6)
    .closePath()
    .fill(0x14181f);
  g.moveTo(14, 3)
    .quadraticCurveTo(22, 3.5, 27, 6.5)
    .stroke({ width: 1.4, color: 0x5a6880, cap: 'round' });
  star(g, 9, -11, 5.6);
}

function star(g: Graphics, x: number, y: number, r: number): void {
  const pts: number[] = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const k = i % 2 ? r * 0.45 : r;
    pts.push(x + Math.cos(a) * k, y + Math.sin(a) * k);
  }
  g.poly(pts).fill(GOLD);
}

/** A ticket: a slip with a line or two on it, stamped with a paw. */
export function drawTicket(g: Graphics): Graphics {
  g.roundRect(-13, -9, 30, 21, 2).fill(0xfbf6ea).stroke({ width: 1.2, color: 0xc9bfa9 });
  g.rect(-13, -9, 30, 4.5).fill(NAVY);
  for (const y of [-0.5, 3.5, 7.5]) g.rect(-9, y, y > 5 ? 9 : 13, 1.3).fill(0xa89f8c);
  g.ellipse(10.5, 7, 3, 2.4).fill(NAVY);
  for (const [x, y] of [
    [7.4, 3.8],
    [10.5, 2.8],
    [13.6, 3.8],
  ] as const)
    g.circle(x, y, 1.2).fill(NAVY);
  return g;
}

/** Officer Kuma: a shiba in a cap, with a ticket pad (sim/Police.ts). */
export class PoliceView {
  readonly shiba = new ShibaView(KUMA);
  private pad: Graphics | null = null;
  private lastX = NaN;
  private lane = LANE;
  private barkT = 0;

  constructor(private readonly parent: Container) {
    const cap = new Graphics();
    drawCap(cap);
    cap.rotation = 0.08;
    this.shiba.wear('cap', cap);
    const badge = new Graphics();
    badge.circle(0, 20, 9).fill(NAVY_DARK);
    star(badge, 0, 20, 7.5);
    this.shiba.wearAtThroat(badge, 6);
    parent.addChild(this.shiba.root);
  }

  destroy(): void {
    this.shiba.root.destroy({ children: true });
  }

  halt(): void {
    this.shiba.say('HALT!', 0xf2c46b, 1.8);
    this.pad = drawTicket(new Graphics());
    this.shiba.carry(this.pad);
  }

  /** The ticket's out of Kuma's mouth (where it was, global), or put away. */
  takePad(out: Point): Point {
    const p = this.shiba.mouthGlobal(out);
    this.shiba.carry(null);
    this.pad?.destroy();
    this.pad = null;
    return p;
  }

  /** A treat? What ticket. */
  bribed(): void {
    this.shiba.catchTreat();
  }

  update(
    officer: Officer,
    f: { alpha: number; dt: number; offset: number; tint: number },
    /** Something loud said. */
    bark: () => void,
  ): void {
    const { shiba } = this;
    const x = lerp(officer.prevX, officer.x, f.alpha) * PX_PER_M;
    // (Off home, in by the wall, clear of them.)
    if (f.dt > 0) this.lane = damp(this.lane, officer.state === 'leaving' ? 0.3 : LANE, 3, f.dt);
    const { root } = shiba;
    root.position.set(x + f.offset, laneY(this.lane));
    root.zIndex = 10 + this.lane * 10;
    root.scale.set(laneScale(this.lane) * SIZE);
    root.tint = f.tint;
    if (f.dt <= 0) return;
    const stop = officer.state === 'stop';
    // Writing it out: nose down to it, up at Miwa, down again.
    const writing = stop && officer.t > 1.8;
    const look = writing && Math.sin(officer.t * 2.6) > 0.2;
    shiba.setScript(
      stop
        ? { sit: 1, ears: 0.5, head: writing && !look ? 0.45 : -0.15, wag: 0 }
        : { ears: officer.state === 'leaving' ? 0.1 : 0.5, head: -0.05 },
    );
    if (officer.state === 'chasing' && (this.barkT -= f.dt) <= 0) {
      this.barkT = 1.1;
      shiba.say(officer.t < 1 ? 'STOP!' : 'WOOF!', 0xf2c46b, 0.8);
      bark();
    }
    const moved = Number.isNaN(this.lastX) ? 0 : x - this.lastX;
    this.lastX = x;
    shiba.update(
      {
        behavior: 'trot',
        phase: 'active',
        x: officer.x,
        targetX: null,
        actualVelocity: officer.velocity,
        facing: officer.facing,
        mood: 0.5,
        moodState: 'okay',
        heelLeft: 0,
        focused: false,
        misbehaving: false,
        screaming: false,
        recoverKind: null,
      },
      moved,
      f.dt,
    );
  }
}
