import { Texture } from 'pixi.js';

/** Small procedural textures generated once via 2D canvas (gradients, vignette). */
function canvasTexture(
  w: number,
  h: number,
  paint: (ctx: CanvasRenderingContext2D) => void,
): Texture {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D canvas unavailable');
  paint(ctx);
  return Texture.from(canvas);
}

export function verticalGradient(stops: readonly [number, string][]): Texture {
  return canvasTexture(4, 256, (ctx) => {
    const g = ctx.createLinearGradient(0, 0, 0, 256);
    for (const [at, color] of stops) g.addColorStop(at, color);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 4, 256);
  });
}

export function vignette(strength = 0.38): Texture {
  return canvasTexture(256, 256, (ctx) => {
    const g = ctx.createRadialGradient(128, 128, 70, 128, 128, 182);
    g.addColorStop(0, 'rgba(20,16,24,0)');
    g.addColorStop(1, `rgba(20,16,24,${strength})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
  });
}

/** Clear at the top to solid white by the horizon (tint it): haze. */
export function hazeGradient(): Texture {
  return verticalGradient([
    [0, 'rgba(255,255,255,0)'],
    [0.3, 'rgba(255,255,255,0.25)'],
    [1, 'rgba(255,255,255,1)'],
  ]);
}

let glowTexture: Texture | null = null;
let floorTexture: Texture | null = null;
let flakeTexture: Texture | null = null;

/** A snowflake as you see one falling: a small soft white dot. Shared, never destroyed. */
export function flakeDot(): Texture {
  return (flakeTexture ??= canvasTexture(32, 32, (ctx) => {
    const g = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.55, 'rgba(255,255,255,0.95)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 32, 32);
  }));
}

/** A round, soft-edged glow in white (tint it): lamps, the low sun. Shared, never destroyed. */
export function softGlow(): Texture {
  return (glowTexture ??= canvasTexture(256, 256, (ctx) => {
    const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
    // (Falls off like light does: quickly at first, then a long faint tail.)
    for (let i = 0; i <= 16; i++) {
      const t = i / 16;
      g.addColorStop(t, `rgba(255,255,255,${(1 - t) ** 2.4})`);
    }
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
  }));
}

/**
 * Light from a shop window lying on the pavement: as wide as the window with soft sides,
 * brightest at the wall (the top edge) and gone by the bottom. White: tint it.
 */
export function floorGlow(): Texture {
  return (floorTexture ??= canvasTexture(256, 64, (ctx) => {
    const down = ctx.createLinearGradient(0, 0, 0, 64);
    for (let i = 0; i <= 8; i++)
      down.addColorStop(i / 8, `rgba(255,255,255,${(1 - i / 8) ** 1.6})`);
    ctx.fillStyle = down;
    ctx.fillRect(0, 0, 256, 64);
    // The sides: eased, so there's no edge to see.
    const across = ctx.createLinearGradient(0, 0, 256, 0);
    for (let i = 0; i <= 8; i++) {
      const t = i / 8;
      const a = t * t * (3 - 2 * t);
      across.addColorStop(0.28 * t, `rgba(255,255,255,${a})`);
      across.addColorStop(1 - 0.28 * t, `rgba(255,255,255,${a})`);
    }
    ctx.globalCompositeOperation = 'destination-in';
    ctx.fillStyle = across;
    ctx.fillRect(0, 0, 256, 64);
  }));
}
