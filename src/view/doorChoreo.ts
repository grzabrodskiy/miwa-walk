import { clamp01, lerp, smoothstep } from '@/core/math';
import { hash2 } from '@/core/Rng';
import { shopClass } from '@/sim/street';
import { TUNING } from '@/sim/tuning';
import type { ShopVisit } from '@/sim/WalkSim';
import { gagPose } from './gags/gagActs';
import type { ShibaScript } from './ShibaView';

/**
 * Choreography of a shop visit, as pure functions of the sim's (phase, t), so
 * every frame is reproducible and the beats line up exactly with the sim timings
 * in TUNING.shops. Depth: 0 = on the walking line, DOORSTEP = in the doorway,
 * 1 = just inside the door, WINDOW_DEPTH = at the shop window (further back).
 * Shift: 0 = behind the door, 1 = at the shop window (sideways, inside).
 *
 * Going in:  turn to the door → step up → reach for the handle → push it open →
 *            walk in; Miwa turns and trots in after her; the door swings shut.
 * Inside:    a glance round the shop from the door (Miwa's nose up: so many smells),
 *            then over to the shelves by the window (seen through the glass; Miwa
 *            noses the floor on the way). Three-quarters on to the shelf, her eyes run
 *            along it. Buying: she reaches up, brings it down to look at it, puts it in
 *            the basket on her other arm, and glances down at Miwa. Sold out: she looks
 *            along the shelf, shakes her head and shrugs. Just looking: her eyes along
 *            the shelves and back. (Her hand only goes out to buy: a reach looks like
 *            taking something.) Meanwhile Miwa sniffs the foot of the shelves, sits, and watches her (and what's in her hand; in a
 *            food or pet shop, tail going), unless somebody's slipping her a titbit.
 *            Miwa's up first when it's time to go; they walk back to the door.
 * Refused:   she still tries. A turn to the door, half a step toward it, and the leash
 *            stops her (Miwa's planted); a look back down at Miwa, a step back, and
 *            round to profile again. Then the standoff.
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
  /** Their places at the window are both at its near pane. */
  nearPane?: boolean;
  /** In profile (ownerView null) inside: +1 toward the window, −1 toward the door. */
  ownerFacing: 1 | -1 | null;
  /** Shop lights: the window shows the lit interior (0..1). */
  lit: number;
  /**
   * Coming out: she steps aside (0..1) toward the door's hinge, holding it, so Miwa
   * gets past her on the other side (the scene turns this into a sideways offset).
   */
  ownerAside: number;
  /**
   * Inside, browsing: body turn (+ toward her free hand, so what she holds comes into
   * view), a head glance along the shelf (+ toward the window), a nod (+ down), a shrug.
   */
  ownerTurn?: number;
  ownerScan?: number;
  ownerNod?: number;
  ownerShrug?: number;
  /** Head turned toward her free hand, the basket, or Miwa (0..1 each). */
  lookHand?: number;
  lookBasket?: number;
  lookMiwa?: number;
  /** Where the free hand is (blend weights, summing to how far it's out). */
  hand?: { shelf: number; inspect: number; basket: number };
  /** The thing's in her hand. */
  holding?: boolean;
  /** Which shelf it's on: high (above her eyes) or about shoulder height. */
  shelfHigh?: boolean;
  /** Miwa's scripted pose (look in window convention). */
  shibaScript?: ShibaScript | null;
}

const ramp = (t: number, a: number, b: number) => smoothstep(clamp01((t - a) / (b - a)));
const lin = (t: number, a: number, b: number) => clamp01((t - a) / (b - a));
/** 1 while t is in [a, b] (exclusive of the edges' ramps). */
const during = (t: number, a: number, b: number) => (t > a && t < b ? 1 : 0);
/** Up over [a, b], held, down over [c, d]. */
const pulse = (t: number, a: number, b: number, c: number, d: number) =>
  ramp(t, a, b) * (1 - ramp(t, c, d));

export const IN_BEATS = {
  turn: 0,
  // Two or three real steps up to the doorstep (a quick 0.5 s read as a hop).
  stepUp: [0.13, 0.93],
  reach: [0.66, 0.93],
  push: [0.84, 1.24],
  release: [1.15, 1.42],
  walkIn: [1.2, 2.0],
  miwaTurn: 1.15,
  miwaIn: [1.42, 2.26],
} as const;

/**
 * Balking: her try at the door before the standoff (see the header). Unhurried, so it
 * reads: a slower turn than going in (BALK_TURN_S), a beat, then the step.
 */
export const BALK_BEATS = {
  stepIn: [0.65, 1.3],
  lookBack: [1.45, 1.8, 2.55, 2.9],
  stepBack: [2.35, 3.0],
  turnSide: 3.1,
} as const;
/** A quarter turn, trying the door (s): an uncertain turn, not a brisk one. */
export const BALK_TURN_S = 0.6;
/** How far toward the door the half step goes (in depth, short of the doorstep). */
const BALK_STEP = 0.12;

/**
 * Over to the shelves and back at a stroll (~2 m in 1.8 s). At the shelves she faces
 * into the shop: a look, then (buying) a reach up to the shelf, the thing comes down
 * into the basket at `drop`; or (sold out) a second look further along.
 */
export const INSIDE_BEATS = {
  turnAway: 0.7,
  miwaTurnAway: 0.8,
  walkOver: [0.9, 2.7],
  miwaOver: [1.0, 2.8],
  browse: 2.8,
  miwaBrowse: 2.9,
  /** Sold out: a step along the shelf, still looking. */
  lookAlong: [3.3, 3.9],
  pick: [3.35, 3.75],
  drop: [4.0, 4.45],
  turnBack: 4.75,
  miwaTurnBack: 4.85,
  miwaRound: 5.05,
  walkBack: [4.85, 6.55],
  miwaBack: [4.95, 6.6],
  faceOut: 6.6,
  miwaFaceOut: 6.7,
} as const;

/**
 * INSIDE_BEATS (and the browsing below) are the visit told at leisure; how fast it's
 * played depends on the sort of visit. [seconds inside, story time] pairs: brisk over to
 * the shelves and back, and with a gag on, a long look down at Miwa.
 */
type Pace = keyof typeof TUNING.shops.insideTime;
const LEISURE = 7.2;
const PACES: Record<Pace, readonly (readonly [number, number])[]> = {
  buying: [
    [0, 0],
    [0.3, 0.9],
    [1.4, 2.7],
    [1.7, 3.3],
    [2.56, 4.3],
    [3.1, 4.99],
    [4.1, 6.55],
  ],
  looking: [
    [0, 0],
    [0.3, 0.9],
    [1.4, 2.7],
    [2.4, 4.85],
    [3.45, 6.55],
  ],
  moment: [
    [0, 0],
    [0.5, 0.9],
    [2, 2.7],
    [3.85, 4.55],
    [4.1, 4.85],
    [5.5, 6.55],
  ],
  gag: [
    [0, 0],
    [0.5, 0.9],
    [2, 2.7],
    [3.95, 4.64],
    [5.45, 4.69],
    [5.6, 4.85],
    [7, 6.55],
  ],
};

/** Nothing out of the ordinary: only as far as the near shelves (and so, sooner back). */
const isQuick = (v: ShopVisit) => v.pace !== 'moment' && v.pace !== 'gag';

/** Where in the story of the visit (INSIDE_BEATS) they are. */
export function insideClock(v: ShopVisit): number {
  const pace = v.pace ?? 'looking';
  const knots = [...PACES[pace], [TUNING.shops.insideTime[pace], LEISURE] as const];
  for (let i = 1; i < knots.length; i++) {
    const [r0, s0] = knots[i - 1]!;
    const [r1, s1] = knots[i]!;
    if (v.t < r1) return lerp(s0, s1, (v.t - r0) / (r1 - r0));
  }
  return LEISURE;
}

/**
 * Coming out: her hand goes to the handle first, pulls the door in toward her and
 * stays on it (the door swings to her hinge side) while she steps out and Miwa trots
 * past; she lets go and it swings shut behind them on its closer.
 */
export const OUT_BEATS = {
  grab: [0, 0.25],
  aside: [0.42, 1.0],
  back: [1.5, 2.0],
  open: [0.2, 0.62],
  walkOut: [0.42, 1.08],
  letGo: [1.45, 1.7],
  miwaOut: [0.87, 1.66],
  stepDown: [1.41, 2.08],
  turnSide: 2.0,
  miwaSide: 1.79,
  close: [1.7, 2.24],
} as const;

/** Longest she'll wait on the pavement for somebody to pass before stepping up (s). */
export const MAX_HOLD_S = 0.55;

/** Going in after a wait of `hold` s: she stands a moment, then makes it up along the way. */
export function inClock(t: number, hold: number): number {
  const at = IN_BEATS.stepUp[0];
  if (t <= at || hold <= 0) return t;
  if (t <= at + hold) return at;
  const end = TUNING.shops.inTime;
  return lerp(at, end, clamp01((t - at - hold) / (end - at - hold)));
}

/** `hold`: she lets a passer-by past before she steps up to the door (s). */
export function doorBeat(v: ShopVisit | null, hold = 0): DoorBeat | null {
  if (!v || v.phase === 'approach') return null;
  const t = v.phase === 'in' ? inClock(v.t, hold) : v.t;
  if (v.phase === 'balk') {
    const B = BALK_BEATS;
    if (t >= B.turnSide) return null;
    const lookMiwa = pulse(t, ...B.lookBack);
    return {
      ownerView: 'back',
      ownerDepth: BALK_STEP * ramp(t, ...B.stepIn) * (1 - ramp(t, ...B.stepBack)),
      ownerWalk: Math.max(during(t, ...B.stepIn), during(t, ...B.stepBack)),
      reach: 0,
      shibaYaw: null,
      shibaDepth: 0,
      shibaWalk: 0,
      door: 0,
      ownerShift: 0,
      shibaShift: 0,
      ownerFacing: null,
      lit: 0,
      ownerAside: 0,
      // Over her shoulder: the head alone hardly shows from behind.
      lookMiwa,
      ownerTurn: 0.45 * lookMiwa,
      ownerNod: 0.7 * lookMiwa,
    };
  }
  if (v.phase === 'in') {
    const B = IN_BEATS;
    // (At a steady walk: eased, the middle of the step up was a rush of steps.)
    const ownerDepth = DOORSTEP * lin(t, ...B.stepUp) + (1 - DOORSTEP) * lin(t, ...B.walkIn);
    return {
      ownerView: 'back',
      ownerDepth,
      ownerWalk: Math.max(during(t, ...B.stepUp), during(t, ...B.walkIn)),
      reach: ramp(t, ...B.reach) * (1 - ramp(t, ...B.release)),
      shibaYaw: t >= B.miwaTurn ? -Math.PI / 2 : null,
      shibaDepth: lin(t, ...B.miwaIn),
      shibaWalk: during(t, ...B.miwaIn) * 1.6,
      door: ramp(t, ...B.push),
      ownerShift: 0,
      shibaShift: 0,
      ownerFacing: null,
      lit: ramp(t, ...B.push),
      ownerAside: 0,
    };
  }
  if (v.phase === 'inside') {
    // The door shuts behind them; over to the shelves, a browse, and back.
    const B = INSIDE_BEATS;
    const t = insideClock(v);
    const gag = v.gag ? gagPose(v.gag, v.t) : null;
    const along = v.soldOut ? 0.18 * ramp(t, ...B.lookAlong) : 0;
    const ownerShift = (ramp(t, ...B.walkOver) - along) * (1 - ramp(t, ...B.walkBack));
    const shibaShift = ramp(t, ...B.miwaOver) * (1 - ramp(t, ...B.miwaBack));
    // Facing into the shop while she browses (back view), not posing at the window.
    const ownerView =
      t < B.turnAway
        ? 'back'
        : t < B.browse
          ? null
          : t < B.turnBack
            ? 'back'
            : t < B.faceOut
              ? null
              : 'front';
    // Miwa by her at the shelves, turned a little away (toward the shelf and her), never so
    // far that her nose is lost behind her head: a dog
    // waits facing where you face, and this way her head shows what she's doing.
    const shibaYaw =
      t < B.miwaTurnAway
        ? -Math.PI / 2
        : t < B.miwaBrowse
          ? 0
          : t < B.miwaTurnBack
            ? -Math.PI / 2 + 1
            : t < B.miwaRound
              ? Math.PI / 2 // (round by way of the window: we see her face as she turns)
              : t < B.miwaFaceOut
                ? Math.PI
                : Math.PI / 2;
    return {
      ...browsing(v, t),
      ...(gag ? { shibaScript: gag.script } : null),
      ownerView,
      ownerDepth: 1 + (WINDOW_DEPTH - 1) * ownerShift,
      ownerWalk: 0,
      reach: 0,
      shibaYaw: gag?.yaw ?? shibaYaw,
      shibaDepth: 1 + (WINDOW_DEPTH - 1) * shibaShift,
      shibaWalk: Math.max(during(t, ...B.miwaOver), during(t, ...B.miwaBack)) * 1.6,
      door: 1 - ramp(v.t, 0.05, 0.5), // (on its closer, however brisk they are)
      nearPane: isQuick(v),
      ownerShift,
      shibaShift,
      ownerFacing: ownerView ? null : t < B.browse ? 1 : -1,
      lit: 1,
      ownerAside: 0,
    };
  }
  const B = OUT_BEATS;
  const ownerDepth = 1 - (1 - DOORSTEP) * lin(t, ...B.walkOut) - DOORSTEP * lin(t, ...B.stepDown);
  return {
    ownerView: t < B.turnSide ? 'front' : null,
    ownerDepth,
    ownerWalk: Math.max(during(t, ...B.walkOut), during(t, ...B.stepDown)),
    reach: ramp(t, ...B.grab) * (1 - ramp(t, ...B.letGo)),
    shibaYaw: t < B.miwaSide ? Math.PI / 2 : null,
    shibaDepth: 1 - lin(t, ...B.miwaOut),
    shibaWalk: during(t, ...B.miwaOut) * 1.65,
    door: ramp(t, ...B.open) * (1 - ramp(t, ...B.close)),
    ownerShift: 0,
    shibaShift: 0,
    ownerFacing: null,
    lit: 1 - ramp(t, ...B.close),
    ownerAside: ramp(t, ...B.aside) * (1 - ramp(t, ...B.back)),
  };
}

/** Per shop, a little variety (which shelf, which way her eyes go first). Pure: from the door. */
function visitStyle(chunk: number): { shelfHigh: boolean; scanDir: 1 | -1 } {
  const h = hash2(chunk, 0x5b0b);
  return { shelfHigh: (h & 1) === 0, scanDir: h & 2 ? 1 : -1 };
}

/**
 * The detail of a visit's inside phase (see the header): her head, hands, the thing she
 * picks up, and Miwa's pose, as functions of t. Laid out on INSIDE_BEATS.
 */
function browsing(v: ShopVisit, t: number): Partial<DoorBeat> {
  const style = visitStyle(v.chunk);
  const atShelf = t >= INSIDE_BEATS.browse && t < INSIDE_BEATS.turnBack;
  // ---- Owner.
  // From the door, a glance over toward the shelves; at the shelf her eyes run along it.
  const entrance = isQuick(v) ? 0 : pulse(t, 0.15, 0.4, 0.5, 0.7);
  const sweep = lerp(-0.28, 0.25, ramp(t, 2.85, 3.3)) * style.scanDir;
  const scanning = pulse(t, 2.8, 2.95, 3.3, 3.45);
  let scan = 0.35 * entrance + sweep * scanning;
  let nod = -0.25 * entrance - 0.3 * scanning;
  // (Her hand stays down unless she's buying: reaching for the shelf looks like taking.)
  let hand = { shelf: 0, inspect: 0, basket: 0 };
  let holding = false;
  let lookHand = 0;
  let lookBasket = 0;
  let shrug = 0;
  let turnExtra = 0;
  if (v.soldOut) {
    // Along the shelf looking for it, then a shake of the head and a little shrug.
    const along = pulse(t, 3.25, 3.4, 3.85, 4.0);
    scan += lerp(-0.2, 0.35, ramp(t, 3.3, 3.9)) * along;
    nod -= 0.35 * along;
    scan += 0.13 * Math.sin((t - 3.95) * Math.PI * 6) * pulse(t, 3.95, 4.05, 4.3, 4.45);
    shrug = pulse(t, 3.95, 4.2, 4.28, 4.53);
  } else if (v.buying) {
    // Up to the shelf, down to look at it, then into the basket.
    hand = {
      shelf: pulse(t, 3.35, 3.6, 3.75, 3.95),
      inspect: pulse(t, 3.75, 3.95, 4.0, 4.2),
      basket: pulse(t, 4.0, 4.2, 4.28, 4.58),
    };
    holding = t > 3.68 && t < 4.27;
    lookHand = pulse(t, 3.3, 3.45, 4.0, 4.15);
    lookBasket = pulse(t, 4.0, 4.15, 4.35, 4.5);
    nod +=
      -0.6 * pulse(t, 3.3, 3.45, 3.58, 3.82) + // up at the shelf
      0.7 * pulse(t, 3.7, 3.95, 4.0, 4.2) + // down at it in her hand
      0.6 * pulse(t, 4.05, 4.2, 4.35, 4.5); // into the basket
    // Turning it to the light, she comes round a little more.
    turnExtra = 0.15 * pulse(t, 3.75, 3.95, 4.0, 4.2);
  } else {
    // Just looking: her eyes wander back along a lower shelf, and she's seen enough.
    const back = pulse(t, 3.4, 3.6, 4.2, 4.4);
    scan += lerp(0.25, -0.28, ramp(t, 3.5, 4.2)) * style.scanDir * back;
    nod += 0.3 * back;
    turnExtra = 0.1 * back;
  }
  if (v.turn === 'chat') nod += 0.3 * Math.max(0, Math.sin((t - 3.3) * 7)) * during(t, 3.3, 5); // yes… yes…
  // Then a look down at Miwa before they go (if there's anything to say to her).
  const lookMiwa = v.pace === 'looking' ? 0 : pulse(t, 4.34, 4.63, 4.7, 4.99);
  nod += 0.9 * lookMiwa;
  const ownerTurn = atShelf ? 0.2 + turnExtra : 0;

  // ---- Miwa.
  const food = shopClass(v.kind) !== 'other'; // (it smells of food in here)
  let script: ShibaScript;
  if (t < INSIDE_BEATS.miwaTurnAway) {
    script = { head: -0.35, ears: 0.45, snuffle: true }; // nose up: so many smells
  } else if (t < INSIDE_BEATS.miwaBrowse) {
    script = { head: 0.3, ears: 0.2, snuffle: true }; // nose to the floor on the way over
  } else if (t < 3.5 || (v.pace === 'looking' && t < 4.2)) {
    script = { head: 0.62, ears: 0.25, tail: -0.1, snuffle: true }; // the foot of the shelves
  } else if (v.pace === 'looking' && t < 4.7) {
    script = { head: -0.45, ears: 0.5, look: 0.5, wag: 0.5 }; // (no time to sit: off already?)
  } else if (t < 4.6) {
    const watching = holding || hand.shelf > 0.3 || shrug > 0.2;
    script = {
      sit: 1,
      head: watching ? -0.45 : -0.25,
      ears: watching ? 0.55 : 0.35,
      look: 0.55,
      wag: food ? (watching ? 1 : 0.6) : watching ? 0.5 : 0,
    };
    if (v.fed && t > 3.6) {
      // Somebody behind the counter slips her a titbit: she looks up and sits up pretty, then it's gone in a gulp and a lick.
      script = {
        sit: 1,
        head: t < 3.95 ? -0.35 : 0.25,
        ears: 0.6,
        look: 0.75,
        wag: 1,
        snuffle: t >= 3.95 && t < 4.3,
      };
    }
    if (v.turn === 'broke' && t > TUNING.shops.turns.crashAt)
      script = { sit: 0, head: 0.1, ears: -0.95, tail: -0.6, look: 0.4 }; // (it was like that already)
    if (lookMiwa > 0.3) script = { ...script, look: 0.6, head: -0.5, ears: 0.6, wag: 1 };
  } else {
    script = { sit: 0, ears: 0.3 }; // up first: she knows what comes next
  }
  return {
    ownerTurn,
    ownerScan: scan,
    ownerNod: nod,
    ownerShrug: shrug,
    lookHand,
    lookBasket,
    lookMiwa,
    hand,
    holding,
    shelfHigh: style.shelfHigh,
    shibaScript: script,
  };
}
