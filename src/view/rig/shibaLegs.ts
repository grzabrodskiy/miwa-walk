/**
 * Miwa's legs: jointed, with planted paws.
 *
 * Front: shoulder → elbow (points back) → wrist → pastern → paw.
 * Hind: hip → stifle/knee (points forward) → hock (points back) → metatarsus → paw.
 *
 * Gait (QUALITY.md "no foot sliding"): a paw in stance is fixed to the ground: it moves
 * back relative to the body by exactly the distance the body travels. The cycle phase
 * comes from distance, so cadence follows speed. Slow is a four-beat walk (lateral
 * sequence: hind, front, other hind, other front); at a human walking pace and above
 * it's a trot (diagonal pairs), which is what small dogs on a lead actually do.
 * Stopping finishes any step in the air, then settle steps bring stray paws back under
 * her one at a time.
 *
 * All positions here are in the body's own plane: u forward along the body, y down,
 * ground at y = 0 in the "world" frame (the dog's root).
 */
import { clamp01, lerp } from '@/core/math';

export interface Vec {
  u: number;
  y: number;
}

/** Bone lengths (px). */
export const FRONT = { upper: 23, fore: 31, pastern: 10 } as const;
export const HIND = { thigh: 25, gaskin: 25, tarsus: 20 } as const;
/** Paw centre height above the ground when planted. */
export const PAW_Y = -5;
/** Shoulder/hip height in the body (pose-local). */
const ANCHOR_Y = -66;

export interface LegJoints {
  /** Shoulder or hip. */
  top: Vec;
  /** Elbow (front) or knee (hind). */
  mid: Vec;
  /** Wrist (front) or hock (hind). */
  low: Vec;
  paw: Vec;
}

export interface LegState {
  readonly front: boolean;
  /** Where the leg hangs from, along the body (px). */
  readonly u: number;
  /** Gait offsets (fraction of a cycle) for the walk and the trot. */
  readonly walkOffset: number;
  readonly trotOffset: number;
  /** Paw along the body, in the root frame (px). */
  footU: number;
  /** Swing progress 0..1, or -1 in stance. */
  swing: number;
  liftU: number;
  prevQ: number;
  /** Where a planted paw is on the ground, in screen px across the root (see GaitInput.pin). */
  groundX: number;
  /** A shuffle step while turning: finishes on its own quick clock, not the gait's. */
  quick: boolean;
  /** Paw lift and how far the wrist/hock has flexed (0..1), for drawing. */
  lift: number;
  flex: number;
}

/** Near-side legs first; walk = lateral sequence, trot = diagonal pairs. */
export function makeLegs(near: number, far: number): LegState[] {
  const leg = (front: boolean, u: number, walkOffset: number, trotOffset: number): LegState => ({
    front,
    u,
    walkOffset,
    trotOffset,
    footU: restU(front, u),
    swing: -1,
    liftU: 0,
    prevQ: 0,
    groundX: NaN,
    quick: false,
    lift: 0,
    flex: 0,
  });
  return [
    leg(true, 44 + near, 0.25, 0.5),
    leg(false, -40 + near, 0, 0),
    leg(true, 36 + far, 0.75, 1),
    leg(false, -48 + far, 0.5, 0.5),
  ];
}

/** Where a paw stands at rest, under its shoulder/hip. */
export function restU(front: boolean, u: number): number {
  return front ? u + 2 : u - 4;
}

export interface GaitInput {
  /** Distance travelled forward this frame (px; negative = backing up). */
  forwardPx: number;
  /** Ground speed (m/s), for picking walk or trot and the cadence. */
  speed: number;
  dt: number;
  /** Paws held to the body (dragged in a skid, or sitting): no stepping. */
  hold: boolean;
  /** Per-leg rest positions (root frame), already including pose offsets. */
  rest: readonly number[];
  /**
   * Screen-space pinning (the view's 2.5D projection: screen x = u·cos(yaw) − v·sin(yaw)).
   * With it, a planted paw keeps its spot on the ground as the root moves (`screenDx`,
   * root-local px) and the body yaws over it (`yaw`), whatever way she's facing; walking
   * in depth (toward or away from the camera, `depthPx` along her body) moves it back
   * along u. A paw that can't stay put (stretched too far, or she's head-on) steps.
   * Without it, planted paws just slide back by `forwardPx` (profile only).
   */
  pin?: {
    screenDx: number;
    depthPx: number;
    yaw: number;
    v: readonly number[];
    /** Last frame's root scale over this frame's (depth and lanes scale her about the root). */
    rescale?: number;
    /** Moving fast: more paws may be off the ground at once while she turns. */
    fast?: boolean;
  };
}

/** How far a planted paw may be left from its rest spot by a turn before it steps (px). */
const TURN_REACH = 18;
/** Below this |cos(yaw)| the body's length runs toward the camera: paws can't be pinned by u. */
const HEAD_ON = 0.3;
/** A planted paw this far (screen px) from its spot has to step. */
const SLIP_PX = 1.5;

const PX_PER_M = 200;

/** Advances the gait; returns the cycle phase advance this frame. */
/** More than this many px of travel in one frame is a warp, not a step. */
const TELEPORT_PX = 60;

export class Gait {
  /** Cycle phase (cycles; only ever increases). */
  phase = 0;
  /** 0 = walk … 1 = trot. */
  trot = 1;
  private dir = 1;
  /** Last step, a paw needed to step but had to wait (the turn should wait for it). */
  blocked = false;

  step(legs: LegState[], input: GaitInput): void {
    const { forwardPx, speed, dt, hold, rest } = input;
    // A jump no walk could make in one frame (the first frame, a debug warp): she's
    // simply standing there, paws under her, rather than dragging them across the street.
    if (Math.abs(forwardPx) > TELEPORT_PX) {
      legs.forEach((leg, i) => {
        leg.footU = rest[i]!;
        leg.swing = -1;
        leg.lift = 0;
        leg.flex = 0;
      });
      return;
    }
    const moving = !hold && Math.abs(forwardPx) > 0.02 && speed > 0.05;
    if (Math.abs(forwardPx) > 0.02) this.dir = Math.sign(forwardPx);
    // Walk below ~0.8 m/s, trot from ~1.1 m/s (a shiba trots beside a walking human).
    this.trot = lerp(this.trot, smooth(0.75, 1.1, speed), clamp01(dt * 4));
    const duty = lerp(0.62, 0.45, this.trot);
    // Cadence: ~1.5 cycles/s at a stroll up to ~3 at a fast trot.
    const cadence = lerp(1.5, 3.0, clamp01(speed / 2.6));
    const stride = Math.max(20, (Math.max(speed, 0.05) * PX_PER_M) / cadence);
    const reach = duty * stride; // how far a planted paw travels under her
    const dp = moving ? Math.abs(forwardPx) / stride : 0;
    this.phase += dp;

    legs.forEach((leg, i) => {
      const r = rest[i]!;
      const offset = lerp(leg.walkOffset, leg.trotOffset, this.trot);
      const q = frac(this.phase + offset);
      if (leg.swing < 0) {
        if (hold) {
          leg.footU = lerp(leg.footU, r, clamp01(dt * 10)); // held: goes with the body
        } else {
          // Planted: stays put on the ground.
          if (input.pin)
            this.pinLeg(leg, i, input.pin, r, Math.max(TURN_REACH * 1.6, reach * 0.5 + 32));
          else leg.footU -= forwardPx;
          const crossed = moving && leg.prevQ < duty && (q >= duty || q < leg.prevQ);
          const trailing = Math.abs(leg.footU - r) > reach * 0.5 + 22; // left too far behind
          if (crossed || (moving && trailing)) this.lift(leg);
        }
      }
      if (leg.swing >= 0) {
        // Moving: the swing is locked to the cycle. Stopped: it finishes on its own clock.
        const own = dt / (leg.quick ? 0.13 : 0.16);
        leg.swing += moving ? (leg.quick ? Math.max(own, dp / (1 - duty)) : dp / (1 - duty)) : own;
        const land = moving ? r + (this.dir * reach) / 2 : r;
        const s = clamp01(leg.swing);
        const e = 0.5 - 0.5 * Math.cos(Math.PI * s);
        leg.footU = lerp(leg.liftU, land, e);
        const arc = Math.sin(Math.PI * s);
        const height = (leg.front ? 13 : 10) * (moving ? lerp(0.8, 1.2, this.trot) : 0.55);
        leg.lift = arc * height;
        leg.flex = Math.sin(Math.PI * Math.min(1, s * 1.2));
        if (leg.swing >= 1) {
          leg.swing = -1;
          leg.lift = 0;
          leg.flex = 0;
          leg.footU = land;
          leg.quick = false;
        }
      }
      leg.prevQ = q;
    });

    // (Walking, a paw lands up to half a stride from its rest spot and is carried back
    // past it: that's the gait, not a turn. Only standing does the tighter limit apply.)
    const outLimit = moving ? reach * 0.5 + 22 : TURN_REACH;
    if (input.pin && !hold) this.stepIfSlipping(legs, input.pin, rest, outLimit);
    else if (input.pin) for (const leg of legs) leg.groundX = NaN;

    // Standing: settle steps, one paw at a time, for any paw left out of place.
    const anySwing = legs.some((l) => l.swing >= 0);
    if (!moving && !hold && !anySwing) {
      let worst: LegState | null = null;
      let worstD = 5;
      legs.forEach((leg, i) => {
        const d = Math.abs(leg.footU - rest[i]!);
        if (d > worstD) {
          worst = leg;
          worstD = d;
        }
      });
      if (worst) this.lift(worst);
    }
  }

  /** Re-solves a planted paw's u so it stays on its spot on the ground (see GaitInput.pin). */
  private pinLeg(
    leg: LegState,
    i: number,
    pin: NonNullable<GaitInput['pin']>,
    r: number,
    max: number,
  ): void {
    const c = Math.cos(pin.yaw);
    const sn = Math.sin(pin.yaw);
    const v = pin.v[i]!;
    if (Number.isNaN(leg.groundX)) leg.groundX = leg.footU * c - v * sn;
    leg.groundX = leg.groundX * (pin.rescale ?? 1) - pin.screenDx;
    if (Math.abs(c) > HEAD_ON) leg.footU = (leg.groundX + v * sn) / c;
    leg.footU -= pin.depthPx * Math.abs(sn);
    // (Never stretched past what a leg can reach, `max` from its rest spot: it'll step
    // as soon as it can.)
    leg.footU = Math.min(r + max, Math.max(r - max, leg.footU));
  }

  /**
   * Turning (or carried along head-on): a planted paw that can't stay on its spot,
   * or would be left too far out, steps: two at a time at most, worst first, the way a
   * dog shuffles her feet round as she turns instead of pivoting on them.
   */
  private stepIfSlipping(
    legs: LegState[],
    pin: NonNullable<GaitInput['pin']>,
    rest: readonly number[],
    outLimit: number,
  ): void {
    const c = Math.cos(pin.yaw);
    const sn = Math.sin(pin.yaw);
    let swinging = 0;
    const need: { leg: LegState; bad: number }[] = [];
    legs.forEach((leg, i) => {
      const x = leg.footU * c - pin.v[i]! * sn;
      if (leg.swing >= 0) {
        swinging++;
        leg.groundX = NaN; // (re-anchored where it lands)
        return;
      }
      if (Number.isNaN(leg.groundX)) leg.groundX = x;
      const slip = Math.abs(x - leg.groundX);
      const out = Math.abs(leg.footU - rest[i]!) - outLimit;
      if (slip > SLIP_PX || out > 0) need.push({ leg, bad: Math.max(slip, out) });
      // (A paw waiting its turn goes with the body: the ground spot follows it.)
      leg.groundX = x;
    });
    need.sort((a, b) => b.bad - a.bad);
    this.blocked = false;
    for (const { leg } of need) {
      // Two paws at a time; at a run (a gallop has more off the ground) three, and
      // spinning round head-on at a run, all four: a little spin-hop.
      const most = pin.fast ? (Math.abs(c) < HEAD_ON ? 4 : 3) : 2;
      if (swinging >= most) {
        this.blocked = true;
        break;
      }
      this.lift(leg);
      leg.quick = true;
      leg.groundX = NaN;
      swinging++;
    }
  }

  private lift(leg: LegState): void {
    leg.swing = 0;
    leg.liftU = leg.footU;
  }
}

/** Both joints of a two-bone chain from `a` to target `t`; `bend` picks the side (+u or −u). */
export function ik2(a: Vec, t: Vec, l1: number, l2: number, bend: 1 | -1, out: Vec): Vec {
  let du = t.u - a.u;
  let dy = t.y - a.y;
  let d = Math.hypot(du, dy) || 1e-6;
  const max = l1 + l2 - 0.01;
  const min = Math.abs(l1 - l2) + 0.01;
  const dc = Math.min(max, Math.max(min, d));
  du /= d;
  dy /= d;
  d = dc;
  const along = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, l1 * l1 - along * along));
  // Perpendicular, flipped so the joint sits on the `bend` side along u.
  let pu = -dy;
  let py = du;
  if (Math.sign(pu || 1) !== bend) {
    pu = -pu;
    py = -py;
  }
  out.u = a.u + du * along + pu * h;
  out.y = a.y + dy * along + py * h;
  return out;
}

/**
 * Joint positions for one leg, pose-local. `toLocal` maps a root-frame point into the
 * body's frame (it tilts when she sits). `sit` folds the hind legs flat.
 */
export function solveLeg(
  leg: LegState,
  toLocal: (p: Vec) => Vec,
  sit: number,
  out: LegJoints,
): LegJoints {
  const top = { u: leg.u + (leg.front ? 6 : 0), y: ANCHOR_Y };
  const paw = toLocal({ u: leg.footU, y: PAW_Y - leg.lift });
  if (leg.front) {
    // Pastern: a little forward of the wrist when planted; folds back as the paw swings.
    const th = 0.3 - 2.1 * leg.flex;
    const wrist = {
      u: paw.u - Math.sin(th) * FRONT.pastern,
      y: paw.y - Math.cos(th) * FRONT.pastern,
    };
    out.mid = ik2(top, wrist, FRONT.upper, FRONT.fore, -1, out.mid ?? { u: 0, y: 0 });
    out.low = wrist;
  } else {
    // Metatarsus: hock up and behind the paw; flat along the ground when sitting.
    const th = lerp(0.25 + 0.55 * leg.flex, Math.PI / 2 - 0.1, sit);
    const hock = { u: paw.u - Math.sin(th) * HIND.tarsus, y: paw.y - Math.cos(th) * HIND.tarsus };
    out.mid = ik2(top, hock, HIND.thigh, HIND.gaskin, 1, out.mid ?? { u: 0, y: 0 });
    out.low = hock;
  }
  out.top = top;
  out.paw = paw;
  return out;
}

function frac(x: number): number {
  return x - Math.floor(x);
}

function smooth(a: number, b: number, x: number): number {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}
