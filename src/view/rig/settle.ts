import { clamp01, lerp, smoothstep } from '@/core/math';

// Stopping: from wherever the stride left them, the feet step under the body one at a
// time, and a planted foot stays where it is on the ground.

/** Settle step when she stops or shifts stance: duration (s), trigger distance (px). */
const SETTLE_STEP_S = 0.3;
const SETTLE_TRIGGER_PX = 7;

export interface SettleFoot {
  x: number;
  lift: number;
  pitch: number;
  /** Step progress 0..1, or -1 when planted. */
  t: number;
  fromX: number;
  fromLift: number;
  fromPitch: number;
}

export const createSettleFoot = (): SettleFoot => ({
  x: 0,
  lift: 0,
  pitch: 0,
  t: -1,
  fromX: 0,
  fromLift: 0,
  fromPitch: 0,
});

/** While walking, remember where each foot is drawn so a stop starts from there. */
export function trackGait(
  s: SettleFoot,
  x: number,
  lift: number,
  pitch: number,
  planted: boolean,
): void {
  s.x = x;
  s.lift = lift;
  s.pitch = pitch;
  // A foot that's in the air (or rolled onto heel/toe) when she stops must finish its step.
  s.t = planted && Math.abs(pitch) < 0.05 ? -1 : 0;
  s.fromX = x;
  s.fromLift = lift;
  s.fromPitch = pitch;
}

/** One foot at a time steps to its stance spot; a planted foot never slides. */
export function settleFeet(a: SettleFoot, b: SettleFoot, ta: number, tb: number, dt: number): void {
  const errA = Math.abs(a.x - ta);
  const errB = Math.abs(b.x - tb);
  // A step in progress finishes first.
  let busy: SettleFoot | null = a.t > 0 ? a : b.t > 0 ? b : null;
  if (!busy) {
    const wantA = a.t === 0 || errA > SETTLE_TRIGGER_PX;
    const wantB = b.t === 0 || errB > SETTLE_TRIGGER_PX;
    // A foot in the air lands first (never balance on one leg); then the furthest from home.
    const urgency = (f: SettleFoot, err: number) => f.lift * 10 + err;
    if (wantA && (!wantB || urgency(a, errA) >= urgency(b, errB))) busy = a;
    else if (wantB) busy = b;
    if (busy && busy.t < 0) beginStep(busy);
  }
  if (busy) advanceStep(busy, busy === a ? ta : tb, dt);
}

export function worldLock(s: SettleFoot, localMoved: number): void {
  // Planted, or waiting its turn to step (t = 0, not begun): it stays where it is on
  // the ground. Mid-step, the step's starting point does.
  if (s.t <= 0) s.x -= localMoved;
  else s.fromX -= localMoved;
}

function beginStep(s: SettleFoot): void {
  s.t = 0;
  s.fromX = s.x;
  s.fromLift = s.lift;
  s.fromPitch = s.pitch;
}

function advanceStep(s: SettleFoot, target: number, dt: number): void {
  s.t = Math.min(1, s.t + dt / SETTLE_STEP_S);
  // The foot comes up off the ground first, then travels (a toe still on the pavement
  // never drags forward), and sets down as it arrives.
  const e = smoothstep(clamp01((s.t - 0.18) / 0.82));
  const arc = Math.sin(Math.PI * s.t) * Math.min(14, 4 + Math.abs(target - s.fromX) * 0.2);
  s.x = lerp(s.fromX, target, e);
  s.lift = lerp(s.fromLift, 0, e) + arc;
  s.pitch = lerp(s.fromPitch, 0, e) + Math.sin(Math.PI * s.t) * 0.12;
  if (s.t >= 1) {
    s.t = -1;
    s.x = target;
    s.lift = 0;
    s.pitch = 0;
  }
}
