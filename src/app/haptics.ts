import type { SimEvent } from '@/sim/types';

/**
 * Phone vibration on the moments you feel through the leash: it snapping taut,
 * stopping her dead, her giving in, her scream. Short and sparse (a buzz every few seconds
 * at most, never a hum), and off with one switch in the options screen.
 * Android browsers only: iPhone Safari has no vibration for web pages.
 */
export class Haptics {
  readonly supported = typeof navigator !== 'undefined' && 'vibrate' in navigator;
  enabled = true;
  private lastAt = -Infinity;

  onEvent(e: SimEvent): void {
    if (!this.enabled || !this.supported) return;
    const p = pattern(e);
    if (p === null) return;
    // (Back-to-back snaps blur into a hum: one buzz per beat is plenty.)
    const now = performance.now();
    if (now - this.lastAt < MIN_GAP_MS && !Array.isArray(p)) return;
    this.lastAt = now;
    try {
      navigator.vibrate(p);
    } catch {
      // (blocked before the first tap, or in a frame: no buzz, no matter)
    }
  }
}

const MIN_GAP_MS = 140;

/** Milliseconds (or on/off steps) per event; null: no buzz. */
function pattern(e: SimEvent): number | number[] | null {
  switch (e.type) {
    case 'leashSnap':
      return e.intensity < 0.15 ? null : Math.round(14 + 30 * e.intensity);
    case 'behaviorEnd':
      return e.reason === 'pulled' ? 22 : null;
    case 'heldFirm':
      return [30, 50, 40];
    case 'petted':
      return [8, 70, 8, 70, 8]; // (a purr, if shibas did)
    case 'wishGranted':
      return [15, 60, 25];
    case 'scream':
      return [12, 40, 12, 40, 12];
    default:
      return null;
  }
}
