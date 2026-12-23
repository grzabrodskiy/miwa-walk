import { clamp } from '@/core/math';

// Where the touch controls go: the left thumb walks (a back/forward pad in its corner),
// the right thumb does everything else (an arc of buttons in the other). Sizes here are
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
export type TouchButton = 'treat' | 'call' | 'scream' | 'enter';

export interface TouchLayout {
  /** The walking pad: centre, size, and where back turns into forward. */
  pad: { x: number; y: number; w: number; h: number; split: number };
  /** A thumb that lands anywhere in here is on the pad (from the corner of the screen). */
  padZone: { x: number; y: number; w: number; h: number };
  buttons: Record<TouchButton, Circle>;
  /** Round the buttons: a near miss does nothing (it mustn't set her walking). */
  buttonZone: { x: number; y: number; w: number; h: number };
  /** Top of the highest control. */
  top: number;
}

/**
 * The buttons, from the bottom-right corner in to their centres (px). Treat and Call are
 * under the resting thumb; Enter (only there at a door) a short reach up; Scream, for fun,
 * is smaller and out of the way.
 */
const BUTTONS: Record<TouchButton, Circle> = {
  treat: { x: 32, y: 32, r: 31 },
  call: { x: 107, y: 32, r: 31 },
  enter: { x: 95, y: 106, r: 31 },
  scream: { x: 27, y: 103, r: 24 },
};
const PAD = { w: 156, h: 64 };
/** Forward gets the bigger share of the pad: it's where the thumb spends the walk. */
const BACK_SHARE = 0.42;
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
    treat: at(BUTTONS.treat),
    call: at(BUTTONS.call),
    enter: at(BUTTONS.enter),
    scream: at(BUTTONS.scream),
  };
  const all = Object.values(buttons);
  const top = Math.min(...all.map((b) => b.y - b.r));
  const zoneX = Math.min(...all.map((b) => b.x - b.r)) - u(SLOP);
  const w = u(PAD.w);
  const h = u(PAD.h);
  const padTop = bottom - h - u(SLOP * 2);
  return {
    pad: { x: left + w / 2, y: bottom - h / 2, w, h, split: left + w * BACK_SHARE },
    padZone: { x: 0, y: padTop, w: left + w + u(SLOP * 1.5), h: height - padTop },
    buttons,
    buttonZone: { x: zoneX, y: top - u(SLOP), w: width - zoneX, h: height - top + u(SLOP) },
    top,
  };
}

/** Which way the pad goes with a thumb at `x` (`now`: it takes a real move to change). */
export function padDirection(l: TouchLayout, x: number, now: -1 | 0 | 1 = 0): -1 | 1 {
  return x > l.pad.split - now * l.pad.w * 0.05 ? 1 : -1;
}
