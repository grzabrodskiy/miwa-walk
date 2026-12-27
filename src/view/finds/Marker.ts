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
/** …and on it, this far short of whoever it is (px). */
const SHORT = 70;
/** Half the width of what's under it, for a fingertip (px). */
const TAP_HALF = 90;

interface Mark {
  /** Street metres. */
  x: number;
  y: number;
  /** Not something to press: it points the way there (from the edge, if it's off the screen). */
  way: boolean;
}

/**
 * Over whatever the button's for, pointing down at it; never over anything else. (Over a door,
 * it's DoorView's.) With nothing to press, which way to go: sideways, toward where you're wanted.
 */
export function markFor(sim: WalkSim): Mark | null {
  const { deed, seeing } = sim;
  if (seeing) return { x: seeing.x, y: seeing.ask ? OVER_PERSON_Y : TIP_Y, way: false };
  if (deed && !deed.off) {
    if (deed.chunk !== null) return null;
    return { x: deed.x, y: deed.it && !deed.it.ask ? TIP_Y : OVER_PERSON_Y, way: false };
  }
  if (sim.asking || sim.visit || sim.theft) return null; // (you're with them now)
  const door = sim.errandDoor;
  if (door && sim.noGo === door.chunk) return null; // (there's a stop sign on it)
  const to = sim.takeBack ?? sim.owed ?? door ?? sim.tip;
  return to && { x: to.x, y: OVER_PERSON_Y, way: true };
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
    const { x, y, way } = this.mark!;
    const at = x * PX_PER_M + offset;
    const side = way ? (x < sim.owner.x ? -1 : 1) : 0;
    const bob = Math.sin(this.time * 4) * 6;
    this.root.position.set(
      side ? clamp(at - side * SHORT, EDGE, viewW - EDGE) + side * bob : at,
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
