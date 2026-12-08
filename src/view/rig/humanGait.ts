/**
 * Normative human walking kinematics (sagittal plane), used to drive the
 * owner's legs from data rather than hand-tuned curves.
 *
 * Sources: J. Perry, "Normal Gait", Atlas of Limb Prosthetics ch. 13
 * (oandplibrary.org/alp/chap13-01.asp); "Lower-limb walking pattern",
 * Wikipedia. Phase boundaries follow Perry: loading response 0-10%,
 * midstance 10-30%, terminal stance 30-50%, preswing 50-60% (toe-off),
 * initial swing 60-73%, midswing 73-87%, terminal swing 87-100%.
 *
 * `thigh` is the thigh angle from vertical (+ forward). Perry's ~30° hip
 * flexion includes ~4-10° of pelvic tilt; we use ~25° from vertical, which
 * also matches the documented ~5 cm centre-of-mass excursion. Knee and
 * ankle values are as published (knee: 0-5° at contact, 15-18° loading peak,
 * ~0° terminal stance, 40° at toe-off, 60° initial swing, 30° midswing;
 * ankle: -3° contact, -10° heel rocker at 6-8%, +10° dorsiflexion at heel
 * rise, -20° at toe-off, neutral by midswing). Values between published
 * points are interpolated.
 */
export const GAIT_KEYS: readonly (readonly [
  pct: number,
  thigh: number,
  knee: number,
  ankle: number,
])[] = [
  [0, 25, 3, -3], // initial contact
  [7, 24, 12, -10], // heel rocker, loading
  [12, 22, 18, -4], // single support begins: loading-response knee peak
  [30, 3, 6, 5], // end of midstance: ankle rocker
  [45, -11, 2, 10], // heel rise: knee near full extension, max dorsiflexion
  [50, -15, 8, 5], // peak hip extension; knee starts to flex
  [60, -6, 40, -20], // toe-off: knee 40°, peak plantarflexion
  [73, 14, 60, -10], // initial swing: knee peak 60° for toe clearance
  [87, 27, 30, 0], // midswing: tibia vertical, ankle neutral
];

export interface GaitAngles {
  thigh: number;
  knee: number;
  ankle: number;
}

const DEG = Math.PI / 180;

/** Periodic cubic Hermite (Catmull-Rom tangents, non-uniform knots) through GAIT_KEYS. */
export function sampleGait(phase: number, out: GaitAngles): GaitAngles {
  const p = (phase - Math.floor(phase)) * 100;
  const n = GAIT_KEYS.length;
  let i = n - 1;
  for (let k = 0; k < n; k++) {
    if (GAIT_KEYS[k]![0] > p) {
      i = k - 1;
      break;
    }
  }
  if (i < 0) i = n - 1;
  const key = (j: number) => {
    const wrapped = ((j % n) + n) % n;
    const base = GAIT_KEYS[wrapped]!;
    const shift = Math.floor(j / n) * 100;
    return [base[0] + shift, base[1], base[2], base[3]] as const;
  };
  const k0 = key(i - 1);
  const k1 = key(i);
  const k2 = key(i + 1);
  const k3 = key(i + 2);
  const t0 = k1[0];
  const t1 = k2[0];
  const local = p < t0 ? p + 100 : p;
  const h = t1 - t0;
  const u = (local - t0) / h;
  const u2 = u * u;
  const u3 = u2 * u;
  const h00 = 2 * u3 - 3 * u2 + 1;
  const h10 = u3 - 2 * u2 + u;
  const h01 = -2 * u3 + 3 * u2;
  const h11 = u3 - u2;
  const channel = (c: 1 | 2 | 3) => {
    const m1 = ((k2[c] - k0[c]) / (t1 - k0[0])) * h;
    const m2 = ((k3[c] - k1[c]) / (k3[0] - t0)) * h;
    return h00 * k1[c] + h10 * m1 + h01 * k2[c] + h11 * m2;
  };
  out.thigh = channel(1);
  out.knee = channel(2);
  out.ankle = channel(3);
  return out;
}

export interface LegFK {
  /** Ankle relative to the hip (px, y down). */
  x: number;
  y: number;
  /** Foot pitch (rad, + toe down). */
  pitch: number;
}

/** Forward kinematics of a side-view leg from gait angles (degrees). */
export function legFK(a: GaitAngles, thighLen: number, shinLen: number, out: LegFK): LegFK {
  const thigh = a.thigh * DEG;
  const shin = (a.thigh - a.knee) * DEG; // shin angle from vertical, + = foot forward
  out.x = Math.sin(thigh) * thighLen + Math.sin(shin) * shinLen;
  out.y = Math.cos(thigh) * thighLen + Math.cos(shin) * shinLen;
  // Foot is perpendicular to the shin at 0°; dorsiflexion lifts the toe.
  out.pitch = -shin - a.ankle * DEG;
  return out;
}

/** Hip-to-ankle distance for a given knee flexion (degrees). */
export const legSpan = (kneeDeg: number, thighLen: number, shinLen: number): number =>
  Math.sqrt(
    thighLen * thighLen + shinLen * shinLen + 2 * thighLen * shinLen * Math.cos(kneeDeg * DEG),
  );

/**
 * How much body weight a leg carries at this phase (0..1): it loads over the
 * first 10% (initial double support) and unloads over 50-60% (preswing).
 */
export function supportWeight(phase: number): number {
  const p = phase - Math.floor(phase);
  if (p >= 0.6) return 0;
  const load = Math.min(1, p / 0.1);
  const unload = p > 0.5 ? 1 - (p - 0.5) / 0.1 : 1;
  const s = (x: number) => x * x * (3 - 2 * x);
  return s(load) * s(unload);
}
