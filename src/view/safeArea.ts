import type { Insets } from './touchLayout';

let probe: HTMLElement | null = null;

/** The screen edges a phone's notch, corners and home bar take up (real pixels). */
export function safeInsets(): Insets {
  if (!probe) {
    probe = document.createElement('div');
    probe.id = 'safe-area';
    probe.style.cssText =
      'position:fixed;visibility:hidden;pointer-events:none;' +
      'padding:env(safe-area-inset-top) env(safe-area-inset-right) ' +
      'env(safe-area-inset-bottom) env(safe-area-inset-left)';
    document.body.append(probe);
  }
  const s = getComputedStyle(probe);
  const n = (v: string) => parseFloat(v) || 0;
  return {
    top: n(s.paddingTop),
    right: n(s.paddingRight),
    bottom: n(s.paddingBottom),
    left: n(s.paddingLeft),
  };
}
