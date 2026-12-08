import { clamp01, smoothstep } from '@/core/math';
import type { ShopVisit } from '@/sim/WalkSim';

/**
 * Choreography of a shop visit, as pure functions of the sim's (phase, t), so
 * every frame is reproducible and the beats line up exactly with the sim timings
 * in TUNING.shops. Depth: 0 = on the walking line, DOORSTEP = in the doorway,
 * 1 = just inside the door, WINDOW_DEPTH = at the shop window (further back).
 * Shift: 0 = behind the door, 1 = at the shop window (sideways, inside).
 *
 * Going in:  turn to the door → step up → reach for the handle → push it open →
 *            walk in; Miwa turns and trots in after her; the door swings shut.
 * Inside:    they turn and walk over to the shop window (seen through the glass),
 *            browse a moment facing the street, and walk back to the door.
 * Coming out: she takes the handle and pulls the door open → walks out toward the
 *            camera holding it while Miwa trots out → lets go → steps down → turns
 *            back to profile → it swings shut.
 *
 * Yaws and facings are given as if the window were to the right of the door
 * (0 / +1 = toward the window); the scene mirrors them when it's on the left.
 */

export const DOORSTEP = 0.4;
export const WINDOW_DEPTH = 1.3;

export interface DoorBeat {
  /** Owner: 'back'/'front' view (null = profile), depth, walking, hand on the door. */
  ownerView: 'front' | 'back' | null;
  ownerDepth: number;
  ownerWalk: number;
  reach: number;
  /** Miwa: yaw override (null = her own facing), depth, walking speed in depth (m/s). */
  shibaYaw: number | null;
  shibaDepth: number;
  shibaWalk: number;
  /** Door swing 0 (shut) .. 1 (open). */
  door: number;
  /** Inside, sideways from the door (0) to the shop window (1). */
  ownerShift: number;
  shibaShift: number;
  /** In profile (ownerView null) inside: +1 toward the window, −1 toward the door. */
  ownerFacing: 1 | -1 | null;
  /** Shop lights: the window shows the lit interior (0..1). */
  lit: number;
  /**
   * Coming out: she steps aside (0..1) toward the door's hinge, holding it, so Miwa
   * gets past her on the other side (the scene turns this into a sideways offset).
   */
  ownerAside: number;
}

const ramp = (t: number, a: number, b: number) => smoothstep(clamp01((t - a) / (b - a)));
const lin = (t: number, a: number, b: number) => clamp01((t - a) / (b - a));
/** 1 while t is in [a, b] (exclusive of the edges' ramps). */
const during = (t: number, a: number, b: number) => (t > a && t < b ? 1 : 0);

export const IN_BEATS = {
  turn: 0,
  // Two or three real steps up to the doorstep (a quick 0.5 s read as a hop).
  stepUp: [0.15, 1.05],
  reach: [0.75, 1.05],
  push: [0.95, 1.4],
  release: [1.3, 1.6],
  walkIn: [1.35, 2.25],
  miwaTurn: 1.3,
  miwaIn: [1.6, 2.55],
} as const;

/** Over to the window and back at a stroll (~2 m in 2.2 s, peaking near 1.4 m/s). */
export const INSIDE_BEATS = {
  shut: [0.1, 0.6],
  turnAway: 0.7,
  miwaTurnAway: 0.8,
  walkOver: [0.9, 3.1],
  miwaOver: [1.0, 3.2],
  browse: 3.2,
  miwaBrowse: 3.3,
  turnBack: 4.1,
  miwaTurnBack: 4.2,
  walkBack: [4.3, 6.5],
  miwaBack: [4.4, 6.6],
  faceOut: 6.6,
  miwaFaceOut: 6.7,
} as const;

/**
 * Coming out: her hand goes to the handle first, pulls the door in toward her and
 * stays on it (the door swings to her hinge side) while she steps out and Miwa trots
 * past; she lets go and it swings shut behind them on its closer.
 */
export const OUT_BEATS = {
  grab: [0, 0.3],
  aside: [0.5, 1.2],
  back: [1.8, 2.4],
  open: [0.25, 0.75],
  walkOut: [0.5, 1.3],
  letGo: [1.75, 2.05],
  miwaOut: [1.05, 2.0],
  stepDown: [1.7, 2.5],
  turnSide: 2.4,
  miwaSide: 2.15,
  close: [2.05, 2.7],
} as const;

export function doorBeat(v: ShopVisit | null): DoorBeat | null {
  if (!v || v.phase === 'approach' || v.phase === 'balk') return null;
  const t = v.t;
  if (v.phase === 'in') {
    const B = IN_BEATS;
    const ownerDepth = DOORSTEP * ramp(t, ...B.stepUp) + (1 - DOORSTEP) * lin(t, ...B.walkIn);
    return {
      ownerView: 'back',
      ownerDepth,
      ownerWalk: Math.max(during(t, ...B.stepUp), during(t, ...B.walkIn)),
      reach: ramp(t, ...B.reach) * (1 - ramp(t, ...B.release)),
      shibaYaw: t >= B.miwaTurn ? -Math.PI / 2 : null,
      shibaDepth: lin(t, ...B.miwaIn),
      shibaWalk: during(t, ...B.miwaIn) * 1.4,
      door: ramp(t, ...B.push),
      ownerShift: 0,
      shibaShift: 0,
      ownerFacing: null,
      lit: ramp(t, ...B.push),
      ownerAside: 0,
    };
  }
  if (v.phase === 'inside') {
    // The door shuts behind them; over to the window, a look out, and back.
    const B = INSIDE_BEATS;
    const ownerShift = ramp(t, ...B.walkOver) * (1 - ramp(t, ...B.walkBack));
    const shibaShift = ramp(t, ...B.miwaOver) * (1 - ramp(t, ...B.miwaBack));
    const ownerView =
      t < B.turnAway
        ? 'back'
        : t < B.browse
          ? null
          : t < B.turnBack
            ? 'front'
            : t < B.faceOut
              ? null
              : 'front';
    const shibaYaw =
      t < B.miwaTurnAway
        ? -Math.PI / 2
        : t < B.miwaBrowse
          ? 0
          : t < B.miwaTurnBack
            ? Math.PI / 2
            : t < B.miwaFaceOut
              ? Math.PI
              : Math.PI / 2;
    return {
      ownerView,
      ownerDepth: 1 + (WINDOW_DEPTH - 1) * ownerShift,
      ownerWalk: 0,
      reach: 0,
      shibaYaw,
      shibaDepth: 1 + (WINDOW_DEPTH - 1) * shibaShift,
      shibaWalk: Math.max(during(t, ...B.miwaOver), during(t, ...B.miwaBack)) * 1.6,
      door: 1 - ramp(t, ...B.shut),
      ownerShift,
      shibaShift,
      ownerFacing: ownerView ? null : t < B.browse ? 1 : -1,
      lit: 1,
      ownerAside: 0,
    };
  }
  const B = OUT_BEATS;
  const ownerDepth = 1 - (1 - DOORSTEP) * lin(t, ...B.walkOut) - DOORSTEP * ramp(t, ...B.stepDown);
  return {
    ownerView: t < B.turnSide ? 'front' : null,
    ownerDepth,
    ownerWalk: Math.max(during(t, ...B.walkOut), during(t, ...B.stepDown)),
    reach: ramp(t, ...B.grab) * (1 - ramp(t, ...B.letGo)),
    shibaYaw: t < B.miwaSide ? Math.PI / 2 : null,
    shibaDepth: 1 - lin(t, ...B.miwaOut),
    shibaWalk: during(t, ...B.miwaOut) * 1.4,
    door: ramp(t, ...B.open) * (1 - ramp(t, ...B.close)),
    ownerShift: 0,
    shibaShift: 0,
    ownerFacing: null,
    lit: 1 - ramp(t, ...B.close),
    ownerAside: ramp(t, ...B.aside) * (1 - ramp(t, ...B.back)),
  };
}
