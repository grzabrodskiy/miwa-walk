/**
 * Full screen. Most browsers take the whole page full screen on a tap or a key; on
 * phones we also try to hold landscape. iPhone Safari can't (no element full screen):
 * there, the way is Add to Home Screen, which opens the game full screen (see the
 * manifest and the apple-mobile-web-app meta tags in index.html).
 */

type WebkitDocument = Document & {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
};
type WebkitElement = HTMLElement & {
  webkitRequestFullscreen?: () => Promise<void> | void;
};
type LockableOrientation = ScreenOrientation & {
  lock?: (o: 'landscape') => Promise<void>;
};

const doc = document as WebkitDocument;
const root = document.documentElement as WebkitElement;

/** Launched from the home screen (already full screen, or as near as it gets). */
export function isStandalone(): boolean {
  return (
    window.matchMedia('(display-mode: fullscreen)').matches ||
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

export function fullscreenSupported(): boolean {
  return !!(root.requestFullscreen || root.webkitRequestFullscreen);
}

export function isFullscreen(): boolean {
  return !!(doc.fullscreenElement ?? doc.webkitFullscreenElement);
}

/** Into full screen (must run in a tap or key handler). Quietly does nothing if refused. */
export function enterFullscreen(): void {
  const lockLandscape = () => {
    const o = screen.orientation as LockableOrientation | undefined;
    o?.lock?.('landscape').catch(() => {}); // (phones only; desktops refuse, which is fine)
  };
  try {
    const p = root.requestFullscreen
      ? root.requestFullscreen({ navigationUI: 'hide' })
      : root.webkitRequestFullscreen?.();
    if (p) p.then(lockLandscape).catch(() => {});
    else lockLandscape();
  } catch {
    // (not allowed here: the button stays, the player can try again)
  }
}

export function exitFullscreen(): void {
  try {
    const p = doc.exitFullscreen ? doc.exitFullscreen() : doc.webkitExitFullscreen?.();
    if (p) p.catch(() => {});
  } catch {
    // (already out)
  }
}

/**
 * Toggle. Returns a hint to show when this browser can't go full screen (iPhone),
 * else null.
 */
export function toggleFullscreen(): string | null {
  if (!fullscreenSupported()) {
    return 'For full screen on iPhone: tap Share, then Add to Home Screen, and play from there';
  }
  if (isFullscreen()) exitFullscreen();
  else enterFullscreen();
  return null;
}
