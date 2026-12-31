/** Something on the screen, by its edges (y down). */
export interface Box {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

/** How far up something has to go to be clear of all of these, with this much room (0: it is). */
export function liftClear(it: Box, others: readonly Box[], gap = 0): number {
  let up = 0;
  for (;;) {
    const hit = others.find(
      (o) =>
        it.x0 < o.x1 + gap &&
        it.x1 > o.x0 - gap &&
        it.y0 - up < o.y1 + gap &&
        it.y1 - up > o.y0 - gap,
    );
    if (!hit) return up;
    up = it.y1 - hit.y0 + gap;
  }
}
