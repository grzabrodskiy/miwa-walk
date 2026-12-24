import { OWNER_IDS, type OwnerId } from '@/scenes/voices';
import { DAYLIGHTS, type Daylight } from '@/view/light';
import { DURATIONS, type Duration } from '@/sim/tuning';

/** Logical design height; the world is laid out in a 1080-tall space and scaled to fit. */
export const DESIGN_HEIGHT = 1080;
/** Narrowest aspect we lay out for (4:3); narrower screens get more sky, not less street. */
export const MIN_DESIGN_WIDTH = 1440;

export interface LaunchFlags {
  /** Debug hotkeys available (always in dev builds). */
  debugTools: boolean;
  /** Debug overlay visible at launch. */
  showOverlay: boolean;
  seed: number;
  /** `?owner=samurai` (or `woman`) picks who walks Miwa; otherwise the last choice. */
  owner: OwnerId | null;
  /** `?duration=short|normal|long`; otherwise the last choice. */
  duration: Duration | null;
  /** `?light=day|evening` picks the hour; otherwise it depends on the seed. */
  light: Daylight | null;
  /** `?snow` for a snowy day, `?snow=0` for none; otherwise it depends on the seed (and month). */
  snow: boolean | null;
  /** `?seed=` was given: nothing may depend on the date. */
  seedPinned: boolean;
  /** `?nomenu`: straight into the walk, no options screen first (capture scripts). */
  skipMenu: boolean;
}

/** URL flags: `?debug` opens the overlay (and enables tools in prod), `?seed=123` pins randomness. */
export function readLaunchFlags(search = window.location.search): LaunchFlags {
  const params = new URLSearchParams(search);
  const seedParam = Number(params.get('seed'));
  const seedPinned = Number.isFinite(seedParam) && seedParam > 0;
  return {
    debugTools: params.has('debug') || import.meta.env.DEV,
    showOverlay: params.has('debug'),
    seedPinned,
    snow: params.has('snow') ? params.get('snow') !== '0' : null,
    seed: seedPinned ? seedParam : (Date.now() & 0x7fffffff) >>> 0,
    owner: OWNER_IDS.find((id) => id === params.get('owner')) ?? null,
    duration: DURATIONS.find((id) => id === params.get('duration')) ?? null,
    light: DAYLIGHTS.find((id) => id === params.get('light')) ?? null,
    skipMenu: params.has('nomenu'),
  };
}
