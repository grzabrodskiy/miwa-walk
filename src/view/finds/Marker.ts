import { Container, Graphics, type PointData } from 'pixi.js';
import { clamp, damp } from '@/core/math';
import type { WalkSim } from '@/sim/WalkSim';
import { drawArrow } from '../messageBox';
import { BUBBLE } from '../palette';
import { GROUND_Y, PX_PER_M } from '../projection';

/** How high the tip is: over something on the pavement, and over somebody's head (px). */
const TIP_Y = 672;
const OVER_PERSON_Y = 510;
/** Off the screen, it waits this near the edge, this high: between the list and the buttons. */
const EDGE = 34;
const EDGE_Y = 600;
/** Half the width of what's under it, for a fingertip (px). */
const TAP_HALF = 90;

interface Mark {
  /** Street metres. */
  x: number;
  y: number;
  /** Off the screen, it waits at the edge, pointing. */
  follow: boolean;
}

/** What the words at the top are about: something to stop for, or whoever's missing what she has. */
export function markFor(sim: WalkSim): Mark | null {
  if (sim.asking) return null; // (you're with them now)
  const it = sim.special;
  const home = sim.takeBack;
  // (On an errand, it's the errand that counts, but for what's right here.)
  if (it && (!home || sim.inReach(it)))
    return { x: it.x, y: it.ask ? OVER_PERSON_Y : TIP_Y, follow: false };
  // (…or the shop you've been told about.)
  const to = home ?? sim.owed ?? (sim.visit || sim.theft ? null : sim.tip);
  return to && { x: to.x, y: OVER_PERSON_Y, follow: true };
}

/** A small gold arrow over it. The words are all at the top of the screen. */
export class Marker {
  readonly root = new Container({ label: BUBBLE });
  private mark: Mark | null = null;
  private on = 0;
  private time = 0;

  constructor() {
    this.root.eventMode = 'none';
    this.root.visible = false;
    this.root.addChild(drawArrow(new Graphics()));
  }

  update(sim: WalkSim, offset: number, viewW: number, scale: number, dt: number): void {
    const mark = markFor(sim);
    if (mark) this.mark = mark;
    this.on = damp(this.on, mark ? 1 : 0, 12, dt);
    this.time += dt;
    this.root.visible = this.on > 0.02 && this.mark !== null;
    if (!this.root.visible) return;
    const { x, y, follow } = this.mark!;
    const at = x * PX_PER_M + offset;
    const side = !follow ? 0 : at < EDGE ? -1 : at > viewW - EDGE ? 1 : 0;
    const bob = Math.sin(this.time * 4) * 6;
    this.root.position.set(
      side ? clamp(at, EDGE, viewW - EDGE) + side * bob : at,
      side ? EDGE_Y : y + bob,
    );
    this.root.rotation = (-side * Math.PI) / 2; // (pointing the way to go)
    this.root.alpha = this.on;
    this.root.scale.set(scale * (0.8 + 0.2 * this.on));
  }

  /** Whether a screen point's on it, or on whatever it's over (with room for a finger). */
  hit(global: PointData): boolean {
    if (!this.root.visible || this.root.rotation !== 0) return false;
    const p = this.root.toLocal(global);
    const foot = (GROUND_Y + 40 - this.root.y) / this.root.scale.y;
    return Math.abs(p.x) <= TAP_HALF && p.y >= -60 && p.y <= foot;
  }
}
