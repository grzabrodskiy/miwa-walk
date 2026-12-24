import { hash2 } from '@/core/Rng';
import { clamp01, lerp, smoothstep } from '@/core/math';

/**
 * The light on the street. Most walks are by day; some are in the evening, when the sun
 * goes down as the walk's clock does: golden at the start, dusk (lamps on, shop windows
 * glowing) as time runs out. Purely presentational: the sim doesn't know the hour.
 *
 * It's done with layer tints, the sky and a few additive glows rather than a
 * full-screen filter, so it costs a phone next to nothing.
 */
export type Daylight = 'day' | 'evening';
export const DAYLIGHTS: readonly Daylight[] = ['day', 'evening'];

/** How many walks in a hundred are in the evening. */
const EVENING_PERCENT = 45;

export function daylightFor(seed: number): Daylight {
  return hash2(seed, 0x5e771) % 100 < EVENING_PERCENT ? 'evening' : 'day';
}

export interface StreetLight {
  /** The golden evening sky, and the dusk one over it (0..1). */
  goldenSky: number;
  duskSky: number;
  /** The low sun: how strong it is, and how far down it's gone (0..1). */
  sun: number;
  sunset: number;
  /** Tints: background layers, storefronts, pavement, and whoever's out on it. */
  clouds: number;
  far: number;
  mid: number;
  facade: number;
  ground: number;
  actors: number;
  /** Haze over the far buildings, thickest low down: how much, and its colour. */
  haze: number;
  hazeColor: number;
  /** The shops' own light on what's in them (a tint). */
  rooms: number;
  /** Shop windows seen from the street: how opaque the glass is (it's what mutes the shop). */
  glass: number;
  /** Light falling out of the shop windows onto the pavement (0..1). */
  spill: number;
  /** Street lamps and the lights upstairs (0..1). */
  lamps: number;
}

/** Glass by day: you can see what a shop sells, but it stays a backdrop to the walkers. */
const DAY: StreetLight = {
  goldenSky: 0,
  duskSky: 0,
  sun: 0,
  sunset: 0,
  clouds: 0xffffff,
  far: 0xffffff,
  mid: 0xffffff,
  facade: 0xffffff,
  ground: 0xffffff,
  actors: 0xffffff,
  haze: 0,
  hazeColor: 0xffd49a,
  rooms: 0xffffff,
  glass: 0.56,
  spill: 0,
  lamps: 0,
};
const GOLDEN: StreetLight = {
  goldenSky: 1,
  duskSky: 0,
  sun: 1,
  sunset: 0,
  clouds: 0xffdfc0,
  far: 0xffd0b0,
  mid: 0xffcdbb,
  facade: 0xffe3c0,
  ground: 0xffe0c0,
  actors: 0xfff3e2,
  haze: 0.62,
  hazeColor: 0xffd49a,
  rooms: 0xfff2dc,
  glass: 0.4,
  spill: 0.25,
  lamps: 0,
};
const DUSK: StreetLight = {
  goldenSky: 1,
  duskSky: 1,
  sun: 0.55,
  sunset: 1,
  clouds: 0xd3a0ae,
  far: 0xab90ba,
  mid: 0x8a80aa,
  facade: 0xb3a0b4,
  ground: 0xa99ab2,
  actors: 0xe2d6de,
  haze: 0.42,
  hazeColor: 0xe58f8a,
  rooms: 0xffe2b4,
  glass: 0.16,
  spill: 1,
  lamps: 1,
};

/** The lamps come on over this much of the walk's clock. */
const LAMPS_ON = [0.42, 0.5] as const;
/** A shower darkens the day: the shops' lights show more. */
const RAIN_GLASS = 0.4;
const RAIN_SPILL = 0.55;
const RAIN_CLOUDS = 0x99a3af;

/**
 * Snowing: a pale, close sky by day, the far side of the street lost in it, and the
 * shops' lights warm in their windows. (Evenings keep their gold: it's lovely on snow.)
 */
const SNOW_DAY = {
  clouds: 0xe4ebf2,
  far: 0xeaf1f8,
  mid: 0xe2ebf4,
  facade: 0xf2f5fb,
  actors: 0xfafbff,
  haze: 0.55,
  hazeColor: 0xe8eef5,
  glass: 0.42,
} as const;
const SNOW_GROUND = 0xfbeef4;
const SNOW_SUN = 0.45;
const SNOW_HAZE = 0.3;

/** The light at `clock` (0 = setting out, 1 = out of time), in `rain` (0..1) or snow. */
export function lightAt(when: Daylight, clock: number, rain = 0, snowy = false): StreetLight {
  const c = clamp01(clock);
  const wet = clamp01(rain);
  const l = when === 'day' ? { ...DAY } : blend(GOLDEN, DUSK, smoothstep(c));
  if (when === 'evening') l.lamps = smoothstep((c - LAMPS_ON[0]) / (LAMPS_ON[1] - LAMPS_ON[0]));
  if (snowy && when === 'day') Object.assign(l, SNOW_DAY);
  else if (snowy) {
    l.sun *= SNOW_SUN;
    l.haze = lerp(l.haze, 1, SNOW_HAZE);
    // (A golden tint on white is sand: snow keeps some blue in it.)
    l.ground = lerpColor(l.ground, SNOW_GROUND, 0.6 * (1 - l.duskSky));
  }
  l.glass = lerp(l.glass, Math.min(l.glass, RAIN_GLASS), wet);
  l.spill = lerp(l.spill, Math.max(l.spill, RAIN_SPILL), wet);
  l.sun *= 1 - wet;
  l.clouds = lerpColor(l.clouds, RAIN_CLOUDS, 0.85 * wet);
  return l;
}

const COLORS = [
  'clouds',
  'far',
  'mid',
  'facade',
  'ground',
  'actors',
  'hazeColor',
  'rooms',
] as const;

function blend(a: StreetLight, b: StreetLight, t: number): StreetLight {
  const out = { ...a };
  for (const k of Object.keys(a) as (keyof StreetLight)[]) out[k] = lerp(a[k], b[k], t);
  for (const k of COLORS) out[k] = lerpColor(a[k], b[k], t);
  return out;
}

/** Linear blend of two 0xRRGGBB colours. */
export function lerpColor(a: number, b: number, t: number): number {
  const ch = (s: number) => Math.round(lerp((a >> s) & 255, (b >> s) & 255, t)) << s;
  return ch(16) | ch(8) | ch(0);
}

/** A colour under a tint (what the renderer does to a tinted layer). */
export function tinted(color: number, tint: number): number {
  const ch = (s: number) => Math.round((((color >> s) & 255) * ((tint >> s) & 255)) / 255) << s;
  return ch(16) | ch(8) | ch(0);
}
