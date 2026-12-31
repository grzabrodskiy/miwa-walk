import { Container, Graphics, type PointData, Text } from 'pixi.js';
import { clamp, damp } from '@/core/math';
import type { Special, WalkSim } from '@/sim/WalkSim';
import { drawGift, type GiftIcon, giftIcon } from '../giftArt';
import { type Box, liftClear } from '../clearance';
import { drawArrow, drawMark, MARK_H, MARK_UP } from '../messageBox';
import { BUBBLE, KEY_COLORS, PALETTE, UI_FONT } from '../palette';
import { GROUND_Y, PX_PER_M } from '../projection';

/** How high the tip is: over something on the pavement, and over somebody's head (px). */
const TIP_Y = 672;
const OVER_PERSON_Y = 510;
const OVER_POSTER_Y = 572;
/** Off the screen, it waits this near the edge, this high: between the list and the buttons. */
const EDGE = 34;
const EDGE_Y = 600;
/** …and on it, this far short of whoever it is (px). */
const SHORT = 70;
/** Half the width of what's under it, for a fingertip (px). */
const TAP_HALF = 90;
/** Room between it and a speech bubble (px): it bobs about. */
const CLEAR = 10;

interface Mark {
  /** Street metres. */
  x: number;
  y: number;
  /** Not something to press: it points the way there (from the edge, if it's off the screen). */
  way: boolean;
  /** What's to be had there. */
  gift?: GiftIcon | null;
}

/**
 * Over whatever the action button's for, pointing down at it; never over anything else. (Doors have
 * their own: DoorView.) With nothing to press, which way to go: sideways, toward where you're wanted.
 */
export function markFor(sim: WalkSim): Mark | null {
  const { deed, seeing } = sim;
  const high = (it: Special | undefined) =>
    !it || it.ask || it.kind === 'person' || it.kind === 'witness'
      ? OVER_PERSON_Y
      : it.kind === 'poster'
        ? OVER_POSTER_Y
        : TIP_Y;
  if (seeing) return { x: seeing.x, y: high(seeing), way: false, gift: giftIcon(seeing) };
  if (deed && !deed.off) {
    return { x: deed.x, y: high(deed.it), way: false, gift: giftIcon(deed.it) };
  }
  if (sim.asking || sim.visit || sim.theft) return null; // (you're with them now)
  const door = sim.errandDoor;
  if (door && sim.noGo === door.chunk) return null; // (there's a stop sign on it)
  const to = sim.takeBack ?? sim.owed ?? door ?? sim.kittenHome ?? sim.tip;
  return to && { x: to.x, y: OVER_PERSON_Y, way: true };
}

/**
 * Over whatever there is to do: the action button's key, in its colour, with a picture of what's to be
 * had. Which way to go is a gold arrow. The words are all at the top of the screen.
 */
export class Marker {
  readonly root = new Container({ label: BUBBLE });
  private mark: Mark | null = null;
  private on = 0;
  private time = 0;
  /** Up out of the way of what somebody's saying (px). */
  private lift = 0;

  private readonly arrow = drawArrow(new Graphics());
  private readonly key = new Container();
  private shown: GiftIcon | null | undefined;

  constructor(private readonly isTouch = false) {
    this.root.eventMode = 'none';
    this.root.visible = false;
    this.root.addChild(this.arrow, this.key);
  }

  private draw(gift: GiftIcon | null): void {
    if (gift === this.shown) return;
    this.shown = gift;
    for (const c of this.key.removeChildren()) c.destroy({ children: true });
    const wide = gift ? 92 : MARK_H * 2;
    const at = gift ? -23 : 0;
    this.key.addChild(drawMark(new Graphics(), 'act', wide));
    if (this.isTouch) this.key.addChild(drawFinger(new Graphics())).position.set(at, -MARK_UP);
    else {
      const e = new Text({
        text: 'E',
        style: { fontFamily: UI_FONT, fontSize: 30, fontWeight: '700', fill: PALETTE.ui.panel },
      });
      e.anchor.set(0.5);
      e.position.set(at, -MARK_UP - 1);
      this.key.addChild(e);
    }
    if (!gift) return;
    const plate = new Graphics().roundRect(1, -MARK_UP - 18, 40, 36, 8).fill(0xfff8ee);
    const icon = drawGift(gift);
    icon.position.set(21, -MARK_UP);
    this.key.addChild(plate, icon);
  }

  /** `bubbles`: what's being said out there (boxes, in the street's px): it's never over those. */
  update(
    sim: WalkSim,
    offset: number,
    viewW: number,
    scale: number,
    bubbles: readonly Box[],
    dt: number,
  ): void {
    const mark = markFor(sim);
    if (mark) this.mark = mark;
    this.on = damp(this.on, mark ? 1 : 0, 12, dt);
    this.time += dt;
    this.root.visible = this.on > 0.02 && this.mark !== null;
    if (!this.root.visible) return;
    const { x, y, way, gift = null } = this.mark!;
    this.arrow.visible = way;
    this.key.visible = !way;
    if (!way) this.draw(gift);
    const at = x * PX_PER_M + offset;
    const side = way ? (x < sim.owner.x ? -1 : 1) : 0;
    const bob = Math.sin(this.time * 4) * 6;
    const cx = side ? clamp(at - side * SHORT, EDGE, viewW - EDGE) : at;
    const cy = side ? EDGE_Y : y;
    const half = (side ? MARK_H + 12 : gift ? 48 : MARK_H + 2) * scale;
    const box = side
      ? { x0: cx - half, x1: cx + half, y0: cy - half, y1: cy + half }
      : { x0: cx - half, x1: cx + half, y0: cy - (MARK_UP + MARK_H + 2) * scale, y1: cy };
    const lift = liftClear(box, bubbles, CLEAR);
    // (Up at once, so the words are never covered; down again when they've gone.)
    this.lift = damp(this.lift, lift, lift > this.lift ? 24 : 7, dt);
    this.root.position.set(cx + side * bob, cy - this.lift + (side ? 0 : bob));
    this.root.rotation = (-side * Math.PI) / 2; // (pointing the way to go)
    this.root.alpha = this.on;
    this.root.scale.set(scale * (0.8 + 0.2 * this.on));
  }

  /** Whether a screen point's on it, or on whatever it's over (with room for a finger). */
  hit(global: PointData): boolean {
    if (!this.root.visible || this.root.rotation !== 0) return false;
    const p = this.root.toLocal(global);
    const foot = (GROUND_Y + 40 - this.root.y) / this.root.scale.y;
    return Math.abs(p.x) <= TAP_HALF && p.y >= -70 && p.y <= foot;
  }
}

/** A hand with a finger out, centred on (0, 0): tap. */
function drawFinger(g: Graphics): Graphics {
  const ink = PALETTE.ui.panel;
  g.roundRect(-6, -15, 7.5, 22, 3.75)
    .roundRect(-6, -2, 17, 16, 5.5)
    .fill(ink)
    .moveTo(-5, 7)
    .lineTo(-10, 1.5)
    .stroke({ width: 5.5, color: ink, cap: 'round' });
  // (Between the fingers.)
  for (const x of [2.4, 6.6]) g.moveTo(x, -0.5).lineTo(x, 4.5);
  return g.stroke({ width: 1.4, color: KEY_COLORS.act, cap: 'round' });
}
