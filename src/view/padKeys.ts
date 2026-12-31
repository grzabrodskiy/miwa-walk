/** Four keys, laid out like the ones on a keyboard: ◀ ▼ ▶ in a row, ▲ over the middle one. */
export interface PadGeometry {
  /** The middle of ▼, and how big a key is with the room round it (HUD units). */
  x: number;
  y: number;
  cell: number;
}
export type PadKey = 'back' | 'pet' | 'walk' | 'enter';

/**
 * Which key a point is on. (Thumbs aren't precise: a near miss beside ▲ is still ▲, and further out in
 * the empty corners it's the arrow under them.)
 */
export function padKeyAt({ x, y, cell }: PadGeometry, px: number, py: number): PadKey {
  const dx = px - x;
  const up = py < y - cell / 2;
  if (Math.abs(dx) > cell * (up ? 0.85 : 0.5)) return dx < 0 ? 'back' : 'walk';
  return up ? 'enter' : 'pet';
}
