import { clamp } from '@/core/math';
import { type PadGeometry, padKeyAt } from './padKeys';

// Where the touch controls go: the left thumb has the arrows (along the street, in at a
// door, down to Miwa), the right thumb the buttons: do something, a treat, a scream. Sizes here are
// real screen pixels, since thumbs don't scale with the screen; the result is in the HUD's
// own units. Pure, so every phone size can be tested (touchLayout.test.ts).

/** Screen edges to keep out of: the notch, round corners, the home bar. */
export interface Insets {
  left: number;
  right: number;
  top: number;
  bottom: number;
}
export const NO_INSETS: Insets = { left: 0, right: 0, top: 0, bottom: 0 };

export interface Circle {
  x: number;
  y: number;
  r: number;
}
export type TouchButton = 'act' | 'treat' | 'scream';

export interface TouchLayout {
  /** The arrows. */
  pad: PadGeometry;
  /** A thumb that lands anywhere in here is on the pad (from the corner of the screen). */
  padZone: { x: number; y: number; w: number; h: number };
  buttons: Record<TouchButton, Circle>;
  /** Round the buttons: a near miss does nothing (it mustn't set her walking). */
  buttonZone: { x: number; y: number; w: number; h: number };
  /** Top of the highest control. */
  top: number;
}

/**
 * The buttons, from the bottom-right corner in to their centres (px), all one size. The one that does
 * things and Treat are under the resting thumb; Scream's a short reach up.
 */
const BUTTONS: Record<TouchButton, Circle> = {
  treat: { x: 31, y: 31, r: 31 },
  act: { x: 106, y: 31, r: 31 },
  scream: { x: 31, y: 106, r: 31 },
};
/** An arrow key, with the room round it. */
const CELL = 64;
const MARGIN = 14;
/** A near miss still counts, this far outside a control (px). */
export const SLOP = 9;
/** Most and least a control may be scaled: tablets a little up, tiny screens a little down. */
const SCALE = { min: 0.94, max: 1.2, at: 370 };

/** `px`: real pixels per HUD unit. `insets`: real pixels. */
export function touchLayout(
  width: number,
  height: number,
  px: number,
  insets: Insets = NO_INSETS,
): TouchLayout {
  const k = clamp((Math.min(width, height) * px) / SCALE.at, SCALE.min, SCALE.max);
  const u = (pixels: number) => (pixels * k) / px;
  const edge = (inset: number) => Math.max(MARGIN * k, inset + 4) / px;
  const right = width - edge(insets.right);
  const left = edge(insets.left);
  const bottom = height - edge(insets.bottom);
  const at = (b: Circle): Circle => ({ x: right - u(b.x), y: bottom - u(b.y), r: u(b.r) });
  const buttons = {
    act: at(BUTTONS.act),
    treat: at(BUTTONS.treat),
    scream: at(BUTTONS.scream),
  };
  const all = Object.values(buttons);
  const cell = u(CELL);
  const padTop = bottom - cell * 2 - u(SLOP);
  const top = Math.min(padTop, ...all.map((b) => b.y - b.r));
  const zoneX = Math.min(...all.map((b) => b.x - b.r)) - u(SLOP);
  return {
    pad: { x: left + cell * 1.5, y: bottom - cell / 2, cell },
    padZone: { x: 0, y: padTop, w: left + cell * 3 + u(SLOP), h: height - padTop },
    buttons,
    buttonZone: { x: zoneX, y: top - u(SLOP), w: width - zoneX, h: height - top + u(SLOP) },
    top,
  };
}

/**
 * Pressing the street walks toward the finger: back if it's left of the owner, on if it's
 * right. On the owner (within `body`), they carry on the way they're facing.
 */
export function streetDirection(x: number, ownerX: number, facing: -1 | 1, body: number): -1 | 1 {
  if (Math.abs(x - ownerX) <= body) return facing;
  return x < ownerX ? -1 : 1;
}

/**
 * Which key a thumb at (`x`, `y`) is on. Once it's walking (`now`) it only ever changes direction, and
 * takes a real move to: it doesn't pet or go in at a door just by sliding across.
 */
export function padKey(pad: PadGeometry, x: number, y: number, now: -1 | 0 | 1 = 0) {
  const key = padKeyAt(pad, x, y);
  if (now === 0 || key === 'back' || key === 'walk') return key;
  return now < 0 ? 'back' : 'walk';
}
